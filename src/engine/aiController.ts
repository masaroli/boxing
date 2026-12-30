import {
  canStartPunch,
  IDLE_INPUT,
  isAlignedThroughGuard,
  JAB_MAX_RANGE,
  MIN_FIGHTER_SEPARATION,
  nextRandom,
  PLAYABLE_BOUNDS,
  POWER_PUNCH_MAX_RANGE,
  SHOULDER_OFFSET_Y,
  type AxisInput,
  type FighterSide,
  type FighterState,
  type MatchState,
  type PlayerInput,
} from './matchEngine';

export type AiDifficulty = 'easy' | 'normal' | 'hard';
export const AI_DIFFICULTIES: readonly AiDifficulty[] = ['easy', 'normal', 'hard'];

const AI_RNG_SEED_SALT = 0x9e3779b9;

interface DifficultyProfile {
  readonly thinkIntervalTicks: number;
  readonly idealMinDx: number;
  readonly idealMaxDx: number;
  readonly targetOffsetY: number;
  readonly aimMistakeChance: number;
  readonly cleanPunchChance: number;
  readonly sloppyPunchChance: number;
  readonly counterPunchChance: number;
  readonly evadeWindupChance: number;
  readonly weaveSwitchChance: number;
  readonly ropeEscapeEnabled: boolean;
  readonly ropeDangerMargin: number;
  readonly ropeEscapeTicks: number;
  readonly preferPowerRange: boolean;
  readonly jabFallbackChance: number;
}

const PROFILES: Record<AiDifficulty, DifficultyProfile> = {
  easy: {
    thinkIntervalTicks: 18,
    idealMinDx: 30,
    idealMaxDx: 38,
    targetOffsetY: 10,
    aimMistakeChance: 0.45,
    cleanPunchChance: 0.38,
    sloppyPunchChance: 0.16,
    counterPunchChance: 0,
    evadeWindupChance: 0,
    weaveSwitchChance: 0.12,
    ropeEscapeEnabled: false,
    ropeDangerMargin: 0,
    ropeEscapeTicks: 0,
    preferPowerRange: false,
    jabFallbackChance: 1,
  },
  normal: {
    thinkIntervalTicks: 7,
    idealMinDx: 26,
    idealMaxDx: 35,
    targetOffsetY: SHOULDER_OFFSET_Y,
    aimMistakeChance: 0.14,
    cleanPunchChance: 0.62,
    sloppyPunchChance: 0.06,
    counterPunchChance: 0.45,
    evadeWindupChance: 0.25,
    weaveSwitchChance: 0.18,
    ropeEscapeEnabled: true,
    ropeDangerMargin: 12,
    ropeEscapeTicks: 12,
    preferPowerRange: false,
    jabFallbackChance: 1,
  },
  hard: {
    thinkIntervalTicks: 3,
    idealMinDx: 24,
    idealMaxDx: POWER_PUNCH_MAX_RANGE - 1,
    targetOffsetY: SHOULDER_OFFSET_Y,
    aimMistakeChance: 0,
    cleanPunchChance: 0.92,
    sloppyPunchChance: 0,
    counterPunchChance: 0.95,
    evadeWindupChance: 0.72,
    weaveSwitchChance: 0.26,
    ropeEscapeEnabled: true,
    ropeDangerMargin: 18,
    ropeEscapeTicks: 16,
    preferPowerRange: true,
    jabFallbackChance: 0.06,
  },
};

/**
 * Pure, deterministic controller state kept outside MatchState so stepMatch
 * stays transport-agnostic across local human, AI, and future WebSocket inputs.
 */
export interface AiState {
  readonly difficulty: AiDifficulty;
  readonly rngState: number;
  readonly thinkCooldownTicks: number;
  readonly preferredOffsetSign: -1 | 1;
  readonly cachedMoveX: AxisInput;
  readonly cachedMoveY: AxisInput;
  readonly escapeTicksRemaining: number;
  readonly escapeMoveY: AxisInput;
  readonly escapeCooldownTicks: number;
}

export interface AiStepResult {
  readonly input: PlayerInput;
  readonly nextAiState: AiState;
}

export function createAiState(difficulty: AiDifficulty, seed: number): AiState {
  const initialRng = (seed ^ AI_RNG_SEED_SALT) >>> 0;
  const firstRoll = nextRandom(initialRng);
  return {
    difficulty,
    rngState: firstRoll.nextState,
    thinkCooldownTicks: 0,
    preferredOffsetSign: firstRoll.value < 0.5 ? -1 : 1,
    cachedMoveX: 0,
    cachedMoveY: 0,
    escapeTicksRemaining: 0,
    escapeMoveY: 0,
    escapeCooldownTicks: 0,
  };
}

function getBackRopeDistance(fighter: FighterState): number {
  return fighter.facing === 1
    ? fighter.x - PLAYABLE_BOUNDS.minX
    : PLAYABLE_BOUNDS.maxX - fighter.x;
}

function chooseSafeOffsetSign(opponentY: number, currentSign: -1 | 1, offsetMag: number): -1 | 1 {
  const desiredY = opponentY + currentSign * offsetMag;
  if (desiredY < PLAYABLE_BOUNDS.minY + 3) {
    return 1;
  }
  if (desiredY > PLAYABLE_BOUNDS.maxY - 3) {
    return -1;
  }
  return currentSign;
}

function chooseRopeEscapeY(selfY: number, opponentY: number): AxisInput {
  const roomAbove = selfY - PLAYABLE_BOUNDS.minY;
  const roomBelow = PLAYABLE_BOUNDS.maxY - selfY;
  const awayFromOpponent: AxisInput = selfY >= opponentY ? 1 : -1;

  if (awayFromOpponent === 1 && roomBelow >= 24) {
    return 1;
  }
  if (awayFromOpponent === -1 && roomAbove >= 24) {
    return -1;
  }
  return roomBelow >= roomAbove ? 1 : -1;
}

