// Hand-crafted darkened & Bayer-dithered 16-bit pixel-art country flag backdrops.
// Supports arbitrary frame dimensions (48x48 portrait tiles as well as wider Hero VS / Post-Match cards).

import { bayer, type Color, Frame, hex, mix, scaleColor } from './frame';
import type { CountryCode } from './skins';

type FlagSampler = (x: number, y: number, w: number, h: number, u: number, v: number, d: number) => Color;

const DARK_VIG = hex('#060913');
const FLAG_WHITE = hex('#526072');
const FLAG_WHITE_DARK = hex('#3f4b5b');

const ARG_BLUE = hex('#1d6a96');
const ARG_BLUE_DARK = hex('#144c6e');
const SUN_GOLD = hex('#b8860b');
const SUN_BRIGHT = hex('#e2ab22');

const MEX_GREEN = hex('#0e5c2c');
const MEX_GREEN_DARK = hex('#093f1e');
const MEX_WHITE = hex('#546273');
const MEX_RED = hex('#851a24');
const MEX_RED_DARK = hex('#5e1018');
const EAGLE_BROWN = hex('#7c4d18');
const EAGLE_GOLD = hex('#b48126');

const USA_NAVY = hex('#112352');
const USA_NAVY_DARK = hex('#0a1636');
const USA_STAR = hex('#9aa8be');
const USA_RED = hex('#7e1922');
const USA_RED_DARK = hex('#5c1017');
const USA_WHITE = hex('#536173');

const RUS_WHITE = hex('#455164');
const RUS_WHITE_DARK = hex('#354050');
const RUS_BLUE = hex('#173b8a');
const RUS_BLUE_DARK = hex('#102963');
const RUS_RED = hex('#801a22');
const RUS_RED_DARK = hex('#5c1117');

const ESP_RED = hex('#801720');
const ESP_RED_DARK = hex('#5b0e15');
const ESP_YELLOW = hex('#946b10');
const ESP_YELLOW_DARK = hex('#704f09');
const ESP_CREST = hex('#b8342e');
const ESP_CREST_GOLD = hex('#c99a2c');

const ENG_WHITE = hex('#4b5769');
const ENG_WHITE_DARK = hex('#3a4454');
const ENG_RED = hex('#941a25');
const ENG_RED_DARK = hex('#6b1019');

function ditherPick(d: number, threshold: number, dark: Color, light: Color): Color {
  return d < threshold ? dark : light;
}

