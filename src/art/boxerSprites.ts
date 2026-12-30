// Hand-crafted, palette-indexed 16-bit top-down boxer sprites.
// Authored facing RIGHT (+x = forward) in strict bird's-eye view; mirrored for facing === -1.
// Geometry aligns with simulation constants: SHOULDER_OFFSET_Y = 13, GLOVE_HALF_SIZE = 4, TORSO_HALF_WIDTH = 7.

import { SHOULDER_OFFSET_Y, type FacingDirection } from '../engine/matchEngine';
import { bayer, type Color, Frame, hex, mix } from './frame';
import { type BoxerCosmetic, type HairStyle, HEADBAND_RAMP } from './skins';

// ───────────────────────────── hand-authored matrices ─────────────────────────────

/** 17 x 37 torso, col 9 = x0, row 18 = y0. */
const TORSO: readonly string[] = [
  '......bcccccb....',
  '....bcdddddddcb..',
  '...bcddeeeeeddcb.',
  '..bcddeeeeeeeddcb',
  '..cddeeeeeeeeddcb',
  '.bcddeeeeeeeeddcb',
  '.bcdddeeeeeedddcb',
  '.bccdddeeeedddccb',
  '.bbccddddddddccbb',
  'abbcccdddddddccba',
  'abbbcccddddddccba',
  'abcccdddeedddcba.',
  'acdccddeeeeddccba',
  'acdcdddeeeedddcca',
  'abccddeeeeeddccba',
  'abccddeeeeedddcba',
  'abccdddeeedddccba',
  'abccddddddddddcba',
  'abccddddddddddcba',
  'abbccddddddddccba',
  'abbcccdddddddccba',
  'abbcccdddddddccba',
  'acdccccddddddccba',
  'acdbcccccdddcccba',
  'abbbcccccccccccba',
  'abbbbcccccccccbba',
  '.bbccdddddddddcbb',
  '.bcddeeeeeeeeddcb',
  '.bcddeeeeeeeeddcb',
  '.bcdddeeeeeedddcb',
  '.bccddddeeddddccb',
  '.bbccdddddddddccb',
  '.abbcccccccccccba',
  '..abbccccccccbba.',
  '..aabbbbbbbbbbaa.',
  '....aaabbbbbaa...',
  '......aaaaaa.....',
];

/** Top-down heads across all 6 hairstyles (forward = right). */
const HEADS: Record<
  HairStyle,
  { readonly rows: readonly string[]; readonly cx: number; readonly cy: number }
