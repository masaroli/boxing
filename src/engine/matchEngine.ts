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
const PUNCH_VERTICAL_REACH = 18;

export type AxisInput = -1 | 0 | 1;
export type FighterSide = 'left' | 'right';
export type Arm = 'left' | 'right';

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
}

export interface FighterState {
  readonly side: FighterSide;
  readonly x: number;
  readonly y: number;
  readonly score: number;
  readonly punch: ActivePunch | null;
  readonly punchCooldownTicks: number;
  readonly prevPunchPressed: boolean;
}

export type MatchOutcome =
  | { readonly reason: 'draw' }
  | { readonly reason: 'ko' | 'decision'; readonly winner: FighterSide };

export type MatchEvent =
  | { readonly type: 'punch-thrown'; readonly attacker: FighterSide; readonly arm: Arm; readonly tick: number }
  | {
      readonly type: 'punch-landed';
      readonly attacker: FighterSide;
      readonly defender: FighterSide;
      readonly arm: Arm;
      readonly points: 1 | 2;
      readonly kind: 'jab' | 'power';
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
      punch: null,
      punchCooldownTicks: 0,
      prevPunchPressed: false,
    },
    right: {
      side: 'right',
      x: 202,
      y: centerY,
      score: 0,
      punch: null,
      punchCooldownTicks: 0,
      prevPunchPressed: false,
    },
  };
}

function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function moveFighter(fighter: FighterState, input: PlayerInput): FighterState {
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
  } else if (input.punch && !fighter.prevPunchPressed && cooldown === 0) {
    const arm = selectAutoArm(fighter, opponent);
    punch = {
      arm,
      phase: 'windup',
      ticksRemaining: PUNCH_WINDUP_TICKS,
      hasHit: false,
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
): FighterState {
  if (!attacker.punch || attacker.punch.phase !== 'active' || attacker.punch.hasHit) {
    return attacker;
  }

  const dx = attacker.side === 'left' ? defender.x - attacker.x : attacker.x - defender.x;
  const dy = Math.abs(defender.y - attacker.y);

  if (dx <= 0 || dx > JAB_MAX_RANGE || dy > PUNCH_VERTICAL_REACH) {
    return attacker;
  }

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
    tick,
  });

  return {
    ...attacker,
    score: Math.min(KO_SCORE, attacker.score + points),
    punch: { ...attacker.punch, hasHit: true },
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

  const movedLeft = moveFighter(state.left, leftInput);
  const movedRight = moveFighter(state.right, rightInput);
  const separated = resolveFighterSeparation(state.left, state.right, movedLeft, movedRight);

  let left = advancePunch(separated.left, separated.right, leftInput, nextTick, events);
  let right = advancePunch(separated.right, separated.left, rightInput, nextTick, events);

  left = evaluatePunchHit(left, right, nextTick, events);
  right = evaluatePunchHit(right, left, nextTick, events);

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
