import {
  JAB_MAX_RANGE,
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
  readonly preferPowerRange: boolean;
}

const PROFILES: Record<AiDifficulty, DifficultyProfile> = {
  easy: {
    thinkIntervalTicks: 18,
    idealMinDx: 28,
    idealMaxDx: 36,
    targetOffsetY: 7,
    aimMistakeChance: 0.45,
    cleanPunchChance: 0.16,
    sloppyPunchChance: 0.08,
    counterPunchChance: 0,
    evadeWindupChance: 0,
    weaveSwitchChance: 0.1,
    ropeEscapeEnabled: false,
    ropeDangerMargin: 0,
    preferPowerRange: false,
  },
  normal: {
    thinkIntervalTicks: 7,
    idealMinDx: 24,
    idealMaxDx: 33,
    targetOffsetY: SHOULDER_OFFSET_Y,
    aimMistakeChance: 0.14,
    cleanPunchChance: 0.48,
    sloppyPunchChance: 0.05,
    counterPunchChance: 0.45,
    evadeWindupChance: 0.25,
    weaveSwitchChance: 0.18,
    ropeEscapeEnabled: true,
    ropeDangerMargin: 12,
    preferPowerRange: false,
  },
  hard: {
    thinkIntervalTicks: 2,
    idealMinDx: 22,
    idealMaxDx: POWER_PUNCH_MAX_RANGE - 1,
    targetOffsetY: SHOULDER_OFFSET_Y,
    aimMistakeChance: 0,
    cleanPunchChance: 0.88,
    sloppyPunchChance: 0,
    counterPunchChance: 0.95,
    evadeWindupChance: 0.72,
    weaveSwitchChance: 0.26,
    ropeEscapeEnabled: true,
    ropeDangerMargin: 18,
    preferPowerRange: true,
  },
};

export interface AiState {
  readonly difficulty: AiDifficulty;
  readonly rngState: number;
  readonly thinkCooldownTicks: number;
  readonly preferredOffsetSign: -1 | 1;
  readonly cachedMoveX: AxisInput;
  readonly cachedMoveY: AxisInput;
  readonly escapeTicksRemaining: number;
  readonly escapeMoveY: AxisInput;
}

export interface AiStepResult {
  readonly input: PlayerInput;
  readonly nextAiState: AiState;
}

export function createAiState(difficulty: AiDifficulty, seed: number): AiState {
  const initialRng = ((seed ^ 0x9e3779b9) >>> 0);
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
  };
}

function getBackRopeDistance(fighter: FighterState): number {
  return fighter.side === 'left'
    ? fighter.x - PLAYABLE_BOUNDS.minX
    : PLAYABLE_BOUNDS.maxX - fighter.x;
}

function isAlignedThroughGuard(self: FighterState, opponent: FighterState): boolean {
  const armY = opponent.y > self.y ? self.y + SHOULDER_OFFSET_Y : self.y - SHOULDER_OFFSET_Y;
  return Math.abs(armY - opponent.y) <= 4.5;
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

export function computeAiInput(
  aiState: AiState,
  matchState: MatchState,
  side: FighterSide = 'right',
): AiStepResult {
  if (matchState.status === 'finished') {
    return {
      input: { moveX: 0, moveY: 0, punch: false },
      nextAiState: aiState,
    };
  }

  const profile = PROFILES[aiState.difficulty];
  const self = side === 'left' ? matchState.left : matchState.right;
  const opponent = side === 'left' ? matchState.right : matchState.left;
  const facing: AxisInput = side === 'left' ? 1 : -1;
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
  let escapeMoveY = aiState.escapeMoveY;

  const backRopeDist = getBackRopeDistance(self);
  const needsRopeEscape =
    profile.ropeEscapeEnabled &&
    (self.stunlockGuardTicks > 0 || (backRopeDist <= profile.ropeDangerMargin && dx <= JAB_MAX_RANGE + 6));

  if (needsRopeEscape && escapeTicksRemaining === 0) {
    const ringMidY = (PLAYABLE_BOUNDS.minY + PLAYABLE_BOUNDS.maxY) / 2;
    escapeMoveY = self.y > ringMidY ? -1 : 1;
    escapeTicksRemaining = aiState.difficulty === 'hard' ? 16 : 12;
    preferredOffsetSign = escapeMoveY === -1 ? -1 : 1;
  }

  if (escapeTicksRemaining > 0) {
    // Sidestep vertically off the ropes and step inward toward center
    moveX = facing;
    moveY = escapeMoveY;
  } else if (thinkCooldownTicks === 0) {
    thinkCooldownTicks = profile.thinkIntervalTicks;

    if (roll() < profile.weaveSwitchChance) {
      preferredOffsetSign = chooseSafeOffsetSign(
        opponent.y,
        preferredOffsetSign === -1 ? 1 : -1,
        profile.targetOffsetY,
      );
    }

    // Horizontal spacing toward preferred range
    if (dx > profile.idealMaxDx) {
      moveX = facing;
    } else if (dx < profile.idealMinDx && backRopeDist > 16) {
      moveX = (-facing) as AxisInput;
    } else {
      moveX = 0;
    }

    // Evade incoming opponent windup if skilled enough
    const opponentThreatening =
      opponent.punch !== null &&
      opponent.punch.phase === 'windup' &&
      dx <= JAB_MAX_RANGE + 4 &&
      roll() < profile.evadeWindupChance;

    if (opponentThreatening) {
      const evadeDir: AxisInput =
        self.y >= opponent.y
          ? self.y < PLAYABLE_BOUNDS.maxY - 10
            ? 1
            : -1
          : self.y > PLAYABLE_BOUNDS.minY + 10
            ? -1
            : 1;
      moveY = evadeDir;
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

  // Decide punch strictly respecting edge-trigger release (!self.prevPunchPressed)
  let punch = false;
  const canTriggerPunch =
    self.hitStunTicks === 0 &&
    self.punch === null &&
    self.punchCooldownTicks === 0 &&
    !self.prevPunchPressed;

  if (canTriggerPunch && dx <= JAB_MAX_RANGE) {
    const cleanLine = isAlignedThroughGuard(self, opponent);
    const inPowerRange = dx <= POWER_PUNCH_MAX_RANGE;
    const opponentOpen =
      opponent.hitStunTicks > 0 || (opponent.punch !== null && opponent.punch.phase === 'recover');

    if (cleanLine) {
      if (opponentOpen && roll() < profile.counterPunchChance) {
        punch = true;
      } else if (!profile.preferPowerRange || inPowerRange || roll() < 0.35) {
        if (roll() < profile.cleanPunchChance) {
          punch = true;
        }
      }
    } else if (profile.sloppyPunchChance > 0 && roll() < profile.sloppyPunchChance) {
      punch = true;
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
    },
  };
}