> = {
  buzz: {
    cx: 7,
    cy: 7,
    rows: [
      '.......cb......',
      '....qrrrrrq....',
      '..qrrsrsrrqd...',
      '..qrsrrrsrrqd..',
      '.pqrrsrrrsqdd..',
      '.pqrrrsrrrqdde.',
      '.pqqrrrrrqqcdd.',
      '.ppqqrqrqqqcdec',
      '.ppqqqqqqqqcdd.',
      '.pppqqqqqqpcdc.',
      '.ppppqqqqqpcc..',
      '..ppppqqqpbcb..',
      '..ppppppppbb...',
      '....ppppppp....',
      '.......ba......',
    ],
  },
  mohawk: {
    cx: 7,
    cy: 7,
    rows: [
      '.......cb......',
      '....cdddddc....',
      '..cddeeeddcd...',
      '..cdeeeeeddcd..',
      '.cdpdpdpdpddd..',
      '.pqpqqpqqpqdde.',
      'prrqrrqrrqqcdd.',
      'qssrssrssrrqdec',
      'pqrqqrqqrqqcdd.',
      '.pqpqqpqqpqcdc.',
      '.bcpbpcpbpcbc..',
      '..bccccccccbb..',
      '..abbbbbbbba...',
      '....aaaaaaa....',
      '.......ba......',
    ],
  },
  curly: {
    cx: 7,
    cy: 7,
    rows: [
      '...pqqp.pqqp...',
      '..prsqqprsqqp..',
      '.prssqprssqpqp.',
      'pqrqqprsqqprqp.',
      'prsqprssqprsqd.',
      'qrssqrsqqprsqd.',
      'pqqprsqqprssqd.',
      'prsqqqprsqqqpdc',
      'pqqprsqprsqqpd.',
      'prsqqqprsqqprd.',
      'pqqprsqqqprsqp.',
      '.pqqqqprsqqqpp.',
      '.ppqqpqqqpqqpp.',
      '..ppqqp.pqqpp..',
      '...ppp...ppp...',
    ],
  },
  slick: {
    cx: 7,
    cy: 7,
    rows: [
      '.......cb......',
      '....pqqqqqp....',
      '..pqrrrrrrqd...',
      '..qrsssssrrqd..',
      '.pqrrrrrrrqqdd.',
      '.qrrssssrrrqdd.',
      'pqqqqqqqqqqcdd.',
      'qrrrrrrrrrqcdec',
      'pqqqqqqqqqqcdd.',
      '.pqrrrrrrqqcdc.',
      '.ppqqqqqqqpcc..',
      '..ppqrrrqqpbc..',
      '..pppqqqqppb...',
      '....ppppppp....',
      '.......ba......',
    ],
  },
  locs: {
    cx: 9,
    cy: 7,
    rows: [
      '..q..q..q..q.....',
      '..rq.rq.rqprp....',
      '...srqsrqsrsqd...',
      '.qpqqpqqpqqqpd...',
      'qrsrssrssrssrqd..',
      '.ppqqpqqpqqpqpd..',
      'qrrsrrsrrsrrsqdd.',
      '.qpqqpqqpqqpqpdec',
      'qrrqrrqrrqrrqqdd.',
      '.ppqqpqqpqqpqpd..',
      'qqrqqrqqrqqrqpd..',
      '.pqpqqpqqpqqpp...',
      '...pqpqpqpqpp....',
      '..pq.pq.pq.pq....',
      '..p..p..p..p.....',
    ],
  },
  headband: {
    cx: 11,
    cy: 7,
    rows: [
      '...........cb......',
      '........JJJJJJJ....',
      '......JJrsrrsrJJ...',
      'hJ....JqrsrrsrrqH..',
      'hHJ..JqrsrrsrrsrqH.',
      '.hHJ.HqrrrsrrrsrqHd',
      '..hHJHqqrrrrrrqqqHd',
      '...hHHqqqrqrqqqqqHe',
      '..hHhHpqqqqqqqqqpHd',
      '.hHHhHppqqqqqqqqph.',
      'hHH..hppppqqqqpph..',
      'hh....hpppppppph...',
      '......hhpppppphh...',
      '........hhhhhhh....',
      '...........ba......',
    ],
  },
};

/** 11 x 11 chunky boxing gloves, center (5, 5). */
const GLOVE_TOP: readonly string[] = [
  '...xxyyyx..',
  'lLxyyzzzyx.',
  'lLxyzzzzyyx',
  'lLxyzzyyyyx',
  'lLxyyyyyyyx',
  'lLwxyyyyyxx',
  'lLwxxxxxxxw',
  'lLwwxxxxxw.',
  '.lwxyyxww..',
  '..wxyyxw...',
  '...wwww....',
];

const GLOVE_BOTTOM: readonly string[] = [
  '...xyyx....',
  '..xyzzyx...',
  'lLwxyyxxyx.',
  'lLxyyzzzyyx',
  'lLxyzzzzyyx',
  'lLxyzyyyyyx',
  'lLxyyyyyyxx',
  'lLxxyyyyxxw',
  'lLwxxxxxxxw',
  '.lwwxxxxxw.',
  '...wwwwww..',
];

