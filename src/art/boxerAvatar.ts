// Hand-crafted 48x48 16-bit SNES-style front-3/4 boxer avatars for Screen 2 (Character Select).
// Unified silhouette matrices with centered eyes looking at the user and wrapless bottom-cropped gloves.

import { type Color, Frame, hex, mix } from './frame';
import { type BoxerCosmetic, type HairStyle, HEADBAND_RAMP } from './skins';

export const AVATAR_SIZE = 48;

export interface DrawAvatarOptions {
  readonly skin: BoxerCosmetic;
  readonly facing?: 1 | -1;
  readonly bgMode: 'tile' | 'hero';
  readonly bobOffsetY?: number;
  readonly gloveOffsetY?: number;
}

const BODY_TORSO: readonly string[] = [
  '.................aaaaaaaaa..................',
  '................abbbbbbbbba.................',
  '...............abbbcccccbbba................',
  '.............aabbbcccccccbbbaa..............',
  '..........aaabbbccdddddddccbbbaaa...........',
  '.......aaabbcccdddddddddddddddccbbba........',
  '.....aabbccdddeeeeddddddddeeeedddccbbba.....',
  '....abbccddeeeeeeeddcccdddeeeeeeeddccbba....',
  '...abbcdddeeeeeeeeddccddddeeeeeeeedddcbba...',
  '..abbcddeeeeeeedddddccdddddeeeeeeedddccbba..',
  '..abcddeeeeeeddddddbbbdddddeeeeeedddddcbba..',
  '.abcddeeeeeeddddbbbccbbbddddeeeedddddddcbba.',
  '.abccdeeeedddddbbccccccbbdddeeeddddddddcbba.',
  '.abccdddddddddbbcddddddcbdddeedddddddddcbba.',
  '.abccddddddddbcdddeeeeddcbddddddddddddccbba.',
  '.abbccddddddbcdddeeeeeeddcbdddddddddddccbba.',
  '.abbccddddddbcdddeeeeeeddcbddddddddddccbbba.',
  '.abbbccdddddbccdddeeeedddcbdddddddddccbbbba.',
  '..abbccdddddbccddddddddddcbddddddddccbbbba..',
  '..abbbccddddbbccddddddddccbbddddddcccbbba...',
  '..abbbcccdddbbbcccccccccccbbbddddcccbbbba...',
  '..aabbbccccccbbbbccccccccbbbbccccccbbbbaa...',
];

const HEAD_BASE: readonly string[] = [
  '......bbbbbbbb......',
  '....bbccccccccbb....',
  '...bcddddddddddcb...',
  '..bcdddeeeeeedddcb..',
  '..bcddeeeeeeeeddcb..',
  '..bcdddeeeeeedddcb..',
  '..bcddddddddddddcb..',
  '.bbckkkkddddkkkkcbb.',
  'bcbdWkkWdcedWkkWdcb.',
  'bcbdWkkWdcedWkkWdcb.',
  'bcbddddddeeddddddcb.',
  'bcbdccccdeedccccdcb.',
  '.bbcddddcbbcdeddcbb.',
  '..bcddddddddddddcb..',
  '..bcdddccccccdddcb..',
  '...bcddckkkkddccb...',
  '...bbcdddeedddcbb...',
  '....bbccddddccbb....',
  '......bbbbbbbb......',
];

const HAIR_OVERLAYS: Record<
  HairStyle,
  { readonly ox: number; readonly oy: number; readonly rows: readonly string[] }
