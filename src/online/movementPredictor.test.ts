import { describe, expect, it } from 'vitest';
import {
  createMatch,
  IDLE_INPUT,
  READY_LOCK_TICKS,
  stepMatch,
} from '../engine/matchEngine';
import { createMovementPredictor } from './movementPredictor';

describe('createMovementPredictor', () => {
  it('predicts local 8-way movement immediately before server snapshots arrive (for both P1 left and P2 right)', () => {
    const base = createMatch({ seed: 1, readyLockTicks: 0 });

    const leftPredictor = createMovementPredictor();
    leftPredictor.reconcileSnapshot(base, 'left', 0);
    leftPredictor.stepLocalTick(1, { moveX: 1, moveY: 0, punch: false }, 'left');
    leftPredictor.stepLocalTick(2, { moveX: 1, moveY: 0, punch: false }, 'left');

    const predictedLeft = leftPredictor.getVisualState(base);
    expect(predictedLeft.left.x).toBeGreaterThan(base.left.x);
    expect(predictedLeft.right).toEqual(base.right);

    const rightPredictor = createMovementPredictor();
    rightPredictor.reconcileSnapshot(base, 'right', 0);
    rightPredictor.stepLocalTick(1, { moveX: -1, moveY: -1, punch: false }, 'right');
    const predictedRight = rightPredictor.getVisualState(base);
    expect(predictedRight.right.x).toBeLessThan(base.right.x);
    expect(predictedRight.right.y).toBeLessThan(base.right.y);
    expect(predictedRight.left).toEqual(base.left);
  });

  it('advances monotonically across 30 Hz server snapshots with zero backward pull on error-free prediction', () => {
    const base = createMatch({ seed: 1, readyLockTicks: 0 });
    const predictor = createMovementPredictor();
    predictor.reconcileSnapshot(base, 'left', 0);

    const moveRight = { moveX: 1 as const, moveY: 0 as const, punch: false };
    let serverState = base;
    let prevX = base.left.x;

    // Simulate 8 ticks of holding right with 2-tick (30 Hz) server snapshots and 2-tick latency
    const serverHistory: { tick: number; state: typeof base; ack: number }[] = [];
    for (let seq = 1; seq <= 8; seq++) {
      serverState = stepMatch(serverState, moveRight, IDLE_INPUT).state;
      if (seq % 2 === 0) {
        serverHistory.push({ tick: seq, state: serverState, ack: seq });
      }

      // Deliver delayed 30 Hz snapshot (2 ticks late) BEFORE stepping current local tick
      const delayed = serverHistory.find((snap) => snap.tick === seq - 2);
      if (delayed) {
        predictor.reconcileSnapshot(delayed.state, 'left', delayed.ack);
      }

      const stepped = predictor.stepLocalTick(seq, moveRight, 'left')!;
      // Strictly monotonic +1.5px/tick with ZERO backward correction stutter
      expect(stepped.left.x).toBeCloseTo(prevX + 1.5, 4);
      // Pure getVisualState does not mutate position on extra render frames (e.g. 120 Hz display)
      expect(predictor.getVisualState(base).left.x).toBe(stepped.left.x);
      expect(predictor.getVisualState(base).left.x).toBe(stepped.left.x);
      prevX = stepped.left.x;
    }
  });

  it('suppresses movement prediction during READY lock and always honors server hit-stun, knockback, and scores', () => {
    const readyState = createMatch({ seed: 1, readyLockTicks: READY_LOCK_TICKS });
    const predictor = createMovementPredictor();
    predictor.reconcileSnapshot(readyState, 'left', 0);

    const duringReady = predictor.stepLocalTick(1, { moveX: 1, moveY: 0, punch: false }, 'left')!;
    expect(duringReady.left.x).toBe(readyState.left.x);

    // Server reports P1 got hit into knockback + hit-stun while P2 scored 2 points
    const stunnedState = createMatch({ seed: 1, readyLockTicks: 0 });
    const serverHitState = {
      ...stunnedState,
      left: {
        ...stunnedState.left,
        x: 52,
        hitStunTicks: 11,
        knockback: { vx: -4, vy: 0, ticksRemaining: 6 },
      },
      right: {
        ...stunnedState.right,
        score: 2,
      },
    };

    const resolved = predictor.reconcileSnapshot(serverHitState, 'left', 0);
    expect(resolved.left.x).toBe(52);
    expect(resolved.left.hitStunTicks).toBe(11);
    expect(resolved.left.knockback).toEqual({ vx: -4, vy: 0, ticksRemaining: 6 });
    expect(resolved.right.score).toBe(2);
  });

  it('smoothly blends small server corrections and snaps immediately on large corrections', () => {
    const base = createMatch({ seed: 1, readyLockTicks: 0 });
    const predictor = createMovementPredictor();

    // Establish initial visual position at x = 72
    predictor.reconcileSnapshot(base, 'left', 0);

    // Small server correction (6px): blends smoothly rather than hard-teleporting in 1 frame
    const smallCorrection = {
      ...base,
      tick: 2,
      left: { ...base.left, x: 78 },
    };
    const blended = predictor.reconcileSnapshot(smallCorrection, 'left', 0);
    expect(blended.left.x).toBeGreaterThan(72);
    expect(blended.left.x).toBeLessThan(78);

    // Pure getVisualState stays constant until next fixed 60 Hz step decays smoothing once
    expect(predictor.getVisualState(smallCorrection).left.x).toBe(blended.left.x);
    const afterStep = predictor.stepLocalTick(null, IDLE_INPUT, 'left')!;
    expect(afterStep.left.x).toBeGreaterThan(blended.left.x);
    expect(afterStep.left.x).toBeLessThan(78);

    // Large server correction (24px): snaps immediately to authoritative position
    const largeCorrection = {
      ...base,
      tick: 4,
      left: { ...base.left, x: 102 },
    };
    const snapped = predictor.reconcileSnapshot(largeCorrection, 'left', 0);
    expect(snapped.left.x).toBe(102);
  });
});
