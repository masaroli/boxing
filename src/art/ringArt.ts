// Approved Variant D 16-bit square boxing ring, flexing red/white/blue ropes,
// blue/red corner posts, pixel hit sparks, and 60s Batman jagged comic starbursts.

import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  RING_BOUNDS,
  type RopeWall,
  type StreakColor,
  type StreakLabel,
} from '../engine/matchEngine';
import { bayer, type Color, Frame, hex, mix, noise, scaleColor } from './frame';
import { drawPixelTextCentered } from './pixelFont';

export type SparkKind = 'jab' | 'power' | 'block';

export const INTRO_BLUE_HEX = '#77c2de';

const RING_PALETTE = {
  apronBg: hex(INTRO_BLUE_HEX),
  railDark: hex('#1d648f'),
  railMid: hex('#3898c8'),
  matBase: hex('#e8f5fb'),
  matEdge: hex('#bddfed'),
  matStitch: hex('#cce7f3'),
  emblemColor: hex('#b2d8e9'),
  ropeTop: hex('#dc2626'),
  ropeMid: hex('#ffffff'),
  ropeBot: hex('#2563eb'),
  postLeft: [hex('#1e3a8a'), hex('#2563eb'), hex('#60a5fa')] as const,
  postRight: [hex('#7f1d1d'), hex('#dc2626'), hex('#f87171')] as const,
  spotlightTint: hex('#fff7dc'),
  spotlightStrength: 0.1,
} as const;

let cachedStaticRingBase: Frame | null = null;

function buildStaticRingBase(): Frame {
  if (cachedStaticRingBase) return cachedStaticRingBase;

  const frame = new Frame(ARENA_WIDTH, ARENA_HEIGHT);
  const { left, right, top, bottom } = RING_BOUNDS;
  const cx = ARENA_WIDTH / 2;
  const cy = ARENA_HEIGHT / 2;

  // 1. Uniform intro-blue outer apron (blends seamlessly with Screen 3's uniform #77c2de canvas)
  frame.fill(RING_PALETTE.apronBg);

  // Subtle blue ring rail bevel separating apron from canvas mat
  frame.rect(left - 3, top - 3, right - left + 6, bottom - top + 6, RING_PALETTE.railDark);
  frame.rect(left - 2, top - 2, right - left + 4, bottom - top + 4, RING_PALETTE.railMid);

  // 2. Textured square canvas mat with stitched seams, subtle center emblem & dithered overhead spotlight
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      const normDist = dist / 95;
      const dither = bayer(x, y);

      const edgeBand = Math.min(x - left, right - 1 - x, y - top, bottom - 1 - y);
      let c = RING_PALETTE.matBase;
      if (edgeBand < 9) {
        const t = 1 - edgeBand / 9;
        c = dither < t ? RING_PALETTE.matEdge : mix(RING_PALETTE.matBase, RING_PALETTE.matEdge, t * 0.5);
      }

      const n = noise(x, y, 17);
      if (n > 0.84) c = scaleColor(c, 0.96);
      else if (n < 0.12) c = scaleColor(c, 1.03);

      if (
        (x === left + 52 || x === right - 52 || y === top + 52 || y === bottom - 52) &&
        ((x + y) & 3) < 2
      ) {
        c = mix(c, RING_PALETTE.matStitch, 0.55);
      }

      if (Math.abs(dist - 24) < 1.3 || Math.abs(dist - 20) < 0.8) {
        c = mix(c, RING_PALETTE.emblemColor, 0.7);
      } else if (dist < 19 && Math.abs(dy) < 1 && Math.abs(dx) < 14) {
        c = mix(c, RING_PALETTE.emblemColor, 0.45);
      }

      const spotFactor = Math.max(0, 1 - normDist * 1.15);
      const quantizedSpot = spotFactor + (dither - 0.5) * 0.14;
      if (quantizedSpot > 0.35) {
        const boost =
          quantizedSpot > 0.72
            ? 1 + RING_PALETTE.spotlightStrength
            : 1 + RING_PALETTE.spotlightStrength * 0.5;
        c = scaleColor(c, boost, RING_PALETTE.spotlightTint, 0.32);
      } else if (normDist > 0.82 && dither > 0.55) {
        c = scaleColor(c, 0.9);
      }

      frame.set(x, y, c);
    }
  }

  cachedStaticRingBase = frame;
  return frame;
}

