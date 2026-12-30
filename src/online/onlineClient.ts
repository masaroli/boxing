import type {
  FighterSide,
  MatchEvent,
  MatchState,
  PlayerInput,
} from '../engine/matchEngine';
import {
  DEFAULT_ONLINE_LEFT_SKIN_ID,
  DEFAULT_ONLINE_RIGHT_SKIN_ID,
  normalizeRoomCode,
  parseServerMessage,
  serializeMessage,
  type MatchResult,
  type RoomErrorCode,
  type RoomPhase,
} from './protocol';

export type OnlineConnectionStatus = 'idle' | 'connecting' | 'connected' | 'error' | 'closed';
export type OnlineErrorCode = RoomErrorCode | 'CONNECTION_FAILED';

export interface OnlineSessionState {
  readonly connectionStatus: OnlineConnectionStatus;
  readonly roomCode: string | null;
  readonly seat: FighterSide | null;
  readonly phase: RoomPhase | null;
  readonly connectedSeats: readonly FighterSide[];
  readonly leftSkinId: string;
  readonly rightSkinId: string;
  readonly matchState: MatchState | null;
  readonly matchResult: MatchResult | null;
  readonly errorCode: OnlineErrorCode | null;
  readonly errorMessage: string | null;
}

export interface OnlineClient {
  getState(): OnlineSessionState;
  subscribe(listener: (state: OnlineSessionState) => void): () => void;
  onEvents(listener: (events: readonly MatchEvent[]) => void): () => void;
  createRoom(): Promise<string | null>;
  joinRoom(code: string): Promise<void>;
  sendInput(input: PlayerInput): void;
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
}

const WS_OPEN = 1;

export const INITIAL_ONLINE_SESSION_STATE: OnlineSessionState = {
  connectionStatus: 'idle',
  roomCode: null,
  seat: null,
  phase: null,
  connectedSeats: [],
  leftSkinId: DEFAULT_ONLINE_LEFT_SKIN_ID,
  rightSkinId: DEFAULT_ONLINE_RIGHT_SKIN_ID,
  matchState: null,
  matchResult: null,
  errorCode: null,
  errorMessage: null,
};

function buildRoomWebSocketUrl(baseOrigin: string, roomCode: string): string {
  const url = new URL(`/ws/rooms/${roomCode}`, baseOrigin);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.toString();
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

  let state: OnlineSessionState = INITIAL_ONLINE_SESSION_STATE;
  let socket: ClientWebSocketLike | null = null;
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

  const teardownSocket = () => {
    if (!socket) return;
    const current = socket;
    socket = null;
    current.onopen = null;
    current.onmessage = null;
    current.onerror = null;
    current.onclose = null;
    try {
      current.close(1000, 'client_disconnect');
    } catch {
      // Ignore already-closed socket
    }
  };

  const connectToRoom = (roomCode: string) => {
    teardownSocket();
    seq = 0;
    lastSentInput = null;
    lastDispatchedTick = -1;
    matchEndDispatched = false;

    updateState({
      ...INITIAL_ONLINE_SESSION_STATE,
      connectionStatus: 'connecting',
      roomCode,
    });

    const ws = createSocket(buildRoomWebSocketUrl(getOrigin(), roomCode));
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
          break;

        case 'room_state':
          updateState({
            roomCode: msg.roomCode,
            phase: msg.phase,
            connectedSeats: msg.connectedSeats,
            leftSkinId: msg.leftSkinId,
            rightSkinId: msg.rightSkinId,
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
            matchState: msg.state,
            matchResult: msg.result,
          });
          break;
        }

        case 'error':
          updateState({
            connectionStatus: 'error',
            errorCode: msg.code,
            errorMessage: msg.message,
          });
          break;
      }
    };

    ws.onerror = () => {
      if (socket !== ws) return;
      if (state.connectionStatus !== 'error') {
        updateState({
          connectionStatus: 'error',
          errorCode: 'CONNECTION_FAILED',
          errorMessage: 'Unable to reach game server.',
        });
      }
    };

    ws.onclose = () => {
      if (socket !== ws) return;
      socket = null;
      if (state.connectionStatus !== 'error') {
        updateState({ connectionStatus: 'closed' });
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

    async createRoom(): Promise<string | null> {
      const generation = ++connectionGeneration;
      teardownSocket();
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
        teardownSocket();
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

    sendInput(input: PlayerInput): void {
      if (!socket || socket.readyState !== WS_OPEN || state.phase !== 'playing') {
        return;
      }
      if (isSameInput(lastSentInput, input)) {
        return;
      }
      lastSentInput = { moveX: input.moveX, moveY: input.moveY, punch: input.punch };
      seq += 1;
      socket.send(serializeMessage({ type: 'input', seq, input: lastSentInput }));
    },

    disconnect(): void {
      connectionGeneration += 1;
      teardownSocket();
      seq = 0;
      lastSentInput = null;
      lastDispatchedTick = -1;
      matchEndDispatched = false;
      updateState(INITIAL_ONLINE_SESSION_STATE);
    },
  };
}
