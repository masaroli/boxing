import type {
  FighterSide,
  MatchEvent,
  MatchState,
  PlayerInput,
} from '../engine/matchEngine';
import {
  DEFAULT_ONLINE_LEFT_SKIN_ID,
  DEFAULT_ONLINE_RIGHT_SKIN_ID,
  EMPTY_ROOM_SEATS,
  normalizeRoomCode,
  parseQueueServerMessage,
  parseServerMessage,
  sanitizeNickname,
  serializeMessage,
  type MatchResult,
  type ProcessedInputSeqs,
  type QueueErrorCode,
  type RoomErrorCode,
  type RoomPhase,
  type RoomSeatsSnapshot,
} from './protocol';

export type OnlineConnectionStatus = 'idle' | 'connecting' | 'connected' | 'error' | 'closed';
export type QuickmatchStatus = 'idle' | 'searching' | 'matched';
export type OnlineErrorCode = RoomErrorCode | QueueErrorCode | 'CONNECTION_FAILED';

export interface OnlineSessionState {
  readonly connectionStatus: OnlineConnectionStatus;
  readonly quickmatchStatus: QuickmatchStatus;
  readonly roomCode: string | null;
  readonly seat: FighterSide | null;
  readonly phase: RoomPhase | null;
  readonly connectedSeats: readonly FighterSide[];
  readonly leftSkinId: string;
  readonly rightSkinId: string;
  readonly seats: RoomSeatsSnapshot;
  readonly selectSecondsRemaining: number | null;
  readonly opponentLeft: boolean;
  readonly pingMs: number | null;
  readonly lastProcessedSeq: ProcessedInputSeqs;
  readonly matchState: MatchState | null;
  readonly matchResult: MatchResult | null;
  readonly errorCode: OnlineErrorCode | null;
  readonly errorMessage: string | null;
}

export interface SendInputOptions {
  /** When true (fixed 60 Hz gameplay loop), transmits a fresh seq each tick while moving for 1-to-1 prediction acks. */
  readonly allowMovementTick?: boolean;
}

export interface OnlineClient {
  getState(): OnlineSessionState;
  subscribe(listener: (state: OnlineSessionState) => void): () => void;
  onEvents(listener: (events: readonly MatchEvent[]) => void): () => void;
  setNickname(nickname: string): void;
  selectCursor(skinId: string): void;
  lockFighter(skinId: string): void;
  startQuickmatch(): void;
  cancelQuickmatch(): void;
  createRoom(): Promise<string | null>;
  joinRoom(code: string): Promise<void>;
  sendInput(input: PlayerInput, options?: SendInputOptions): number | null;
  disconnect(): void;
}

export interface ClientWebSocketLike {
  readonly readyState: number;
  onopen: (() => void) | null;
  onmessage: ((event: { readonly data: unknown }) => void) | null;
  onerror: (() => void) | null;
  onclose: ((event: { readonly code: number; readonly reason: string }) => void) | null;
  send(data: string): void;
  close(code?: number, reason?: string): void;
}

export interface FetchResponseLike {
  readonly ok: boolean;
  readonly status: number;
  json(): Promise<unknown>;
}

export interface WebSocketOnlineClientDeps {
  readonly baseOrigin?: string;
  readonly fetchFn?: (input: string, init?: { method?: string }) => Promise<FetchResponseLike>;
  readonly createSocket?: (url: string) => ClientWebSocketLike;
  readonly nowFn?: () => number;
  readonly pingIntervalMs?: number;
}

const WS_OPEN = 1;
const DEFAULT_PING_INTERVAL_MS = 2000;
const EMPTY_PROCESSED_SEQS: ProcessedInputSeqs = { left: 0, right: 0 };

export const INITIAL_ONLINE_SESSION_STATE: OnlineSessionState = {
  connectionStatus: 'idle',
  quickmatchStatus: 'idle',
  roomCode: null,
  seat: null,
  phase: null,
  connectedSeats: [],
  leftSkinId: DEFAULT_ONLINE_LEFT_SKIN_ID,
  rightSkinId: DEFAULT_ONLINE_RIGHT_SKIN_ID,
  seats: EMPTY_ROOM_SEATS,
  selectSecondsRemaining: null,
  opponentLeft: false,
  pingMs: null,
  lastProcessedSeq: EMPTY_PROCESSED_SEQS,
  matchState: null,
  matchResult: null,
  errorCode: null,
  errorMessage: null,
};

function buildWebSocketUrl(baseOrigin: string, path: string): string {
  const url = new URL(path, baseOrigin);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.toString();
}