function drawFlexingRopes(
  frame: Frame,
  ropeFlex: Readonly<Record<RopeWall, number>>,
  ox: number,
  oy: number,
): void {
  const { left, right, top, bottom } = RING_BOUNDS;
  const spanX = right - left;
  const spanY = bottom - top;
  const dark = hex('#090d16');
  const flash = hex('#fef08a');

  const drawHorizontalRope = (yBase: number, dir: -1 | 1, intensity: number) => {
    const maxBow = Math.round(intensity * 5);
    const rTop = intensity > 0.25 ? mix(RING_PALETTE.ropeTop, flash, intensity * 0.7) : RING_PALETTE.ropeTop;
    const rMid = intensity > 0.25 ? mix(RING_PALETTE.ropeMid, flash, intensity * 0.5) : RING_PALETTE.ropeMid;
    const rBot = intensity > 0.25 ? mix(RING_PALETTE.ropeBot, flash, intensity * 0.7) : RING_PALETTE.ropeBot;
    for (let x = left; x <= right; x++) {
      const u = (x - left) / spanX;
      const bow = Math.round(Math.sin(Math.PI * u) * maxBow) * dir;
      const y = yBase + bow + oy;
      const px = x + ox;
      frame.set(px, y - 2, dark);
      frame.set(px, y - 1, rTop);
      frame.set(px, y, rMid);
      frame.set(px, y + 1, rBot);
      frame.set(px, y + 2, dark);
    }
  };

  const drawVerticalRope = (xBase: number, dir: -1 | 1, intensity: number) => {
    const maxBow = Math.round(intensity * 5);
    const rTop = intensity > 0.25 ? mix(RING_PALETTE.ropeTop, flash, intensity * 0.7) : RING_PALETTE.ropeTop;
    const rMid = intensity > 0.25 ? mix(RING_PALETTE.ropeMid, flash, intensity * 0.5) : RING_PALETTE.ropeMid;
    const rBot = intensity > 0.25 ? mix(RING_PALETTE.ropeBot, flash, intensity * 0.7) : RING_PALETTE.ropeBot;
    for (let y = top; y <= bottom; y++) {
      const u = (y - top) / spanY;
      const bow = Math.round(Math.sin(Math.PI * u) * maxBow) * dir;
      const x = xBase + bow + ox;
      const py = y + oy;
      frame.set(x - 2, py, dark);
      frame.set(x - 1, py, rTop);
      frame.set(x, py, rMid);
      frame.set(x + 1, py, rBot);
      frame.set(x + 2, py, dark);
    }
  };

  drawHorizontalRope(top, -1, ropeFlex.top);
  drawHorizontalRope(bottom, 1, ropeFlex.bottom);
  drawVerticalRope(left, -1, ropeFlex.left);
  drawVerticalRope(right, 1, ropeFlex.right);
}

function drawCornerPost(
  frame: Frame,
  cx: number,
  cy: number,
  ramp: readonly [Color, Color, Color],
  inwardX: -1 | 1,
  inwardY: -1 | 1,
): void {
  const [dark, mid, light] = ramp;
  const outline = hex('#090d16');
  const steel = hex('#94a3b8');

  frame.rect(cx - 5, cy - 5, 10, 10, outline);
  frame.rect(cx - 4, cy - 4, 8, 8, mid);
  frame.rect(cx - 4, cy - 4, 8, 2, light);
  frame.rect(cx - 4, cy - 4, 2, 8, light);
  frame.rect(cx - 4, cy + 2, 8, 2, dark);
  frame.rect(cx + 2, cy - 4, 2, 8, dark);
  frame.rect(cx - 1, cy - 1, 2, 2, steel);

  const px = cx + inwardX * 4;
  const py = cy + inwardY * 4;
  frame.rect(px - 3, py - 3, 6, 6, outline);
  frame.rect(px - 2, py - 2, 4, 4, mid);
  frame.set(px - 1, py - 1, light);
  frame.set(px + 1, py + 1, dark);
}

