import { describe, expect, it } from 'vitest';
import type { MatchEvent } from './engine/matchEngine';
import {
  CALLOUT_TTL_TICKS,
  EMPTY_RING_EFFECTS,
  ROPE_FLEX_TTL_TICKS,
  SPARK_TTL_TICKS,
  stepRingEffects,
} from './ringEffects';

describe('stepRingEffects', () => {
  it('triggers distinct hit-flash, shake, and brief hit-stop for 2pt power punches vs 1pt jabs', () => {
    const jabEvent: MatchEvent = {
      type: 'punch-landed',
      attacker: 'left',
      defender: 'right',
      arm: 'left',
      points: 1,
      kind: 'jab',
      x: 112,
      y: 96,
      tick: 10,
    };

    const afterJab = stepRingEffects(EMPTY_RING_EFFECTS, [jabEvent]);
    expect(afterJab.sparks).toEqual([
      { kind: 'jab', x: 112, y: 96, ticksRemaining: SPARK_TTL_TICKS },
    ]);
    expect(afterJab.hitFlashTicks.right).toBeGreaterThan(0);
    expect(afterJab.hitFlashTicks.left).toBe(0);
    expect(afterJab.shakeTicks).toBe(0);
    expect(afterJab.hitStopTicks).toBe(0);

    const powerEvent: MatchEvent = {
      type: 'punch-landed',
      attacker: 'left',
      defender: 'right',
      arm: 'right',
      points: 2,
      kind: 'power',
      x: 110,
      y: 102,
      tick: 25,
    };

    const afterPower = stepRingEffects(EMPTY_RING_EFFECTS, [powerEvent]);
    expect(afterPower.sparks).toEqual([
      { kind: 'power', x: 110, y: 102, ticksRemaining: SPARK_TTL_TICKS },
    ]);
    expect(afterPower.hitFlashTicks.right).toBeGreaterThan(afterJab.hitFlashTicks.right);
    // Odd flash counts ensure both jab and power punches flash white immediately on tick 0 of impact
    expect(afterJab.hitFlashTicks.right % 2).toBe(1);
    expect(afterPower.hitFlashTicks.right % 2).toBe(1);
    expect(afterPower.powerPunchTicks.left).toBeGreaterThan(0);
    expect(afterPower.shakeTicks).toBeGreaterThan(0);
    expect(afterPower.shakeIntensity).toBeGreaterThan(0);
    expect(afterPower.hitStopTicks).toBeGreaterThan(0);

    // All impact timers decay cleanly back to zero
    let state = afterPower;
    for (let i = 0; i < 30; i++) {
      state = stepRingEffects(state, []);
    }
    expect(state.sparks).toHaveLength(0);
    expect(state.hitFlashTicks.right).toBe(0);
    expect(state.powerPunchTicks.left).toBe(0);
    expect(state.shakeTicks).toBe(0);
    expect(state.hitStopTicks).toBe(0);
  });

  it('advances walk animation monotonically in all directions including diagonal up-right', () => {
    let fx = stepRingEffects(EMPTY_RING_EFFECTS, [], {
      left: { x: 70, y: 100 },
      right: { x: 130, y: 100 },
    });
    expect(fx.walk.left.isWalking).toBe(false);

    // Diagonal (+x, -y) where x + y stays constant still advances walk phase cleanly
    fx = stepRingEffects(fx, [], {
      left: { x: 71.0625, y: 98.9375 },
      right: { x: 130, y: 100 },
    });
    expect(fx.walk.left.isWalking).toBe(true);
    expect(fx.walk.left.phase).toBeGreaterThan(0);
    expect(fx.walk.right.isWalking).toBe(false);
  });

  it('triggers block spark and defender block-flash without triggering hit-flash or heavy shake', () => {
    const blockEvent: MatchEvent = {
      type: 'punch-blocked',
      attacker: 'right',
      defender: 'left',
      arm: 'right',
      x: 92,
      y: 87,
      tick: 40,
    };

    const afterBlock = stepRingEffects(EMPTY_RING_EFFECTS, [blockEvent]);
    expect(afterBlock.sparks).toEqual([
      { kind: 'block', x: 92, y: 87, ticksRemaining: SPARK_TTL_TICKS },
    ]);
    expect(afterBlock.blockFlashTicks.left).toBeGreaterThan(0);
    expect(afterBlock.hitFlashTicks.left).toBe(0);
    expect(afterBlock.shakeTicks).toBe(0);
  });

  it('tracks rope flex per wall, ~0.8s comic starburst callouts, and KO camera impact', () => {
    const events: MatchEvent[] = [
      { type: 'rope-bounce', fighter: 'right', wall: 'right', tick: 50 },
      {
        type: 'streak-milestone',
        fighter: 'left',
        streak: 10,
        label: 'Outclassing!',
        color: 'red',
        x: 150,
        y: 100,
        tick: 50,
      },
      { type: 'match-ended', outcome: { reason: 'ko', winner: 'left' }, tick: 50 },
    ];

    const next = stepRingEffects(EMPTY_RING_EFFECTS, events);
    expect(next.ropeFlexTicks.right).toBe(ROPE_FLEX_TTL_TICKS);
    expect(next.ropeFlexTicks.left).toBe(0);
    expect(next.callout).toEqual({
      label: 'Outclassing!',
      color: 'red',
      x: 150,
      y: 100,
      ticksRemaining: CALLOUT_TTL_TICKS,
    });
    expect(next.shakeTicks).toBeGreaterThan(0);
    expect(next.hitStopTicks).toBeGreaterThan(0);
  });
});
