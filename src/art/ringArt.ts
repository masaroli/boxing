// Approved Variant D 16-bit square boxing ring with uniform intro-blue outer apron,
// textured light-canvas mat, flexing red/white/blue ropes, and blue/red corner posts.

import { ARENA_HEIGHT, ARENA_WIDTH, RING_BOUNDS, type RopeWall } from '../engine/matchEngine';
import { bayer, type Color, Frame, hex, mix, noise, scaleColor } from './frame';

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

  frame.fill(RING_PALETTE.apronBg);

  frame.rect(left - 3, top - 3, right - left + 6, bottom - top + 6, RING_PALETTE.railDark);
  frame.rect(left - 2, top - 2, right - left + 4, bottom - top + 4, RING_PALETTE.railMid);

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

function drawRope(
  frame: Frame,
  axis: 'horizontal' | 'vertical',
  anchor: number,
  start: number,
  end: number,
  dir: -1 | 1,
  intensity: number,
  ox: number,
  oy: number,
): void {
  const span = end - start;
  const maxBow = Math.round(intensity * 5);
  const dark = hex('#090d16');
  const flash = hex('#fef08a');
  const rTop = intensity > 0.25 ? mix(RING_PALETTE.ropeTop, flash, intensity * 0.7) : RING_PALETTE.ropeTop;
  const rMid = intensity > 0.25 ? mix(RING_PALETTE.ropeMid, flash, intensity * 0.5) : RING_PALETTE.ropeMid;
  const rBot = intensity > 0.25 ? mix(RING_PALETTE.ropeBot, flash, intensity * 0.7) : RING_PALETTE.ropeBot;
  const band: readonly [number, Color][] = [
    [-2, dark],
    [-1, rTop],
    [0, rMid],
    [1, rBot],
    [2, dark],
  ];

  for (let pos = start; pos <= end; pos++) {
    const u = (pos - start) / span;
    const bow = Math.round(Math.sin(Math.PI * u) * maxBow) * dir;
    for (const [offset, col] of band) {
      if (axis === 'horizontal') {
        frame.set(pos + ox, anchor + bow + oy + offset, col);
      } else {
        frame.set(anchor + bow + ox + offset, pos + oy, col);
      }
    }
  }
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
  frame.copyFrom(buildStaticRingBase(), shakeX, shakeY, RING_PALETTE.apronBg);

  const { left, right, top, bottom } = RING_BOUNDS;
  drawRope(frame, 'horizontal', top, left, right, -1, ropeFlex.top, shakeX, shakeY);
  drawRope(frame, 'horizontal', bottom, left, right, 1, ropeFlex.bottom, shakeX, shakeY);
  drawRope(frame, 'vertical', left, top, bottom, -1, ropeFlex.left, shakeX, shakeY);
  drawRope(frame, 'vertical', right, top, bottom, 1, ropeFlex.right, shakeX, shakeY);

  drawCornerPost(frame, left + shakeX, top + shakeY, RING_PALETTE.postLeft, 1, 1);
  drawCornerPost(frame, left + shakeX, bottom + shakeY, RING_PALETTE.postLeft, 1, -1);
  drawCornerPost(frame, right + shakeX, top + shakeY, RING_PALETTE.postRight, -1, 1);
  drawCornerPost(frame, right + shakeX, bottom + shakeY, RING_PALETTE.postRight, -1, -1);
}
