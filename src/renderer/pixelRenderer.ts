// Production 16-bit Canvas 2D pixel renderer driven strictly by MatchState & RingEffectsState.
// Zero gameplay logic or state mutation lives here.

import { drawBoxer, type ArmSide, type BoxerRig, type FlashMode } from '../art/boxerSprites';
import { drawBatmanCallout, drawHitSpark } from '../art/combatVfx';
import { Frame } from '../art/frame';
import { drawRingBackground } from '../art/ringArt';
import { pickContrastingOpponent, ROSTER, type BoxerCosmetic } from '../art/skins';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  getArmOrientation,
  getGloveReach,
  isPowerPunchRange,
  TICK_RATE,
  type FighterSide,
  type FighterState,
  type MatchState,
} from '../engine/matchEngine';
import {
  CALLOUT_TTL_TICKS,
  EMPTY_RING_EFFECTS,
  ROPE_FLEX_TTL_TICKS,
  SPARK_TTL_TICKS,
  type RingEffectsState,
} from '../ringEffects';

export interface PixelRenderOptions {
  readonly leftSkin: BoxerCosmetic;
  readonly rightSkin: BoxerCosmetic;
}

export const DEFAULT_RENDER_SKINS: PixelRenderOptions = {
  leftSkin: ROSTER[0],
  rightSkin: pickContrastingOpponent(ROSTER[0]),
};

function computeShakeOffset(effects: RingEffectsState, tick: number): { x: number; y: number } {
  if (effects.shakeTicks <= 0 || effects.shakeIntensity <= 0) {
    return { x: 0, y: 0 };
  }
  const dirX = effects.shakeTicks % 2 === 0 ? 1 : -1;
  const dirY = (effects.shakeTicks + tick) % 3 === 0 ? 1 : -1;
  const decay = effects.shakeTicks <= 2 ? 1 : effects.shakeIntensity;
  return { x: dirX * decay, y: dirY * Math.max(1, decay - 1) };
}

function buildFighterRig(
  fighter: FighterState,
  opponent: FighterState,
  state: MatchState,
  effects: RingEffectsState,
  side: FighterSide,
): BoxerRig {
  const isHitFlash = effects.hitFlashTicks[side] > 0 && effects.hitFlashTicks[side] % 2 === 1;
  const isBlockFlash = effects.blockFlashTicks[side] > 0;
  const flash: FlashMode = isHitFlash ? 'hit' : isBlockFlash ? 'block' : 'none';

  const isKoLoser = state.outcome?.reason === 'ko' && state.outcome.winner !== side;
  if (isKoLoser) {
    return {
      topReach: 11,
      bottomReach: 11,
      twist: null,
      headShift: 0,
      gloveSpread: 0,
      bodyShift: 0,
      flash,
      ko: true,
    };
  }

  const arms = getArmOrientation(fighter.facing);
  const baseTopReach = getGloveReach(fighter, arms.top, opponent);
  const baseBottomReach = getGloveReach(fighter, arms.bottom, opponent);

  const walkVisual = effects.walk[side];
  const isWalking = walkVisual.isWalking && fighter.punch === null && fighter.hitStunTicks === 0;
  const phaseOffset = side === 'left' ? 0 : 1.7;

  let topReach = baseTopReach;
  let bottomReach = baseBottomReach;
  let twist: ArmSide | null = null;
  let headShift = 0;
  let gloveSpread = 0;
  let bodyShift = 0;

  if (fighter.hitStunTicks > 0) {
    // Pulled-back recoil posture
    topReach = Math.max(8, topReach - 2);
    bottomReach = Math.max(8, bottomReach - 2);
    headShift = -2;
    bodyShift = -2;
    gloveSpread = 2;
  } else if (isBlockFlash && fighter.punch === null) {
    // Tight passive guard brace on glove block
    topReach = Math.max(9, baseTopReach - 1);
    bottomReach = Math.max(9, baseBottomReach - 1);
    headShift = -1;
    gloveSpread = -1;
  } else if (fighter.punch) {
    const activeArmSide: ArmSide = fighter.punch.arm === arms.top ? 'top' : 'bottom';
    // Canonical simulation power-range rule + latched power-hit event so knockback never drops the pose
    const isPower =
      effects.powerPunchTicks[side] > 0 || isPowerPunchRange(fighter, opponent);

    if (fighter.punch.phase === 'windup') {
      headShift = -1;
      twist = activeArmSide === 'top' ? 'bottom' : 'top';
    } else if (fighter.punch.phase === 'active') {
      headShift = 1;
      if (isPower) {
        twist = activeArmSide;
        bodyShift = 2;
      }
    } else {
      headShift = 0;
      if (isPower) {
        twist = activeArmSide;
        bodyShift = 1;
      }
    }
  } else if (isWalking) {
    // Distinct 8-way footwork cadence: monotonic walk phase drives alternating shoulder sway & guard pump
    const stride = Math.sin(walkVisual.phase);
    const pump = Math.round(stride * 1.6);
    topReach = baseTopReach + pump;
    bottomReach = baseBottomReach - pump;
    twist = stride >= 0 ? 'top' : 'bottom';
    bodyShift = 1;
    gloveSpread = 0;
  } else {
    // Calm idle stance breathing
    const breath = Math.sin((state.tick / TICK_RATE) * 4.5 + phaseOffset);
    const guardBob = Math.round(breath * 0.75);
    topReach = baseTopReach + guardBob;
    bottomReach = baseBottomReach - guardBob;
    gloveSpread = breath > 0.2 ? 1 : 0;
  }

  return {
    topReach,
    bottomReach,
    twist,
    headShift,
    gloveSpread,
    bodyShift,
    flash,
    ko: false,
  };
}