/** Paint the square 16-bit boxing ring with flexing ropes, padded posts, and optional camera shake offset. */
export function drawRingBackground(
  frame: Frame,
  ropeFlex: Readonly<Record<RopeWall, number>>,
  shakeX = 0,
  shakeY = 0,
): void {
  const base = buildStaticRingBase();
  if (shakeX === 0 && shakeY === 0) {
    frame.copyFrom(base);
  } else {
    frame.fill(RING_PALETTE.apronBg);
    for (let y = 0; y < ARENA_HEIGHT; y++) {
      const sy = y - shakeY;
      if (sy < 0 || sy >= ARENA_HEIGHT) continue;
      for (let x = 0; x < ARENA_WIDTH; x++) {
        const sx = x - shakeX;
        if (sx < 0 || sx >= ARENA_WIDTH) continue;
        frame.data[y * ARENA_WIDTH + x] = base.data[sy * ARENA_WIDTH + sx];
      }
    }
  }

  drawFlexingRopes(frame, ropeFlex, shakeX, shakeY);

  const { left, right, top, bottom } = RING_BOUNDS;
  drawCornerPost(frame, left + shakeX, top + shakeY, RING_PALETTE.postLeft, 1, 1);
  drawCornerPost(frame, left + shakeX, bottom + shakeY, RING_PALETTE.postLeft, 1, -1);
  drawCornerPost(frame, right + shakeX, top + shakeY, RING_PALETTE.postRight, -1, 1);
  drawCornerPost(frame, right + shakeX, bottom + shakeY, RING_PALETTE.postRight, -1, -1);
}

/** Draw crisp pixel hit sparks (gold/orange for hits, electric cyan/white for passive glove blocks). */
export function drawHitSpark(
  frame: Frame,
  kind: SparkKind,
  x: number,
  y: number,
  progress: number,
): void {
  if (progress >= 1) return;
  const cx = Math.round(x);
  const cy = Math.round(y);
  const radius = Math.round(
    (kind === 'power' ? 14 : kind === 'jab' ? 10 : 11) * (0.45 + progress * 0.75),
  );
  const core = hex('#ffffff');
  const mid = kind === 'block' ? hex('#38bdf8') : kind === 'power' ? hex('#facc15') : hex('#fb923c');
  const outer = kind === 'block' ? hex('#0284c7') : kind === 'power' ? hex('#ef4444') : hex('#ea580c');

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [0.7, 0.7],
    [-0.7, 0.7],
    [0.7, -0.7],
    [-0.7, -0.7],
  ] as const;

  for (let i = 0; i < dirs.length; i++) {
    const [dx, dy] = dirs[i];
    const len = i < 4 ? radius : Math.round(radius * 0.75);
    for (let step = 2; step <= len; step++) {
      const px = Math.round(cx + dx * step);
      const py = Math.round(cy + dy * step);
      const c = step < len * 0.45 ? core : step < len * 0.8 ? mid : outer;
      frame.set(px, py, c);
      if (kind === 'power' && step < len * 0.6) {
        frame.set(px, py + 1, c);
      }
    }
  }

  if (progress < 0.55) {
    frame.rect(cx - 2, cy - 2, 5, 5, core);
    frame.set(cx - 3, cy, mid);
    frame.set(cx + 3, cy, mid);
    frame.set(cx, cy - 3, mid);
    frame.set(cx, cy + 3, mid);
  }
}

interface CalloutTheme {
  readonly outline: Color;
  readonly outerFill: Color;
  readonly innerFill: Color;
  readonly textFill: readonly Color[];
  readonly textOutline: Color;
}

