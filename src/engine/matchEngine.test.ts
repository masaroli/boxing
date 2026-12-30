import { describe, expect, it } from 'vitest';
import {
  createMatch,
  IDLE_INPUT,
  nextRandom,
  RING_BOUNDS,
  ROUND_DURATION_TICKS,
  stepMatch,
  type MatchEvent,
  type MatchState,
  type PlayerInput,
} from './matchEngine';

function stepTicks(
  initial: MatchState,
  ticks: number,
  leftInput: PlayerInput = IDLE_INPUT,
  rightInput: PlayerInput = IDLE_INPUT,
): { state: MatchState; events: MatchEvent[] } {
  let state = initial;
  const events: MatchEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    const result = stepMatch(state, leftInput, rightInput);
    state = result.state;
    events.push(...result.events);
  }
  return { state, events };
}

function throwAndSettle(
  initial: MatchState,
  side: 'left' | 'right',
): { state: MatchState; events: MatchEvent[] } {
  const punchInput: PlayerInput = { moveX: 0, moveY: 0, punch: true };
  const start =
    side === 'left'
      ? stepMatch(initial, punchInput, IDLE_INPUT)
      : stepMatch(initial, IDLE_INPUT, punchInput);
  const rest = stepTicks(start.state, 20);
  return {
    state: rest.state,
    events: [...start.events, ...rest.events],
  };
}

