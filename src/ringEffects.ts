import type { MatchEvent, RopeWall, StreakCallout } from './engine/matchEngine';

const SPARK_TTL_TICKS = 10;
export const ROPE_FLEX_TTL_TICKS = 14;
const CALLOUT_TTL_TICKS = 48;

export interface ImpactSpark {
  readonly kind: 'block' | 'jab' | 'power';
  readonly x: number;
  readonly y: number;
  readonly ticksRemaining: number;
}

export interface ComicCallout extends StreakCallout {
  readonly x: number;
  readonly y: number;
  readonly ticksRemaining: number;
}

export interface RingEffectsState {
  readonly sparks: readonly ImpactSpark[];
  readonly ropeFlexTicks: Readonly<Record<RopeWall, number>>;
  readonly callout: ComicCallout | null;
}

export const EMPTY_RING_EFFECTS: RingEffectsState = {
  sparks: [],
  ropeFlexTicks: { left: 0, right: 0, top: 0, bottom: 0 },
  callout: null,
};

export function stepRingEffects(
  effects: RingEffectsState,
  events: readonly MatchEvent[],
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

  let callout: ComicCallout | null =
    effects.callout && effects.callout.ticksRemaining > 1
      ? { ...effects.callout, ticksRemaining: effects.callout.ticksRemaining - 1 }
      : null;

  for (const event of events) {
    if (event.type === 'punch-blocked') {
      sparks.push({ kind: 'block', x: event.x, y: event.y, ticksRemaining: SPARK_TTL_TICKS });
    } else if (event.type === 'punch-landed') {
      sparks.push({ kind: event.kind, x: event.x, y: event.y, ticksRemaining: SPARK_TTL_TICKS });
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
    }
  }

  return {
    sparks,
    ropeFlexTicks,
    callout,
  };
}
