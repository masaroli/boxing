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

  it('passively blocks punches aligned with the defender gloves with clamped reach and zero points, while angled positioning lands clean hits', () => {
    // Walk left boxer straight into range dead-level with right boxer (dy = 0 -> punches align directly with defender guard)
    let state = createMatch({ seed: 12 });
    state = stepTicks(state, 34, { moveX: 1, moveY: 0, punch: false }).state;

    const blocked = throwAndSettle(state, 'left');
    expect(blocked.events).toContainEqual(
      expect.objectContaining({
        type: 'punch-blocked',
        attacker: 'left',
        defender: 'right',
      }),
    );
    expect(blocked.events.some((e) => e.type === 'punch-landed')).toBe(false);
    expect(blocked.state.left.score).toBe(0);

    // Check active punch contactReach stopped cleanly at defender's glove rather than full 29px stretch
    const punchStart = stepMatch(blocked.state, { moveX: 0, moveY: 0, punch: true }, IDLE_INPUT);
    let activeContactReach: number | null = null;
    let probe = punchStart.state;
    for (let i = 0; i < 10; i++) {
      probe = stepMatch(probe, IDLE_INPUT, IDLE_INPUT).state;
      if (probe.left.punch?.contactReach != null) {
        activeContactReach = probe.left.punch.contactReach;
        break;
      }
    }
    expect(activeContactReach).not.toBeNull();
    expect(activeContactReach!).toBeLessThan(29);

    // Now weave slightly up (~9px) so left boxer's bottom arm punches straight through the gap between defender's gloves
    state = stepTicks(blocked.state, 6, { moveX: 0, moveY: -1, punch: false }).state;
    const clean = throwAndSettle(state, 'left');
    expect(clean.events).toContainEqual(
      expect.objectContaining({
        type: 'punch-landed',
        attacker: 'left',
        defender: 'right',
        points: 1,
        kind: 'jab',
      }),
    );
    expect(clean.state.left.score).toBe(1);
  });

  it('applies knockback and brief hit-stun recoil on landed punches, and rebounds off the ropes with anti-stunlock protection', () => {
    // Angle around guard and step into power punch range
    let state = stepTicks(createMatch({ seed: 21 }), 6, { moveX: 0, moveY: -1, punch: false }).state;
    state = stepTicks(state, 55, { moveX: 1, moveY: 0, punch: false }).state;

    const rightXBefore = state.right.x;

    // Throw power punch and step until active hit lands
    let hitEvents: MatchEvent[] = [];
    let probe = stepMatch(state, { moveX: 0, moveY: 0, punch: true }, IDLE_INPUT);
    state = probe.state;
    hitEvents.push(...probe.events);
    for (let i = 0; i < 6 && !hitEvents.some((e) => e.type === 'punch-landed'); i++) {
      probe = stepMatch(state, IDLE_INPUT, IDLE_INPUT);
      state = probe.state;
      hitEvents.push(...probe.events);
    }

    expect(hitEvents).toContainEqual(expect.objectContaining({ type: 'punch-landed', kind: 'power' }));
    expect(state.right.x).toBeGreaterThan(rightXBefore);
    expect(state.right.hitStunTicks).toBeGreaterThan(0);

    // While in hit-stun, defender cannot move forward
    const stunnedX = state.right.x;
    const duringStun = stepMatch(state, IDLE_INPUT, { moveX: -1, moveY: 0, punch: true }).state;
    expect(duringStun.right.x).toBe(stunnedX);
    expect(duringStun.right.punch).toBeNull();

    // Now drive defender all the way to the right ropes and land another hit -> triggers rope-bounce + inward rebound + anti-stunlock guard
    let ropeState = stepTicks(state, 20).state;
    ropeState = stepTicks(ropeState, 80, { moveX: 1, moveY: 0, punch: false }, { moveX: 1, moveY: 0, punch: false }).state;

    const ropeResult = throwAndSettle(ropeState, 'left');
    expect(ropeResult.events).toContainEqual(
      expect.objectContaining({
        type: 'rope-bounce',
        fighter: 'right',
        wall: 'right',
      }),
    );
    // Rebounded strictly off the right rope (not pinned flush at maxX)
    expect(ropeResult.state.right.x).toBeLessThan(RING_BOUNDS.right - 10);
    expect(ropeResult.state.right.stunlockGuardTicks).toBeGreaterThan(0);
  });

  it('tracks unanswered hit streaks without resetting on whiffs or blocks, emits exact 5/10/20 milestones once each, and resets when hit back symmetrically', () => {
    // Angle left boxer slightly above right boxer and step into jab range
    let state = stepTicks(createMatch({ seed: 31 }), 6, { moveX: 0, moveY: -1, punch: false }).state;
    state = stepTicks(state, 34, { moveX: 1, moveY: 0, punch: false }).state;

    const milestones: Extract<MatchEvent, { type: 'streak-milestone' }>[] = [];
    const collectHit = (side: 'left' | 'right') => {
      const moveX = side === 'left' ? 1 : -1;
      // Keep fighter in clean jab/power range while avoiding rope lock
      let res = stepTicks(state, 12, side === 'left' ? { moveX, moveY: 0, punch: false } : IDLE_INPUT, side === 'right' ? { moveX, moveY: 0, punch: false } : IDLE_INPUT);
      state = res.state;
      const punch = throwAndSettle(state, side);
      state = punch.state;
      for (const ev of punch.events) {
        if (ev.type === 'streak-milestone') {
          milestones.push(ev);
        }
      }
      return punch.events;
    };

    // Land 3 hits, then throw a whiff and a blocked punch — streak must NOT reset
    for (let i = 0; i < 3; i++) {
      const evs = collectHit('left');
      expect(evs.some((e) => e.type === 'punch-landed')).toBe(true);
    }
    expect(state.left.hitStreak).toBe(3);

    // Step back out of range and whiff a punch
    state = stepTicks(state, 40, { moveX: -1, moveY: 0, punch: false }).state;
    const whiff = throwAndSettle(state, 'left');
    state = whiff.state;
    expect(whiff.events.some((e) => e.type === 'punch-landed')).toBe(false);
    expect(state.left.hitStreak).toBe(3);

    // Align level (dy = 0) in range and hit defender's glove (blocked) — streak must still stay 3
    state = stepTicks(state, 6, { moveX: 0, moveY: 1, punch: false }).state;
    state = stepTicks(state, 45, { moveX: 1, moveY: 0, punch: false }).state;
    const blocked = throwAndSettle(state, 'left');
    state = blocked.state;
    expect(blocked.events.some((e) => e.type === 'punch-blocked')).toBe(true);
    expect(state.left.hitStreak).toBe(3);

    // Angle back up and land hits 4 through 21 (stopping before 50pt KO by keeping to mostly 1pt jabs or checking 20 hits!)
    // Since 20 hits * 2pts = 40pts < 50pts, all 21 hits complete well before KO!
    state = stepTicks(state, 6, { moveX: 0, moveY: -1, punch: false }).state;
    for (let hitNum = 4; hitNum <= 21; hitNum++) {
      const evs = collectHit('left');
      expect(evs.some((e) => e.type === 'punch-landed')).toBe(true);
      expect(state.left.hitStreak).toBe(hitNum);
    }

    expect(milestones).toEqual([
      expect.objectContaining({ fighter: 'left', streak: 5, label: 'Flurry!', color: 'yellow' }),
      expect.objectContaining({ fighter: 'left', streak: 10, label: 'Outclassing!', color: 'red' }),
      expect.objectContaining({ fighter: 'left', streak: 20, label: 'Dominating!', color: 'blue' }),
    ]);

    // Now right fighter lands 5 unanswered hits back: resets left's streak to 0 and triggers right's 5-hit Flurry!
    const rightMilestones: Extract<MatchEvent, { type: 'streak-milestone' }>[] = [];
    // Align right boxer slightly above left so right's bottom arm slips between left's gloves
    state = stepTicks(state, 12, IDLE_INPUT, { moveX: 0, moveY: -1, punch: false }).state;
    for (let i = 1; i <= 5; i++) {
      state = stepTicks(state, 14, IDLE_INPUT, { moveX: -1, moveY: 0, punch: false }).state;
      const hit = throwAndSettle(state, 'right');
      state = hit.state;
      expect(hit.events.some((e) => e.type === 'punch-landed' && e.attacker === 'right')).toBe(true);
      for (const ev of hit.events) {
        if (ev.type === 'streak-milestone') {
          rightMilestones.push(ev);
        }
      }
    }

    expect(state.left.hitStreak).toBe(0);
    expect(state.right.hitStreak).toBe(5);
    expect(rightMilestones).toEqual([
      expect.objectContaining({ fighter: 'right', streak: 5, label: 'Flurry!', color: 'yellow' }),
    ]);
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
    let state = stepTicks(createMatch({ seed: 11 }), 6, { moveX: 0, moveY: -1, punch: false }).state;
    state = stepTicks(state, 60, { moveX: 1, moveY: 0, punch: false }).state;

    const allEvents: MatchEvent[] = [];
    for (let i = 0; i < 600 && state.status === 'playing'; i++) {
      const punch = i % 2 === 0;
      const result = stepMatch(state, { moveX: 1, moveY: 0, punch }, IDLE_INPUT);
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

    // Decision win for right fighter when right angles around guard and lands a hit before 0:00
    let decisionState = stepTicks(createMatch({ seed: 5 }), 6, IDLE_INPUT, {
      moveX: 0,
      moveY: -1,
      punch: false,
    }).state;
    decisionState = stepTicks(decisionState, 60, IDLE_INPUT, {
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
