export const TICK_RATE = 60;
export const ROUND_DURATION_SECONDS = 60;
export const ROUND_DURATION_TICKS = TICK_RATE * ROUND_DURATION_SECONDS;
export const KO_SCORE = 50;

export const ARENA_WIDTH = 320;
export const ARENA_HEIGHT = 180;

export const RING_BOUNDS = {
  left: 48,
  right: 272,
  top: 28,
  bottom: 152,
} as const;

export const FIGHTER_RADIUS = 10;
export const MIN_FIGHTER_SEPARATION = FIGHTER_RADIUS * 2 + 2;
export const SHOULDER_OFFSET_Y = 9;
export const RESTING_GLOVE_REACH = 10;
export const FULL_PUNCH_REACH = 29;
export const GLOVE_HALF_SIZE = 3;
export const TORSO_HALF_WIDTH = 6;

export const PLAYABLE_BOUNDS = {
  minX: RING_BOUNDS.left + FIGHTER_RADIUS,
  maxX: RING_BOUNDS.right - FIGHTER_RADIUS,
  minY: RING_BOUNDS.top + FIGHTER_RADIUS,
  maxY: RING_BOUNDS.bottom - FIGHTER_RADIUS,
} as const;

const CARDINAL_SPEED = 1.5;
const DIAGONAL_SPEED = 1.0625; // exact binary fraction (~1.5 / sqrt(2)) for deterministic stepping

const PUNCH_WINDUP_TICKS = 3;
const PUNCH_ACTIVE_TICKS = 4;
const PUNCH_RECOVER_TICKS = 7;
const PUNCH_COOLDOWN_TICKS = 4;

export const POWER_PUNCH_MAX_RANGE = 26;
export const JAB_MAX_RANGE = 38;
const GLOVE_BLOCK_TOLERANCE_Y = 4.5;
const HEAD_HIT_TOLERANCE_Y = 11;

const JAB_KNOCKBACK = 6;
const POWER_KNOCKBACK = 10;
const JAB_HIT_STUN_TICKS = 7;
const POWER_HIT_STUN_TICKS = 11;
const ROPE_REBOUND_DISTANCE = 8;
const ROPE_REBOUND_STUN_TICKS = 4;
const ROPE_STUNLOCK_GUARD_TICKS = 20;

export type AxisInput = -1 | 0 | 1;
export type FighterSide = 'left' | 'right';
export type Arm = 'left' | 'right';
export type StreakColor = 'yellow' | 'red' | 'blue';
export type StreakLabel = 'Flurry!' | 'Outclassing!' | 'Dominating!';
export type StreakMilestoneCount = 5 | 10 | 20;

const STREAK_MILESTONES: Readonly<
  Record<
    number,
    {
      readonly streak: StreakMilestoneCount;
      readonly label: StreakLabel;
      readonly color: StreakColor;
    }
  >
> = {
  5: { streak: 5, label: 'Flurry!', color: 'yellow' },
  10: { streak: 10, label: 'Outclassing!', color: 'red' },
  20: { streak: 20, label: 'Dominating!', color: 'blue' },
};

export interface PlayerInput {
  readonly moveX: AxisInput;
  readonly moveY: AxisInput;
  readonly punch: boolean;
}

export const IDLE_INPUT: PlayerInput = {
  moveX: 0,
  moveY: 0,
  punch: false,
};

export interface ActivePunch {
  readonly arm: Arm;
  readonly phase: 'windup' | 'active' | 'recover';
  readonly ticksRemaining: number;
  readonly hasHit: boolean;
  readonly contactReach: number | null;
}

export interface FighterState {
  readonly side: FighterSide;
  readonly x: number;
  readonly y: number;
  readonly score: number;
  readonly hitStreak: number;
  readonly punch: ActivePunch | null;
  readonly punchCooldownTicks: number;
  readonly prevPunchPressed: boolean;
  readonly hitStunTicks: number;
  readonly stunlockGuardTicks: number;
}

export type MatchOutcome =
  | { readonly reason: 'draw' }
  | { readonly reason: 'ko' | 'decision'; readonly winner: FighterSide };