/** KO fallen lower body: trunks + legs + boots. */
const KO_LOWER: readonly string[] = [
  '.................ttuuuuuuuvLvt',
  '.km...bbccccbbbb.tuvvvvvvuvLvt',
  'kmm.bbcddddcccccbtuvvvvvvuvLvt',
  'kmmbccdeeddddcccctuuvvvvuuvLvt',
  'kmmbccddddddccccctuuuuuuuuvLvt',
  'kmmbbcccccccbbbcctuuuuuuuuvLvt',
  '.km.abbbbbbbbbbbbttuuuuuuuuLut',
  '..k..aaaaaaaaabbbttuuuuuuuuLut',
  '.............aaabttuuuuuuuuLut',
  '.................tttuuuuuuuLut',
  '.............aaabttuuuuuuuuLut',
  '..k..abbbbbbbbbbbttuuuuuuuuLut',
  '.km.bbccccccccccctuuuuuuuuuLut',
  'kmmbccddddddddccctuuuuuuuuuLut',
  'kmmbccdeedddccccctuuuuuuuuuLut',
  'kmmbbcdddddcccccbtuuuuuuuuuLut',
  '.km.abbcccccbbbb.ttuuuuuuuuLut',
  '..k...aaaaaaaa...tttuuuuuuuLtt',
  '..................tttttttttttt',
];

// ───────────────────────────── pre-compiled flat pixel arrays ─────────────────────────────

/** Flat [x, y, slot, x, y, slot, ...] packed once at module load for zero-GC rendering. */
function compileMatrix(
  rows: readonly string[],
  rowFilter?: (row: number) => boolean,
): Int16Array {
  const tmp: number[] = [];
  for (let r = 0; r < rows.length; r++) {
    if (rowFilter && !rowFilter(r)) continue;
    const row = rows[r];
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch === '.') continue;
      tmp.push(c, r, ch.charCodeAt(0));
    }
  }
  return Int16Array.from(tmp);
}

const TORSO_TOP_PIXELS = compileMatrix(TORSO, (r) => r < 18);
const TORSO_BOT_PIXELS = compileMatrix(TORSO, (r) => r >= 18);
const TORSO_ALL_PIXELS = compileMatrix(TORSO);
const GLOVE_TOP_PIXELS = compileMatrix(GLOVE_TOP);
const GLOVE_BOTTOM_PIXELS = compileMatrix(GLOVE_BOTTOM);
const KO_LOWER_PIXELS = compileMatrix(KO_LOWER);

const HEAD_PIXELS: Record<
  HairStyle,
  { readonly pixels: Int16Array; readonly cx: number; readonly cy: number }
> = {
  buzz: { pixels: compileMatrix(HEADS.buzz.rows), cx: HEADS.buzz.cx, cy: HEADS.buzz.cy },
  mohawk: { pixels: compileMatrix(HEADS.mohawk.rows), cx: HEADS.mohawk.cx, cy: HEADS.mohawk.cy },
  curly: { pixels: compileMatrix(HEADS.curly.rows), cx: HEADS.curly.cx, cy: HEADS.curly.cy },
  slick: { pixels: compileMatrix(HEADS.slick.rows), cx: HEADS.slick.cx, cy: HEADS.slick.cy },
  locs: { pixels: compileMatrix(HEADS.locs.rows), cx: HEADS.locs.cx, cy: HEADS.locs.cy },
  headband: {
    pixels: compileMatrix(HEADS.headband.rows),
    cx: HEADS.headband.cx,
    cy: HEADS.headband.cy,
  },
};

// ───────────────────────────── indexed palette table ─────────────────────────────

export type FlashMode = 'none' | 'hit' | 'block';

const OUT_SKIN = 'O'.charCodeAt(0);
const OUT_HAIR = 'P'.charCodeAt(0);
const OUT_GLOVE = 'W'.charCodeAt(0);
const OUT_BAND = 'X'.charCodeAt(0);
const BOOT_DARK = 'k'.charCodeAt(0);

const paletteCache = new Map<string, Uint32Array>();