describe('matchEngine', () => {
  it('initializes a 1:00 bout with both boxers inside the ring at 0-0 and moves in 8 directions clamped to ring bounds', () => {
    const initial = createMatch({ seed: 42 });

    expect(initial.ticksRemaining).toBe(ROUND_DURATION_TICKS);
    expect(initial.status).toBe('playing');
    expect(initial.outcome).toBeNull();
    expect(initial.left.score).toBe(0);
    expect(initial.right.score).toBe(0);
    expect(initial.left.x).toBeLessThan(initial.right.x);

    // Move left boxer diagonally up-right for 10 ticks
    let state = stepTicks(initial, 10, { moveX: 1, moveY: -1, punch: false }).state;

    expect(state.left.x).toBeGreaterThan(initial.left.x);
    expect(state.left.y).toBeLessThan(initial.left.y);
    expect(state.ticksRemaining).toBe(ROUND_DURATION_TICKS - 10);

    // Push hard into top-left corner — must remain clamped inside ring bounds
    state = stepTicks(state, 200, { moveX: -1, moveY: -1, punch: false }).state;

    expect(state.left.x).toBeGreaterThanOrEqual(RING_BOUNDS.left);
    expect(state.left.y).toBeGreaterThanOrEqual(RING_BOUNDS.top);
  });

  it('stops an advancing boxer at separation distance without shoving a stationary opponent', () => {
    const initial = createMatch({ seed: 9 });
    const startRightX = initial.right.x;

    // Walk left boxer forward aggressively for 100 ticks while right boxer stands still
    const afterPush = stepTicks(initial, 100, { moveX: 1, moveY: 0, punch: false }).state;

    expect(afterPush.right.x).toBe(startRightX);
    expect(afterPush.left.x).toBeLessThan(afterPush.right.x);
  });

  it('auto-selects left or right arm from vertical alignment and scores 1pt at long jab range vs 2pt at close power range', () => {
    // Move left boxer right 34 ticks (+51px: 118 -> 169, distance 202 - 169 = 33px = long jab range)
    // and slightly up 6 ticks so opponent is below left boxer's centerline
    let state = createMatch({ seed: 7 });
    state = stepTicks(state, 6, { moveX: 0, moveY: -1, punch: false }).state;
    state = stepTicks(state, 34, { moveX: 1, moveY: 0, punch: false }).state;

    const jab = throwAndSettle(state, 'left');
    state = jab.state;

    expect(jab.events).toContainEqual(
      expect.objectContaining({ type: 'punch-thrown', attacker: 'left', arm: 'right' }),
    );
    expect(jab.events).toContainEqual(
      expect.objectContaining({
        type: 'punch-landed',
        attacker: 'left',
        defender: 'right',
        points: 1,
        kind: 'jab',
      }),
    );
    expect(state.left.score).toBe(1);

    // Move right into close power range and slightly below opponent so top (left) arm is closest
    state = stepTicks(state, 12, { moveX: 0, moveY: 1, punch: false }).state;
    state = stepTicks(state, 20, { moveX: 1, moveY: 0, punch: false }).state;

    const power = throwAndSettle(state, 'left');
    state = power.state;

    expect(power.events).toContainEqual(
      expect.objectContaining({ type: 'punch-thrown', attacker: 'left', arm: 'left' }),
    );
    expect(power.events).toContainEqual(
      expect.objectContaining({
        type: 'punch-landed',
        attacker: 'left',
        defender: 'right',
        points: 2,
        kind: 'power',
      }),
    );
    expect(state.left.score).toBe(3);
  });

  it('ends the bout immediately by K.O. when a fighter reaches 50 points and freezes subsequent ticks', () => {
    let state = stepTicks(createMatch({ seed: 11 }), 60, { moveX: 1, moveY: 0, punch: false }).state;

    const allEvents: MatchEvent[] = [];
    for (let i = 0; i < 600 && state.status === 'playing'; i++) {
      const punch = i % 2 === 0;
      const result = stepMatch(state, { moveX: 0, moveY: 0, punch }, IDLE_INPUT);
      state = result.state;
      allEvents.push(...result.events);
    }

    expect(state.status).toBe('finished');
    expect(state.left.score).toBe(50);
    expect(state.ticksRemaining).toBeGreaterThan(0);
    expect(state.outcome).toEqual({ winner: 'left', reason: 'ko' });
    expect(allEvents).toContainEqual(
      expect.objectContaining({
        type: 'match-ended',
        outcome: { winner: 'left', reason: 'ko' },
      }),
    );

    const frozenTick = state.tick;
    const afterEnd = stepMatch(state, { moveX: -1, moveY: 0, punch: true }, IDLE_INPUT);
    expect(afterEnd.state.tick).toBe(frozenTick);
    expect(afterEnd.events).toEqual([]);
  });

  it('ends by decision when time expires with a leader and as a draw when tied at 0:00', () => {
    const drawRun = stepTicks(createMatch({ seed: 3 }), ROUND_DURATION_TICKS);

    expect(drawRun.state.ticksRemaining).toBe(0);
    expect(drawRun.state.status).toBe('finished');
    expect(drawRun.state.outcome).toEqual({ reason: 'draw' });
    expect(drawRun.events).toContainEqual(
      expect.objectContaining({
        type: 'match-ended',
        outcome: { reason: 'draw' },
      }),
    );

    // Decision win for right fighter when right lands a hit before 0:00
    let decisionState = stepTicks(createMatch({ seed: 5 }), 60, IDLE_INPUT, {
      moveX: -1,
      moveY: 0,
      punch: false,
    }).state;
    decisionState = throwAndSettle(decisionState, 'right').state;
    decisionState = stepTicks(decisionState, decisionState.ticksRemaining).state;

    expect(decisionState.ticksRemaining).toBe(0);
    expect(decisionState.right.score).toBeGreaterThan(decisionState.left.score);
    expect(decisionState.outcome).toEqual({ winner: 'right', reason: 'decision' });
  });

  it('replays identically from the same seed and input log and preserves distinct seeded PRNG streams including seed 0', () => {
    const script: Array<{ left: PlayerInput; right: PlayerInput }> = [];
    for (let tick = 0; tick < 180; tick++) {
      script.push({
        left: {
          moveX: tick < 45 ? 1 : tick % 40 < 20 ? 0 : -1,
          moveY: tick % 30 < 15 ? -1 : 1,
          punch: tick % 18 === 0,
        },
        right: {
          moveX: tick < 40 ? -1 : tick % 50 < 25 ? 0 : 1,
          moveY: tick % 24 < 12 ? 1 : -1,
          punch: tick % 22 === 5,
        },
      });
    }

    const runBout = (seed: number) => {
      let state = createMatch({ seed });
      const events: MatchEvent[] = [];
      for (const frame of script) {
        const result = stepMatch(state, frame.left, frame.right);
        state = result.state;
        events.push(...result.events);
      }
      return { state, events };
    };

    const runA = runBout(1337);
    const runB = runBout(1337);

    expect(runA.state).toEqual(runB.state);
    expect(runA.events).toEqual(runB.events);
    expect(runA.state.left.score + runA.state.right.score).toBeGreaterThan(0);

    // Seed 0 and seed 1 must stay distinct, while identical seeds repeat identically
    const zeroMatch = createMatch({ seed: 0 });
    const oneMatch = createMatch({ seed: 1 });
    expect(zeroMatch.rngState).toBe(0);
    expect(oneMatch.rngState).toBe(1);

    const seqZero = nextRandom(zeroMatch.rngState);
    const seqOne = nextRandom(oneMatch.rngState);
    expect(seqZero.value).not.toBe(seqOne.value);
    expect(nextRandom(1337)).toEqual(nextRandom(1337));
  });
});
