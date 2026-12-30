import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  getArmOrientation,
  getGloveReach,
  GLOVE_HALF_SIZE,
  RING_BOUNDS,
  SHOULDER_OFFSET_Y,
  TORSO_HALF_WIDTH,
  type FighterState,
  type MatchState,
  type StreakColor,
} from '../engine/matchEngine';
import {
  EMPTY_RING_EFFECTS,
  ROPE_FLEX_TTL_TICKS,
  type ComicCallout,
  type ImpactSpark,
  type RingEffectsState,
} from '../ringEffects';

interface PlaceholderPalette {
  body: string;
  head: string;
  glove: string;
}

const LEFT_PALETTE: PlaceholderPalette = {
  body: '#f3f4f6',
  head: '#fde68a',
  glove: '#ef4444',
};

const RIGHT_PALETTE: PlaceholderPalette = {
  body: '#1e293b',
  head: '#d97706',
  glove: '#3b82f6',
};

const SPARK_STYLES: Record<ImpactSpark['kind'], { readonly color: string; readonly size: number }> = {
  block: { color: '#38bdf8', size: 5 },
  jab: { color: '#fb923c', size: 4 },
  power: { color: '#facc15', size: 6 },
};

const CALLOUT_COLORS: Record<StreakColor, { readonly fill: string; readonly border: string; readonly text: string }> = {
  yellow: { fill: '#facc15', border: '#854d0e', text: '#0f172a' },
  red: { fill: '#ef4444', border: '#7f1d1d', text: '#ffffff' },
  blue: { fill: '#3b82f6', border: '#1e3a8a', text: '#ffffff' },
};

function drawBoxer(
  ctx: CanvasRenderingContext2D,
  fighter: FighterState,
  opponent: FighterState,
  palette: PlaceholderPalette,
): void {
  const facing = fighter.facing;
  const isStunned = fighter.hitStunTicks > 0;
  const recoilShift = isStunned ? -facing * 2 : 0;
  const cx = Math.round(fighter.x + recoilShift);
  const cy = Math.round(fighter.y);

  const bodyColor = isStunned && fighter.hitStunTicks % 2 === 1 ? '#ffffff' : palette.body;

  // Wide top-down shoulders/torso
  const torsoHalfHeight = SHOULDER_OFFSET_Y + 2;
  ctx.fillStyle = bodyColor;
  ctx.fillRect(
    cx - TORSO_HALF_WIDTH,
    cy - torsoHalfHeight,
    TORSO_HALF_WIDTH * 2,
    torsoHalfHeight * 2,
  );

  const arms = getArmOrientation(fighter.facing);
  const topReach = getGloveReach(fighter, arms.top, opponent);
  const bottomReach = getGloveReach(fighter, arms.bottom, opponent);

  const drawArm = (shoulderY: number, reach: number) => {
    const startX = cx + facing * 2;
    const endX = cx + facing * Math.round(reach);
    const minX = Math.min(startX, endX);
    const width = Math.max(5, Math.abs(endX - startX));
    ctx.fillStyle = bodyColor;
    ctx.fillRect(minX, shoulderY - 2, width, 5);

    ctx.fillStyle = palette.glove;
    ctx.fillRect(
      endX - GLOVE_HALF_SIZE,
      shoulderY - GLOVE_HALF_SIZE,
      GLOVE_HALF_SIZE * 2,
      GLOVE_HALF_SIZE * 2,
    );
  };

  drawArm(cy - SHOULDER_OFFSET_Y, topReach);
  drawArm(cy + SHOULDER_OFFSET_Y, bottomReach);

  // Head
  ctx.fillStyle = isStunned ? '#fca5a5' : palette.head;
  ctx.fillRect(cx - 5, cy - 5, 10, 10);
}

