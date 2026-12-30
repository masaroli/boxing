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
    leftPredictor.recordLocalTick(1, { moveX: 1, moveY: 0, punch: false });
    leftPredictor.recordLocalTick(2, { moveX: 1, moveY: 0, punch: false });

    const predictedLeft = leftPredictor.resolveVisualState(base, 'left', 0);
    expect(predictedLeft.left.x).toBeGreaterThan(base.left.x);
    expect(predictedLeft.right).toEqual(base.right);

    const rightPredictor = createMovementPredictor();
    rightPredictor.recordLocalTick(1, { moveX: -1, moveY: -1, punch: false });
    const predictedRight = rightPredictor.resolveVisualState(base, 'right', 0);
    expect(predictedRight.right.x).toBeLessThan(base.right.x);
    expect(predictedRight.right.y).toBeLessThan(base.right.y);
    expect(predictedRight.left).toEqual(base.left);
  });

  it('reconciles seamlessly under simulated latency by dropping acknowledged inputs and replaying unacknowledged ones', () => {
    const base = createMatch({ seed: 1, readyLockTicks: 0 });
    const predictor = createMovementPredictor();

    // Client predicts 3 ticks ahead while waiting for server ack
    predictor.recordLocalTick(1, { moveX: 1, moveY: 0, punch: false });
    predictor.recordLocalTick(2, { moveX: 1, moveY: 0, punch: false });
    predictor.recordLocalTick(3, { moveX: 1, moveY: 0, punch: false });
    const beforeAck = predictor.resolveVisualState(base, 'left', 0);

    // Server processes seq 1 and sends authoritative snapshot
    const serverTick1 = stepMatch(base, { moveX: 1, moveY: 0, punch: false }, IDLE_INPUT).state;
    const afterAck1 = predictor.resolveVisualState(serverTick1, 'left', 1);

    // Replaying seq 2 & 3 on top of serverTick1 matches exact 3-tick position with zero rubber-band jump
    expect(afterAck1.left.x).toBeCloseTo(beforeAck.left.x, 4);

    // Server finishes seq 2 & 3 -> pending buffer drains and matches server exactly
    const serverTick2 = stepMatch(serverTick1, { moveX: 1, moveY: 0, punch: false }, IDLE_INPUT).state;
    const serverTick3 = stepMatch(serverTick2, { moveX: 1, moveY: 0, punch: false }, IDLE_INPUT).state;
    const afterAck3 = predictor.resolveVisualState(serverTick3, 'left', 3);
    expect(afterAck3.left.x).toBeCloseTo(serverTick3.left.x, 4);
  });

  it('suppresses movement prediction during READY lock and always honors server hit-stun, knockback, and scores', () => {
    const readyState = createMatch({ seed: 1, readyLockTicks: READY_LOCK_TICKS });
    const predictor = createMovementPredictor();

    predictor.recordLocalTick(1, { moveX: 1, moveY: 0, punch: false });
    const duringReady = predictor.resolveVisualState(readyState, 'left', 0);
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

    predictor.recordLocalTick(2, { moveX: 1, moveY: 0, punch: true });
    const resolved = predictor.resolveVisualState(serverHitState, 'left', 0);

    expect(resolved.left.x).toBe(52);
    expect(resolved.left.hitStunTicks).toBe(11);
    expect(resolved.left.knockback).toEqual({ vx: -4, vy: 0, ticksRemaining: 6 });
    expect(resolved.right.score).toBe(2);
  });

  it('smoothly blends small server corrections and snaps immediately on large corrections', () => {
    const base = createMatch({ seed: 1, readyLockTicks: 0 });
    const predictor = createMovementPredictor();

    // Establish initial visual position at x = 72
    predictor.resolveVisualState(base, 'left', 0);

    // Small server correction (6px): should blend smoothly rather than hard-teleporting in 1 frame
    const smallCorrection = {
      ...base,
      tick: 2,
      left: { ...base.left, x: 78 },
    };
    const blended = predictor.resolveVisualState(smallCorrection, 'left', 0);
    expect(blended.left.x).toBeGreaterThan(72);
    expect(blended.left.x).toBeLessThan(78);

    // Large server correction (24px): should snap immediately to authoritative position
    const largeCorrection = {
      ...base,
      tick: 4,
      left: { ...base.left, x: 102 },
    };
    const snapped = predictor.resolveVisualState(largeCorrection, 'left', 0);
    expect(snapped.left.x).toBe(102);
  });
});
