import { describe, expect, it, vi } from 'vitest';
import {
  READY_LOCK_TICKS,
  ROUND_DURATION_TICKS,
} from '../src/engine/matchEngine';
import {
  parseServerMessage,
  RECONNECT_GRACE_SECONDS,
  SELECT_COUNTDOWN_SECONDS,
  serializeMessage,
  type MatchResult,
  type ServerMessage,
} from '../src/online/protocol';
import { BoxingRoomCore, type RoomSocket } from './boxingRoomCore';

class FakeSocket implements RoomSocket {
  readonly sent: ServerMessage[] = [];
  closed = false;
  closeCode: number | undefined;
  closeReason: string | undefined;

  send(payload: string): void {
    const parsed = parseServerMessage(payload);
    if (!parsed) {
      throw new Error(`Invalid server payload sent to fake socket: ${payload}`);
    }
    this.sent.push(parsed);
  }

  close(code?: number, reason?: string): void {
    this.closed = true;
    this.closeCode = code;
    this.closeReason = reason;
  }
}

function createRoomWithClock(onMatchResult?: (result: MatchResult) => void) {
  let loopRunning = false;
  let loopCallback: (() => void) | null = null;
  let startCount = 0;
  let stopCount = 0;

  let selectTimerRunning = false;
  let selectTimerCallback: (() => void) | null = null;

  let reconnectTimerRunning = false;
  let reconnectTimerCallback: (() => void) | null = null;
  let tokenSeq = 0;

  const room = new BoxingRoomCore({
    startLoop(onTick) {
      loopRunning = true;
      loopCallback = onTick;
      startCount += 1;
    },
    stopLoop() {
      loopRunning = false;
      loopCallback = null;
      stopCount += 1;
    },
    startSelectTimer(onSecond) {
      selectTimerRunning = true;
      selectTimerCallback = onSecond;
    },
    stopSelectTimer() {
      selectTimerRunning = false;
      selectTimerCallback = null;
    },
    startReconnectTimer(onSecond) {
      reconnectTimerRunning = true;
      reconnectTimerCallback = onSecond;
    },
    stopReconnectTimer() {
      reconnectTimerRunning = false;
      reconnectTimerCallback = null;
    },
    generateToken() {
      tokenSeq += 1;
      return `tok-${tokenSeq}`;
    },
    onMatchResult,
    seed: 7,
  });

  return {
    room,
    isLoopRunning: () => loopRunning,
    isSelectTimerRunning: () => selectTimerRunning,
    isReconnectTimerRunning: () => reconnectTimerRunning,
    getStartCount: () => startCount,
    getStopCount: () => stopCount,
    advanceTicks(count: number) {
      for (let i = 0; i < count; i++) {
        if (!loopCallback) break;
        loopCallback();
      }
    },
    advanceSelectSeconds(seconds: number) {
      for (let i = 0; i < seconds; i++) {
        if (!selectTimerCallback) break;
        selectTimerCallback();
      }
    },
    advanceReconnectSeconds(seconds: number) {
      for (let i = 0; i < seconds; i++) {
        if (!reconnectTimerCallback) break;
        reconnectTimerCallback();
      }
    },
  };
}

function lockBothFighters(room: BoxingRoomCore, p1: FakeSocket, p2: FakeSocket, leftSkinId = '01', rightSkinId = '05') {
  room.handleMessage(p1, serializeMessage({ type: 'select_lock', skinId: leftSkinId }));
  room.handleMessage(p2, serializeMessage({ type: 'select_lock', skinId: rightSkinId }));
}

function latestRoomState(socket: FakeSocket) {
  const found = [...socket.sent].reverse().find((m) => m.type === 'room_state');
  if (!found || found.type !== 'room_state') {
    throw new Error('No room_state sent to socket');
  }
  return found;
}