export type MatchEvent =
  | { readonly type: 'punch-thrown'; readonly attacker: FighterSide; readonly arm: Arm; readonly tick: number }
  | {
      readonly type: 'punch-blocked';
      readonly attacker: FighterSide;
      readonly defender: FighterSide;
      readonly arm: Arm;
      readonly x: number;
      readonly y: number;
      readonly tick: number;
    }
  | {
      readonly type: 'punch-landed';
      readonly attacker: FighterSide;
      readonly defender: FighterSide;
      readonly arm: Arm;
      readonly points: 1 | 2;
      readonly kind: 'jab' | 'power';
      readonly x: number;
      readonly y: number;
      readonly tick: number;
    }
  | {
      readonly type: 'rope-bounce';
      readonly fighter: FighterSide;
      readonly wall: 'left' | 'right';
      readonly tick: number;
    }
  | {
      readonly type: 'streak-milestone';
      readonly fighter: FighterSide;
      readonly streak: StreakMilestoneCount;
      readonly label: StreakLabel;
      readonly color: StreakColor;
      readonly x: number;
      readonly y: number;
      readonly tick: number;
    }
  | { readonly type: 'match-ended'; readonly outcome: MatchOutcome; readonly tick: number };

export interface MatchState {
  readonly tick: number;
  readonly ticksRemaining: number;
  readonly status: 'playing' | 'finished';
  readonly outcome: MatchOutcome | null;
  readonly seed: number;
  readonly rngState: number;
  readonly left: FighterState;
  readonly right: FighterState;
}

export interface StepResult {
  readonly state: MatchState;
  readonly events: readonly MatchEvent[];
}

export function getArmOrientation(side: FighterSide): { readonly top: Arm; readonly bottom: Arm } {
  return side === 'left'
    ? { top: 'left', bottom: 'right' }
    : { top: 'right', bottom: 'left' };
}

export function getArmY(fighter: FighterState, arm: Arm): number {
  const arms = getArmOrientation(fighter.side);
  return arm === arms.top ? fighter.y - SHOULDER_OFFSET_Y : fighter.y + SHOULDER_OFFSET_Y;
}

export function getGloveReach(fighter: FighterState, arm: Arm): number {
  if (!fighter.punch || fighter.punch.arm !== arm) {
    return RESTING_GLOVE_REACH;
  }
  switch (fighter.punch.phase) {
    case 'windup':
      return RESTING_GLOVE_REACH - 3;
    case 'active':
      return fighter.punch.contactReach ?? FULL_PUNCH_REACH;
    case 'recover':
      return Math.min(fighter.punch.contactReach ?? FULL_PUNCH_REACH, RESTING_GLOVE_REACH + 8);
  }
}

export function nextRandom(rngState: number): { value: number; nextState: number } {
  const nextState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
  return {
    value: nextState / 0x100000000,
    nextState,
  };
}

export function createMatch(options?: { seed?: number }): MatchState {
  const seed = (options?.seed ?? 1) >>> 0;
  const centerY = (RING_BOUNDS.top + RING_BOUNDS.bottom) / 2;

  return {
    tick: 0,
    ticksRemaining: ROUND_DURATION_TICKS,
    status: 'playing',
    outcome: null,
    seed,
    rngState: seed,
    left: {
      side: 'left',
      x: 118,
      y: centerY,
      score: 0,
      hitStreak: 0,
      punch: null,
      punchCooldownTicks: 0,
      prevPunchPressed: false,
      hitStunTicks: 0,
      stunlockGuardTicks: 0,
    },
    right: {
      side: 'right',
      x: 202,
      y: centerY,
      score: 0,
      hitStreak: 0,
      punch: null,
      punchCooldownTicks: 0,
      prevPunchPressed: false,
      hitStunTicks: 0,
      stunlockGuardTicks: 0,
    },
  };
}

function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function tickFighterTimers(fighter: FighterState): FighterState {
  if (fighter.hitStunTicks === 0 && fighter.stunlockGuardTicks === 0) {
    return fighter;
  }
  return {
    ...fighter,
    hitStunTicks: Math.max(0, fighter.hitStunTicks - 1),
    stunlockGuardTicks: Math.max(0, fighter.stunlockGuardTicks - 1),
  };
}

function moveFighter(fighter: FighterState, input: PlayerInput): FighterState {
  if (fighter.hitStunTicks > 0) {
    return fighter;
  }
  const speed = input.moveX !== 0 && input.moveY !== 0 ? DIAGONAL_SPEED : CARDINAL_SPEED;
  const nextX = clamp(fighter.x + input.moveX * speed, PLAYABLE_BOUNDS.minX, PLAYABLE_BOUNDS.maxX);
  const nextY = clamp(fighter.y + input.moveY * speed, PLAYABLE_BOUNDS.minY, PLAYABLE_BOUNDS.maxY);

  return {
    ...fighter,
    x: nextX,
    y: nextY,
  };
}

