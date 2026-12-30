import { describe, expect, it } from 'vitest';
import {
  createMatch,
  IDLE_INPUT,
  nextRandom,
  RING_BOUNDS,
  ROUND_DURATION_TICKS,
  stepMatch,
  type MatchEvent,
  type PlayerInput,
} from './matchEngine';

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
    let state = initial;
    for (let i = 0; i < 10; i++) {
      state = stepMatch(state, { moveX: 1, moveY: -1, punch: false }, IDLE_INPUT).state;
    }

    expect(state.left.x).toBeGreaterThan(initial.left.x);
    expect(state.left.y).toBeLessThan(initial.left.y);
    expect(state.ticksRemaining).toBe(ROUND_DURATION_TICKS - 10);

    // Push hard into top-left corner — must remain clamped inside ring bounds
    for (let i = 0; i < 200; i++) {
      state = stepMatch(state, { moveX: -1, moveY: -1, punch: false }, IDLE_INPUT).state;
    }

    expect(state.left.x).toBeGreaterThanOrEqual(RING_BOUNDS.left);
    expect(state.left.y).toBeGreaterThanOrEqual(RING_BOUNDS.top);
  });

  it('auto-selects left or right arm from vertical alignment and scores 1pt at long jab range vs 2pt at close power range', () => {
    // Long-range jab: step left boxer closer until within jab range, align slightly above opponent so bottom (right) arm is closest
    let state = createMatch({ seed: 7 });
    // Move left boxer right 30 ticks (~45px closer: 118 -> 163, distance 202 - 163 = 39px = long jab range)
    // and slightly up 6 ticks so opponent is below left boxer's centerline
    for (let i = 0; i < 6; i++) {
      state = stepMatch(state, { moveX: 0, moveY: -1, punch: false }, IDLE_INPUT).state;
    }
    for (let i = 0; i < 30; i++) {
      state = stepMatch(state, { moveX: 1, moveY: 0, punch: false }, IDLE_INPUT).state;
    }

    const jabEvents = [];
    let stepResult = stepMatch(state, { moveX: 0, moveY: 0, punch: true }, IDLE_INPUT);
    state = stepResult.state;
    jabEvents.push(...stepResult.events);
    for (let i = 0; i < 20; i++) {
      stepResult = stepMatch(state, IDLE_INPUT, IDLE_INPUT);
      state = stepResult.state;
      jabEvents.push(...stepResult.events);
    }

    expect(jabEvents).toContainEqual(
      expect.objectContaining({ type: 'punch-thrown', attacker: 'left', arm: 'right' }),
    );
    expect(jabEvents).toContainEqual(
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
    for (let i = 0; i < 12; i++) {
      state = stepMatch(state, { moveX: 0, moveY: 1, punch: false }, IDLE_INPUT).state;
    }
    for (let i = 0; i < 25; i++) {
      state = stepMatch(state, { moveX: 1, moveY: 0, punch: false }, IDLE_INPUT).state;
    }

    const powerEvents = [];
    stepResult = stepMatch(state, { moveX: 0, moveY: 0, punch: true }, IDLE_INPUT);
    state = stepResult.state;
    powerEvents.push(...stepResult.events);
    for (let i = 0; i < 20; i++) {
      stepResult = stepMatch(state, IDLE_INPUT, IDLE_INPUT);
      state = stepResult.state;
      powerEvents.push(...stepResult.events);
    }

    expect(powerEvents).toContainEqual(
      expect.objectContaining({ type: 'punch-thrown', attacker: 'left', arm: 'left' }),
    );
    expect(powerEvents).toContainEqual(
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
    let state = createMatch({ seed: 11 });
    // Close right in for 2pt power punches
    for (let i = 0; i < 60; i++) {
      state = stepMatch(state, { moveX: 1, moveY: 0, punch: false }, IDLE_INPUT).state;
    }

    const allEvents = [];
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
    // Draw at 0:00 with no hits
    let drawState = createMatch({ seed: 3 });
    let lastDrawEvents: MatchEvent[] = [];
    for (let i = 0; i < ROUND_DURATION_TICKS; i++) {
      const result = stepMatch(drawState, IDLE_INPUT, IDLE_INPUT);
      drawState = result.state;
      lastDrawEvents = [...result.events];
    }

    expect(drawState.ticksRemaining).toBe(0);
    expect(drawState.status).toBe('finished');
    expect(drawState.outcome).toEqual({ winner: 'draw', reason: 'draw' });
    expect(lastDrawEvents).toContainEqual(
      expect.objectContaining({
        type: 'match-ended',
        outcome: { winner: 'draw', reason: 'draw' },
      }),
    );

    // Decision win for right fighter when right lands a hit before 0:00
    let decisionState = createMatch({ seed: 5 });
    for (let i = 0; i < 60; i++) {
      decisionState = stepMatch(decisionState, IDLE_INPUT, { moveX: -1, moveY: 0, punch: false }).state;
    }
    decisionState = stepMatch(decisionState, IDLE_INPUT, { moveX: 0, moveY: 0, punch: true }).state;
    while (decisionState.status === 'playing') {
      decisionState = stepMatch(decisionState, IDLE_INPUT, IDLE_INPUT).state;
    }

    expect(decisionState.ticksRemaining).toBe(0);
    expect(decisionState.right.score).toBeGreaterThan(decisionState.left.score);
    expect(decisionState.outcome).toEqual({ winner: 'right', reason: 'decision' });
  });

  it('replays identically from the same seed and input log and advances seeded randomness deterministically', () => {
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

    // Seeded PRNG yields identical sequence for identical seed and differs for different seeds
    const seq1a = nextRandom(1337);
    const seq1b = nextRandom(1337);
    const seq2 = nextRandom(9001);
    expect(seq1a).toEqual(seq1b);
    expect(seq1a.value).toBeGreaterThanOrEqual(0);
    expect(seq1a.value).toBeLessThan(1);
    expect(seq1a.value).not.toBe(seq2.value);
  });
});