function buildRoomWebSocketUrl(
  baseOrigin: string,
  roomCode: string,
  preferredSeat?: FighterSide,
): string {
  const path = preferredSeat
    ? `/ws/rooms/${roomCode}?seat=${preferredSeat}`
    : `/ws/rooms/${roomCode}`;
  return buildWebSocketUrl(baseOrigin, path);
}

function isSameInput(a: PlayerInput | null, b: PlayerInput): boolean {
  return a !== null && a.moveX === b.moveX && a.moveY === b.moveY && a.punch === b.punch;
}

export function createWebSocketOnlineClient(
  deps: WebSocketOnlineClientDeps = {},
): OnlineClient {
  const getOrigin = () =>
    deps.baseOrigin ?? (typeof window !== 'undefined' ? window.location.origin : 'http://localhost');
  const fetchFn =
    deps.fetchFn ??
    ((input: string, init?: { method?: string }) => fetch(input, init));
  const createSocket =
    deps.createSocket ??
    ((url: string) => new WebSocket(url) as unknown as ClientWebSocketLike);
  const nowFn = deps.nowFn ?? (() => Date.now());
  const pingIntervalMs = deps.pingIntervalMs ?? DEFAULT_PING_INTERVAL_MS;

  let state: OnlineSessionState = INITIAL_ONLINE_SESSION_STATE;
  let socket: ClientWebSocketLike | null = null;
  let queueSocket: ClientWebSocketLike | null = null;
  let pingTimerId: ReturnType<typeof setInterval> | null = null;
  let currentNickname = '';
  let connectionGeneration = 0;
  let seq = 0;
  let lastSentInput: PlayerInput | null = null;
  let lastDispatchedTick = -1;
  let matchEndDispatched = false;

  const stateListeners = new Set<(next: OnlineSessionState) => void>();
  const eventListeners = new Set<(events: readonly MatchEvent[]) => void>();

  const updateState = (patch: Partial<OnlineSessionState>) => {
    state = { ...state, ...patch };
    for (const listener of stateListeners) {
      listener(state);
    }
  };

  const emitEvents = (events: readonly MatchEvent[]) => {
    if (events.length === 0) return;
    for (const listener of eventListeners) {
      listener(events);
    }
  };

  const closeSocketRef = (ws: ClientWebSocketLike, reason: string) => {
    ws.onopen = null;
    ws.onmessage = null;
    ws.onerror = null;
    ws.onclose = null;
    try {
      ws.close(1000, reason);
    } catch {
      // Ignore already-closed socket
    }
  };

  const stopPingLoop = () => {
    if (pingTimerId !== null) {
      clearInterval(pingTimerId);
      pingTimerId = null;
    }
  };

  const sendPingFrame = (ws: ClientWebSocketLike) => {
    if (socket !== ws || ws.readyState !== WS_OPEN) return;
    try {
      ws.send(serializeMessage({ type: 'ping', sentAt: nowFn() }));
    } catch {
      // Ignore send failure on closing socket
    }
  };

  const startPingLoop = (ws: ClientWebSocketLike) => {
    stopPingLoop();
    sendPingFrame(ws);
    if (pingIntervalMs > 0) {
      pingTimerId = setInterval(() => {
        sendPingFrame(ws);
      }, pingIntervalMs);
    }
  };

  const teardownRoomSocket = () => {
    stopPingLoop();
    if (!socket) return;
    const current = socket;
    socket = null;
    closeSocketRef(current, 'client_disconnect');
  };

  const teardownQueueSocket = (sendCancel: boolean) => {
    if (!queueSocket) return;
    const current = queueSocket;
    queueSocket = null;
    if (sendCancel && current.readyState === WS_OPEN) {
      try {
        current.send(serializeMessage({ type: 'queue_cancel' }));
      } catch {
        // Ignore send errors on closing socket
      }
    }
    closeSocketRef(current, sendCancel ? 'queue_cancelled' : 'queue_closed');
  };

  const teardownAllSockets = (sendQueueCancel = false) => {
    teardownQueueSocket(sendQueueCancel);
    teardownRoomSocket();
  };

  const connectToRoom = (
    roomCode: string,
    preferredSeat?: FighterSide,
    nextQuickmatchStatus: QuickmatchStatus = 'idle',
  ) => {
    teardownAllSockets(nextQuickmatchStatus === 'idle');
    seq = 0;
    lastSentInput = null;
    lastDispatchedTick = -1;
    matchEndDispatched = false;

    updateState({
      ...INITIAL_ONLINE_SESSION_STATE,
      connectionStatus: 'connecting',
      quickmatchStatus: nextQuickmatchStatus,
      roomCode,
    });

    const ws = createSocket(buildRoomWebSocketUrl(getOrigin(), roomCode, preferredSeat));
    socket = ws;

    ws.onopen = () => {
      if (socket !== ws) return;
      updateState({ connectionStatus: 'connected' });
    };

    ws.onmessage = (event) => {
      if (socket !== ws || typeof event.data !== 'string') return;
      const msg = parseServerMessage(event.data);
      if (!msg) return;

      switch (msg.type) {
        case 'welcome':
          updateState({
            connectionStatus: 'connected',
            roomCode: msg.roomCode,
            seat: msg.seat,
            phase: msg.phase,
            leftSkinId: msg.leftSkinId,
            rightSkinId: msg.rightSkinId,
            errorCode: null,
            errorMessage: null,
          });
          if (currentNickname && ws.readyState === WS_OPEN) {
            ws.send(serializeMessage({ type: 'set_nickname', nickname: currentNickname }));
          }
          startPingLoop(ws);
          break;

        case 'room_state':
          updateState({
            roomCode: msg.roomCode,
            phase: msg.phase,
            quickmatchStatus: msg.phase === 'waiting' ? state.quickmatchStatus : 'idle',
            connectedSeats: msg.connectedSeats,
            leftSkinId: msg.leftSkinId,
            rightSkinId: msg.rightSkinId,
            seats: msg.seats,
            selectSecondsRemaining: msg.selectSecondsRemaining,
            opponentLeft: msg.opponentLeft,
          });
          break;

        case 'snapshot': {
          const isFreshTick = msg.tick > lastDispatchedTick;
          if (isFreshTick) {
            lastDispatchedTick = msg.tick;
          }
          // Emit discrete events before state notification so consumers can queue VFX/hit-stop before HUD evaluation
          if (isFreshTick && msg.events.length > 0) {
            emitEvents(msg.events);
          }
          updateState({
            phase: 'playing',
            quickmatchStatus: 'idle',
            lastProcessedSeq: msg.lastProcessedSeq,
            matchState: msg.state,
          });
          break;
        }

        case 'match_end': {
          const shouldDispatch = !matchEndDispatched;
          matchEndDispatched = true;
          if (shouldDispatch && msg.events.length > 0) {
            emitEvents(msg.events);
          }
          updateState({
            phase: 'ended',
            quickmatchStatus: 'idle',
            lastProcessedSeq: msg.lastProcessedSeq,
            matchState: msg.state,
            matchResult: msg.result,
          });
          break;
        }

        case 'pong': {
          const sample = Math.max(0, Math.round(nowFn() - msg.sentAt));
          const nextPing =
            state.pingMs === null ? sample : Math.round(state.pingMs * 0.6 + sample * 0.4);
          updateState({ pingMs: nextPing });
          break;
        }

        case 'error':
          stopPingLoop();
          updateState({
            connectionStatus: 'error',
            quickmatchStatus: 'idle',
            errorCode: msg.code,
            errorMessage: msg.message,
          });
          break;
      }
    };

    ws.onerror = () => {
      if (socket !== ws) return;
      stopPingLoop();
      if (state.connectionStatus !== 'error') {
        updateState({
          connectionStatus: 'error',
          quickmatchStatus: 'idle',
          errorCode: 'CONNECTION_FAILED',
          errorMessage: 'Unable to reach game server.',
        });
      }
    };

    ws.onclose = () => {
      if (socket !== ws) return;
      stopPingLoop();
      socket = null;
      if (state.connectionStatus !== 'error') {
        updateState({ connectionStatus: 'closed', quickmatchStatus: 'idle' });
      }
    };
  };

  return {
    getState: () => state,

    subscribe(listener) {
      stateListeners.add(listener);
      return () => {
        stateListeners.delete(listener);
      };
    },

    onEvents(listener) {
      eventListeners.add(listener);
      return () => {
        eventListeners.delete(listener);
      };
    },

    setNickname(nickname: string): void {
      const cleaned = sanitizeNickname(nickname);
      if (cleaned === currentNickname) return;
      currentNickname = cleaned;
      if (
        socket &&
        socket.readyState === WS_OPEN &&
        (state.phase === 'waiting' || state.phase === 'selecting')
      ) {
        socket.send(serializeMessage({ type: 'set_nickname', nickname: cleaned }));
      }
    },

    selectCursor(skinId: string): void {
      if (!socket || socket.readyState !== WS_OPEN || state.phase !== 'selecting') {
        return;
      }
      socket.send(serializeMessage({ type: 'select_cursor', skinId }));
    },

    lockFighter(skinId: string): void {
      if (!socket || socket.readyState !== WS_OPEN || state.phase !== 'selecting') {
        return;
      }
      socket.send(serializeMessage({ type: 'select_lock', skinId }));
    },

    startQuickmatch(): void {
      connectionGeneration += 1;
      teardownAllSockets(true);

      updateState({
        ...INITIAL_ONLINE_SESSION_STATE,
        connectionStatus: 'connecting',
        quickmatchStatus: 'searching',
      });

      const ws = createSocket(buildWebSocketUrl(getOrigin(), '/ws/quickmatch'));
      queueSocket = ws;

      ws.onopen = () => {
        if (queueSocket !== ws) return;
        updateState({ connectionStatus: 'connected', quickmatchStatus: 'searching' });
      };

      ws.onmessage = (event) => {
        if (queueSocket !== ws || typeof event.data !== 'string') return;
        const msg = parseQueueServerMessage(event.data);
        if (!msg) return;

        switch (msg.type) {
          case 'queued':
            updateState({ connectionStatus: 'connected', quickmatchStatus: 'searching' });
            break;

          case 'matched':
            teardownQueueSocket(false);
            connectToRoom(msg.roomCode, msg.seat, 'matched');
            break;

          case 'queue_error':
            teardownQueueSocket(false);
            updateState({
              connectionStatus: 'error',
              quickmatchStatus: 'idle',
              errorCode: msg.code,
              errorMessage: msg.message,
            });
            break;
        }
      };

      ws.onerror = () => {
        if (queueSocket !== ws) return;
        teardownQueueSocket(false);
        updateState({
          connectionStatus: 'error',
          quickmatchStatus: 'idle',
          errorCode: 'CONNECTION_FAILED',
          errorMessage: 'Unable to reach matchmaking server.',
        });
      };

      ws.onclose = () => {
        if (queueSocket !== ws) return;
        queueSocket = null;
        if (state.connectionStatus !== 'error') {
          updateState({
            connectionStatus: 'error',
            quickmatchStatus: 'idle',
            errorCode: 'CONNECTION_FAILED',
            errorMessage: 'Matchmaking connection closed.',
          });
        }
      };
    },

    cancelQuickmatch(): void {
      connectionGeneration += 1;
      teardownAllSockets(true);
      updateState(INITIAL_ONLINE_SESSION_STATE);
    },

    async createRoom(): Promise<string | null> {
      const generation = ++connectionGeneration;
      teardownAllSockets(true);
      updateState({
        ...INITIAL_ONLINE_SESSION_STATE,
        connectionStatus: 'connecting',
      });

      try {
        const res = await fetchFn('/api/rooms', { method: 'POST' });
        if (generation !== connectionGeneration) {
          return null;
        }
        if (!res.ok) {
          updateState({
            connectionStatus: 'error',
            errorCode: 'CONNECTION_FAILED',
            errorMessage: 'Failed to create room.',
          });
          return null;
        }
        const data = (await res.json()) as { roomCode?: unknown };
        if (generation !== connectionGeneration) {
          return null;
        }
        const code = typeof data.roomCode === 'string' ? normalizeRoomCode(data.roomCode) : null;
        if (!code) {
          updateState({
            connectionStatus: 'error',
            errorCode: 'CONNECTION_FAILED',
            errorMessage: 'Server returned an invalid room code.',
          });
          return null;
        }
        connectToRoom(code);
        return code;
      } catch {
        if (generation !== connectionGeneration) {
          return null;
        }
        updateState({
          connectionStatus: 'error',
          errorCode: 'CONNECTION_FAILED',
          errorMessage: 'Unable to reach game server.',
        });
        return null;
      }
    },

    async joinRoom(rawCode: string): Promise<void> {
      connectionGeneration += 1;
      const code = normalizeRoomCode(rawCode);
      if (!code) {
        teardownAllSockets(true);
        updateState({
          ...INITIAL_ONLINE_SESSION_STATE,
          connectionStatus: 'error',
          errorCode: 'ROOM_NOT_FOUND',
          errorMessage: 'Room not found.',
        });
        return;
      }
      connectToRoom(code);
    },

    sendInput(input: PlayerInput, options?: SendInputOptions): number | null {
      if (!socket || socket.readyState !== WS_OPEN || state.phase !== 'playing') {
        return null;
      }
      const isMoving = input.moveX !== 0 || input.moveY !== 0;
      const forceMovementTick = Boolean(options?.allowMovementTick && isMoving);
      if (isSameInput(lastSentInput, input) && !forceMovementTick) {
        return null;
      }
      lastSentInput = { moveX: input.moveX, moveY: input.moveY, punch: input.punch };
      seq += 1;
      socket.send(serializeMessage({ type: 'input', seq, input: lastSentInput }));
      return seq;
    },

    disconnect(): void {
      connectionGeneration += 1;
      teardownAllSockets(true);
      seq = 0;
      lastSentInput = null;
      lastDispatchedTick = -1;
      matchEndDispatched = false;
      updateState(INITIAL_ONLINE_SESSION_STATE);
    },
  };
}
