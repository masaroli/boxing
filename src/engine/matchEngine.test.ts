import { describe, expect, it } from 'vitest';
import {
  createMatch,
  FULL_PUNCH_REACH,
  getGloveReach,
  GLOVE_HALF_SIZE,
  IDLE_INPUT,
  nextRandom,
  PLAYABLE_BOUNDS,
  READY_LOCK_TICKS,
  RING_BOUNDS,
  ROUND_DURATION_TICKS,
  stepMatch,
  type FighterSide,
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
  side: FighterSide,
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

function safeTargetY(foeY: number, preferredSign: -1 | 1 = -1): number {
  const desired = foeY + preferredSign * 9;
  if (desired < PLAYABLE_BOUNDS.minY) {
    return foeY + 9;
  }
  if (desired > PLAYABLE_BOUNDS.maxY) {
    return foeY - 9;
  }
  return desired;
}

function advanceAndLand(
  initial: MatchState,
  side: FighterSide,
  approachTicks: number,
  offsetSign: -1 | 1 = -1,
): { state: MatchState; events: MatchEvent[] } {
  let state = initial;
  const events: MatchEvent[] = [];
  const moveX = side === 'left' ? 1 : -1;

  for (let i = 0; i < approachTicks; i++) {
    const self = side === 'left' ? state.left : state.right;
    const foe = side === 'left' ? state.right : state.left;
    const targetY = safeTargetY(foe.y, offsetSign);
    const moveY = self.y < targetY - 1 ? 1 : self.y > targetY + 1 ? -1 : 0;
    const approach: PlayerInput = { moveX, moveY, punch: false };
    const step =
      side === 'left'
        ? stepMatch(state, approach, IDLE_INPUT)
        : stepMatch(state, IDLE_INPUT, approach);
    state = step.state;
    events.push(...step.events);
  }

  const punched = throwAndSettle(state, side);
  return {
    state: punched.state,
    events: [...events, ...punched.events],
  };
}

describe('matchEngine', () => {
  it('initializes a 1:00 bout inside a square ring with both boxers at 0-0 and moves in 8 directions clamped to ring bounds', () => {
    expect(RING_BOUNDS.right - RING_BOUNDS.left).toBe(RING_BOUNDS.bottom - RING_BOUNDS.top);
    const initial = createMatch({ seed: 42 });

    expect(initial.ticksRemaining).toBe(ROUND_DURATION_TICKS);
    expect(initial.status).toBe('playing');
    expect(initial.outcome).toBeNull();
    expect(initial.left.score).toBe(0);
    expect(initial.right.score).toBe(0);
    expect(initial.left.x).toBeLessThan(initial.right.x);

    let state = stepTicks(initial, 10, { moveX: 1, moveY: -1, punch: false }).state;
    expect(state.left.x).toBeGreaterThan(initial.left.x);
    expect(state.left.y).toBeLessThan(initial.left.y);
    expect(state.ticksRemaining).toBe(ROUND_DURATION_TICKS - 10);

    state = stepTicks(state, 200, { moveX: -1, moveY: -1, punch: false }).state;
    expect(state.left.x).toBeGreaterThanOrEqual(RING_BOUNDS.left);
    expect(state.left.y).toBeGreaterThanOrEqual(RING_BOUNDS.top);
  });

  it('stops an advancing boxer at separation distance without shoving a stationary opponent', () => {
    const initial = createMatch({ seed: 9 });
    const startRightX = initial.right.x;

    const afterPush = stepTicks(initial, 100, { moveX: 1, moveY: 0, punch: false }).state;

    expect(afterPush.right.x).toBe(startRightX);
    expect(afterPush.left.x).toBeLessThan(afterPush.right.x);
  });

  it('lets boxers circle above or below each other to switch sides, flipping both facing directions and enabling punches from the new side', () => {
    let state = createMatch({ seed: 51 });
    expect(state.left.facing).toBe(1);
    expect(state.right.facing).toBe(-1);

    // Slipping down only 18 ticks (27px < 32px wide shoulder span) is still blocked by the opponent
    const partialSlip = stepTicks(state, 18, { moveX: 0, moveY: 1, punch: false }).state;
    const blockedPass = stepTicks(partialSlip, 50, { moveX: 1, moveY: 0, punch: false }).state;
    expect(blockedPass.left.x).toBeLessThan(blockedPass.right.x);

    // Clearing the full wide shoulder span (26 ticks = 39px >= 32px) lets P1 circle behind and switch sides
    state = stepTicks(state, 26, { moveX: 0, moveY: 1, punch: false }).state;
    state = stepTicks(state, 85, { moveX: 1, moveY: 0, punch: false }).state;

    // P1 ('left') is now to the right of P2 ('right'), so both fighters automatically flipped facing!
    expect(state.left.x).toBeGreaterThan(state.right.x + 20);
    expect(state.left.facing).toBe(-1);
    expect(state.right.facing).toBe(1);

    // Step back up slightly above P2 and punch LEFT -> lands a clean hit knocking P2 toward the LEFT ropes
    const rightXBefore = state.right.x;
    for (let i = 0; i < 20; i++) {
      const targetY = safeTargetY(state.right.y, -1);
      const moveY = state.left.y < targetY - 0.5 ? 1 : state.left.y > targetY + 0.5 ? -1 : 0;
      const moveX = state.left.x - state.right.x > 25 ? -1 : 0;
      state = stepMatch(state, { moveX, moveY, punch: false }, IDLE_INPUT).state;
    }

    const swappedHit = throwAndSettle(state, 'left');
    expect(swappedHit.events).toContainEqual(
      expect.objectContaining({ type: 'punch-landed', attacker: 'left', defender: 'right' }),
    );
    expect(swappedHit.state.left.score).toBeGreaterThan(0);
    expect(swappedHit.state.right.x).toBeLessThan(rightXBefore);
  });

  it('passively blocks punches aligned with defender gloves with live-clamped reach, while angled punches land cleanly with clamped body contact', () => {
    // Walk left boxer dead-level (dy = 0) into range -> blocked by defender's resting glove
    let state = stepTicks(createMatch({ seed: 12 }), 34, { moveX: 1, moveY: 0, punch: false }).state;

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

    // Check contactReach stops at defender's glove and live getGloveReach stays clamped even if stepping forward
    let probe = stepMatch(blocked.state, { moveX: 0, moveY: 0, punch: true }, IDLE_INPUT).state;
    for (let i = 0; i < 4; i++) {
      probe = stepMatch(probe, IDLE_INPUT, IDLE_INPUT).state;
    }
    expect(probe.left.punch?.contactReach).not.toBeNull();
    expect(probe.left.punch!.contactReach!).toBeLessThan(FULL_PUNCH_REACH);

    const steppedCloser = stepTicks(probe, 3, { moveX: 1, moveY: 0, punch: false }).state;
    const liveReach = getGloveReach(
      steppedCloser.left,
      steppedCloser.left.punch!.arm,
      steppedCloser.right,
    );
    const liveDx = steppedCloser.right.x - steppedCloser.left.x;
    expect(liveReach + GLOVE_HALF_SIZE).toBeLessThanOrEqual(liveDx);

    // Weave slightly up (~9px) and close into power range -> clean hit with contactReach clamped at torso
    state = stepTicks(blocked.state, 6, { moveX: 0, moveY: -1, punch: false }).state;
    state = stepTicks(state, 12, { moveX: 1, moveY: 0, punch: false }).state;

    let hitProbe = stepMatch(state, { moveX: 0, moveY: 0, punch: true }, IDLE_INPUT).state;
    for (let i = 0; i < 4; i++) {
      hitProbe = stepMatch(hitProbe, IDLE_INPUT, IDLE_INPUT).state;
    }
    expect(hitProbe.left.score).toBe(2);
    expect(hitProbe.left.punch?.contactReach).not.toBeNull();
    expect(hitProbe.left.punch!.contactReach!).toBeLessThan(FULL_PUNCH_REACH);
  });

  it('resolves simultaneous punches symmetrically for both clean trades and glove-to-glove clashes', () => {
    // 1) Simultaneous glove-to-glove clash at dy = 0, dx = 41 -> both clamp symmetrically at midpoint
    let clashState = stepTicks(
      createMatch({ seed: 15 }),
      5,
      { moveX: 1, moveY: 0, punch: false },
      { moveX: -1, moveY: 0, punch: false },
    ).state;
    const clashDx = clashState.right.x - clashState.left.x;
    const expectedMidReach = (clashDx - GLOVE_HALF_SIZE * 2) / 2;

    clashState = stepMatch(
      clashState,
      { moveX: 0, moveY: 0, punch: true },
      { moveX: 0, moveY: 0, punch: true },
    ).state;
    const clashEvents: MatchEvent[] = [];
    for (let i = 0; i < 4; i++) {
      const res = stepMatch(clashState, IDLE_INPUT, IDLE_INPUT);
      clashState = res.state;
      clashEvents.push(...res.events);
    }

    expect(clashEvents).toContainEqual(expect.objectContaining({ type: 'punch-blocked', attacker: 'left' }));
    expect(clashEvents).toContainEqual(expect.objectContaining({ type: 'punch-blocked', attacker: 'right' }));
    expect(clashState.left.punch?.contactReach).toBe(expectedMidReach);
    expect(clashState.right.punch?.contactReach).toBe(expectedMidReach);
    expect(clashState.left.score).toBe(0);
    expect(clashState.right.score).toBe(0);

    // 2) Simultaneous mutual clean trade at offset Y: both score equally from pre-knockback dx and both streaks reset to 0
    let tradeState = stepTicks(createMatch({ seed: 16 }), 6, { moveX: 0, moveY: -1, punch: false }).state;
    tradeState = stepTicks(
      tradeState,
      20,
      { moveX: 1, moveY: 0, punch: false },
      { moveX: -1, moveY: 0, punch: false },
    ).state;

    // Give left a prior 4-hit streak first so a biased P1-first evaluation would falsely emit Flurry! on a mutual trade
    let preStreakState = tradeState;
    for (let i = 0; i < 4; i++) {
      preStreakState = advanceAndLand(preStreakState, 'left', 22).state;
    }
    expect(preStreakState.left.hitStreak).toBe(4);

    // Close to mutual power range where both arms clear the other's resting gloves (9px offset on open side)
    for (let i = 0; i < 24; i++) {
      const targetY = safeTargetY(preStreakState.right.y, -1);
      const moveY = preStreakState.left.y < targetY - 0.5 ? 1 : preStreakState.left.y > targetY + 0.5 ? -1 : 0;
      preStreakState = stepMatch(
        preStreakState,
        { moveX: 1, moveY, punch: false },
        { moveX: -1, moveY: 0, punch: false },
      ).state;
    }

    const tradeStart = stepMatch(
      preStreakState,
      { moveX: 0, moveY: 0, punch: true },
      { moveX: 0, moveY: 0, punch: true },
    );
    const tradeSettle = stepTicks(tradeStart.state, 6);
    const tradeEvents = [...tradeStart.events, ...tradeSettle.events];

    const leftHit = tradeEvents.find((e) => e.type === 'punch-landed' && e.attacker === 'left');
    const rightHit = tradeEvents.find((e) => e.type === 'punch-landed' && e.attacker === 'right');
    expect(leftHit).toBeDefined();
    expect(rightHit).toBeDefined();
    if (leftHit?.type === 'punch-landed' && rightHit?.type === 'punch-landed') {
      expect(leftHit.points).toBe(rightHit.points);
    }
    expect(tradeEvents.some((e) => e.type === 'streak-milestone')).toBe(false);
    expect(tradeSettle.state.left.hitStreak).toBe(0);
    expect(tradeSettle.state.right.hitStreak).toBe(0);
  });

  it('applies knockback, interrupts windup punches, rebounds off both ropes, and prevents stunlock during recovery guard', () => {
    // 1) Knockback + hit-stun interrupts defender windup punch
    let state = stepTicks(createMatch({ seed: 21 }), 6, { moveX: 0, moveY: -1, punch: false }).state;
    state = stepTicks(state, 55, { moveX: 1, moveY: 0, punch: false }).state;

    const rightXBefore = state.right.x;
    state = stepMatch(state, { moveX: 0, moveY: 0, punch: true }, IDLE_INPUT).state;
    // Right starts windup 1 tick before left's punch turns active
    state = stepTicks(state, 1).state;
    state = stepMatch(state, IDLE_INPUT, { moveX: 0, moveY: 0, punch: true }).state;
    expect(state.right.punch?.phase).toBe('windup');

    const impact = stepMatch(state, IDLE_INPUT, IDLE_INPUT);
    state = impact.state;

    expect(impact.events).toContainEqual(expect.objectContaining({ type: 'punch-landed', kind: 'power' }));
    expect(state.right.x).toBeGreaterThan(rightXBefore);
    expect(state.right.hitStunTicks).toBeGreaterThan(0);
    expect(state.right.punch).toBeNull(); // windup cancelled by hit-stun

    // While in hit-stun, defender cannot move forward or start a punch (only continues knockback slide)
    const stunnedX = state.right.x;
    const duringStun = stepMatch(state, IDLE_INPUT, { moveX: -1, moveY: 0, punch: true }).state;
    expect(duringStun.right.x).toBeGreaterThanOrEqual(stunnedX);
    expect(duringStun.right.punch).toBeNull();

    // After the 6-tick knockback slide completes, defender is still hit-stunned and immobilized
    const afterSlide = stepTicks(duringStun, 5).state;
    expect(afterSlide.right.hitStunTicks).toBeGreaterThan(0);
    const frozenX = afterSlide.right.x;
    const stillStunned = stepMatch(afterSlide, IDLE_INPUT, { moveX: -1, moveY: 0, punch: true }).state;
    expect(stillStunned.right.x).toBe(frozenX);
    expect(stillStunned.right.punch).toBeNull();

    // 2) Right-wall rope bounce rebounds inward and grants anti-stunlock protection
    let ropeState = stepTicks(state, 20).state;
    for (let i = 0; i < 80; i++) {
      const targetY = Math.max(PLAYABLE_BOUNDS.minY, ropeState.right.y - 9);
      const moveY = ropeState.left.y < targetY - 0.5 ? 1 : ropeState.left.y > targetY + 0.5 ? -1 : 0;
      ropeState = stepMatch(
        ropeState,
        { moveX: 1, moveY, punch: false },
        { moveX: 1, moveY: 0, punch: false },
      ).state;
    }

    const rightRope = throwAndSettle(ropeState, 'left');
    expect(rightRope.events).toContainEqual(
      expect.objectContaining({ type: 'rope-bounce', fighter: 'right', wall: 'right' }),
    );
    expect(rightRope.state.right.x).toBeLessThan(PLAYABLE_BOUNDS.maxX);

    // Follow-up hit during active stunlockGuardTicks inflicts 0 hit-stun so cornered boxer can move immediately
    let followUp = stepMatch(ropeState, { moveX: 0, moveY: 0, punch: true }, IDLE_INPUT).state;
    followUp = stepTicks(followUp, 5).state; // rope bounce just fired -> stunlockGuardTicks > 0
    expect(followUp.right.stunlockGuardTicks).toBeGreaterThan(10);
    // Advance until left can throw again while right still has stunlockGuardTicks > 0
    followUp = stepTicks(followUp, 12, { moveX: 1, moveY: 0, punch: false }).state;
    expect(followUp.right.stunlockGuardTicks).toBeGreaterThan(0);
    followUp = stepMatch(followUp, { moveX: 0, moveY: 0, punch: true }, IDLE_INPUT).state;
    followUp = stepTicks(followUp, 4).state; // hit lands while stunlockGuardTicks > 0
    expect(followUp.right.hitStunTicks).toBe(0);

    // 3) Left-wall rope bounce symmetry
    let leftRopeState = stepTicks(createMatch({ seed: 22 }), 6, IDLE_INPUT, {
      moveX: 0,
      moveY: -1,
      punch: false,
    }).state;
    leftRopeState = stepTicks(
      leftRopeState,
      90,
      { moveX: -1, moveY: 0, punch: false },
      { moveX: -1, moveY: 0, punch: false },
    ).state;
    const leftRope = throwAndSettle(leftRopeState, 'right');
    expect(leftRope.events).toContainEqual(
      expect.objectContaining({ type: 'rope-bounce', fighter: 'left', wall: 'left' }),
    );
    expect(leftRope.state.left.x).toBeGreaterThan(PLAYABLE_BOUNDS.minX);
  });

  it('knocks opponents ~18px+ back and snaps them across the centerline (top arm -> down, bottom arm -> up) for Atari 2600 rope ping-pong combos', () => {
    // 1) Left boxer ABOVE right boxer -> BOTTOM arm (right) lands a 1pt jab -> knocks right ~18px back (+x) and UP (-y)
    let upSnapState = stepTicks(createMatch({ seed: 41 }), 6, { moveX: 0, moveY: -1, punch: false }).state;
    upSnapState = stepTicks(upSnapState, 15, { moveX: 1, moveY: 0, punch: false }).state;
    const rightBeforeUpSnap = { x: upSnapState.right.x, y: upSnapState.right.y };

    const upSnapHit = throwAndSettle(upSnapState, 'left');
    expect(upSnapHit.events).toContainEqual(
      expect.objectContaining({ type: 'punch-landed', attacker: 'left', arm: 'right', kind: 'jab' }),
    );
    expect(upSnapHit.state.right.x - rightBeforeUpSnap.x).toBeGreaterThanOrEqual(18);
    expect(upSnapHit.state.right.y).toBeLessThan(rightBeforeUpSnap.y - 8);

    // 2) Left boxer BELOW right boxer -> TOP arm (left) lands -> knocks right ~18px back (+x) and DOWN (+y)
    let downSnapState = stepTicks(createMatch({ seed: 42 }), 6, { moveX: 0, moveY: 1, punch: false }).state;
    downSnapState = stepTicks(downSnapState, 15, { moveX: 1, moveY: 0, punch: false }).state;
    const rightBeforeDownSnap = { x: downSnapState.right.x, y: downSnapState.right.y };

    const downSnapHit = throwAndSettle(downSnapState, 'left');
    expect(downSnapHit.events).toContainEqual(
      expect.objectContaining({ type: 'punch-landed', attacker: 'left', arm: 'left', kind: 'jab' }),
    );
    expect(downSnapHit.state.right.x - rightBeforeDownSnap.x).toBeGreaterThanOrEqual(18);
    expect(downSnapHit.state.right.y).toBeGreaterThan(rightBeforeDownSnap.y + 8);

    // 3) Rope ping-pong combo: pin right boxer nose-to-nose on the right ropes slightly above left, then chain 4 alternating punches without moving!
    let ropeComboState = stepTicks(createMatch({ seed: 43 }), 5, { moveX: 0, moveY: 1, punch: false }).state;
    ropeComboState = stepTicks(
      ropeComboState,
      95,
      { moveX: 1, moveY: 0, punch: false },
      { moveX: 1, moveY: 0, punch: false },
    ).state;

    const comboArms: string[] = [];
    for (let i = 0; i < 4; i++) {
      const punch = throwAndSettle(ropeComboState, 'left');
      ropeComboState = punch.state;
      const landed = punch.events.find((e) => e.type === 'punch-landed' && e.attacker === 'left');
      expect(landed).toBeDefined();
      if (landed?.type === 'punch-landed') {
        comboArms.push(landed.arm);
      }
    }

    // Alternating left -> right -> left -> right arms connecting on the ropes!
    expect(comboArms).toEqual(['left', 'right', 'left', 'right']);
    expect(ropeComboState.left.score).toBe(8);
  });

  it('tracks unanswered hit streaks without resetting on whiffs or blocks, emits exact 5/10/20 milestones once each, and resets when hit back symmetrically', () => {
    let state = stepTicks(createMatch({ seed: 31 }), 6, { moveX: 0, moveY: -1, punch: false }).state;
    state = stepTicks(state, 34, { moveX: 1, moveY: 0, punch: false }).state;

    const leftMilestones: Extract<MatchEvent, { type: 'streak-milestone' }>[] = [];
    const rightMilestones: Extract<MatchEvent, { type: 'streak-milestone' }>[] = [];

    const landStreakHit = (side: FighterSide, approachTicks: number) => {
      const res = advanceAndLand(state, side, approachTicks);
      state = res.state;
      for (const ev of res.events) {
        if (ev.type === 'streak-milestone') {
          (ev.fighter === 'left' ? leftMilestones : rightMilestones).push(ev);
        }
      }
      return res.events;
    };

    // Land 3 hits, then whiff and get blocked — streak must NOT reset
    for (let i = 0; i < 3; i++) {
      expect(landStreakHit('left', 22).some((e) => e.type === 'punch-landed')).toBe(true);
    }
    expect(state.left.hitStreak).toBe(3);

    state = stepTicks(state, 40, { moveX: -1, moveY: 0, punch: false }).state;
    const whiff = throwAndSettle(state, 'left');
    state = whiff.state;
    expect(whiff.events.some((e) => e.type === 'punch-landed')).toBe(false);
    expect(state.left.hitStreak).toBe(3);

    // Align level with defender (dy = 0) in range and hit defender's glove (blocked) -> streak stays 3
    for (let i = 0; i < 45; i++) {
      const moveY = state.left.y < state.right.y - 0.5 ? 1 : state.left.y > state.right.y + 0.5 ? -1 : 0;
      state = stepMatch(state, { moveX: 1, moveY, punch: false }, IDLE_INPUT).state;
    }
    const blocked = throwAndSettle(state, 'left');
    state = blocked.state;
    expect(blocked.events.some((e) => e.type === 'punch-blocked')).toBe(true);
    expect(state.left.hitStreak).toBe(3);

    // Land hits 4 through 21 -> emits exactly 5, 10, 20 once each
    for (let hitNum = 4; hitNum <= 21; hitNum++) {
      expect(landStreakHit('left', 24).some((e) => e.type === 'punch-landed')).toBe(true);
      expect(state.left.hitStreak).toBe(hitNum);
    }

    expect(leftMilestones).toEqual([
      expect.objectContaining({ fighter: 'left', streak: 5, label: 'Flurry!', color: 'yellow' }),
      expect.objectContaining({ fighter: 'left', streak: 10, label: 'Outclassing!', color: 'red' }),
      expect.objectContaining({ fighter: 'left', streak: 20, label: 'Dominating!', color: 'blue' }),
    ]);

    // Right fighter answers with 5 unanswered hits -> resets left streak and fires right's Flurry!
    for (let i = 1; i <= 5; i++) {
      expect(landStreakHit('right', 26).some((e) => e.type === 'punch-landed' && e.attacker === 'right')).toBe(true);
    }

    expect(state.left.hitStreak).toBe(0);
    expect(state.right.hitStreak).toBe(5);
    expect(rightMilestones).toEqual([
      expect.objectContaining({ fighter: 'right', streak: 5, label: 'Flurry!', color: 'yellow' }),
    ]);
  });

  it('auto-selects left or right arm from vertical alignment and scores 1pt at long jab range vs 2pt at close power range', () => {
    let state = createMatch({ seed: 7 });
    state = stepTicks(state, 6, { moveX: 0, moveY: -1, punch: false }).state;
    state = stepTicks(state, 15, { moveX: 1, moveY: 0, punch: false }).state;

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

    // Move right into close power range and align 9px below opponent so top (left) arm slips cleanly through guard
    const power = advanceAndLand(state, 'left', 30, 1);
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
    for (let i = 0; i < 1400 && state.status === 'playing'; i++) {
      const targetY = safeTargetY(state.right.y, -1);
      const moveY = state.left.y < targetY - 1 ? 1 : state.left.y > targetY + 1 ? -1 : 0;
      const punch = i % 2 === 0;
      const result = stepMatch(state, { moveX: 1, moveY, punch }, IDLE_INPUT);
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

    const zeroMatch = createMatch({ seed: 0 });
    const oneMatch = createMatch({ seed: 1 });
    expect(zeroMatch.rngState).toBe(0);
    expect(oneMatch.rngState).toBe(1);

    const seqZero = nextRandom(zeroMatch.rngState);
    const seqOne = nextRandom(oneMatch.rngState);
    expect(seqZero.value).not.toBe(seqOne.value);
    expect(nextRandom(1337)).toEqual(nextRandom(1337));
  });

  it('locks movement, punches, and round countdown during the 1.5s pre-round READY phase and emits bell on unlock', () => {
    let state = createMatch({ seed: 9, readyLockTicks: READY_LOCK_TICKS });
    const startLeftX = state.left.x;
    const startRightX = state.right.x;
    const activeInput: PlayerInput = { moveX: 1, moveY: -1, punch: true };

    const allEvents: MatchEvent[] = [];
    for (let i = 0; i < READY_LOCK_TICKS - 1; i++) {
      const res = stepMatch(state, activeInput, activeInput);
      state = res.state;
      allEvents.push(...res.events);
    }

    expect(state.readyTicksRemaining).toBe(1);
    expect(state.ticksRemaining).toBe(ROUND_DURATION_TICKS);
    expect(state.left.x).toBe(startLeftX);
    expect(state.right.x).toBe(startRightX);
    expect(state.left.punch).toBeNull();
    expect(allEvents).toEqual([]);

    // Final ready tick unlocks combat and emits opening bell
    const unlock = stepMatch(state, activeInput, activeInput);
    expect(unlock.state.readyTicksRemaining).toBe(0);
    expect(unlock.events).toEqual([{ type: 'bell', tick: READY_LOCK_TICKS }]);

    // Next tick moves fighters and starts counting down the 1:00 clock
    const live = stepMatch(unlock.state, activeInput, IDLE_INPUT);
    expect(live.state.ticksRemaining).toBe(ROUND_DURATION_TICKS - 1);
    expect(live.state.left.x).toBeGreaterThan(startLeftX);
  });
});