> = {
  buzz: {
    ox: 1,
    oy: -2,
    rows: [
      '.....qqrrrrqq.....',
      '...qqrrssssrrqq...',
      '..pqrrrrrrrrrrqp..',
      '.ppqrrrrrrrrrrqpp.',
      '.ppqqqqqqqqqqqqpp.',
      '.pppqqqqqqqqqqppp.',
      '.pp............pp.',
      '.p..............p.',
    ],
  },
  mohawk: {
    ox: 5,
    oy: -9,
    rows: [
      '....rrs...',
      '...rrssr..',
      '..qrrssrq.',
      '..qrrssrq.',
      '.pqrrssrq.',
      '.pqrssrrq.',
      '.pqrssrrp.',
      '.pqrrrrqp.',
      '..pqqrqp..',
      '..ppqqpp..',
      '...pppp...',
    ],
  },
  curly: {
    ox: -1,
    oy: -5,
    rows: [
      '.....pqqp..pqqp.....',
      '...pqrrsqpqrrsqp....',
      '..pqrsrrqpqrsrrqp...',
      '.pqrssrrqrrssrrqp...',
      '.pqqrrqqrsrrqrrqqp..',
      'pqrssrrqrrqqrrsrqp..',
      'pqqrrqqp....pqqrqqp.',
      'pqqrqp........pqqqp.',
      '.ppqp..........ppp..',
      '.ppp................',
    ],
  },
  slick: {
    ox: 0,
    oy: -4,
    rows: [
      '.....qqrrrrrrqq.....',
      '...qqrrssssssrrqq...',
      '..qrrssrrrrrrssrrq..',
      '.pqrrrrrrrrrrrrrrqp.',
      '.pqqqqrrrrrrqqqqqqp.',
      '.ppqqqqqqqqqqqqqqpp.',
      '.ppp............ppp.',
      '.pp..............p..',
    ],
  },
  locs: {
    ox: -1,
    oy: -4,
    rows: [
      '.....qqrrrrqq.....',
      '...qqrrssssrrqq...',
      '..pqrrqqrrqqrrqp..',
      '.pqrqqpqrqqpqrqqp.',
      'pqsqpqqrqqrqqpqsqp',
      'pqrp..pqqqqp..pqrp',
      'pqsp..........pqsp',
      'pqrp..........pqrp',
      'pqsp..........pqsp',
      'pqrp..........pqrp',
      'pqsp..........pqqp',
      'pqrp...........pp.',
      'pqsp..............',
      '.pp...............',
    ],
  },
  headband: {
    ox: -4,
    oy: -4,
    rows: [
      '........qqrrrrqq........',
      '......qqrrssssrrqq......',
      '.....pqrrrrrrrrrrqp.....',
      '.....pqrrqqrrqqrrqp.....',
      '....hHHHHHHHHHHHHHHh....',
      '..hHHJJJJJJJJJJJJJJHh...',
      'hHHJJHHHHHHHHHHHHHHHh...',
      'hh..hHHHHHHHHHHHHHHh....',
      '.hHHh..............h....',
      'hh......................',
    ],
  },
};

const GLOVE_LEFT: readonly string[] = [
  '.....xxxxxxxx.....',
  '...xxyyyyyyyyxx...',
  '..xyyyzzzzzzyyyx..',
  '.xxyyzzzzzzzzyyxx.',
  '.xyyzzzzzzzyyyyyx.',
  'xxyyzzzzyyyyyyyyxx',
  'xxyyyyyyyyyyyyyyxx',
  'xxyyyyyyyyyyxyyyxx',
  'xxyyyyyyyyywxyyyxx',
  'xxyyyyyyyywxyyyyxx',
  'xxyyyyyyywxyyyyyxx',
  'xxxyyyyywxyyyyyyxx',
  '.xxyyyyywxyyyyyxx.',
  '.xwxyyywwxyyyyxxx.',
  '.xwwxxxxwxyyyxxxx.',
  '..wwxxxxwwxxxxxx..',
  '..wwwxxxxxxxxwww..',
  '...wwwwwwwwwwww...',
];

const GLOVE_RIGHT: readonly string[] = [
  '.....xxxxxxxx.....',
  '...xxyyyyyyyyxx...',
  '..xyyyzzzzzzyyyx..',
  '.xxyyzzzzzzzzyyxx.',
  '.xyyyyyzzzzzzzyyx.',
  'xxyyyyyyyyzzzzyyxx',
  'xxyyyyyyyyyyyyyyxx',
  'xxyyyxyyyyyyyyyyxx',
  'xxyyyxwyyyyyyyyyxx',
  'xxyyyyxwyyyyyyyyxx',
  'xxyyyyyxwyyyyyyyxx',
  'xxyyyyyyxwyyyyyxxx',
  '.xxyyyyyxwyyyyyxx.',
  '.xxxyyyyxwwyyyxwx.',
  '.xxxxyyyxwxxxxwwx.',
  '..xxxxxxwwxxxxww..',
  '..wwwxxxxxxxxwww..',
  '...wwwwwwwwwwww...',
];

const OUT_SKIN = 'O'.charCodeAt(0);
const OUT_HAIR = 'P'.charCodeAt(0);
const OUT_GLOVE = 'G'.charCodeAt(0);
const OUT_BAND = 'B'.charCodeAt(0);

const paletteCache = new Map<string, Uint32Array>();