export function computeAiInput(
  aiState: AiState,
  matchState: MatchState,
  side: FighterSide = 'right',
): AiStepResult {
  if (matchState.status === 'finished') {
    return {
      input: IDLE_INPUT,
      nextAiState: aiState,
    };
  }

  const profile = PROFILES[aiState.difficulty];
  const self = side === 'left' ? matchState.left : matchState.right;
  const opponent = side === 'left' ? matchState.right : matchState.left;
  const facing: AxisInput = self.facing;
  const dx = (opponent.x - self.x) * facing;

  let rng = aiState.rngState;
  const roll = (): number => {
    const r = nextRandom(rng);
    rng = r.nextState;
    return r.value;
  };

  let preferredOffsetSign = chooseSafeOffsetSign(
    opponent.y,
    aiState.preferredOffsetSign,
    profile.targetOffsetY,
  );
  let moveX: AxisInput = aiState.cachedMoveX;
  let moveY: AxisInput = aiState.cachedMoveY;
  let thinkCooldownTicks = Math.max(0, aiState.thinkCooldownTicks - 1);
  let escapeTicksRemaining = Math.max(0, aiState.escapeTicksRemaining - 1);
  let escapeCooldownTicks = Math.max(0, aiState.escapeCooldownTicks - 1);
  let escapeMoveY = aiState.escapeMoveY;

  const backRopeDist = getBackRopeDistance(self);
  const canStartRopeEscape =
    profile.ropeEscapeEnabled &&
    self.hitStunTicks === 0 &&
    escapeTicksRemaining === 0 &&
    escapeCooldownTicks === 0 &&
    (self.stunlockGuardTicks > 0 ||
      (backRopeDist <= profile.ropeDangerMargin && dx <= JAB_MAX_RANGE + 6));

  if (canStartRopeEscape) {
    escapeMoveY = chooseRopeEscapeY(self.y, opponent.y);
    escapeTicksRemaining = profile.ropeEscapeTicks;
    escapeCooldownTicks = profile.ropeEscapeTicks + 12;
    preferredOffsetSign = escapeMoveY === -1 ? -1 : 1;
  }

  const isThinkTick = thinkCooldownTicks === 0;
  if (isThinkTick) {
    thinkCooldownTicks = profile.thinkIntervalTicks;
  }

  if (escapeTicksRemaining > 0 && self.hitStunTicks === 0) {
    // When pinned tight on the ropes, sidestep vertically at full cardinal speed before stepping inward
    const pinnedTight = dx <= MIN_FIGHTER_SEPARATION + 2;
    moveX = pinnedTight ? 0 : facing;
    moveY = escapeMoveY;
  } else if (isThinkTick) {
    if (roll() < profile.weaveSwitchChance) {
      preferredOffsetSign = chooseSafeOffsetSign(
        opponent.y,
        preferredOffsetSign === -1 ? 1 : -1,
        profile.targetOffsetY,
      );
    }

    if (dx > profile.idealMaxDx) {
      moveX = facing;
    } else if (dx < profile.idealMinDx && backRopeDist > 16) {
      moveX = (-facing) as AxisInput;
    } else {
      moveX = 0;
    }

    const opponentThreatening =
      opponent.punch !== null &&
      opponent.punch.phase === 'windup' &&
      dx <= JAB_MAX_RANGE + 4 &&
      roll() < profile.evadeWindupChance;

    if (opponentThreatening) {
      moveY = chooseRopeEscapeY(self.y, opponent.y);
    } else {
      const useSloppyAim = roll() < profile.aimMistakeChance;
      const targetY = useSloppyAim
        ? opponent.y
        : opponent.y + preferredOffsetSign * profile.targetOffsetY;
      const dyToTarget = targetY - self.y;
      if (Math.abs(dyToTarget) <= 2) {
        moveY = 0;
      } else {
        moveY = dyToTarget > 0 ? 1 : -1;
      }
    }
  }

  // Decide punch on reaction cadence (or immediate counter-punch window on Normal/Hard)
  let punch = false;
  if (canStartPunch(self) && dx <= JAB_MAX_RANGE) {
    const cleanLine = isAlignedThroughGuard(self, opponent);
    const inPowerRange = dx <= POWER_PUNCH_MAX_RANGE;
    const opponentOpen =
      opponent.hitStunTicks > 0 || (opponent.punch !== null && opponent.punch.phase === 'recover');

    if (cleanLine && opponentOpen && profile.counterPunchChance > 0) {
      // Dedicated counter-punch check (never falls through to regular punch roll)
      if (isThinkTick && roll() < profile.counterPunchChance) {
        punch = true;
      }
    } else if (isThinkTick) {
      if (cleanLine) {
        const allowRange =
          !profile.preferPowerRange || inPowerRange || roll() < profile.jabFallbackChance;
        if (allowRange && roll() < profile.cleanPunchChance) {
          punch = true;
        }
      } else if (profile.sloppyPunchChance > 0 && roll() < profile.sloppyPunchChance) {
        punch = true;
      }
    }
  }

  return {
    input: { moveX, moveY, punch },
    nextAiState: {
      difficulty: aiState.difficulty,
      rngState: rng,
      thinkCooldownTicks,
      preferredOffsetSign,
      cachedMoveX: moveX,
      cachedMoveY: moveY,
      escapeTicksRemaining,
      escapeMoveY,
      escapeCooldownTicks,
    },
  };
}
