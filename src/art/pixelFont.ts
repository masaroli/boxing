// Hand-drawn 5x7 arcade bitmap font + pixel text painter for comic starbursts and pixel UI.

import { type Color, Frame } from './frame';

const GLYPHS: Record<string, readonly string[]> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.####'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  J: ['..###', '...#.', '...#.', '...#.', '#..#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '#.#.#', '.#.#.'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  '0': ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  '2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  '3': ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  '!': ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
  '.': ['.....', '.....', '.....', '.....', '.....', '.....', '..#..'],
  ',': ['.....', '.....', '.....', '.....', '.....', '..#..', '.#...'],
  '-': ['.....', '.....', '.....', '.###.', '.....', '.....', '.....'],
  '—': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  ':': ['.....', '..#..', '.....', '.....', '.....', '..#..', '.....'],
  '/': ['....#', '...#.', '...#.', '..#..', '.#...', '.#...', '#....'],
  '?': ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'],
  "'": ['..#..', '..#..', '.....', '.....', '.....', '.....', '.....'],
  '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
  '<': ['...#.', '..##.', '.###.', '####.', '.###.', '..##.', '...#.'],
  '>': ['.#...', '.##..', '.###.', '.####', '.###.', '.##..', '.#...'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
};

export const GLYPH_W = 5;
export const GLYPH_H = 7;

export interface PixelTextStyle {
  readonly cell?: number;
  readonly bold?: boolean;
  readonly tracking?: number;
  readonly italic?: number;
  readonly fill: readonly Color[];
  readonly bevel?: { readonly light: Color; readonly dark: Color };
  readonly outline?: Color;
  readonly outline2?: Color;
  readonly shadow?: { readonly color: Color; readonly dx: number; readonly dy: number };
}

export function measureText(
  text: string,
  style: Pick<PixelTextStyle, 'cell' | 'bold' | 'tracking'>,
): { w: number; h: number } {
  const cell = style.cell ?? 1;
  const adv = (GLYPH_W + (style.bold ? 1 : 0) + (style.tracking ?? 1)) * cell;
  const chars = [...text.toUpperCase()];
  return {
    w: Math.max(0, chars.length * adv - (style.tracking ?? 1) * cell),
    h: GLYPH_H * cell,
  };
}

function buildMask(text: string, style: PixelTextStyle): { mask: Uint8Array; w: number; h: number } {
  const cell = style.cell ?? 1;
  const { w: tw, h: th } = measureText(text, style);
  const shear = style.italic ? Math.ceil(th / style.italic) : 0;
  const w = tw + (style.bold ? cell : 0) + shear + 1;
  const h = th;
  const mask = new Uint8Array(w * h);
  const adv = (GLYPH_W + (style.bold ? 1 : 0) + (style.tracking ?? 1)) * cell;

  [...text.toUpperCase()].forEach((ch, i) => {
    const glyph = GLYPHS[ch] ?? GLYPHS['?'];
    for (let gy = 0; gy < GLYPH_H; gy++) {
      for (let gx = 0; gx < GLYPH_W; gx++) {
        if (glyph[gy][gx] !== '#') continue;
        for (let b = 0; b <= (style.bold ? 1 : 0); b++) {
          for (let cy = 0; cy < cell; cy++) {
            for (let cx = 0; cx < cell; cx++) {
              const py = gy * cell + cy;
              const off = style.italic ? Math.floor((h - 1 - py) / style.italic) : 0;
              const px = i * adv + (gx + b) * cell + cx + off;
              if (px >= 0 && px < w) mask[py * w + px] = 1;
            }
          }
        }
      }
    }
  });
  return { mask, w, h };
}

function dilated(at: (x: number, y: number) => number, x: number, y: number, r: number): boolean {
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (Math.abs(dx) + Math.abs(dy) > r + (r > 1 ? 1 : 0)) continue;
      if (at(x + dx, y + dy)) return true;
    }
  }
  return false;
}

export function drawPixelText(
  frame: Frame,
  text: string,
  x: number,
  y: number,
  style: PixelTextStyle,
): number {
  const { mask, w, h } = buildMask(text, style);
  const cell = style.cell ?? 1;
  const at = (mx: number, my: number) => (mx >= 0 && my >= 0 && mx < w && my < h ? mask[my * w + mx] : 0);
  const o1 = style.outline !== undefined ? 1 : 0;
  const o2 = style.outline2 !== undefined ? 1 : 0;
  const pad = o1 + o2;

  if (style.shadow) {
    const steps = Math.max(Math.abs(style.shadow.dx), Math.abs(style.shadow.dy));
    for (let s = steps; s >= 1; s--) {
      const ox = Math.round((style.shadow.dx * s) / steps);
      const oy = Math.round((style.shadow.dy * s) / steps);
      for (let my = -pad; my < h + pad; my++) {
        for (let mx = -pad; mx < w + pad; mx++) {
          if (dilated(at, mx, my, pad)) frame.set(x + mx + ox, y + my + oy, style.shadow.color);
        }
      }
    }
  }
  if (style.outline2 !== undefined) {
    for (let my = -pad; my < h + pad; my++) {
      for (let mx = -pad; mx < w + pad; mx++) {
        if (dilated(at, mx, my, pad)) frame.set(x + mx, y + my, style.outline2);
      }
    }
  }
  if (style.outline !== undefined) {
    for (let my = -1; my < h + 1; my++) {
      for (let mx = -1; mx < w + 1; mx++) {
        if (dilated(at, mx, my, 1)) frame.set(x + mx, y + my, style.outline);
      }
    }
  }

  const fill = style.fill;
  for (let my = 0; my < h; my++) {
    const band = fill[Math.min(fill.length - 1, Math.floor((my / h) * fill.length))];
    for (let mx = 0; mx < w; mx++) {
      if (!at(mx, my)) continue;
      let c = band;
      if (style.bevel && cell >= 2) {
        if (!at(mx, my - 1) || !at(mx - 1, my)) c = style.bevel.light;
        else if (!at(mx, my + 1) || !at(mx + 1, my)) c = style.bevel.dark;
      }
      frame.set(x + mx, y + my, c);
    }
  }
  return w;
}

export function drawPixelTextCentered(
  frame: Frame,
  text: string,
  cx: number,
  y: number,
  style: PixelTextStyle,
): void {
  const m = measureText(text, style);
  const shear = style.italic ? Math.ceil(m.h / style.italic) : 0;
  drawPixelText(frame, text, Math.round(cx - (m.w + shear) / 2), y, style);
}