describe('BoxingRoomCore', () => {
  it('rejects connections to an uncreated room with ROOM_NOT_FOUND', () => {
    const { room, isLoopRunning } = createRoomWithClock();
    const guest = new FakeSocket();

    const seat = room.connect(guest);

    expect(seat).toBeNull();
    expect(guest.closed).toBe(true);
    expect(guest.sent).toEqual([
      expect.objectContaining({ type: 'error', code: 'ROOM_NOT_FOUND' }),
    ]);
    expect(isLoopRunning()).toBe(false);
  });

  it('assigns left/right seats, enters selecting phase, and rejects a third client with ROOM_FULL', () => {
    const { room, isLoopRunning, isSelectTimerRunning } = createRoomWithClock();
    expect(room.init('ABCD')).toBe(true);
    expect(room.init('ABCD')).toBe(false);

    const p1 = new FakeSocket();
    const p2 = new FakeSocket();
    const p3 = new FakeSocket();

    expect(room.connect(p1)).toBe('left');
    expect(p1.sent[0]).toMatchObject({ type: 'welcome', roomCode: 'ABCD', seat: 'left', phase: 'waiting' });
    expect(isLoopRunning()).toBe(false);

    expect(room.connect(p2)).toBe('right');
    expect(p2.sent[0]).toMatchObject({ type: 'welcome', roomCode: 'ABCD', seat: 'right' });
    expect(isSelectTimerRunning()).toBe(true);
    expect(isLoopRunning()).toBe(false);

    const selectState = latestRoomState(p1);
    expect(selectState.phase).toBe('selecting');
    expect(selectState.selectSecondsRemaining).toBe(SELECT_COUNTDOWN_SECONDS);
    expect(selectState.seats.left.cursorSkinId).not.toBe(selectState.seats.right.cursorSkinId);

    // Third player gets ROOM_FULL; active players remain open and undisturbed
    expect(room.connect(p3)).toBeNull();
    expect(p3.closed).toBe(true);
    expect(p3.sent).toEqual([
      expect.objectContaining({ type: 'error', code: 'ROOM_FULL' }),
    ]);
    expect(p1.closed).toBe(false);
    expect(p2.closed).toBe(false);
    expect(isSelectTimerRunning()).toBe(true);
  });

  it('syncs nicknames and cursors live, enforces first-to-lock, nudges rival hovering same skin, and starts bout when both lock', () => {
    const { room, isLoopRunning, isSelectTimerRunning } = createRoomWithClock();
    room.init('SEL1');
    const p1 = new FakeSocket();
    const p2 = new FakeSocket();
    room.connect(p1);
    room.connect(p2);

    // Both players set nicknames and move cursors to skin '03'
    room.handleMessage(p1, serializeMessage({ type: 'set_nickname', nickname: '  martin!! ' }));
    room.handleMessage(p2, serializeMessage({ type: 'set_nickname', nickname: 'rival_2' }));
    room.handleMessage(p1, serializeMessage({ type: 'select_cursor', skinId: '03' }));
    room.handleMessage(p2, serializeMessage({ type: 'select_cursor', skinId: '03' }));

    expect(latestRoomState(p2).seats.left).toMatchObject({
      nickname: 'MARTIN',
      cursorSkinId: '03',
      lockedSkinId: null,
    });
    expect(latestRoomState(p1).seats.right).toMatchObject({
      nickname: 'RIVAL_2',
      cursorSkinId: '03',
      lockedSkinId: null,
    });

    // P1 locks '03' first -> claims '03' and automatically nudges P2 off '03' to a contrasting fighter!
    room.handleMessage(p1, serializeMessage({ type: 'select_lock', skinId: '03' }));
    const afterP1Lock = latestRoomState(p2);
    expect(afterP1Lock.seats.left.lockedSkinId).toBe('03');
    expect(afterP1Lock.seats.right.lockedSkinId).toBeNull();
    expect(afterP1Lock.seats.right.cursorSkinId).not.toBe('03');

    // P2 attempting to hover or lock claimed '03' is ignored by server authority
    room.handleMessage(p2, serializeMessage({ type: 'select_lock', skinId: '03' }));
    expect(latestRoomState(p2).seats.right.lockedSkinId).toBeNull();

    // P2 locks '04' -> both locked -> select timer stops and 60 Hz bout starts with '03' vs '04'
    room.handleMessage(p2, serializeMessage({ type: 'select_lock', skinId: '04' }));
    expect(isSelectTimerRunning()).toBe(false);
    expect(isLoopRunning()).toBe(true);
    expect(latestRoomState(p1)).toMatchObject({
      phase: 'playing',
      leftSkinId: '03',
      rightSkinId: '04',
    });
  });

  it('auto-locks unlocked players onto their highlighted fighters when the 20s select countdown hits 0', () => {
    const { room, isLoopRunning, isSelectTimerRunning, advanceSelectSeconds } = createRoomWithClock();
    room.init('AUTO');
    const p1 = new FakeSocket();
    const p2 = new FakeSocket();
    room.connect(p1);
    room.connect(p2);

    // Both highlight the exact same skin '02' without locking
    room.handleMessage(p1, serializeMessage({ type: 'select_cursor', skinId: '02' }));
    room.handleMessage(p2, serializeMessage({ type: 'select_cursor', skinId: '02' }));

    advanceSelectSeconds(19);
    expect(latestRoomState(p1).phase).toBe('selecting');
    expect(latestRoomState(p1).selectSecondsRemaining).toBe(1);
    expect(isLoopRunning()).toBe(false);

    // 20th second auto-locks both with strictly distinct skins and starts the match
    advanceSelectSeconds(1);
    expect(isSelectTimerRunning()).toBe(false);
    expect(isLoopRunning()).toBe(true);

    const playingState = latestRoomState(p1);
    expect(playingState.phase).toBe('playing');
    expect(playingState.leftSkinId).toBe('02');
    expect(playingState.rightSkinId).not.toBe('02');
  });

  it('stops select timer and notifies remaining player with opponentLeft when rival disconnects during Character Select', () => {
    const { room, isSelectTimerRunning, isLoopRunning } = createRoomWithClock();
    room.init('LEFT');
    const p1 = new FakeSocket();
    const p2 = new FakeSocket();
    room.connect(p1);
    room.connect(p2);
    expect(isSelectTimerRunning()).toBe(true);

    room.disconnect(p2);
    expect(isSelectTimerRunning()).toBe(false);
    expect(isLoopRunning()).toBe(false);
    expect(latestRoomState(p1)).toMatchObject({
      opponentLeft: true,
      connectedSeats: ['left'],
    });
  });

  it('preserves player nicknames in room_state and MatchResult when a rival disconnects mid-bout and times out', () => {
    const onMatchResult = vi.fn();
    const { room, advanceReconnectSeconds } = createRoomWithClock(onMatchResult);
    room.init('KEEP');
    const p1 = new FakeSocket();
    const p2 = new FakeSocket();
    room.connect(p1);
    room.connect(p2);
    room.handleMessage(p1, serializeMessage({ type: 'set_nickname', nickname: 'MARTIN' }));
    room.handleMessage(p2, serializeMessage({ type: 'set_nickname', nickname: 'TYSON' }));
    lockBothFighters(room, p1, p2, '01', '05');

    // Rival disconnects mid-match -> HUD seat snapshot and disconnect-win MatchResult retain TYSON
    room.disconnect(p2);
    expect(latestRoomState(p1).seats.right.nickname).toBe('TYSON');

    advanceReconnectSeconds(RECONNECT_GRACE_SECONDS);
    expect(onMatchResult).toHaveBeenCalledTimes(1);
    expect(onMatchResult.mock.calls[0][0]).toMatchObject({
      leftNickname: 'MARTIN',
      rightNickname: 'TYSON',
      outcome: { reason: 'disconnect', winner: 'left' },
    });
  });

  it('steps at 60 Hz, runs 90-tick READY lock with bell event, and broadcasts 30 Hz snapshots', () => {
    const { room, advanceTicks } = createRoomWithClock();
    room.init('WXYZ');
    const p1 = new FakeSocket();
    const p2 = new FakeSocket();
    room.connect(p1);
    room.connect(p2);
    lockBothFighters(room, p1, p2);

    // Initial snapshot at tick 0 is sent on match start
    const initialSnapshots = p1.sent.filter((m) => m.type === 'snapshot');
    expect(initialSnapshots).toHaveLength(1);
    expect(initialSnapshots[0]).toMatchObject({
      type: 'snapshot',
      tick: 0,
      state: { readyTicksRemaining: READY_LOCK_TICKS, status: 'playing' },
    });

    // Advance 90 ticks (1.5s ready lock): should yield 45 additional snapshots (30 Hz)
    advanceTicks(READY_LOCK_TICKS);
    const snapshots = p1.sent.filter((m) => m.type === 'snapshot');
    expect(snapshots).toHaveLength(1 + READY_LOCK_TICKS / 2);

    // Exactly one bell event should be emitted when ready lock completes
    const bellEvents = snapshots.flatMap((m) =>
      m.type === 'snapshot' ? m.events.filter((e) => e.type === 'bell') : [],
    );
    expect(bellEvents).toHaveLength(1);
  });

  it('applies sequenced client inputs, reaches a bout outcome, emits MatchResult with nicknames, and stops the loop', () => {
    const onMatchResult = vi.fn();
    const { room, advanceTicks, isLoopRunning } = createRoomWithClock(onMatchResult);
    room.init('K9M2');
    const p1 = new FakeSocket();
    const p2 = new FakeSocket();
    room.connect(p1);
    room.connect(p2);
    room.handleMessage(p1, serializeMessage({ type: 'set_nickname', nickname: 'MAC' }));
    lockBothFighters(room, p1, p2, '02', '06');

    // Wait out ready lock
    advanceTicks(READY_LOCK_TICKS);

    // P1 moves right and throws punches toward idle P2
    room.handleMessage(
      p1,
      serializeMessage({ type: 'input', seq: 1, input: { moveX: 1, moveY: 0, punch: false } }),
    );
    advanceTicks(20);
    room.handleMessage(
      p1,
      serializeMessage({ type: 'input', seq: 2, input: { moveX: 0, moveY: 0, punch: true } }),
    );
    advanceTicks(2);
    room.handleMessage(
      p1,
      serializeMessage({ type: 'input', seq: 3, input: { moveX: 0, moveY: 0, punch: false } }),
    );
    advanceTicks(4);

    // Verify lastProcessedSeq is echoed back to clients
    const latestSnap = [...p1.sent].reverse().find((m) => m.type === 'snapshot');
    expect(latestSnap).toBeDefined();
    if (latestSnap?.type === 'snapshot') {
      expect(latestSnap.lastProcessedSeq.left).toBe(3);
      expect(latestSnap.state.left.x).toBeGreaterThan(60);
    }

    // Run until round timeout (or earlier KO)
    advanceTicks(ROUND_DURATION_TICKS);

    expect(isLoopRunning()).toBe(false);
    expect(onMatchResult).toHaveBeenCalledTimes(1);
    const result: MatchResult = onMatchResult.mock.calls[0][0];
    expect(result).toMatchObject({
      roomCode: 'K9M2',
      leftSkinId: '02',
      rightSkinId: '06',
      leftNickname: 'MAC',
      rightNickname: 'P2',
    });
    expect(result.durationTicks).toBeGreaterThan(0);

    const p1End = p1.sent.find((m) => m.type === 'match_end');
    const p2End = p2.sent.find((m) => m.type === 'match_end');
    expect(p1End).toBeDefined();
    expect(p2End).toBeDefined();
    if (p1End?.type === 'match_end') {
      expect(p1End.result).toEqual(result);
    }
  });

  it('stops the simulation loop cleanly and resets the room when all clients disconnect', () => {
    const { room, isLoopRunning, getStopCount } = createRoomWithClock();
    room.init('D4F6');
    const p1 = new FakeSocket();
    const p2 = new FakeSocket();
    room.connect(p1);
    room.connect(p2);
    lockBothFighters(room, p1, p2);
    expect(isLoopRunning()).toBe(true);

    room.disconnect(p1);
    room.disconnect(p2);
    expect(isLoopRunning()).toBe(false);
    expect(getStopCount()).toBeGreaterThanOrEqual(1);

    // Abandoned/empty room returns ROOM_NOT_FOUND and allows code reuse
    const lateJoiner = new FakeSocket();
    expect(room.connect(lateJoiner)).toBeNull();
    expect(lateJoiner.sent).toEqual([
      expect.objectContaining({ type: 'error', code: 'ROOM_NOT_FOUND' }),
    ]);
    expect(room.init('D4F6')).toBe(true);
  });

  it('preserves Quickmatch preferredSeat even when right arrives before left', () => {
    const { room, isSelectTimerRunning } = createRoomWithClock();
    room.init('P2R8');
    const p2 = new FakeSocket();
    const p1 = new FakeSocket();

    expect(room.connect(p2, { preferredSeat: 'right' })).toBe('right');
    expect(p2.sent[0]).toMatchObject({ type: 'welcome', seat: 'right', phase: 'waiting' });
    expect(isSelectTimerRunning()).toBe(false);

    expect(room.connect(p1, { preferredSeat: 'left' })).toBe('left');
    expect(p1.sent[0]).toMatchObject({ type: 'welcome', seat: 'left' });
    expect(isSelectTimerRunning()).toBe(true);
  });

  it('echoes ping frames back as pong only to the requesting seat', () => {
    const { room } = createRoomWithClock();
    room.init('PING');
    const p1 = new FakeSocket();
    const p2 = new FakeSocket();
    room.connect(p1);
    room.connect(p2);

    const p2CountBefore = p2.sent.length;
    room.handleMessage(p1, serializeMessage({ type: 'ping', sentAt: 98765 }));

    expect(p1.sent[p1.sent.length - 1]).toEqual({ type: 'pong', sentAt: 98765 });
    expect(p2.sent).toHaveLength(p2CountBefore);
  });

  it('ends the bout immediately in favor of the opponent on forfeit', () => {
    const onMatchResult = vi.fn();
    const { room, isLoopRunning } = createRoomWithClock(onMatchResult);
    room.init('FORF');
    const p1 = new FakeSocket();
    const p2 = new FakeSocket();
    room.connect(p1);
    room.connect(p2);
    lockBothFighters(room, p1, p2, '01', '05');
    expect(isLoopRunning()).toBe(true);

    room.handleMessage(p1, serializeMessage({ type: 'forfeit' }));

    expect(isLoopRunning()).toBe(false);
    expect(onMatchResult).toHaveBeenCalledTimes(1);
    expect(onMatchResult.mock.calls[0][0]).toMatchObject({
      roomCode: 'FORF',
      outcome: { reason: 'forfeit', winner: 'right' },
    });
    expect(p2.sent.find((m) => m.type === 'match_end')).toMatchObject({
      type: 'match_end',
      result: { outcome: { reason: 'forfeit', winner: 'right' } },
    });
  });

  it('pauses mid-bout for 5s reconnect grace, rejects invalid tokens, and resumes seamlessly on valid token reconnect', () => {
    const onMatchResult = vi.fn();
    const {
      room,
      isLoopRunning,
      isReconnectTimerRunning,
      advanceTicks,
      advanceReconnectSeconds,
    } = createRoomWithClock(onMatchResult);
    room.init('GRCE');
    const p1 = new FakeSocket();
    const p2 = new FakeSocket();
    room.connect(p1);
    room.connect(p2);
    const p2Welcome = p2.sent[0];
    expect(p2Welcome.type).toBe('welcome');
    const p2Token = p2Welcome.type === 'welcome' ? p2Welcome.sessionToken : '';
    expect(p2Token).toBe('tok-2');

    lockBothFighters(room, p1, p2, '01', '05');
    advanceTicks(READY_LOCK_TICKS + 10);
    expect(isLoopRunning()).toBe(true);

    // P2 drops mid-bout -> sim pauses, reconnect grace starts at 5s
    room.disconnect(p2);
    expect(isLoopRunning()).toBe(false);
    expect(isReconnectTimerRunning()).toBe(true);
    expect(latestRoomState(p1)).toMatchObject({
      phase: 'playing',
      reconnectingSeat: 'right',
      reconnectSecondsRemaining: 5,
      opponentLeft: false,
    });

    // After 3s, an intruder with a wrong token is rejected with ROOM_FULL
    advanceReconnectSeconds(3);
    expect(latestRoomState(p1).reconnectSecondsRemaining).toBe(2);
    const intruder = new FakeSocket();
    expect(room.connect(intruder, { sessionToken: 'wrong-token' })).toBeNull();
    expect(intruder.sent).toEqual([expect.objectContaining({ type: 'error', code: 'ROOM_FULL' })]);

    // P2 reconnects with valid token within grace window -> resumes seamlessly!
    const p2Reconnected = new FakeSocket();
    expect(room.connect(p2Reconnected, { sessionToken: p2Token })).toBe('right');
    expect(isReconnectTimerRunning()).toBe(false);
    expect(isLoopRunning()).toBe(true);
    expect(latestRoomState(p1)).toMatchObject({
      phase: 'playing',
      reconnectingSeat: null,
      reconnectSecondsRemaining: null,
      connectedSeats: ['left', 'right'],
    });
    expect(p2Reconnected.sent.some((m) => m.type === 'snapshot')).toBe(true);
    expect(onMatchResult).not.toHaveBeenCalled();
  });

  it('supports mutual post-match handshake: REMATCH+REMATCH, CHANGE FIGHTER, and LEAVE (OPPONENT LEFT)', () => {
    const { room, isLoopRunning, isSelectTimerRunning, advanceTicks } = createRoomWithClock();
    room.init('POST');
    const p1 = new FakeSocket();
    const p2 = new FakeSocket();
    room.connect(p1);
    room.connect(p2);
    lockBothFighters(room, p1, p2, '02', '06');

    // End bout 1 via forfeit
    room.handleMessage(p2, serializeMessage({ type: 'forfeit' }));
    expect(latestRoomState(p1).phase).toBe('ended');

    // P1 picks REMATCH -> waiting for rival
    room.handleMessage(p1, serializeMessage({ type: 'post_match_action', action: 'rematch' }));
    expect(latestRoomState(p1).postMatchVotes).toEqual({ left: 'rematch', right: null });
    expect(isLoopRunning()).toBe(false);

    // P2 also picks REMATCH -> immediate bout 2 with exact same skins ('02' vs '06')
    room.handleMessage(p2, serializeMessage({ type: 'post_match_action', action: 'rematch' }));
    expect(isLoopRunning()).toBe(true);
    expect(latestRoomState(p1)).toMatchObject({
      phase: 'playing',
      leftSkinId: '02',
      rightSkinId: '06',
      postMatchVotes: { left: null, right: null },
    });

    // End bout 2 -> P1 picks REMATCH, P2 picks CHANGE FIGHTER -> both return to live 2P Character Select with 20s timer!
    advanceTicks(4);
    room.handleMessage(p1, serializeMessage({ type: 'forfeit' }));
    room.handleMessage(p1, serializeMessage({ type: 'post_match_action', action: 'rematch' }));
    room.handleMessage(p2, serializeMessage({ type: 'post_match_action', action: 'change-fighter' }));
    expect(isSelectTimerRunning()).toBe(true);
    expect(latestRoomState(p1)).toMatchObject({
      phase: 'selecting',
      selectSecondsRemaining: SELECT_COUNTDOWN_SECONDS,
      postMatchVotes: { left: null, right: null },
    });

    // Lock into bout 3, end it, then P2 leaves -> P1 sees OPPONENT LEFT
    lockBothFighters(room, p1, p2, '03', '04');
    room.handleMessage(p1, serializeMessage({ type: 'forfeit' }));
    room.handleMessage(p2, serializeMessage({ type: 'post_match_action', action: 'leave' }));
    expect(latestRoomState(p1)).toMatchObject({
      phase: 'ended',
      opponentLeft: true,
    });
  });

  it('replaces a half-open mobile socket on valid session token reconnect and ignores stale socket close', () => {
    const onMatchResult = vi.fn();
    const { room, isLoopRunning, advanceTicks } = createRoomWithClock(onMatchResult);
    room.init('HALF');
    const p1 = new FakeSocket();
    const p2Old = new FakeSocket();
    room.connect(p1);
    room.connect(p2Old);
    const p2Token = p2Old.sent[0].type === 'welcome' ? p2Old.sent[0].sessionToken : '';

    lockBothFighters(room, p1, p2Old, '01', '05');
    advanceTicks(READY_LOCK_TICKS + 4);
    expect(isLoopRunning()).toBe(true);

    // Client reconnects with its valid token BEFORE the server sees the old socket close
    const p2Fresh = new FakeSocket();
    expect(room.connect(p2Fresh, { sessionToken: p2Token })).toBe('right');
    expect(p2Old.closed).toBe(true);
    expect(isLoopRunning()).toBe(true);
    expect(p2Fresh.sent.some((m) => m.type === 'snapshot')).toBe(true);

    // Late close event from the stale socket must NOT pause or forfeit the active bout
    room.disconnect(p2Old);
    expect(isLoopRunning()).toBe(true);
    expect(latestRoomState(p1)).toMatchObject({
      phase: 'playing',
      reconnectingSeat: null,
      opponentLeft: false,
      connectedSeats: ['left', 'right'],
    });
    expect(onMatchResult).not.toHaveBeenCalled();
  });

  it('marks opponentLeft on raw post-match disconnect and when forfeiting while rival is in reconnect grace', () => {
    const { room, advanceTicks } = createRoomWithClock();
    room.init('DISC');
    const p1 = new FakeSocket();
    const p2 = new FakeSocket();
    room.connect(p1);
    room.connect(p2);
    lockBothFighters(room, p1, p2, '01', '05');
    advanceTicks(READY_LOCK_TICKS + 2);

    // Case 1: raw socket drop during 'ended' sets opponentLeft for the staying player
    room.handleMessage(p1, serializeMessage({ type: 'forfeit' }));
    expect(latestRoomState(p1)).toMatchObject({ phase: 'ended', opponentLeft: false });
    room.disconnect(p2);
    expect(latestRoomState(p1)).toMatchObject({ phase: 'ended', opponentLeft: true });

    // Case 2: fresh room where P2 drops mid-bout and P1 forfeits during reconnect grace
    const { room: room2, advanceTicks: advance2 } = createRoomWithClock();
    room2.init('GRCF');
    const a1 = new FakeSocket();
    const a2 = new FakeSocket();
    room2.connect(a1);
    room2.connect(a2);
    lockBothFighters(room2, a1, a2, '02', '04');
    advance2(READY_LOCK_TICKS + 2);

    room2.disconnect(a2);
    expect(latestRoomState(a1)).toMatchObject({ phase: 'playing', reconnectingSeat: 'right' });
    room2.handleMessage(a1, serializeMessage({ type: 'forfeit' }));
    expect(latestRoomState(a1)).toMatchObject({
      phase: 'ended',
      reconnectingSeat: null,
      opponentLeft: true,
    });
  });
});