function buildPalette(skin: BoxerCosmetic, flash: FlashMode): Uint32Array {
  const key = `${skin.id}:${skin.skinTone.join()}:${skin.hairColor.join()}:${skin.gloveColor.join()}:${flash}`;
  const cached = paletteCache.get(key);
  if (cached) return cached;

  const s = skin.skinTone.map(hex);
  const h = skin.hairColor.map(hex);
  const g = skin.gloveColor.map(hex);
  const b = HEADBAND_RAMP.map(hex);

  const pal = new Uint32Array(128);
  const put = (ch: string, c: Color) => {
    pal[ch.charCodeAt(0)] = c;
  };

  put('a', mix(s[0], s[1], 0.45));
  put('b', s[1]);
  put('c', s[2]);
  put('d', s[3]);
  put('e', s[4]);

  put('p', h[1]);
  put('q', h[2]);
  put('r', h[3]);
  put('s', h[4]);

  put('w', g[1]);
  put('x', g[2]);
  put('y', g[3]);
  put('z', g[4]);

  put('l', hex('#a59e92'));
  put('L', hex('#f6f2e6'));

  put('h', b[1]);
  put('H', b[2]);
  put('J', b[3]);

  put('t', mix(g[0], g[1], 0.4));
  put('u', mix(g[1], g[0], 0.25));
  put('v', g[2]);
  put('k', hex('#0d0a10'));
  put('m', hex('#3a3442'));

  put('O', s[0]);
  put('P', h[0]);
  put('W', g[0]);
  put('X', b[0]);

  if (flash === 'hit') {
    const darkRed = hex('#5a0a12');
    const white = hex('#ffffff');
    for (let k = 1; k < 128; k++) {
      const c = pal[k];
      if (c === 0) continue;
      const isOutline =
        k === OUT_SKIN || k === OUT_HAIR || k === OUT_GLOVE || k === OUT_BAND || k === BOOT_DARK;
      pal[k] = isOutline ? darkRed : mix(c, white, 0.78);
    }
  } else if (flash === 'block') {
    const cyan = hex('#bae6fd');
    for (const ch of ['w', 'x', 'y', 'z']) {
      const code = ch.charCodeAt(0);
      if (pal[code] !== 0) {
        pal[code] = mix(pal[code], cyan, 0.55);
      }
    }
  }

  paletteCache.set(key, pal);
  return pal;
}

// ───────────────────────────── pooled zero-GC sprite buffer ─────────────────────────────

const BUF_W = 100;
const BUF_H = 64;
const BUF_OX = 46;
const BUF_OY = 32;

class SpriteBuf {
  readonly idx = new Uint8Array(BUF_W * BUF_H);
  readonly stampMask = new Uint32Array(BUF_W * BUF_H);
  stampGen = 1;
  minBx = BUF_W;
  maxBx = -1;
  minBy = BUF_H;
  maxBy = -1;

  clear(): void {
    if (this.maxBx >= this.minBx && this.maxBy >= this.minBy) {
      for (let by = this.minBy; by <= this.maxBy; by++) {
        this.idx.fill(0, by * BUF_W + this.minBx, by * BUF_W + this.maxBx + 1);
      }
    }
    this.minBx = BUF_W;
    this.maxBx = -1;
    this.minBy = BUF_H;
    this.maxBy = -1;
  }

  nextGen(): number {
    this.stampGen++;
    if (this.stampGen >= 0x7fffffff) {
      this.stampMask.fill(0);
      this.stampGen = 1;
    }
    return this.stampGen;
  }

  setRaw(bx: number, by: number, v: number): void {
    if (bx < 0 || by < 0 || bx >= BUF_W || by >= BUF_H) return;
    this.idx[by * BUF_W + bx] = v;
    if (bx < this.minBx) this.minBx = bx;
    if (bx > this.maxBx) this.maxBx = bx;
    if (by < this.minBy) this.minBy = by;
    if (by > this.maxBy) this.maxBy = by;
  }
}

const sharedBuf = new SpriteBuf();
const limbScratch = new Int16Array(1200 * 3);