const FLAG_SAMPLERS: Record<CountryCode, FlagSampler> = {
  ARG: (x, y, w, h, _u, v, d) => {
    let col =
      v < 0.33 || v >= 0.67
        ? ditherPick(d, 0.45, ARG_BLUE_DARK, ARG_BLUE)
        : ditherPick(d, 0.45, FLAG_WHITE_DARK, FLAG_WHITE);
    const dx = x - w / 2 + 0.5;
    const dy = y - (h / 2) * 0.88 + 0.5;
    const r = Math.hypot(dx, dy);
    const minDim = Math.min(w, h);
    if (r < minDim * 0.085) {
      return r < minDim * 0.05 ? SUN_BRIGHT : SUN_GOLD;
    }
    if (r < minDim * 0.145) {
      const ray = Math.abs(Math.sin(Math.atan2(dy, dx) * 4));
      if (ray > 0.82) col = SUN_GOLD;
    }
    return col;
  },

  MEX: (x, y, w, h, u, _v, d) => {
    let col =
      u < 0.333
        ? ditherPick(d, 0.45, MEX_GREEN_DARK, MEX_GREEN)
        : u < 0.667
          ? ditherPick(d, 0.45, FLAG_WHITE_DARK, MEX_WHITE)
          : ditherPick(d, 0.45, MEX_RED_DARK, MEX_RED);
    const scale = Math.min(w, h) / 48;
    const nx = Math.round((x - w / 2 + 0.5) / scale);
    const ny = Math.round((y - (h / 2) * 0.92 + 0.5) / scale);
    if (Math.abs(nx) <= 4 && ny >= -3 && ny <= 3) {
      if (ny === -2 && Math.abs(nx) <= 1) col = EAGLE_GOLD;
      else if (ny >= -1 && ny <= 1 && Math.abs(nx) <= 3) col = EAGLE_BROWN;
      else if (ny === 2 && Math.abs(nx) <= 2) col = MEX_GREEN;
    }
    return col;
  },

  USA: (x, y, w, h, u, v, d) => {
    const isRed = Math.floor(v * 9) % 2 === 0;
    let col = isRed
      ? ditherPick(d, 0.4, USA_RED_DARK, USA_RED)
      : ditherPick(d, 0.4, FLAG_WHITE_DARK, USA_WHITE);
    if (u < 0.48 && v < 0.54) {
      col = ditherPick(d, 0.42, USA_NAVY_DARK, USA_NAVY);
      const maxX = Math.floor(w * 0.48) - 2;
      const maxY = Math.floor(h * 0.54) - 2;
      if (x >= 2 && x <= maxX && y >= 2 && y <= maxY) {
        if ((y % 4 === 3 && x % 4 === 3) || (y % 4 === 1 && x % 4 === 1 && x > 2 && y > 2)) {
          col = USA_STAR;
        }
      }
    }
    return col;
  },

  RUS: (_x, _y, _w, _h, _u, v, d) => {
    if (v < 0.333) return ditherPick(d, 0.55, RUS_WHITE_DARK, RUS_WHITE);
    if (v < 0.667) return ditherPick(d, 0.45, RUS_BLUE_DARK, RUS_BLUE);
    return ditherPick(d, 0.45, RUS_RED_DARK, RUS_RED);
  },

  ESP: (x, y, w, h, _u, v, d) => {
    let col =
      v < 0.25 || v >= 0.75
        ? ditherPick(d, 0.45, ESP_RED_DARK, ESP_RED)
        : ditherPick(d, 0.4, ESP_YELLOW_DARK, ESP_YELLOW);
    const scale = Math.min(w, h) / 48;
    const cx = Math.round((x - w * 0.28) / scale);
    const cy = Math.round((y - h * 0.5) / scale);
    if (cx >= -2 && cx <= 3 && cy >= -6 && cy <= 5) {
      if (cy <= -4 && cx >= -1 && cx <= 2) col = ESP_CREST_GOLD;
      else if (cy >= -3 && cy <= 3 && cx >= -1 && cx <= 2) {
        col = ((cx + cy) & 1) === 0 ? ESP_CREST : ESP_CREST_GOLD;
      } else if (cx === -2 || cx === 3) {
        col = FLAG_WHITE;
      }
    }
    return col;
  },

  ENG: (_x, _y, _w, _h, u, v, d) => {
    const barHalf = 0.095;
    const du = Math.abs(u - 0.5);
    const dv = Math.abs(v - 0.5);
    if (du < barHalf || dv < barHalf) {
      const isEdge = Math.abs(du - barHalf) < 0.025 || Math.abs(dv - barHalf) < 0.025;
      return isEdge && d < 0.5 ? ENG_RED_DARK : ENG_RED;
    }
    return ditherPick(d, 0.48, ENG_WHITE_DARK, ENG_WHITE);
  },
};

const flagCache = new Map<string, Frame>();

/** Render a darkened, Bayer-dithered 16-bit pixel country flag backdrop into the target Frame. */
export function drawFlagBackdrop(frame: Frame, countryCode: CountryCode): void {
  const { w, h } = frame;
  const cacheKey = `${countryCode}:${w}x${h}`;
  const cached = flagCache.get(cacheKey);
  if (cached) {
    frame.copyFrom(cached);
    return;
  }

  const built = new Frame(w, h);
  const sampler = FLAG_SAMPLERS[countryCode];

  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const d = bayer(x, y);
      let col = sampler(x, y, w, h, u, v, d);

      // Subtle radial dark vignette + CRT scanline shading for foreground boxer contrast
      const edgeDist = Math.hypot((u - 0.5) * 1.45, (v - 0.5) * 1.45);
      if (edgeDist > 0.62) {
        const vigT = Math.min(0.55, (edgeDist - 0.62) * 0.9);
        if (d < vigT + 0.12) {
          col = mix(col, DARK_VIG, 0.55);
        }
      }
      if ((y & 1) === 1) {
        col = scaleColor(col, 0.91);
      }

      built.set(x, y, col);
    }
  }

  if (flagCache.size < 32) {
    flagCache.set(cacheKey, built);
  }
  frame.copyFrom(built);
}
