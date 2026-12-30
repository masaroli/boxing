import type { FighterSide, MatchEvent, RopeWall, StreakCallout } from './engine/matchEngine';

export const SPARK_TTL_TICKS = 12;
export const ROPE_FLEX_TTL_TICKS = 14;
export const CALLOUT_TTL_TICKS = 48; // 0.8s at 60 Hz

const JAB_HIT_FLASH_TICKS = 3;
const POWER_HIT_FLASH_TICKS = 5; // odd so impact frame (tick 0) flashes immediately
const BLOCK_FLASH_TICKS = 7;
const POWER_PUNCH_FOLLOW_TICKS = 12;

const POWER_SHAKE_TICKS = 7;
const POWER_SHAKE_INTENSITY = 2;
const POWER_HIT_STOP_TICKS = 3;

const KO_SHAKE_TICKS = 14;
const KO_SHAKE_INTENSITY = 3;
const KO_HIT_STOP_TICKS = 5;

export type SparkKind = 'block' | 'jab' | 'power';

export interface ImpactSpark {
  readonly kind: SparkKind;
  readonly x: number;
  readonly y: number;
  readonly ticksRemaining: number;
}

export interface ComicCallout extends StreakCallout {
  readonly x: number;
  readonly y: number;
  readonly ticksRemaining: number;
}

export interface FighterPosition {
  readonly x: number;
  readonly y: number;
}

export interface FighterWalkVisual {
  readonly lastPos: FighterPosition | null;
  readonly phase: number;
  readonly isWalking: boolean;
}

export interface RingEffectsState {
  readonly sparks: readonly ImpactSpark[];
  readonly ropeFlexTicks: Readonly<Record<RopeWall, number>>;
  readonly callout: ComicCallout | null;
  readonly hitFlashTicks: Readonly<Record<FighterSide, number>>;
  readonly blockFlashTicks: Readonly<Record<FighterSide, number>>;
  readonly powerPunchTicks: Readonly<Record<FighterSide, number>>;
  readonly walk: Readonly<Record<FighterSide, FighterWalkVisual>>;
  readonly shakeTicks: number;
  readonly shakeIntensity: number;
  readonly hitStopTicks: number;
}

const INITIAL_WALK: FighterWalkVisual = {
  lastPos: null,
  phase: 0,
  isWalking: false,
};

export const EMPTY_RING_EFFECTS: RingEffectsState = {
  sparks: [],
  ropeFlexTicks: { left: 0, right: 0, top: 0, bottom: 0 },
  callout: null,
  hitFlashTicks: { left: 0, right: 0 },
  blockFlashTicks: { left: 0, right: 0 },
  powerPunchTicks: { left: 0, right: 0 },
  walk: { left: INITIAL_WALK, right: INITIAL_WALK },
  shakeTicks: 0,
  shakeIntensity: 0,
  hitStopTicks: 0,
};

function stepWalkVisual(
  prev: FighterWalkVisual,
  nextPos?: FighterPosition,
): FighterWalkVisual {
  if (!nextPos) {
    return prev.isWalking ? { ...prev, isWalking: false } : prev;
  }
  if (!prev.lastPos) {
    return { lastPos: nextPos, phase: prev.phase, isWalking: false };
  }
  const dist = Math.hypot(nextPos.x - prev.lastPos.x, nextPos.y - prev.lastPos.y);
  const isWalking = dist > 0.1;
  return {
    lastPos: nextPos,
    phase: isWalking ? prev.phase + dist * 0.35 : prev.phase,
    isWalking,
  };
}