function stampFlat(
  buf: SpriteBuf,
  pixels: Int16Array,
  countTriples: number,
  ox: number,
  oy: number,
  outline: number,
): void {
  const gen = buf.nextGen();
  const mask = buf.stampMask;
  const baseX = ox + BUF_OX;
  const baseY = oy + BUF_OY;

  for (let i = 0; i < countTriples; i += 3) {
    const bx = pixels[i] + baseX;
    const by = pixels[i + 1] + baseY;
    if (bx >= 0 && by >= 0 && bx < BUF_W && by < BUF_H) {
      mask[by * BUF_W + bx] = gen;
    }
  }

  for (let i = 0; i < countTriples; i += 3) {
    const bx = pixels[i] + baseX;
    const by = pixels[i + 1] + baseY;
    if (bx + 1 < BUF_W && bx + 1 >= 0 && by >= 0 && by < BUF_H && mask[by * BUF_W + bx + 1] !== gen) {
      buf.setRaw(bx + 1, by, outline);
    }
    if (bx - 1 >= 0 && bx - 1 < BUF_W && by >= 0 && by < BUF_H && mask[by * BUF_W + bx - 1] !== gen) {
      buf.setRaw(bx - 1, by, outline);
    }
    if (by + 1 < BUF_H && by + 1 >= 0 && bx >= 0 && bx < BUF_W && mask[(by + 1) * BUF_W + bx] !== gen) {
      buf.setRaw(bx, by + 1, outline);
    }
    if (by - 1 >= 0 && by - 1 < BUF_H && bx >= 0 && bx < BUF_W && mask[(by - 1) * BUF_W + bx] !== gen) {
      buf.setRaw(bx, by - 1, outline);
    }
  }

  for (let i = 0; i < countTriples; i += 3) {
    buf.setRaw(pixels[i] + baseX, pixels[i + 1] + baseY, pixels[i + 2]);
  }
}

/** Stamp two flat parts together under one shared silhouette outline (for shoulder-twisted torso). */
function stampDualFlat(
  buf: SpriteBuf,
  aPixels: Int16Array,
  aOx: number,
  aOy: number,
  bPixels: Int16Array,
  bOx: number,
  bOy: number,
  outline: number,
): void {
  const gen = buf.nextGen();
  const mask = buf.stampMask;
  const aBx = aOx + BUF_OX;
  const aBy = aOy + BUF_OY;
  const bBx = bOx + BUF_OX;
  const bBy = bOy + BUF_OY;

  const mark = (px: Int16Array, bx0: number, by0: number) => {
    for (let i = 0; i < px.length; i += 3) {
      const bx = px[i] + bx0;
      const by = px[i + 1] + by0;
      if (bx >= 0 && by >= 0 && bx < BUF_W && by < BUF_H) mask[by * BUF_W + bx] = gen;
    }
  };
  const outlinePass = (px: Int16Array, bx0: number, by0: number) => {
    for (let i = 0; i < px.length; i += 3) {
      const bx = px[i] + bx0;
      const by = px[i + 1] + by0;
      if (bx + 1 < BUF_W && bx + 1 >= 0 && by >= 0 && by < BUF_H && mask[by * BUF_W + bx + 1] !== gen) {
        buf.setRaw(bx + 1, by, outline);
      }
      if (bx - 1 >= 0 && bx - 1 < BUF_W && by >= 0 && by < BUF_H && mask[by * BUF_W + bx - 1] !== gen) {
        buf.setRaw(bx - 1, by, outline);
      }
      if (by + 1 < BUF_H && by + 1 >= 0 && bx >= 0 && bx < BUF_W && mask[(by + 1) * BUF_W + bx] !== gen) {
        buf.setRaw(bx, by + 1, outline);
      }
      if (by - 1 >= 0 && by - 1 < BUF_H && bx >= 0 && bx < BUF_W && mask[(by - 1) * BUF_W + bx] !== gen) {
        buf.setRaw(bx, by - 1, outline);
      }
    }
  };
  const fillPass = (px: Int16Array, bx0: number, by0: number) => {
    for (let i = 0; i < px.length; i += 3) {
      buf.setRaw(px[i] + bx0, px[i + 1] + by0, px[i + 2]);
    }
  };

  mark(aPixels, aBx, aBy);
  mark(bPixels, bBx, bBy);
  outlinePass(aPixels, aBx, aBy);
  outlinePass(bPixels, bBx, bBy);
  fillPass(aPixels, aBx, aBy);
  fillPass(bPixels, bBx, bBy);
}

function normalize3(x: number, y: number, z: number): [number, number, number] {
  const len = Math.hypot(x, y, z);
  return [x / len, y / len, z / len];
}

const LIGHT = normalize3(0.12, -0.6, 0.79);
const SKIN_LEVELS = ['a', 'b', 'c', 'd', 'e'].map((c) => c.charCodeAt(0));