function resolveFighterSeparation(
  prevLeft: FighterState,
  prevRight: FighterState,
  movedLeft: FighterState,
  movedRight: FighterState,
): { left: FighterState; right: FighterState } {
  if (movedRight.x >= movedLeft.x + MIN_FIGHTER_SEPARATION) {
    return { left: movedLeft, right: movedRight };
  }

  const leftAdvanced = movedLeft.x > prevLeft.x;
  const rightAdvanced = movedRight.x < prevRight.x;

  let nextLeftX = movedLeft.x;
  let nextRightX = movedRight.x;

  if (leftAdvanced && !rightAdvanced) {
    // Stop left mover at stationary right opponent's boundary without shoving them
    nextLeftX = clamp(
      movedRight.x - MIN_FIGHTER_SEPARATION,
      PLAYABLE_BOUNDS.minX,
      PLAYABLE_BOUNDS.maxX - MIN_FIGHTER_SEPARATION,
    );
  } else if (rightAdvanced && !leftAdvanced) {
    // Stop right mover at stationary left opponent's boundary without shoving them
    nextRightX = clamp(
      movedLeft.x + MIN_FIGHTER_SEPARATION,
      PLAYABLE_BOUNDS.minX + MIN_FIGHTER_SEPARATION,
      PLAYABLE_BOUNDS.maxX,
    );
  } else {
    const overlap = movedLeft.x + MIN_FIGHTER_SEPARATION - movedRight.x;
    const half = overlap / 2;
    nextLeftX = clamp(
      movedLeft.x - half,
      PLAYABLE_BOUNDS.minX,
      PLAYABLE_BOUNDS.maxX - MIN_FIGHTER_SEPARATION,
    );
    nextRightX = clamp(
      movedRight.x + half,
      PLAYABLE_BOUNDS.minX + MIN_FIGHTER_SEPARATION,
      PLAYABLE_BOUNDS.maxX,
    );
  }

  if (nextRightX - nextLeftX < MIN_FIGHTER_SEPARATION) {
    if (nextLeftX <= PLAYABLE_BOUNDS.minX) {
      nextRightX = nextLeftX + MIN_FIGHTER_SEPARATION;
    } else {
      nextLeftX = nextRightX - MIN_FIGHTER_SEPARATION;
    }
  }

  return {
    left: { ...movedLeft, x: nextLeftX },
    right: { ...movedRight, x: nextRightX },
  };
}

function selectAutoArm(attacker: FighterState, defender: FighterState): Arm {
  const arms = getArmOrientation(attacker.side);
  return defender.y > attacker.y ? arms.bottom : arms.top;
}

function advancePunch(
  fighter: FighterState,
  opponent: FighterState,
  input: PlayerInput,
  tick: number,
  events: MatchEvent[],
): FighterState {
  const nextCooldown = Math.max(0, fighter.punchCooldownTicks - 1);
  let punch = fighter.punch;
  let cooldown = nextCooldown;

  if (punch !== null) {
    const remaining = punch.ticksRemaining - 1;
    if (remaining > 0) {
      punch = { ...punch, ticksRemaining: remaining };
    } else if (punch.phase === 'windup') {
      punch = { ...punch, phase: 'active', ticksRemaining: PUNCH_ACTIVE_TICKS };
    } else if (punch.phase === 'active') {
      punch = { ...punch, phase: 'recover', ticksRemaining: PUNCH_RECOVER_TICKS };
    } else {
      punch = null;
      cooldown = PUNCH_COOLDOWN_TICKS;
    }
  } else if (
    fighter.hitStunTicks === 0 &&
    input.punch &&
    !fighter.prevPunchPressed &&
    cooldown === 0
  ) {
    const arm = selectAutoArm(fighter, opponent);
    punch = {
      arm,
      phase: 'windup',
      ticksRemaining: PUNCH_WINDUP_TICKS,
      hasHit: false,
      contactReach: null,
    };
    events.push({ type: 'punch-thrown', attacker: fighter.side, arm, tick });
  }

  return {
    ...fighter,
    punch,
    punchCooldownTicks: cooldown,
    prevPunchPressed: input.punch,
  };
}