/** Pure frame renderer — testable without DOM/Canvas2D mocks. */
export function renderMatchToFrame(
  frame: Frame,
  state: MatchState,
  effects: RingEffectsState = EMPTY_RING_EFFECTS,
  options: PixelRenderOptions = DEFAULT_RENDER_SKINS,
): void {
  const shake = computeShakeOffset(effects, state.tick);

  const ropeFlex = {
    left: effects.ropeFlexTicks.left / ROPE_FLEX_TTL_TICKS,
    right: effects.ropeFlexTicks.right / ROPE_FLEX_TTL_TICKS,
    top: effects.ropeFlexTicks.top / ROPE_FLEX_TTL_TICKS,
    bottom: effects.ropeFlexTicks.bottom / ROPE_FLEX_TTL_TICKS,
  } as const;

  drawRingBackground(frame, ropeFlex, shake.x, shake.y);

  const leftRig = buildFighterRig(state.left, state.right, state, effects, 'left');
  const rightRig = buildFighterRig(state.right, state.left, state, effects, 'right');

  const drawLeft = () =>
    drawBoxer(frame, {
      skin: options.leftSkin,
      x: state.left.x + shake.x,
      y: state.left.y + shake.y,
      facing: state.left.facing,
      rig: leftRig,
    });

  const drawRight = () =>
    drawBoxer(frame, {
      skin: options.rightSkin,
      x: state.right.x + shake.x,
      y: state.right.y + shake.y,
      facing: state.right.facing,
      rig: rightRig,
    });

  // Draw a KO'd fighter underneath the standing victor
  if (rightRig.ko) {
    drawRight();
    drawLeft();
  } else {
    drawLeft();
    drawRight();
  }

  for (const spark of effects.sparks) {
    const progress = 1 - spark.ticksRemaining / SPARK_TTL_TICKS;
    drawHitSpark(frame, spark.kind, spark.x + shake.x, spark.y + shake.y, progress);
  }

  if (effects.callout) {
    const progress = 1 - effects.callout.ticksRemaining / CALLOUT_TTL_TICKS;
    drawBatmanCallout(
      frame,
      effects.callout.color,
      effects.callout.label,
      effects.callout.x,
      effects.callout.y - 22,
      progress,
    );
  }
}

const pooledFrame = new Frame(ARENA_WIDTH, ARENA_HEIGHT);

/** Render the current match state onto a 2D canvas context with nearest-neighbor scaling. */
export function renderMatchRing(
  ctx: CanvasRenderingContext2D,
  state: MatchState,
  effects: RingEffectsState = EMPTY_RING_EFFECTS,
  options: PixelRenderOptions = DEFAULT_RENDER_SKINS,
): void {
  ctx.imageSmoothingEnabled = false;
  renderMatchToFrame(pooledFrame, state, effects, options);
  pooledFrame.present(ctx);
}