function stampLimb(
  buf: SpriteBuf,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  r0: number,
  r1: number,
  bulge: number,
  outline: number,
): void {
  const maxR = Math.max(r0, r1) + bulge + 1;
  const minX = Math.floor(Math.min(ax, bx) - maxR);
  const maxX = Math.ceil(Math.max(ax, bx) + maxR);
  const minY = Math.floor(Math.min(ay, by) - maxR);
  const maxY = Math.ceil(Math.max(ay, by) + maxR);
  const vx = bx - ax;
  const vy = by - ay;
  const len2 = vx * vx + vy * vy || 1;

  let len = 0;
  for (let y = minY; y <= maxY; y++) {
    const py = y + 0.5;
    for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5;
      let t = ((px - ax) * vx + (py - ay) * vy) / len2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const cx = ax + vx * t;
      const cy = ay + vy * t;
      const r = r0 + (r1 - r0) * t + bulge * Math.sin(Math.PI * Math.min(1, t * 1.6));
      const dx = px - cx;
      const dy = py - cy;
      const d2 = dx * dx + dy * dy;
      const r2 = r * r;
      if (d2 > r2) continue;
      const invR = 1 / r;
      const nz = Math.sqrt(Math.max(0, 1 - d2 / r2));
      let lum = dx * invR * LIGHT[0] + dy * invR * LIGHT[1] + nz * LIGHT[2];
      lum += (bayer(x, y) - 0.5) * 0.08;
      const level = lum > 0.9 ? 4 : lum > 0.72 ? 3 : lum > 0.45 ? 2 : lum > 0.15 ? 1 : 0;
      limbScratch[len] = x;
      limbScratch[len + 1] = y;
      limbScratch[len + 2] = SKIN_LEVELS[level];
      len += 3;
    }
  }

  stampFlat(buf, limbScratch, len, 0, 0, outline);
}

// ───────────────────────────── composition ─────────────────────────────

export type ArmSide = 'top' | 'bottom';

export interface BoxerRig {
  readonly topReach: number;
  readonly bottomReach: number;
  readonly twist: ArmSide | null;
  readonly headShift: number;
  readonly gloveSpread: number;
  readonly bodyShift: number;
  readonly flash: FlashMode;
  readonly ko: boolean;
}

function composeStanding(buf: SpriteBuf, skin: BoxerCosmetic, rig: BoxerRig): void {
  buf.clear();
  const sy = SHOULDER_OFFSET_Y;
  const topY = -sy - rig.gloveSpread;
  const botY = sy + rig.gloveSpread;
  const twistTop = rig.twist === 'top' ? 2 : rig.twist === 'bottom' ? -1 : 0;
  const twistBot = rig.twist === 'bottom' ? 2 : rig.twist === 'top' ? -1 : 0;

  const drawArm = (reach: number, gy: number, side: -1 | 1, twist: number) => {
    const shoulderX = 1 + twist;
    const shoulderY = side * (sy - 0.5);
    const wristX = reach - 3.5;
    if (wristX <= shoulderX + 4) return;
    const d = wristX - shoulderX;
    const flare = Math.max(0, Math.min(2.5, (24 - d) / 5));
    const elbowX = shoulderX + d * 0.48;
    const elbowY = (shoulderY + gy) / 2 + side * flare;
    stampLimb(buf, shoulderX, shoulderY, elbowX, elbowY, 3.7, 3.1, 0.6, OUT_SKIN);
    stampLimb(buf, elbowX, elbowY, wristX, gy + 0.5, 3.0, 2.6, 0.3, OUT_SKIN);
  };

  drawArm(rig.topReach, topY, -1, twistTop);
  drawArm(rig.bottomReach, botY, 1, twistBot);

  const bx = rig.bodyShift;
  stampDualFlat(
    buf,
    TORSO_TOP_PIXELS,
    -9 + bx + twistTop,
    -18,
    TORSO_BOT_PIXELS,
    -9 + bx + twistBot,
    -18,
    OUT_SKIN,
  );

  const head = HEAD_PIXELS[skin.hairStyle];
  stampFlat(
    buf,
    head.pixels,
    head.pixels.length,
    1 + bx + rig.headShift - head.cx,
    -head.cy,
    skin.hairStyle === 'headband' ? OUT_BAND : OUT_HAIR,
  );

  stampFlat(
    buf,
    GLOVE_TOP_PIXELS,
    GLOVE_TOP_PIXELS.length,
    Math.round(rig.topReach) - 5,
    Math.round(topY) - 5,
    OUT_GLOVE,
  );
  stampFlat(
    buf,
    GLOVE_BOTTOM_PIXELS,
    GLOVE_BOTTOM_PIXELS.length,
    Math.round(rig.bottomReach) - 5,
    Math.round(botY) - 5,
    OUT_GLOVE,
  );
}