function drawRopes(ctx: CanvasRenderingContext2D, effects: RingEffectsState): void {
  const { left, right, top, bottom } = RING_BOUNDS;
  const ringWidth = right - left;
  const ringHeight = bottom - top;

  ctx.strokeStyle = '#f97316';
  ctx.lineWidth = 3;
  ctx.strokeRect(left, top, ringWidth, ringHeight);

  const { ropeFlexTicks } = effects;
  ctx.fillStyle = '#fde047';
  if (ropeFlexTicks.left > 0) {
    const bow = Math.ceil((ropeFlexTicks.left / ROPE_FLEX_TTL_TICKS) * 4);
    ctx.fillRect(left - bow - 1, top + 4, 3, ringHeight - 8);
  }
  if (ropeFlexTicks.right > 0) {
    const bow = Math.ceil((ropeFlexTicks.right / ROPE_FLEX_TTL_TICKS) * 4);
    ctx.fillRect(right + bow - 2, top + 4, 3, ringHeight - 8);
  }
  if (ropeFlexTicks.top > 0) {
    const bow = Math.ceil((ropeFlexTicks.top / ROPE_FLEX_TTL_TICKS) * 4);
    ctx.fillRect(left + 4, top - bow - 1, ringWidth - 8, 3);
  }
  if (ropeFlexTicks.bottom > 0) {
    const bow = Math.ceil((ropeFlexTicks.bottom / ROPE_FLEX_TTL_TICKS) * 4);
    ctx.fillRect(left + 4, bottom + bow - 2, ringWidth - 8, 3);
  }
}

function drawSparks(ctx: CanvasRenderingContext2D, sparks: readonly ImpactSpark[]): void {
  for (const spark of sparks) {
    const sx = Math.round(spark.x);
    const sy = Math.round(spark.y);
    const { color, size } = SPARK_STYLES[spark.kind];

    ctx.fillStyle = color;
    ctx.fillRect(sx - size, sy - 1, size * 2, 2);
    ctx.fillRect(sx - 1, sy - size, 2, size * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(sx - 2, sy - 2, 4, 4);
  }
}

function drawComicCallout(ctx: CanvasRenderingContext2D, callout: ComicCallout): void {
  const palette = CALLOUT_COLORS[callout.color];
  const cx = Math.max(54, Math.min(ARENA_WIDTH - 54, Math.round(callout.x)));
  const cy = Math.max(24, Math.min(ARENA_HEIGHT - 24, Math.round(callout.y - 22)));
  const boxW = Math.max(66, callout.label.length * 7 + 14);
  const boxH = 18;

  // Classic retro jagged comic burst silhouette using crisp pixel blocks
  ctx.fillStyle = palette.border;
  ctx.fillRect(cx - boxW / 2 - 2, cy - boxH / 2 - 2, boxW + 4, boxH + 4);
  ctx.fillRect(cx - boxW / 2 - 5, cy - 3, boxW + 10, 6);
  ctx.fillRect(cx - 8, cy - boxH / 2 - 5, 16, boxH + 10);

  ctx.fillStyle = palette.fill;
  ctx.fillRect(cx - boxW / 2, cy - boxH / 2, boxW, boxH);
  ctx.fillRect(cx - boxW / 2 - 3, cy - 2, boxW + 6, 4);
  ctx.fillRect(cx - 6, cy - boxH / 2 - 3, 12, boxH + 6);

  if (typeof ctx.fillText === 'function') {
    ctx.fillStyle = palette.text;
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(callout.label.toUpperCase(), cx, cy + 1);
  }
}

export function renderPlaceholderRing(
  ctx: CanvasRenderingContext2D,
  state: MatchState,
  effects: RingEffectsState = EMPTY_RING_EFFECTS,
): void {
  ctx.imageSmoothingEnabled = false;

  // Dark arena apron
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

  // Ring canvas mat
  const ringWidth = RING_BOUNDS.right - RING_BOUNDS.left;
  const ringHeight = RING_BOUNDS.bottom - RING_BOUNDS.top;
  ctx.fillStyle = '#1e3a5f';
  ctx.fillRect(RING_BOUNDS.left, RING_BOUNDS.top, ringWidth, ringHeight);

  drawRopes(ctx, effects);

  // Corner posts
  ctx.fillStyle = '#e2e8f0';
  const postSize = 8;
  const halfPost = postSize / 2;
  ctx.fillRect(RING_BOUNDS.left - halfPost, RING_BOUNDS.top - halfPost, postSize, postSize);
  ctx.fillRect(RING_BOUNDS.right - halfPost, RING_BOUNDS.top - halfPost, postSize, postSize);
  ctx.fillRect(RING_BOUNDS.left - halfPost, RING_BOUNDS.bottom - halfPost, postSize, postSize);
  ctx.fillRect(RING_BOUNDS.right - halfPost, RING_BOUNDS.bottom - halfPost, postSize, postSize);

  drawBoxer(ctx, state.left, state.right, LEFT_PALETTE);
  drawBoxer(ctx, state.right, state.left, RIGHT_PALETTE);
  drawSparks(ctx, effects.sparks);

  if (effects.callout) {
    drawComicCallout(ctx, effects.callout);
  }
}
