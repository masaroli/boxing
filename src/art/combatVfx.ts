// Combat impact VFX: 8-ray pixel hit sparks and 60s Batman jagged comic starburst callouts.

import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  type StreakColor,
  type StreakLabel,
} from '../engine/matchEngine';
import type { SparkKind } from '../ringEffects';
import { type Color, Frame, hex } from './frame';
import { drawPixelTextCentered, measureText } from './pixelFont';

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

  const textStyle = {
    cell: 1,
    bold: true,
    italic: 3,
    tracking: 1,
    fill: cfg.textFill,
    outline: cfg.textOutline,
    shadow: { color: cfg.outline, dx: 1, dy: 1 },
  } as const;

  const upperLabel = label.toUpperCase();
  const measured = measureText(upperLabel, textStyle);
  // Size buffer to encompass both the outermost 1.08*1.02 jagged spike tips AND full outlined/shadowed text
  const extentX = Math.max(Math.ceil(halfW * 1.12) + 2, Math.ceil(measured.w / 2) + 4);
  const extentY = Math.max(Math.ceil(halfH * 1.12) + 2, Math.ceil(measured.h / 2) + 4);
  const w = extentX * 2 + 1;
  const h = extentY * 2 + 1;
  const cx = extentX;
  const cy = extentY;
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

  drawPixelTextCentered(sprite, upperLabel, cx, cy - 4, textStyle);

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
  viewportMargin = 0,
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

  const minX = viewportMargin + halfW;
  const maxX = ARENA_WIDTH - viewportMargin - halfW - 1;
  const minY = viewportMargin + halfH;
  const maxY = ARENA_HEIGHT - viewportMargin - halfH - 1;

  const cx = minX <= maxX ? Math.max(minX, Math.min(maxX, Math.round(targetX))) : Math.floor(ARENA_WIDTH / 2);
  const cy = minY <= maxY ? Math.max(minY, Math.min(maxY, Math.round(targetY))) : Math.floor(ARENA_HEIGHT / 2);

  frame.blit(sprite, cx - halfW, cy - halfH);
}