const CALLOUT_THEMES: Record<StreakColor, CalloutTheme> = {
  yellow: {
    outline: hex('#1c1004'),
    outerFill: hex('#f59e0b'),
    innerFill: hex('#fde047'),
    textFill: [hex('#ffffff'), hex('#fef08a'), hex('#f59e0b')],
    textOutline: hex('#1c1004'),
  },
  red: {
    outline: hex('#1a0406'),
    outerFill: hex('#dc2626'),
    innerFill: hex('#fb923c'),
    textFill: [hex('#ffffff'), hex('#fef08a'), hex('#fca5a5')],
    textOutline: hex('#1a0406'),
  },
  blue: {
    outline: hex('#040d21'),
    outerFill: hex('#2563eb'),
    innerFill: hex('#38bdf8'),
    textFill: [hex('#ffffff'), hex('#bae6fd'), hex('#60a5fa')],
    textOutline: hex('#040d21'),
  },
};

const calloutSpriteCache = new Map<string, Frame>();

function getCalloutSprite(color: StreakColor, label: StreakLabel, popScale: number): Frame {
  const quantizedScale = Math.round(popScale * 20) / 20;
  const key = `${color}:${label}:${quantizedScale}`;
  const cached = calloutSpriteCache.get(key);
  if (cached) return cached;

  const cfg = CALLOUT_THEMES[color];
  const halfW = Math.round((label === 'Flurry!' ? 38 : 54) * quantizedScale);
  const halfH = Math.round(21 * quantizedScale);
  const pad = 4;
  const w = (halfW + pad) * 2 + 1;
  const h = (halfH + pad) * 2 + 1;
  const cx = halfW + pad;
  const cy = halfH + pad;
  const sprite = new Frame(w, h);

  const spikes = 14;
  const insideStar = (px: number, py: number, radScale: number): boolean => {
    const nx = (px - cx) / (halfW * radScale);
    const ny = (py - cy) / (halfH * radScale);
    const r = Math.hypot(nx, ny);
    if (r > 1.05) return false;
    const angle = Math.atan2(ny, nx);
    const tooth = Math.abs((((angle / (Math.PI * 2)) * spikes) % 1 + 1) % 1 - 0.5) * 2;
    const boundary = 0.64 + tooth * 0.38;
    return r <= boundary;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!insideStar(x, y, 1.08)) continue;
      if (!insideStar(x, y, 1.0)) {
        sprite.set(x, y, cfg.outline);
      } else if (!insideStar(x, y, 0.78)) {
        sprite.set(x, y, cfg.outerFill);
      } else {
        sprite.set(x, y, cfg.innerFill);
      }
    }
  }

  drawPixelTextCentered(sprite, label.toUpperCase(), cx, cy - 4, {
    cell: 1,
    bold: true,
    italic: 3,
    tracking: 1,
    fill: cfg.textFill,
    outline: cfg.textOutline,
    shadow: { color: cfg.outline, dx: 1, dy: 1 },
  });

  calloutSpriteCache.set(key, sprite);
  return sprite;
}

/** 60s Batman comic jagged multi-point pixel starburst with bold pixel lettering. */
export function drawBatmanCallout(
  frame: Frame,
  color: StreakColor,
  label: StreakLabel,
  targetX: number,
  targetY: number,
  progress: number,
): void {
  const popScale =
    progress < 0.14
      ? 0.72 + (progress / 0.14) * 0.36
      : progress < 0.24
        ? 1.08 - ((progress - 0.14) / 0.1) * 0.08
        : 1;
  const sprite = getCalloutSprite(color, label, popScale);
  const halfW = Math.floor(sprite.w / 2);
  const halfH = Math.floor(sprite.h / 2);

  const cx = Math.max(halfW, Math.min(ARENA_WIDTH - halfW - 1, Math.round(targetX)));
  const cy = Math.max(halfH, Math.min(ARENA_HEIGHT - halfH - 1, Math.round(targetY)));
  const ox = cx - halfW;
  const oy = cy - halfH;

  const src = sprite.data;
  for (let y = 0; y < sprite.h; y++) {
    const rowOff = y * sprite.w;
    const dy = oy + y;
    for (let x = 0; x < sprite.w; x++) {
      const col = src[rowOff + x];
      if (col !== 0) {
        frame.set(ox + x, dy, col);
      }
    }
  }
}