function evaluatePunchHit(
  attacker: FighterState,
  defender: FighterState,
  tick: number,
  events: MatchEvent[],
): { attacker: FighterState; defender: FighterState } {
  if (!attacker.punch || attacker.punch.phase !== 'active' || attacker.punch.hasHit) {
    return { attacker, defender };
  }

  const facing = attacker.side === 'left' ? 1 : -1;
  const dx = attacker.side === 'left' ? defender.x - attacker.x : attacker.x - defender.x;
  if (dx <= 0) {
    return { attacker, defender };
  }

  const punchY = getArmY(attacker, attacker.punch.arm);

  // Check passive & active glove-line collisions first so punches stop on contact with the foe's gloves
  let closestBlockReach: number | null = null;
  for (const defArm of ['left', 'right'] as const) {
    const defGloveY = getArmY(defender, defArm);
    if (Math.abs(punchY - defGloveY) > GLOVE_BLOCK_TOLERANCE_Y) {
      continue;
    }

    const defGloveReach = getGloveReach(defender, defArm);
    const contactReach = dx - defGloveReach - GLOVE_HALF_SIZE * 2;
    if (contactReach <= FULL_PUNCH_REACH) {
      const clampedReach = clamp(contactReach, RESTING_GLOVE_REACH, FULL_PUNCH_REACH);
      if (closestBlockReach === null || clampedReach < closestBlockReach) {
        closestBlockReach = clampedReach;
      }
    }
  }

  if (closestBlockReach !== null) {
    events.push({
      type: 'punch-blocked',
      attacker: attacker.side,
      defender: defender.side,
      arm: attacker.punch.arm,
      x: attacker.x + facing * (closestBlockReach + GLOVE_HALF_SIZE),
      y: punchY,
      tick,
    });

    return {
      attacker: {
        ...attacker,
        punch: { ...attacker.punch, hasHit: true, contactReach: closestBlockReach },
      },
      defender,
    };
  }

  const dy = Math.abs(punchY - defender.y);
  if (dx > JAB_MAX_RANGE || dy > HEAD_HIT_TOLERANCE_Y) {
    return { attacker, defender };
  }

  const contactReach = clamp(
    dx - TORSO_HALF_WIDTH - GLOVE_HALF_SIZE,
    RESTING_GLOVE_REACH,
    FULL_PUNCH_REACH,
  );
  const impactX = attacker.x + facing * (contactReach + GLOVE_HALF_SIZE);
  const isPower = dx <= POWER_PUNCH_MAX_RANGE;
  const points: 1 | 2 = isPower ? 2 : 1;
  const kind: 'jab' | 'power' = isPower ? 'power' : 'jab';

  events.push({
    type: 'punch-landed',
    attacker: attacker.side,
    defender: defender.side,
    arm: attacker.punch.arm,
    points,
    kind,
    x: impactX,
    y: punchY,
    tick,
  });

  const nextAttackerStreak = attacker.hitStreak + 1;
  const milestone = STREAK_MILESTONES[nextAttackerStreak];
  if (milestone) {
    events.push({
      type: 'streak-milestone',
      fighter: attacker.side,
      streak: milestone.streak,
      label: milestone.label,
      color: milestone.color,
      x: impactX,
      y: punchY,
      tick,
    });
  }

  const knockback = isPower ? POWER_KNOCKBACK : JAB_KNOCKBACK;
  const rawDefenderX = defender.x + facing * knockback;
  const hitRightRope = facing > 0 && rawDefenderX >= PLAYABLE_BOUNDS.maxX;
  const hitLeftRope = facing < 0 && rawDefenderX <= PLAYABLE_BOUNDS.minX;

  let nextAttackerX = attacker.x;
  let nextDefenderX: number;
  let nextHitStunTicks: number;
  let nextStunlockGuardTicks = defender.stunlockGuardTicks;

  if (hitRightRope || hitLeftRope) {
    const wall = hitRightRope ? 'right' : 'left';
    events.push({
      type: 'rope-bounce',
      fighter: defender.side,
      wall,
      tick,
    });

    nextDefenderX = hitRightRope
      ? PLAYABLE_BOUNDS.maxX - ROPE_REBOUND_DISTANCE
      : PLAYABLE_BOUNDS.minX + ROPE_REBOUND_DISTANCE;

    // Give rebounding boxer breathing room by nudging attacker back if overlapping
    if (hitRightRope && nextDefenderX - nextAttackerX < MIN_FIGHTER_SEPARATION) {
      nextAttackerX = clamp(
        nextDefenderX - MIN_FIGHTER_SEPARATION,
        PLAYABLE_BOUNDS.minX,
        PLAYABLE_BOUNDS.maxX - MIN_FIGHTER_SEPARATION,
      );
    } else if (hitLeftRope && nextAttackerX - nextDefenderX < MIN_FIGHTER_SEPARATION) {
      nextAttackerX = clamp(
        nextDefenderX + MIN_FIGHTER_SEPARATION,
        PLAYABLE_BOUNDS.minX + MIN_FIGHTER_SEPARATION,
        PLAYABLE_BOUNDS.maxX,
      );
    }

    nextHitStunTicks = defender.stunlockGuardTicks > 0 ? 0 : ROPE_REBOUND_STUN_TICKS;
    nextStunlockGuardTicks = ROPE_STUNLOCK_GUARD_TICKS;
  } else {
    nextDefenderX = clamp(rawDefenderX, PLAYABLE_BOUNDS.minX, PLAYABLE_BOUNDS.maxX);
    nextHitStunTicks =
      defender.stunlockGuardTicks > 0
        ? 0
        : isPower
          ? POWER_HIT_STUN_TICKS
          : JAB_HIT_STUN_TICKS;
  }

  const nextDefenderPunch =
    nextHitStunTicks > 0 && defender.punch?.phase === 'windup' ? null : defender.punch;

  return {
    attacker: {
      ...attacker,
      x: nextAttackerX,
      score: Math.min(KO_SCORE, attacker.score + points),
      hitStreak: nextAttackerStreak,
      punch: { ...attacker.punch, hasHit: true, contactReach },
    },
    defender: {
      ...defender,
      x: nextDefenderX,
      hitStreak: 0,
      punch: nextDefenderPunch,
      hitStunTicks: nextHitStunTicks,
      stunlockGuardTicks: nextStunlockGuardTicks,
    },
  };
}