function getPalette(skin: BoxerCosmetic): Uint32Array {
  const key = `${skin.id}:${skin.skinTone[2]}:${skin.hairColor[2]}:${skin.gloveColor[2]}`;
  const cached = paletteCache.get(key);
  if (cached) return cached;

  const s = skin.skinTone.map(hex);
  const h = skin.hairColor.map(hex);
  const g = skin.gloveColor.map(hex);
  const b = HEADBAND_RAMP.map(hex);
  const p = new Uint32Array(128);
  const put = (ch: string, col: Color) => {
    p[ch.charCodeAt(0)] = col;
  };

  put('a', mix(s[0], s[1], 0.48));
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

  put('h', b[1]);
  put('H', b[2]);
  put('J', b[3]);

  put('W', hex('#f8fafc'));
  put('k', hex('#0b0810'));

  put('O', s[0]);
  put('P', h[0]);
  put('G', g[0]);
  put('B', b[0]);

  paletteCache.set(key, p);
  return p;
}

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

function collectMatrix(rows: readonly string[], ox: number, oy: number): [number, number, number][] {
  const pixels: [number, number, number][] = [];
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch === '.') continue;
      pixels.push([ox + c, oy + r, ch.charCodeAt(0)]);
    }
  }
  return pixels;
}

function stampWithOutline(
  idxBuf: Uint8Array,
  pixels: readonly (readonly [number, number, number])[],
  outlineSlot: number,
): void {
  const own = new Set<number>();
  for (const [x, y] of pixels) own.add((y + 64) * 256 + (x + 64));

  for (const [x, y] of pixels) {
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= AVATAR_SIZE || ny >= AVATAR_SIZE) continue;
      if (!own.has((ny + 64) * 256 + (nx + 64))) {
        idxBuf[ny * AVATAR_SIZE + nx] = outlineSlot;
      }
    }
  }

  for (const [x, y, slot] of pixels) {
    if (x < 0 || y < 0 || x >= AVATAR_SIZE || y >= AVATAR_SIZE) continue;
    idxBuf[y * AVATAR_SIZE + x] = slot;
  }
}

let cachedTileBg: Frame | null = null;

function getTileBg(): Frame {
  if (cachedTileBg) return cachedTileBg;
  const bg = new Frame(AVATAR_SIZE, AVATAR_SIZE);
  const topC = hex('#4b1d2b');
  const midC = hex('#7a312c');
  const botC = hex('#b85c2d');
  const darkVig = hex('#1f0c14');
  for (let y = 0; y < AVATAR_SIZE; y++) {
    const t = y / (AVATAR_SIZE - 1);
    const base = t < 0.55 ? mix(topC, midC, t / 0.55) : mix(midC, botC, (t - 0.55) / 0.45);
    for (let x = 0; x < AVATAR_SIZE; x++) {
      const edge = Math.hypot((x - AVATAR_SIZE / 2) / (AVATAR_SIZE * 0.65), (y - AVATAR_SIZE / 2) / (AVATAR_SIZE * 0.65));
      const vig = edge > 0.7 ? mix(base, darkVig, Math.min(0.45, (edge - 0.7) * 0.8)) : base;
      bg.set(x, y, vig);
    }
  }
  cachedTileBg = bg;
  return bg;
}

export function drawBoxerAvatar(frame: Frame, options: DrawAvatarOptions): void {
  const w = AVATAR_SIZE;
  const h = AVATAR_SIZE;
  const facing = options.facing ?? 1;
  const bobY = Math.round(options.bobOffsetY ?? 0);
  const gloveBobY = Math.round(options.gloveOffsetY ?? bobY);
  const pal = getPalette(options.skin);

  if (options.bgMode === 'tile') {
    frame.copyFrom(getTileBg());
  } else {
    frame.fill(0);
  }

  const idxBuf = new Uint8Array(w * h);

  stampWithOutline(idxBuf, collectMatrix(BODY_TORSO, 2, 27 + bobY), OUT_SKIN);

  const headX = 14;
  const headY = 10 + bobY;
  stampWithOutline(idxBuf, collectMatrix(HEAD_BASE, headX, headY), OUT_SKIN);

  const hair = HAIR_OVERLAYS[options.skin.hairStyle];
  stampWithOutline(
    idxBuf,
    collectMatrix(hair.rows, headX + hair.ox, headY + hair.oy),
    options.skin.hairStyle === 'headband' ? OUT_BAND : OUT_HAIR,
  );

  stampWithOutline(idxBuf, collectMatrix(GLOVE_LEFT, 5, 34 + gloveBobY), OUT_GLOVE);
  stampWithOutline(idxBuf, collectMatrix(GLOVE_RIGHT, 25, 35 + gloveBobY), OUT_GLOVE);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const slot = idxBuf[y * w + x];
      if (slot === 0) continue;
      const col = pal[slot];
      if (col === 0) continue;
      const dx = facing === 1 ? x : w - 1 - x;
      frame.set(dx, y, col);
    }
  }
}