function composeKo(buf: SpriteBuf, skin: BoxerCosmetic): void {
  buf.clear();
  stampLimb(buf, 2, -11, 12, -18, 3, 2.3, 0.4, OUT_SKIN);
  stampLimb(buf, -3, 11, -12, 16, 3, 2.3, 0.4, OUT_SKIN);
  stampFlat(buf, KO_LOWER_PIXELS, KO_LOWER_PIXELS.length, -39, -9, OUT_SKIN);
  stampFlat(buf, TORSO_ALL_PIXELS, TORSO_ALL_PIXELS.length, -10, -18, OUT_SKIN);
  const head = HEAD_PIXELS[skin.hairStyle];
  stampFlat(
    buf,
    head.pixels,
    head.pixels.length,
    3 - head.cx,
    -head.cy,
    skin.hairStyle === 'headband' ? OUT_BAND : OUT_HAIR,
  );
  stampFlat(buf, GLOVE_TOP_PIXELS, GLOVE_TOP_PIXELS.length, 11, -23, OUT_GLOVE);
  stampFlat(buf, GLOVE_BOTTOM_PIXELS, GLOVE_BOTTOM_PIXELS.length, -19, 12, OUT_GLOVE);
}

export interface DrawBoxerOptions {
  readonly skin: BoxerCosmetic;
  readonly x: number;
  readonly y: number;
  readonly facing: FacingDirection;
  readonly rig: BoxerRig;
  readonly shadowStrength?: number;
}

/** Composite a palette-swappable 16-bit top-down boxer into the framebuffer. */
export function drawBoxer(frame: Frame, options: DrawBoxerOptions): void {
  const buf = sharedBuf;
  if (options.rig.ko) {
    composeKo(buf, options.skin);
  } else {
    composeStanding(buf, options.skin, options.rig);
  }

  const pal = buildPalette(options.skin, options.rig.flash);
  const cx = Math.round(options.x);
  const cy = Math.round(options.y);

  // Soft dithered overhead contact shadow
  const strength = options.shadowStrength ?? 0.72;
  const rx = options.rig.ko ? 26 : 13;
  const ry = options.rig.ko ? 15 : 19;
  const sx = cx + (options.rig.ko ? -options.facing * 12 : 0) + 2;
  const sy = cy + 3;
  const invRx2 = 1 / (rx * rx);
  const invRy2 = 1 / (ry * ry);
  for (let y = -ry; y <= ry; y++) {
    const yy = y * y * invRy2;
    const fy = sy + y;
    for (let x = -rx; x <= rx; x++) {
      const d = x * x * invRx2 + yy;
      if (d > 1) continue;
      if (d > 0.62 && bayer(sx + x, fy) < (d - 0.62) / 0.38) continue;
      frame.shadeAt(sx + x, fy, strength);
    }
  }

  const idx = buf.idx;
  const facing = options.facing;
  for (let by = buf.minBy; by <= buf.maxBy; by++) {
    const rowOff = by * BUF_W;
    const fy = cy + (by - BUF_OY);
    for (let bx = buf.minBx; bx <= buf.maxBx; bx++) {
      const slot = idx[rowOff + bx];
      if (slot === 0) continue;
      const col = pal[slot];
      if (col === 0) continue;
      frame.set(cx + (bx - BUF_OX) * facing, fy, col);
    }
  }
}
