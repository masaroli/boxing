import { describe, expect, it, vi } from 'vitest';
import {
  READY_LOCK_TICKS,
  ROUND_DURATION_TICKS,
} from '../src/engine/matchEngine';
import {
  parseServerMessage,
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
    onMatchResult,
    seed: 7,
  });

  return {
    room,
    isLoopRunning: () => loopRunning,
    getStartCount: () => startCount,
    getStopCount: () => stopCount,
    advanceTicks(count: number) {
      for (let i = 0; i < count; i++) {
        if (!loopCallback) break;
        loopCallback();
      }
    },
  };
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

  it('assigns left/right seats, rejects a third client with ROOM_FULL without disrupting active players', () => {
    const { room, isLoopRunning } = createRoomWithClock();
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
    expect(isLoopRunning()).toBe(true);

    // Third player gets ROOM_FULL; active players remain open and undisturbed
    expect(room.connect(p3)).toBeNull();
    expect(p3.closed).toBe(true);
    expect(p3.sent).toEqual([
      expect.objectContaining({ type: 'error', code: 'ROOM_FULL' }),
    ]);
    expect(p1.closed).toBe(false);
    expect(p2.closed).toBe(false);
    expect(isLoopRunning()).toBe(true);
  });

  it('steps at 60 Hz, runs 90-tick READY lock with bell event, and broadcasts 30 Hz snapshots', () => {
    const { room, advanceTicks } = createRoomWithClock();
    room.init('WXYZ');
    const p1 = new FakeSocket();
    const p2 = new FakeSocket();
    room.connect(p1);
    room.connect(p2);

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

  it('applies sequenced client inputs, reaches a bout outcome, emits MatchResult, and stops the loop', () => {
    const onMatchResult = vi.fn();
    const { room, advanceTicks, isLoopRunning } = createRoomWithClock(onMatchResult);
    room.init('K9M2');
    const p1 = new FakeSocket();
    const p2 = new FakeSocket();
    room.connect(p1);
    room.connect(p2);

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
    expect(result.roomCode).toBe('K9M2');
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
    const { room, isLoopRunning } = createRoomWithClock();
    room.init('P2R8');
    const p2 = new FakeSocket();
    const p1 = new FakeSocket();

    expect(room.connect(p2, 'right')).toBe('right');
    expect(p2.sent[0]).toMatchObject({ type: 'welcome', seat: 'right', phase: 'waiting' });
    expect(isLoopRunning()).toBe(false);

    expect(room.connect(p1, 'left')).toBe('left');
    expect(p1.sent[0]).toMatchObject({ type: 'welcome', seat: 'left' });
    expect(isLoopRunning()).toBe(true);
  });
});
