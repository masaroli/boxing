import { describe, expect, it, vi } from 'vitest';
import { createMatch, type MatchEvent } from '../engine/matchEngine';
import {
  createWebSocketOnlineClient,
  type ClientWebSocketLike,
} from './onlineClient';
import {
  parseClientMessage,
  parseQueueClientMessage,
  serializeMessage,
  type MatchResult,
  type QueueServerMessage,
  type ServerMessage,
} from './protocol';

class MockWebSocket implements ClientWebSocketLike {
  readonly url: string;
  readonly sent: string[] = [];
  readyState = 0; // CONNECTING
  onopen: (() => void) | null = null;
  onmessage: ((event: { readonly data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: ((event: { readonly code: number; readonly reason: string }) => void) | null = null;

  constructor(url: string) {
    this.url = url;
  }

  send(data: string): void {
    this.sent.push(data);
  }

  close(code = 1000, reason = ''): void {
    this.readyState = 3; // CLOSED
    this.onclose?.({ code, reason });
  }

  emitOpen(): void {
    this.readyState = 1; // OPEN
    this.onopen?.();
  }

  emitServer(msg: ServerMessage | QueueServerMessage): void {
    this.onmessage?.({ data: serializeMessage(msg) });
  }
}

describe('createWebSocketOnlineClient', () => {
  it('creates a room via POST /api/rooms, connects over WS, tracks room state, and forwards events once per tick', async () => {
    const sockets: MockWebSocket[] = [];
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ roomCode: 'ABCD' }),
    }));

    const client = createWebSocketOnlineClient({
      baseOrigin: 'http://localhost:5173',
      fetchFn: fetchMock,
      createSocket: (url) => {
        const ws = new MockWebSocket(url);
        sockets.push(ws);
        return ws;
      },
    });

    const receivedEvents: MatchEvent[] = [];
    client.onEvents((events) => receivedEvents.push(...events));

    const code = await client.createRoom();
    expect(code).toBe('ABCD');
    expect(fetchMock).toHaveBeenCalledWith('/api/rooms', { method: 'POST' });
    expect(sockets).toHaveLength(1);
    expect(sockets[0].url).toBe('ws://localhost:5173/ws/rooms/ABCD');

    const ws = sockets[0];
    ws.emitOpen();
    ws.emitServer({
      type: 'welcome',
      roomCode: 'ABCD',
      seat: 'left',
      phase: 'waiting',
      sessionToken: 'tok-1',
      leftSkinId: '01',
      rightSkinId: '02',
    });
    expect(client.getState()).toMatchObject({
      connectionStatus: 'connected',
      roomCode: 'ABCD',
      seat: 'left',
      phase: 'waiting',
    });

    const matchState = createMatch({ seed: 1 });
    ws.emitServer({
      type: 'snapshot',
      tick: 90,
      state: matchState,
      events: [{ type: 'bell', tick: 90 }],
      lastProcessedSeq: { left: 0, right: 0 },
    });
    // Duplicate tick snapshot must NOT re-emit events
    ws.emitServer({
      type: 'snapshot',
      tick: 90,
      state: matchState,
      events: [{ type: 'bell', tick: 90 }],
      lastProcessedSeq: { left: 0, right: 0 },
    });

    expect(receivedEvents).toEqual([{ type: 'bell', tick: 90 }]);

    // Send sequenced inputs (only sends when changed within keepalive window)
    const sentBeforeInputs = ws.sent.length;
    client.sendInput({ moveX: 1, moveY: 0, punch: false });
    client.sendInput({ moveX: 1, moveY: 0, punch: false }); // duplicate suppressed
    client.sendInput({ moveX: 1, moveY: 0, punch: true });
    client.sendInput({ moveX: 1, moveY: 0, punch: true }); // duplicate held punch suppressed

    const inputMessages = ws.sent.slice(sentBeforeInputs).map((raw) => parseClientMessage(raw));
    expect(inputMessages).toEqual([
      { type: 'input', seq: 1, input: { moveX: 1, moveY: 0, punch: false } },
      { type: 'input', seq: 2, input: { moveX: 1, moveY: 0, punch: true } },
    ]);

    // Receive match_end and verify result + terminal events
    const koOutcome = { winner: 'left', reason: 'ko' } as const;
    const result: MatchResult = {
      roomCode: 'ABCD',
      leftSkinId: '01',
      rightSkinId: '02',
      leftNickname: 'P1',
      rightNickname: 'P2',
      leftScore: 50,
      rightScore: 10,
      outcome: koOutcome,
      durationTicks: 1200,
    };
    ws.emitServer({
      type: 'match_end',
      result,
      state: { ...matchState, status: 'finished', outcome: koOutcome },
      events: [{ type: 'match-ended', outcome: koOutcome, tick: 1200 }],
      lastProcessedSeq: { left: 2, right: 0 },
    });

    expect(client.getState().phase).toBe('ended');
    expect(client.getState().matchResult).toEqual(result);
    expect(receivedEvents).toEqual([
      { type: 'bell', tick: 90 },
      { type: 'match-ended', outcome: koOutcome, tick: 1200 },
    ]);

    client.disconnect();
  });

  it('surfaces ROOM_NOT_FOUND and ROOM_FULL errors cleanly when joining a room', async () => {
    const sockets: MockWebSocket[] = [];
    const client = createWebSocketOnlineClient({
      baseOrigin: 'https://boxing.example.com',
      createSocket: (url) => {
        const ws = new MockWebSocket(url);
        sockets.push(ws);
        return ws;
      },
    });

    await client.joinRoom('wxyz');
    expect(sockets[0].url).toBe('wss://boxing.example.com/ws/rooms/WXYZ');

    sockets[0].emitOpen();
    sockets[0].emitServer({
      type: 'error',
      code: 'ROOM_NOT_FOUND',
      message: 'Room not found.',
    });
    sockets[0].close(4004, 'ROOM_NOT_FOUND');

    expect(client.getState()).toMatchObject({
      connectionStatus: 'error',
      errorCode: 'ROOM_NOT_FOUND',
      errorMessage: 'Room not found.',
    });

    await client.joinRoom('ABCD');
    sockets[1].emitOpen();
    sockets[1].emitServer({
      type: 'error',
      code: 'ROOM_FULL',
      message: 'Room is already full.',
    });
    sockets[1].close(4009, 'ROOM_FULL');

    expect(client.getState()).toMatchObject({
      connectionStatus: 'error',
      errorCode: 'ROOM_FULL',
      errorMessage: 'Room is already full.',
    });
  });

  it('cancels an in-flight createRoom request if disconnect() is called before the response resolves', async () => {
    let resolveFetch!: (res: { ok: boolean; status: number; json: () => Promise<unknown> }) => void;
    const createSocket = vi.fn();
    const client = createWebSocketOnlineClient({
      baseOrigin: 'http://localhost:5173',
      fetchFn: () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        }),
      createSocket,
    });

    const pending = client.createRoom();
    client.disconnect();

    resolveFetch({ ok: true, status: 201, json: async () => ({ roomCode: 'ABCD' }) });
    const code = await pending;

    expect(code).toBeNull();
    expect(createSocket).not.toHaveBeenCalled();
    expect(client.getState().connectionStatus).toBe('idle');
  });

  it('rejects invalid room codes locally without opening a socket', async () => {
    const createSocket = vi.fn();
    const client = createWebSocketOnlineClient({
      baseOrigin: 'http://localhost:5173',
      createSocket,
    });

    await client.joinRoom('0000');

    expect(createSocket).not.toHaveBeenCalled();
    expect(client.getState()).toMatchObject({
      connectionStatus: 'error',
      errorCode: 'ROOM_NOT_FOUND',
    });
  });

  it('connects to /ws/quickmatch, cancels cleanly, and transitions into matched room with assigned seat', () => {
    const sockets: MockWebSocket[] = [];
    const client = createWebSocketOnlineClient({
      baseOrigin: 'http://localhost:5173',
      createSocket: (url) => {
        const ws = new MockWebSocket(url);
        sockets.push(ws);
        return ws;
      },
    });

    // Start then cancel quickmatch
    client.startQuickmatch();
    expect(sockets).toHaveLength(1);
    expect(sockets[0].url).toBe('ws://localhost:5173/ws/quickmatch');
    expect(client.getState().quickmatchStatus).toBe('searching');

    sockets[0].emitOpen();
    sockets[0].emitServer({ type: 'queued', position: 1 });
    client.cancelQuickmatch();

    expect(parseQueueClientMessage(sockets[0].sent[0])).toEqual({ type: 'queue_cancel' });
    expect(sockets[0].readyState).toBe(3);
    expect(client.getState().quickmatchStatus).toBe('idle');

    // Start quickmatch again and get matched into room K9M2 as right seat
    client.startQuickmatch();
    expect(sockets).toHaveLength(2);
    sockets[1].emitOpen();
    sockets[1].emitServer({ type: 'matched', roomCode: 'K9M2', seat: 'right' });

    expect(sockets[1].readyState).toBe(3);
    expect(sockets).toHaveLength(3);
    expect(sockets[2].url).toBe('ws://localhost:5173/ws/rooms/K9M2?seat=right');
    expect(client.getState()).toMatchObject({
      quickmatchStatus: 'matched',
      roomCode: 'K9M2',
      connectionStatus: 'connecting',
    });

    // Stays in matched handoff while waiting for rival, then clears once playing
    sockets[2].emitOpen();
    sockets[2].emitServer({
      type: 'welcome',
      roomCode: 'K9M2',
      seat: 'right',
      phase: 'waiting',
      sessionToken: 'tok-q',
      leftSkinId: '01',
      rightSkinId: '02',
    });
    expect(client.getState().quickmatchStatus).toBe('matched');

    sockets[2].emitServer({
      type: 'room_state',
      roomCode: 'K9M2',
      phase: 'selecting',
      connectedSeats: ['left', 'right'],
      leftSkinId: '01',
      rightSkinId: '05',
      seats: {
        left: { connected: true, nickname: 'MAC', cursorSkinId: '01', lockedSkinId: null },
        right: { connected: true, nickname: 'TYSON', cursorSkinId: '05', lockedSkinId: null },
      },
      selectSecondsRemaining: 20,
      reconnectingSeat: null,
      reconnectSecondsRemaining: null,
      postMatchVotes: { left: null, right: null },
      opponentLeft: false,
    });
    expect(client.getState().quickmatchStatus).toBe('idle');
    expect(client.getState().phase).toBe('selecting');
    expect(client.getState().selectSecondsRemaining).toBe(20);
    expect(client.getState().seats.left.nickname).toBe('MAC');
    client.disconnect();
  });

  it('sends nickname on room open and transmits select_cursor and select_lock during selecting phase', async () => {
    const sockets: MockWebSocket[] = [];
    const client = createWebSocketOnlineClient({
      baseOrigin: 'http://localhost:5173',
      createSocket: (url) => {
        const ws = new MockWebSocket(url);
        sockets.push(ws);
        return ws;
      },
    });

    client.setNickname('MARTIN');
    await client.joinRoom('ABCD');
    sockets[0].emitOpen();
    sockets[0].emitServer({
      type: 'welcome',
      roomCode: 'ABCD',
      seat: 'left',
      phase: 'waiting',
      sessionToken: 'tok-m',
      leftSkinId: '01',
      rightSkinId: '05',
    });

    expect(parseClientMessage(sockets[0].sent[0])).toEqual({
      type: 'set_nickname',
      nickname: 'MARTIN',
    });

    sockets[0].emitServer({
      type: 'room_state',
      roomCode: 'ABCD',
      phase: 'selecting',
      connectedSeats: ['left', 'right'],
      leftSkinId: '01',
      rightSkinId: '05',
      seats: {
        left: { connected: true, nickname: 'MARTIN', cursorSkinId: '01', lockedSkinId: null },
        right: { connected: true, nickname: '', cursorSkinId: '05', lockedSkinId: null },
      },
      selectSecondsRemaining: 20,
      reconnectingSeat: null,
      reconnectSecondsRemaining: null,
      postMatchVotes: { left: null, right: null },
      opponentLeft: false,
    });

    client.selectCursor('03');
    client.lockFighter('03');

    const sentParsed = sockets[0].sent.map((raw) => parseClientMessage(raw));
    expect(sentParsed).toContainEqual({ type: 'set_nickname', nickname: 'MARTIN' });
    expect(sentParsed).toContainEqual({ type: 'select_cursor', skinId: '03' });
    expect(sentParsed).toContainEqual({ type: 'select_lock', skinId: '03' });
    client.disconnect();
  });

  it('measures smoothed RTT ping via periodic ping/pong frames and stops pinging on disconnect', async () => {
    vi.useFakeTimers();
    try {
      let nowMs = 1000;
      const sockets: MockWebSocket[] = [];
      const client = createWebSocketOnlineClient({
        baseOrigin: 'http://localhost:5173',
        nowFn: () => nowMs,
        pingIntervalMs: 2000,
        createSocket: (url) => {
          const ws = new MockWebSocket(url);
          sockets.push(ws);
          return ws;
        },
      });

      await client.joinRoom('ABCD');
      sockets[0].emitOpen();
      sockets[0].emitServer({
        type: 'welcome',
        roomCode: 'ABCD',
        seat: 'left',
        phase: 'waiting',
        sessionToken: 'tok-ping',
        leftSkinId: '01',
        rightSkinId: '05',
      });

      // Immediate ping sent at t=1000
      expect(parseClientMessage(sockets[0].sent[0])).toEqual({ type: 'ping', sentAt: 1000 });

      // Pong returns 42ms later -> pingMs = 42
      nowMs = 1042;
      sockets[0].emitServer({ type: 'pong', sentAt: 1000 });
      expect(client.getState().pingMs).toBe(42);

      // Next periodic ping after 2000ms -> pong returns 62ms later -> EMA(42*0.6 + 62*0.4) = 50
      nowMs = 3042;
      vi.advanceTimersByTime(2000);
      expect(parseClientMessage(sockets[0].sent[1])).toEqual({ type: 'ping', sentAt: 3042 });
      nowMs = 3104;
      sockets[0].emitServer({ type: 'pong', sentAt: 3042 });
      expect(client.getState().pingMs).toBe(50);

      // Disconnect stops periodic pings and clears pingMs
      client.disconnect();
      const countAtDisconnect = sockets[0].sent.length;
      vi.advanceTimersByTime(6000);
      expect(sockets[0].sent).toHaveLength(countAtDisconnect);
      expect(client.getState().pingMs).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('auto-reconnects mid-bout using the seat session token and sends forfeit/post-match actions', async () => {
    vi.useFakeTimers();
    try {
      const sockets: MockWebSocket[] = [];
      const client = createWebSocketOnlineClient({
        baseOrigin: 'http://localhost:5173',
        pingIntervalMs: 0,
        reconnectDelayMs: 200,
        createSocket: (url) => {
          const ws = new MockWebSocket(url);
          sockets.push(ws);
          return ws;
        },
      });

      await client.joinRoom('ABCD');
      sockets[0].emitOpen();
      sockets[0].emitServer({
        type: 'welcome',
        roomCode: 'ABCD',
        seat: 'right',
        phase: 'playing',
        sessionToken: 'seat-secret-42',
        leftSkinId: '01',
        rightSkinId: '05',
      });

      // Unexpected drop mid-bout triggers auto-reconnect with ?token=seat-secret-42
      sockets[0].close(1006, 'network_drop');
      expect(client.getState().isLocalReconnecting).toBe(true);

      vi.advanceTimersByTime(200);
      expect(sockets).toHaveLength(2);
      expect(sockets[1].url).toBe('ws://localhost:5173/ws/rooms/ABCD?token=seat-secret-42');

      sockets[1].emitOpen();
      sockets[1].emitServer({
        type: 'welcome',
        roomCode: 'ABCD',
        seat: 'right',
        phase: 'playing',
        sessionToken: 'seat-secret-42',
        leftSkinId: '01',
        rightSkinId: '05',
      });
      expect(client.getState().isLocalReconnecting).toBe(false);

      // Forfeit sends { type: 'forfeit' }
      client.forfeit();
      expect(sockets[1].sent.map((raw) => parseClientMessage(raw))).toContainEqual({
        type: 'forfeit',
      });

      // After match_end, post_match_action transmits rematch and leave cleanly
      const matchState = createMatch({ seed: 1 });
      sockets[1].emitServer({
        type: 'match_end',
        result: {
          roomCode: 'ABCD',
          leftSkinId: '01',
          rightSkinId: '05',
          leftNickname: 'P1',
          rightNickname: 'P2',
          leftScore: 10,
          rightScore: 4,
          outcome: { reason: 'forfeit', winner: 'left' },
          durationTicks: 100,
        },
        state: { ...matchState, status: 'finished' },
        events: [],
        lastProcessedSeq: { left: 0, right: 0 },
      });

      client.sendPostMatchAction('rematch');
      expect(sockets[1].sent.map((raw) => parseClientMessage(raw))).toContainEqual({
        type: 'post_match_action',
        action: 'rematch',
      });

      client.sendPostMatchAction('leave');
      expect(client.getState().connectionStatus).toBe('idle');
    } finally {
      vi.useRealTimers();
    }
  });
});