function resolveOutcome(
  left: FighterState,
  right: FighterState,
  ticksRemaining: number,
): MatchOutcome | null {
  const leftKo = left.score >= KO_SCORE;
  const rightKo = right.score >= KO_SCORE;

  if (leftKo && rightKo) {
    return { reason: 'draw' };
  }
  if (leftKo) {
    return { winner: 'left', reason: 'ko' };
  }
  if (rightKo) {
    return { winner: 'right', reason: 'ko' };
  }

  if (ticksRemaining <= 0) {
    if (left.score > right.score) {
      return { winner: 'left', reason: 'decision' };
    }
    if (right.score > left.score) {
      return { winner: 'right', reason: 'decision' };
    }
    return { reason: 'draw' };
  }

  return null;
}

export function stepMatch(
  state: MatchState,
  leftInput: PlayerInput,
  rightInput: PlayerInput,
): StepResult {
  if (state.status === 'finished') {
    return { state, events: [] };
  }

  const events: MatchEvent[] = [];
  const nextTick = state.tick + 1;
  const nextTicksRemaining = Math.max(0, state.ticksRemaining - 1);

  const timedLeft = tickFighterTimers(state.left);
  const timedRight = tickFighterTimers(state.right);

  const movedLeft = moveFighter(timedLeft, leftInput);
  const movedRight = moveFighter(timedRight, rightInput);
  const separated = resolveFighterSeparation(timedLeft, timedRight, movedLeft, movedRight);

  let left = advancePunch(separated.left, separated.right, leftInput, nextTick, events);
  let right = advancePunch(separated.right, separated.left, rightInput, nextTick, events);

  const leftAttack = evaluatePunchHit(left, right, nextTick, events);
  left = leftAttack.attacker;
  right = leftAttack.defender;

  const rightAttack = evaluatePunchHit(right, left, nextTick, events);
  right = rightAttack.attacker;
  left = rightAttack.defender;

  const outcome = resolveOutcome(left, right, nextTicksRemaining);
  if (outcome !== null) {
    events.push({ type: 'match-ended', outcome, tick: nextTick });
  }

  return {
    state: {
      ...state,
      tick: nextTick,
      ticksRemaining: nextTicksRemaining,
      status: outcome !== null ? 'finished' : 'playing',
      outcome,
      left,
      right,
    },
    events,
  };
}
