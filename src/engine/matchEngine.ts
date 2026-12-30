export const TICK_RATE = 60;
export const ROUND_DURATION_SECONDS = 60;
export const ROUND_DURATION_TICKS = TICK_RATE * ROUND_DURATION_SECONDS;
export const READY_LOCK_TICKS = Math.round(TICK_RATE * 1.5); // 1.5s pre-round lock
export const KO_SCORE = 50;

export const ARENA_WIDTH = 200;
export const ARENA_HEIGHT = 200;

export const RING_BOUNDS = {
  left: 22,
  right: 178,
  top: 22,
  bottom: 178,
} as const;

export const FIGHTER_RADIUS = 11;
export const FIGHTER_VERTICAL_RADIUS = 16;
export const MIN_FIGHTER_SEPARATION = FIGHTER_RADIUS * 2 + 2;
export const MIN_VERTICAL_SEPARATION = 32;
export const SHOULDER_OFFSET_Y = 13;
export const RESTING_GLOVE_REACH = 11;
export const FULL_PUNCH_REACH = 30;
export const GLOVE_HALF_SIZE = 4;
export const TORSO_HALF_WIDTH = 7;

export const PLAYABLE_BOUNDS = {
  minX: RING_BOUNDS.left + FIGHTER_RADIUS,
  maxX: RING_BOUNDS.right - FIGHTER_RADIUS,
  minY: RING_BOUNDS.top + FIGHTER_VERTICAL_RADIUS,
  maxY: RING_BOUNDS.bottom - FIGHTER_VERTICAL_RADIUS,
} as const;

const CARDINAL_SPEED = 1.5;
const DIAGONAL_SPEED = 1.0625; // exact binary fraction (~1.5 / sqrt(2)) for deterministic stepping

const PUNCH_WINDUP_TICKS = 3;
const PUNCH_ACTIVE_TICKS = 4;
const PUNCH_RECOVER_TICKS = 7;
const PUNCH_COOLDOWN_TICKS = 4;

export const POWER_PUNCH_MAX_RANGE = 28;
export const JAB_MAX_RANGE = 40;
export const GLOVE_BLOCK_TOLERANCE_Y = 6.5;
const HEAD_HIT_TOLERANCE_Y = 13;

const KNOCKBACK_SLIDE_TICKS = 6;
const JAB_KNOCKBACK_VX = 3.0; // 18px back over 6 ticks
const JAB_KNOCKBACK_VY = 2.75; // 16.5px inward snap over 6 ticks
const POWER_KNOCKBACK_VX = 4.0; // 24px back over 6 ticks
const POWER_KNOCKBACK_VY = 3.25; // 19.5px inward snap over 6 ticks
const JAB_HIT_STUN_TICKS = 7;
const POWER_HIT_STUN_TICKS = 11;
const ROPE_REBOUND_DISTANCE = 2;
const ROPE_REBOUND_STUN_TICKS = 4;
const ROPE_STUNLOCK_GUARD_TICKS = 20;

export type RopeWall = 'left' | 'right' | 'top' | 'bottom';

export type AxisInput = -1 | 0 | 1;
export type FacingDirection = -1 | 1;
export type FighterSide = 'left' | 'right';
export type Arm = 'left' | 'right';
export type StreakColor = 'yellow' | 'red' | 'blue';
export type StreakLabel = 'Flurry!' | 'Outclassing!' | 'Dominating!';
export type StreakMilestoneCount = 5 | 10 | 20;

export interface StreakCallout {
  readonly label: StreakLabel;
  readonly color: StreakColor;
}

interface StreakMilestoneDefinition extends StreakCallout {
  readonly streak: StreakMilestoneCount;
}

const STREAK_MILESTONES: Readonly<Record<number, StreakMilestoneDefinition>> = {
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
  readonly hasResolved: boolean;
  readonly contactReach: number | null;
}

export interface ActiveKnockback {
  readonly vx: number;
  readonly vy: number;
  readonly ticksRemaining: number;
}

export interface FighterState {
  readonly side: FighterSide;
  readonly facing: FacingDirection;
  readonly x: number;
  readonly y: number;
  readonly score: number;
  readonly hitStreak: number;
  readonly punch: ActivePunch | null;
  readonly punchCooldownTicks: number;
  readonly prevPunchPressed: boolean;
  readonly hitStunTicks: number;
  readonly stunlockGuardTicks: number;
  readonly knockback: ActiveKnockback | null;
}