export function stepRingEffects(
  effects: RingEffectsState,
  events: readonly MatchEvent[],
  positions?: Readonly<Record<FighterSide, FighterPosition>>,
): RingEffectsState {
  const sparks: ImpactSpark[] = [];
  for (const spark of effects.sparks) {
    if (spark.ticksRemaining > 1) {
      sparks.push({ ...spark, ticksRemaining: spark.ticksRemaining - 1 });
    }
  }

  const ropeFlexTicks: Record<RopeWall, number> = {
    left: Math.max(0, effects.ropeFlexTicks.left - 1),
    right: Math.max(0, effects.ropeFlexTicks.right - 1),
    top: Math.max(0, effects.ropeFlexTicks.top - 1),
    bottom: Math.max(0, effects.ropeFlexTicks.bottom - 1),
  };

  const hitFlashTicks: Record<FighterSide, number> = {
    left: Math.max(0, effects.hitFlashTicks.left - 1),
    right: Math.max(0, effects.hitFlashTicks.right - 1),
  };

  const blockFlashTicks: Record<FighterSide, number> = {
    left: Math.max(0, effects.blockFlashTicks.left - 1),
    right: Math.max(0, effects.blockFlashTicks.right - 1),
  };

  const powerPunchTicks: Record<FighterSide, number> = {
    left: Math.max(0, effects.powerPunchTicks.left - 1),
    right: Math.max(0, effects.powerPunchTicks.right - 1),
  };

  let shakeTicks = Math.max(0, effects.shakeTicks - 1);
  let shakeIntensity = shakeTicks > 0 ? effects.shakeIntensity : 0;
  let hitStopTicks = Math.max(0, effects.hitStopTicks - 1);

  let callout: ComicCallout | null =
    effects.callout && effects.callout.ticksRemaining > 1
      ? { ...effects.callout, ticksRemaining: effects.callout.ticksRemaining - 1 }
      : null;

  for (const event of events) {
    if (event.type === 'punch-blocked') {
      sparks.push({ kind: 'block', x: event.x, y: event.y, ticksRemaining: SPARK_TTL_TICKS });
      blockFlashTicks[event.defender] = Math.max(blockFlashTicks[event.defender], BLOCK_FLASH_TICKS);
    } else if (event.type === 'punch-landed') {
      sparks.push({ kind: event.kind, x: event.x, y: event.y, ticksRemaining: SPARK_TTL_TICKS });
      const flash = event.kind === 'power' ? POWER_HIT_FLASH_TICKS : JAB_HIT_FLASH_TICKS;
      hitFlashTicks[event.defender] = Math.max(hitFlashTicks[event.defender], flash);
      if (event.kind === 'power') {
        powerPunchTicks[event.attacker] = POWER_PUNCH_FOLLOW_TICKS;
        shakeTicks = Math.max(shakeTicks, POWER_SHAKE_TICKS);
        shakeIntensity = Math.max(shakeIntensity, POWER_SHAKE_INTENSITY);
        hitStopTicks = Math.max(hitStopTicks, POWER_HIT_STOP_TICKS);
      }
    } else if (event.type === 'rope-bounce') {
      ropeFlexTicks[event.wall] = ROPE_FLEX_TTL_TICKS;
    } else if (event.type === 'streak-milestone') {
      callout = {
        label: event.label,
        color: event.color,
        x: event.x,
        y: event.y,
        ticksRemaining: CALLOUT_TTL_TICKS,
      };
    } else if (event.type === 'match-ended' && event.outcome.reason === 'ko') {
      shakeTicks = Math.max(shakeTicks, KO_SHAKE_TICKS);
      shakeIntensity = Math.max(shakeIntensity, KO_SHAKE_INTENSITY);
      hitStopTicks = Math.max(hitStopTicks, KO_HIT_STOP_TICKS);
    }
  }

  return {
    sparks,
    ropeFlexTicks,
    callout,
    hitFlashTicks,
    blockFlashTicks,
    powerPunchTicks,
    walk: {
      left: stepWalkVisual(effects.walk.left, positions?.left),
      right: stepWalkVisual(effects.walk.right, positions?.right),
    },
    shakeTicks,
    shakeIntensity,
    hitStopTicks,
  };
}