export type MatchOutcome =
  | { readonly reason: 'draw' }
  | { readonly reason: 'ko' | 'decision'; readonly winner: FighterSide };

export type MatchEvent =
  | { readonly type: 'bell'; readonly tick: number }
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
      readonly wall: RopeWall;
      readonly tick: number;
    }
  | ({
      readonly type: 'streak-milestone';
      readonly fighter: FighterSide;
      readonly streak: StreakMilestoneCount;
      readonly x: number;
      readonly y: number;
      readonly tick: number;
    } & StreakCallout)
  | { readonly type: 'match-ended'; readonly outcome: MatchOutcome; readonly tick: number };

export interface MatchState {
  readonly tick: number;
  readonly readyTicksRemaining: number;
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

export function getArmOrientation(facing: FacingDirection): { readonly top: Arm; readonly bottom: Arm } {
  return facing === 1
    ? { top: 'left', bottom: 'right' }
    : { top: 'right', bottom: 'left' };
}

export function getArmY(fighter: FighterState, arm: Arm): number {
  const arms = getArmOrientation(fighter.facing);
  return arm === arms.top ? fighter.y - SHOULDER_OFFSET_Y : fighter.y + SHOULDER_OFFSET_Y;
}

export function selectAutoArm(attacker: FighterState, defender: FighterState): Arm {
  const arms = getArmOrientation(attacker.facing);
  return defender.y > attacker.y ? arms.bottom : arms.top;
}

export function isAlignedThroughGuard(attacker: FighterState, defender: FighterState): boolean {
  const armY = getArmY(attacker, selectAutoArm(attacker, defender));
  // Resting gloves sit at defender.y ± SHOULDER_OFFSET_Y and block inclusively at <= GLOVE_BLOCK_TOLERANCE_Y,
  // so the open chin gap is strictly < SHOULDER_OFFSET_Y - GLOVE_BLOCK_TOLERANCE_Y (= 4.5).
  return Math.abs(armY - defender.y) < SHOULDER_OFFSET_Y - GLOVE_BLOCK_TOLERANCE_Y;
}

export function isPowerPunchRange(attacker: FighterState, defender: FighterState): boolean {
  const dx = (defender.x - attacker.x) * attacker.facing;
  return dx > 0 && dx <= POWER_PUNCH_MAX_RANGE;
}

export function canStartPunch(fighter: FighterState): boolean {
  return (
    fighter.hitStunTicks === 0 &&
    fighter.knockback === null &&
    fighter.punch === null &&
    fighter.punchCooldownTicks <= 1 &&
    !fighter.prevPunchPressed
  );
}

function getRawGloveReach(fighter: FighterState, arm: Arm): number {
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

export function getGloveReach(
  fighter: FighterState,
  arm: Arm,
  opponent?: FighterState,
): number {
  const rawReach = getRawGloveReach(fighter, arm);
  if (!opponent || !fighter.punch || fighter.punch.arm !== arm || fighter.punch.phase === 'windup') {
    return rawReach;
  }

  const dx = (opponent.x - fighter.x) * fighter.facing;
  if (dx <= 0) {
    return rawReach;
  }

  const punchY = getArmY(fighter, arm);
  let maxAllowedReach = rawReach;

  // Never visually penetrate a blocking glove or the opponent's torso as fighters close distance
  for (const defArm of ['left', 'right'] as const) {
    const defGloveY = getArmY(opponent, defArm);
    if (Math.abs(punchY - defGloveY) <= GLOVE_BLOCK_TOLERANCE_Y) {
      const defReach = getRawGloveReach(opponent, defArm);
      if (dx - defReach >= 0) {
        const gloveStop = Math.max(RESTING_GLOVE_REACH, dx - defReach - GLOVE_HALF_SIZE * 2);
        maxAllowedReach = Math.min(maxAllowedReach, gloveStop);
      }
    }
  }

  if (Math.abs(punchY - opponent.y) <= HEAD_HIT_TOLERANCE_Y) {
    const torsoStop = Math.max(RESTING_GLOVE_REACH, dx - TORSO_HALF_WIDTH - GLOVE_HALF_SIZE);
    maxAllowedReach = Math.min(maxAllowedReach, torsoStop);
  }

  return maxAllowedReach;
}

export function nextRandom(rngState: number): { value: number; nextState: number } {
  const nextState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
  return {
    value: nextState / 0x100000000,
    nextState,
  };
}

export function createMatch(options?: { seed?: number; readyLockTicks?: number }): MatchState {
  const seed = (options?.seed ?? 1) >>> 0;
  const readyTicksRemaining = Math.max(0, Math.floor(options?.readyLockTicks ?? 0));
  const centerY = (RING_BOUNDS.top + RING_BOUNDS.bottom) / 2;

  return {
    tick: 0,
    readyTicksRemaining,
    ticksRemaining: ROUND_DURATION_TICKS,
    status: 'playing',
    outcome: null,
    seed,
    rngState: seed,
    left: {
      side: 'left',
      facing: 1,
      x: 72,
      y: centerY,
      score: 0,
      hitStreak: 0,
      punch: null,
      punchCooldownTicks: 0,
      prevPunchPressed: false,
      hitStunTicks: 0,
      stunlockGuardTicks: 0,
      knockback: null,
    },
    right: {
      side: 'right',
      facing: -1,
      x: 128,
      y: centerY,
      score: 0,
      hitStreak: 0,
      punch: null,
      punchCooldownTicks: 0,
      prevPunchPressed: false,
      hitStunTicks: 0,
      stunlockGuardTicks: 0,
      knockback: null,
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
  if (fighter.hitStunTicks > 0 || fighter.knockback !== null) {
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

function resolveAxisOverlap(
  prevA: number,
  prevB: number,
  movedA: number,
  movedB: number,
  minSep: number,
  minBound: number,
  maxBound: number,
): { a: number; b: number } {
  const aIsLower = prevA <= prevB;
  const lowPrev = aIsLower ? prevA : prevB;
  const highPrev = aIsLower ? prevB : prevA;
  const lowMoved = aIsLower ? movedA : movedB;
  const highMoved = aIsLower ? movedB : movedA;

  if (highMoved >= lowMoved + minSep) {
    return { a: movedA, b: movedB };
  }

  const lowAdvanced = lowMoved > lowPrev;
  const highAdvanced = highMoved < highPrev;

  let nextLow = lowMoved;
  let nextHigh = highMoved;

  if (lowAdvanced && !highAdvanced) {
    nextLow = clamp(highMoved - minSep, minBound, maxBound - minSep);
  } else if (highAdvanced && !lowAdvanced) {
    nextHigh = clamp(lowMoved + minSep, minBound + minSep, maxBound);
  } else {
    const overlap = lowMoved + minSep - highMoved;
    const half = overlap / 2;
    nextLow = clamp(lowMoved - half, minBound, maxBound - minSep);
    nextHigh = clamp(highMoved + half, minBound + minSep, maxBound);
  }

  if (nextHigh - nextLow < minSep) {
    if (nextLow <= minBound) {
      nextHigh = nextLow + minSep;
    } else {
      nextLow = nextHigh - minSep;
    }
  }

  return aIsLower ? { a: nextLow, b: nextHigh } : { a: nextHigh, b: nextLow };
}

function resolveFighterSeparation(
  prevLeft: FighterState,
  prevRight: FighterState,
  movedLeft: FighterState,
  movedRight: FighterState,
): { left: FighterState; right: FighterState } {
  const dxAbs = Math.abs(movedLeft.x - movedRight.x);
  const dyAbs = Math.abs(movedLeft.y - movedRight.y);

  // When vertically clear (above/below opponent) or horizontally clear, boxers pass freely to switch sides
  if (dxAbs >= MIN_FIGHTER_SEPARATION || dyAbs >= MIN_VERTICAL_SEPARATION) {
    return { left: movedLeft, right: movedRight };
  }

  const wasSeparatedX = Math.abs(prevLeft.x - prevRight.x) >= MIN_FIGHTER_SEPARATION;
  const wasSeparatedY = Math.abs(prevLeft.y - prevRight.y) >= MIN_VERTICAL_SEPARATION;
  const overlapX = MIN_FIGHTER_SEPARATION - dxAbs;
  const overlapY = MIN_VERTICAL_SEPARATION - dyAbs;

  const resolveY = (wasSeparatedY && !wasSeparatedX) || (!wasSeparatedX && !wasSeparatedY && overlapY < overlapX);

  if (resolveY) {
    const { a, b } = resolveAxisOverlap(
      prevLeft.y,
      prevRight.y,
      movedLeft.y,
      movedRight.y,
      MIN_VERTICAL_SEPARATION,
      PLAYABLE_BOUNDS.minY,
      PLAYABLE_BOUNDS.maxY,
    );
    return {
      left: { ...movedLeft, y: a },
      right: { ...movedRight, y: b },
    };
  }

  const { a, b } = resolveAxisOverlap(
    prevLeft.x,
    prevRight.x,
    movedLeft.x,
    movedRight.x,
    MIN_FIGHTER_SEPARATION,
    PLAYABLE_BOUNDS.minX,
    PLAYABLE_BOUNDS.maxX,
  );
  return {
    left: { ...movedLeft, x: a },
    right: { ...movedRight, x: b },
  };
}

function syncFacing(
  left: FighterState,
  right: FighterState,
): { left: FighterState; right: FighterState } {
  if (right.x > left.x) {
    if (left.facing === 1 && right.facing === -1) return { left, right };
    return { left: { ...left, facing: 1 }, right: { ...right, facing: -1 } };
  }
  if (left.x > right.x) {
    if (left.facing === -1 && right.facing === 1) return { left, right };
    return { left: { ...left, facing: -1 }, right: { ...right, facing: 1 } };
  }
  return { left, right };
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
    fighter.knockback === null &&
    input.punch &&
    !fighter.prevPunchPressed &&
    cooldown === 0
  ) {
    const arm = selectAutoArm(fighter, opponent);
    punch = {
      arm,
      phase: 'windup',
      ticksRemaining: PUNCH_WINDUP_TICKS,
      hasResolved: false,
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

type AttackEvaluation =
  | { readonly type: 'none' }
  | { readonly type: 'blocked'; readonly arm: Arm; readonly contactReach: number; readonly x: number; readonly y: number }
  | {
      readonly type: 'landed';
      readonly arm: Arm;
      readonly points: 1 | 2;
      readonly kind: 'jab' | 'power';
      readonly contactReach: number;
      readonly x: number;
      readonly y: number;
    };

function evaluateAttackAgainstSnapshot(
  attacker: FighterState,
  defender: FighterState,
): AttackEvaluation {
  if (!attacker.punch || attacker.punch.phase !== 'active' || attacker.punch.hasResolved) {
    return { type: 'none' };
  }

  const facing = attacker.facing;
  const dx = (defender.x - attacker.x) * facing;
  if (dx <= 0) {
    return { type: 'none' };
  }

  const punchY = getArmY(attacker, attacker.punch.arm);

  // Check passive & active glove-line collisions first (only for defender gloves in front of attacker)
  let closestBlockReach: number | null = null;
  for (const defArm of ['left', 'right'] as const) {
    const defGloveY = getArmY(defender, defArm);
    if (Math.abs(punchY - defGloveY) > GLOVE_BLOCK_TOLERANCE_Y) {
      continue;
    }

    const defIsMutualActivePunch =
      defender.punch !== null &&
      defender.punch.arm === defArm &&
      defender.punch.phase === 'active' &&
      !defender.punch.hasResolved;

    const rawContactReach = defIsMutualActivePunch
      ? (dx - GLOVE_HALF_SIZE * 2) / 2
      : dx - getRawGloveReach(defender, defArm) - GLOVE_HALF_SIZE * 2;

    const defGloveFrontDist = defIsMutualActivePunch
      ? dx / 2
      : dx - getRawGloveReach(defender, defArm);

    if (defGloveFrontDist < 0) {
      continue;
    }

    if (rawContactReach <= FULL_PUNCH_REACH) {
      const clampedReach = clamp(rawContactReach, RESTING_GLOVE_REACH, FULL_PUNCH_REACH);
      if (closestBlockReach === null || clampedReach < closestBlockReach) {
        closestBlockReach = clampedReach;
      }
    }
  }

  if (closestBlockReach !== null) {
    return {
      type: 'blocked',
      arm: attacker.punch.arm,
      contactReach: closestBlockReach,
      x: attacker.x + facing * (closestBlockReach + GLOVE_HALF_SIZE),
      y: punchY,
    };
  }

  const dy = Math.abs(punchY - defender.y);
  if (dx > JAB_MAX_RANGE || dy > HEAD_HIT_TOLERANCE_Y) {
    return { type: 'none' };
  }

  const contactReach = clamp(
    dx - TORSO_HALF_WIDTH - GLOVE_HALF_SIZE,
    RESTING_GLOVE_REACH,
    FULL_PUNCH_REACH,
  );
  const isPower = isPowerPunchRange(attacker, defender);

  return {
    type: 'landed',
    arm: attacker.punch.arm,
    points: isPower ? 2 : 1,
    kind: isPower ? 'power' : 'jab',
    contactReach,
    x: attacker.x + facing * (contactReach + GLOVE_HALF_SIZE),
    y: punchY,
  };
}

function applyKnockbackStep(
  fighter: FighterState,
  opponent: FighterState,
  tick: number,
  events: MatchEvent[],
): { fighter: FighterState; opponentX: number } {
  const kb = fighter.knockback;
  if (kb === null) {
    return { fighter, opponentX: opponent.x };
  }

  const rawX = fighter.x + kb.vx;
  const rawY = fighter.y + kb.vy;

  const hitRightRope = kb.vx > 0 && rawX >= PLAYABLE_BOUNDS.maxX;
  const hitLeftRope = kb.vx < 0 && rawX <= PLAYABLE_BOUNDS.minX;
  const hitTopRope = kb.vy < 0 && rawY <= PLAYABLE_BOUNDS.minY;
  const hitBottomRope = kb.vy > 0 && rawY >= PLAYABLE_BOUNDS.maxY;

  let nextX = clamp(rawX, PLAYABLE_BOUNDS.minX, PLAYABLE_BOUNDS.maxX);
  let nextY = clamp(rawY, PLAYABLE_BOUNDS.minY, PLAYABLE_BOUNDS.maxY);
  let nextVx = kb.vx;
  let nextVy = kb.vy;
  let nextOpponentX = opponent.x;
  let nextHitStunTicks = fighter.hitStunTicks;
  let nextStunlockGuardTicks = fighter.stunlockGuardTicks;

  if (hitRightRope || hitLeftRope) {
    const wall: RopeWall = hitRightRope ? 'right' : 'left';
    events.push({ type: 'rope-bounce', fighter: fighter.side, wall, tick });

    nextX = hitRightRope
      ? PLAYABLE_BOUNDS.maxX - ROPE_REBOUND_DISTANCE
      : PLAYABLE_BOUNDS.minX + ROPE_REBOUND_DISTANCE;
    nextVx = 0;

    if (Math.abs(nextY - opponent.y) < MIN_VERTICAL_SEPARATION) {
      if (hitRightRope && opponent.x <= nextX && nextX - nextOpponentX < MIN_FIGHTER_SEPARATION) {
        nextOpponentX = clamp(
          nextX - MIN_FIGHTER_SEPARATION,
          PLAYABLE_BOUNDS.minX,
          PLAYABLE_BOUNDS.maxX - MIN_FIGHTER_SEPARATION,
        );
      } else if (hitLeftRope && opponent.x >= nextX && nextOpponentX - nextX < MIN_FIGHTER_SEPARATION) {
        nextOpponentX = clamp(
          nextX + MIN_FIGHTER_SEPARATION,
          PLAYABLE_BOUNDS.minX + MIN_FIGHTER_SEPARATION,
          PLAYABLE_BOUNDS.maxX,
        );
      }
    }

    nextHitStunTicks =
      fighter.stunlockGuardTicks > 0 ? 0 : Math.min(nextHitStunTicks, ROPE_REBOUND_STUN_TICKS);
    nextStunlockGuardTicks = ROPE_STUNLOCK_GUARD_TICKS;
  }

  if (hitTopRope || hitBottomRope) {
    const wall: RopeWall = hitTopRope ? 'top' : 'bottom';
    events.push({ type: 'rope-bounce', fighter: fighter.side, wall, tick });
    nextY = hitTopRope ? PLAYABLE_BOUNDS.minY : PLAYABLE_BOUNDS.maxY;
    nextVy = 0;
  }

  const remaining = kb.ticksRemaining - 1;
  const nextKnockback: ActiveKnockback | null =
    remaining > 0 && (nextVx !== 0 || nextVy !== 0)
      ? { vx: nextVx, vy: nextVy, ticksRemaining: remaining }
      : null;

  return {
    fighter: {
      ...fighter,
      x: nextX,
      y: nextY,
      hitStunTicks: nextHitStunTicks,
      stunlockGuardTicks: nextStunlockGuardTicks,
      knockback: nextKnockback,
    },
    opponentX: nextOpponentX,
  };
}

function applyKnockbackAndStun(
  attacker: FighterState,
  defender: FighterState,
  arm: Arm,
  kind: 'jab' | 'power',
  tick: number,
  events: MatchEvent[],
): { attackerX: number; defender: FighterState } {
  const facing = attacker.facing;
  const arms = getArmOrientation(attacker.facing);
  // Top arm sweeps inward from top -> snaps defender back & DOWN (+1);
  // bottom arm sweeps inward from bottom -> snaps defender back & UP (-1), enabling Atari 2600 rope ping-pong combos
  const verticalDir = arm === arms.top ? 1 : -1;

  const vx = facing * (kind === 'power' ? POWER_KNOCKBACK_VX : JAB_KNOCKBACK_VX);
  const vy = verticalDir * (kind === 'power' ? POWER_KNOCKBACK_VY : JAB_KNOCKBACK_VY);

  const initialHitStun =
    defender.stunlockGuardTicks > 0
      ? 0
      : kind === 'power'
        ? POWER_HIT_STUN_TICKS
        : JAB_HIT_STUN_TICKS;

  const nextDefenderPunch =
    initialHitStun > 0 && defender.punch?.phase === 'windup' ? null : defender.punch;

  const stunnedDefender: FighterState = {
    ...defender,
    punch: nextDefenderPunch,
    hitStunTicks: initialHitStun,
    knockback: { vx, vy, ticksRemaining: KNOCKBACK_SLIDE_TICKS },
  };

  // Apply the first tick of directional knockback immediately on the impact frame
  const stepped = applyKnockbackStep(stunnedDefender, attacker, tick, events);
  return {
    attackerX: stepped.opponentX,
    defender: stepped.fighter,
  };
}

function resolveSimultaneousAttacks(
  leftSnap: FighterState,
  rightSnap: FighterState,
  tick: number,
  events: MatchEvent[],
): { left: FighterState; right: FighterState } {
  const leftEval = evaluateAttackAgainstSnapshot(leftSnap, rightSnap);
  const rightEval = evaluateAttackAgainstSnapshot(rightSnap, leftSnap);

  let left = leftSnap;
  let right = rightSnap;

  if (leftEval.type === 'blocked' && left.punch) {
    events.push({
      type: 'punch-blocked',
      attacker: 'left',
      defender: 'right',
      arm: leftEval.arm,
      x: leftEval.x,
      y: leftEval.y,
      tick,
    });
    left = {
      ...left,
      punch: { ...left.punch, hasResolved: true, contactReach: leftEval.contactReach },
    };
  }

  if (rightEval.type === 'blocked' && right.punch) {
    events.push({
      type: 'punch-blocked',
      attacker: 'right',
      defender: 'left',
      arm: rightEval.arm,
      x: rightEval.x,
      y: rightEval.y,
      tick,
    });
    right = {
      ...right,
      punch: { ...right.punch, hasResolved: true, contactReach: rightEval.contactReach },
    };
  }

  const leftLanded = leftEval.type === 'landed';
  const rightLanded = rightEval.type === 'landed';

  if (leftLanded && left.punch) {
    events.push({
      type: 'punch-landed',
      attacker: 'left',
      defender: 'right',
      arm: leftEval.arm,
      points: leftEval.points,
      kind: leftEval.kind,
      x: leftEval.x,
      y: leftEval.y,
      tick,
    });
    left = {
      ...left,
      score: Math.min(KO_SCORE, left.score + leftEval.points),
      punch: { ...left.punch, hasResolved: true, contactReach: leftEval.contactReach },
    };
  }

  if (rightLanded && right.punch) {
    events.push({
      type: 'punch-landed',
      attacker: 'right',
      defender: 'left',
      arm: rightEval.arm,
      points: rightEval.points,
      kind: rightEval.kind,
      x: rightEval.x,
      y: rightEval.y,
      tick,
    });
    right = {
      ...right,
      score: Math.min(KO_SCORE, right.score + rightEval.points),
      punch: { ...right.punch, hasResolved: true, contactReach: rightEval.contactReach },
    };
  }

  // Symmetric streak updates: a mutual trade resets both unanswered streaks to 0
  if (leftLanded && rightLanded) {
    left = { ...left, hitStreak: 0 };
    right = { ...right, hitStreak: 0 };
  } else if (leftLanded) {
    const nextStreak = left.hitStreak + 1;
    left = { ...left, hitStreak: nextStreak };
    right = { ...right, hitStreak: 0 };
    const milestone = STREAK_MILESTONES[nextStreak];
    if (milestone) {
      events.push({
        type: 'streak-milestone',
        fighter: 'left',
        streak: milestone.streak,
        label: milestone.label,
        color: milestone.color,
        x: leftEval.x,
        y: leftEval.y,
        tick,
      });
    }
  } else if (rightLanded) {
    const nextStreak = right.hitStreak + 1;
    right = { ...right, hitStreak: nextStreak };
    left = { ...left, hitStreak: 0 };
    const milestone = STREAK_MILESTONES[nextStreak];
    if (milestone) {
      events.push({
        type: 'streak-milestone',
        fighter: 'right',
        streak: milestone.streak,
        label: milestone.label,
        color: milestone.color,
        x: rightEval.x,
        y: rightEval.y,
        tick,
      });
    }
  }

  // Apply directional knockback & hit-stun from each landed hit
  if (leftLanded) {
    const knocked = applyKnockbackAndStun(left, right, leftEval.arm, leftEval.kind, tick, events);
    left = { ...left, x: knocked.attackerX };
    right = knocked.defender;
  }
  if (rightLanded) {
    const knocked = applyKnockbackAndStun(right, left, rightEval.arm, rightEval.kind, tick, events);
    right = { ...right, x: knocked.attackerX };
    left = knocked.defender;
  }

  return { left, right };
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

  if (state.readyTicksRemaining > 0) {
    const nextTick = state.tick + 1;
    const nextReady = state.readyTicksRemaining - 1;
    const readyEvents: MatchEvent[] = nextReady === 0 ? [{ type: 'bell', tick: nextTick }] : [];
    return {
      state: {
        ...state,
        tick: nextTick,
        readyTicksRemaining: nextReady,
      },
      events: readyEvents,
    };
  }

  const events: MatchEvent[] = [];
  const nextTick = state.tick + 1;
  const nextTicksRemaining = Math.max(0, state.ticksRemaining - 1);

  let timedLeft = tickFighterTimers(state.left);
  let timedRight = tickFighterTimers(state.right);

  const leftSlide = applyKnockbackStep(timedLeft, timedRight, nextTick, events);
  timedLeft = leftSlide.fighter;
  timedRight = { ...timedRight, x: leftSlide.opponentX };

  const rightSlide = applyKnockbackStep(timedRight, timedLeft, nextTick, events);
  timedRight = rightSlide.fighter;
  timedLeft = { ...timedLeft, x: rightSlide.opponentX };

  const movedLeft = moveFighter(timedLeft, leftInput);
  const movedRight = moveFighter(timedRight, rightInput);
  const separated = resolveFighterSeparation(timedLeft, timedRight, movedLeft, movedRight);
  const faced = syncFacing(separated.left, separated.right);

  const punchedLeft = advancePunch(faced.left, faced.right, leftInput, nextTick, events);
  const punchedRight = advancePunch(faced.right, faced.left, rightInput, nextTick, events);

  const resolved = resolveSimultaneousAttacks(punchedLeft, punchedRight, nextTick, events);
  const { left, right } = syncFacing(resolved.left, resolved.right);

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
