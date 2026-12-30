// Approved Variant D 9:16 Super Punch-Out!!-inspired 16-bit pixel-art intro screen.
// Logical resolution 216x384 (exact 9:16) painted pixel-by-pixel into Frame.

import type { AiDifficulty } from '../engine/aiController';
import { bayer, type Color, Frame, hex, mix, noise, scaleColor } from './frame';
import { drawPixelText, drawPixelTextCentered, measureText } from './pixelFont';

export const INTRO_W = 216;
export const INTRO_H = 384;

export type IntroPhase = 'attract' | 'menu' | 'options';
export type IntroMenuIndex = 0 | 1 | 2;

export interface IntroRenderState {
  readonly timeSec: number;
  readonly phase: IntroPhase;
  readonly menuIndex: IntroMenuIndex;
  readonly muted: boolean;
  readonly difficulty: AiDifficulty;
}

const FAN_CHEER: readonly string[] = [
  '....hhhhhh....',
  '..hhHHHHHHhh..',
  '.hH12222221Hh.',
  '.h1233223321h.',
  '.h12k2222k21h.',
  '.h1222112221h.',
  '..h121kk121h..',
  '..k112kk211k..',
  '.sSk111111kSs.',
  'sSSSksssskSSSs',
  'sSSkksssskkSSs',
];

const FAN_SHADES: readonly string[] = [
  '...hhhhhhhh...',
  '..h12333321h..',
  '.k1233333321k.',
  '.k1gggggggg1k.',
  '.k1gkk22kkg1k.',
  '.k1222112221k.',
  '..k121ww121k..',
  '..k112kk211k..',
  '.sSk111111kSs.',
  'sSSSksssskSSSs',
  'sSSkksssskkSSs',
];

const FAN_CURLY: readonly string[] = [
  '..hhHhhhhHhh..',
  '.hHHhHHHHhHHh.',
  'hH1223333221Hh',
  'hH12k2222k21Hh',
  'hH1222112221Hh',
  '.h1221kk1221h.',
  '.hH11222211Hh.',
  '..hkk1111kkh..',
  '.sSSk1111kSSs.',
  'sSSSksssskSSSs',
  'sSSkksssskkSSs',
];

const FAN_FIST: readonly string[] = [
  '...........k23k',
  '....hhhhhh.k22k',
  '..hhHHHHhh.k12k',
  '.h12233221hk11k',
  '.h12k22k21hk2k.',
  '.h12211221h1k..',
  '..k121kk21k1k..',
  '..k1122211k1k..',
  '.sSk111111kSk..',
  'sSSSksssskSSs..',
  'sSSkksssskkSs..',
];

const FAN_CAMERA: readonly string[] = [
  '...hhhhhhhh...',
  '..hHHHHHHHHh..',
  '.h1223333221h.',
  '.h12k2222k21h.',
  '.h1222112221h.',
  '..k11kwwwwk1k.',
  '..k11kwggwk1k.',
  '..k11kwwwwk1k.',
  '.sSk11kkkk1kSs',
  'sSSSksssskSSSs',
  'sSSkksssskkSSs',
];

const FAN_SPRITES = [FAN_CHEER, FAN_SHADES, FAN_CURLY, FAN_FIST, FAN_CAMERA] as const;

const SKIN_RAMPS: readonly (readonly [Color, Color, Color])[] = [
  [hex('#5c2e14'), hex('#a85b28'), hex('#e69c4c')],
  [hex('#4a2210'), hex('#8a4620'), hex('#c97a3e')],
  [hex('#6b3818'), hex('#be7032'), hex('#f0b264')],
  [hex('#3d1c0e'), hex('#72391a'), hex('#a86032')],
];

const HAIR_RAMPS: readonly (readonly [Color, Color])[] = [
  [hex('#1a100c'), hex('#3d2518')],
  [hex('#3b180a'), hex('#8a3c16')],
  [hex('#4d3410'), hex('#a67824')],
  [hex('#1f2937'), hex('#4b5563')],
  [hex('#1a2e1a'), hex('#3f623f')],
];

const SHIRT_RAMPS: readonly (readonly [Color, Color])[] = [
  [hex('#1e293b'), hex('#3b4f6e')],
  [hex('#5c161c'), hex('#9e2a32')],
  [hex('#16385c'), hex('#2d6299')],
  [hex('#1a3d24'), hex('#2e6b3e')],
  [hex('#4a225c'), hex('#7b3d99')],
  [hex('#5c3412'), hex('#995a22')],
];

let cachedStaticIntro: Frame | null = null;

function stampSpectator(
  frame: Frame,
  sprite: readonly string[],
  cx: number,
  topY: number,
  scaleX: number,
  scaleY: number,
  seed: number,
  brightness: number,
): void {
  const skin = SKIN_RAMPS[seed % SKIN_RAMPS.length];
  const hair = HAIR_RAMPS[(seed * 3 + 1) % HAIR_RAMPS.length];
  const shirt = SHIRT_RAMPS[(seed * 5 + 2) % SHIRT_RAMPS.length];
  const outline = hex('#07050a');
  const white = scaleColor(hex('#f8fafc'), brightness);
  const accent = scaleColor(hex('#38bdf8'), brightness);

  const w = sprite[0].length;
  const startX = Math.round(cx - (w * scaleX) / 2);

  for (let r = 0; r < sprite.length; r++) {
    const row = sprite[r];
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch === '.') continue;
      let col: Color;
      switch (ch) {
        case 'k':
          col = outline;
          break;
        case '1':
          col = scaleColor(skin[0], brightness);
          break;
        case '2':
          col = scaleColor(skin[1], brightness);
          break;
        case '3':
          col = scaleColor(skin[2], brightness);
          break;
        case 'h':
          col = scaleColor(hair[0], brightness);
          break;
        case 'H':
          col = scaleColor(hair[1], brightness);
          break;
        case 's':
          col = scaleColor(shirt[0], brightness);
          break;
        case 'S':
          col = scaleColor(shirt[1], brightness);
          break;
        case 'g':
          col = accent;
          break;
        case 'w':
          col = white;
          break;
        default:
          col = outline;
      }
      const px = startX + Math.floor(c * scaleX);
      const py = topY + Math.floor(r * scaleY);
      const pw = Math.max(1, Math.ceil(scaleX));
      const ph = Math.max(1, Math.ceil(scaleY));
      frame.rect(px, py, pw, ph, col);
    }
  }
}

function drawCrowdBand(
  frame: Frame,
  yTop: number,
  spacing: number,
  offsetX: number,
  scaleX: number,
  scaleY: number,
  rowSeed: number,
  brightness: number,
): void {
  let idx = 0;
  for (let x = offsetX; x < INTRO_W + spacing; x += spacing) {
    const seed = rowSeed * 37 + idx * 13;
    const sprite = FAN_SPRITES[(seed + rowSeed) % FAN_SPRITES.length];
    const jitterY = (seed % 3) - 1;
    stampSpectator(frame, sprite, x, yTop + jitterY, scaleX, scaleY, seed, brightness);
    idx++;
  }
}

function drawHorizontalRope(frame: Frame, y: number, hi: Color, mid: Color, lo: Color): void {
  const dark = hex('#05070e');
  for (let x = 0; x < INTRO_W; x++) {
    frame.set(x, y - 3, dark);
    frame.set(x, y - 2, hi);
    frame.set(x, y - 1, mid);
    frame.set(x, y, mid);
    frame.set(x, y + 1, lo);
    frame.set(x, y + 2, dark);
  }
}

function buildStaticIntroFrame(): Frame {
  if (cachedStaticIntro) return cachedStaticIntro;

  const frame = new Frame(INTRO_W, INTRO_H);

  // Upper dark stadium space cleanly holding the title above the crowd
  frame.fill(hex('#05070d'));
  for (let y = 0; y < 104; y++) {
    for (let x = 0; x < INTRO_W; x++) {
      const beamL = Math.max(0, 1 - Math.abs(x - 42 - y * 0.42) / 40);
      const beamR = Math.max(0, 1 - Math.abs(x - 174 + y * 0.42) / 40);
      const beam = Math.max(beamL, beamR) * (1 - y / 130);
      if (beam > 0.22 && bayer(x, y) < beam * 0.42) {
        frame.set(x, y, hex('#10182b'));
      }
    }
  }
  frame.rect(0, 10, INTRO_W, 2, hex('#0c1220'));
  for (let x = 14; x < INTRO_W; x += 32) {
    frame.rect(x, 0, 2, 16, hex('#0d1424'));
  }

  // Cyan/blue beveled "BOXING" logo + tight subtitle cleanly above the crowd
  drawPixelTextCentered(frame, 'BOXING', INTRO_W / 2, 32, {
    cell: 4,
    bold: true,
    italic: 3,
    tracking: 1,
    fill: [hex('#ffffff'), hex('#bae6fd'), hex('#38bdf8'), hex('#2563eb'), hex('#1e3a8a')],
    bevel: { light: hex('#ffffff'), dark: hex('#082f49') },
    outline: hex('#020617'),
    outline2: hex('#ef4444'),
    shadow: { color: hex('#020617'), dx: 3, dy: 4 },
  });

  drawPixelTextCentered(frame, 'TRAP YOUR RIVAL ON THE ROPES', INTRO_W / 2, 70, {
    cell: 1,
    bold: true,
    tracking: 1,
    fill: [hex('#ffffff'), hex('#e0f2fe'), hex('#bae6fd')],
    outline: hex('#020617'),
    shadow: { color: hex('#020617'), dx: 1, dy: 1 },
  });

  // Warm-amber spectator bands separated by Red / White / Cyan / White ropes
  frame.rect(0, 98, INTRO_W, 134, hex('#060408'));
  drawCrowdBand(frame, 93, 14, 7, 1, 1, 0, 0.34);
  drawCrowdBand(frame, 111, 17, 6, 1.15, 1.75, 1, 0.56);
  drawCrowdBand(frame, 142, 21, 13, 1.35, 2.0, 2, 0.74);
  drawCrowdBand(frame, 173, 25, 4, 1.55, 2.15, 3, 0.9);
  drawCrowdBand(frame, 203, 34, 18, 2.0, 2.2, 4, 1.04);

  drawHorizontalRope(frame, 104, hex('#fca5a5'), hex('#dc2626'), hex('#7f1d1d'));
  drawHorizontalRope(frame, 136, hex('#ffffff'), hex('#e2e8f0'), hex('#64748b'));
  drawHorizontalRope(frame, 168, hex('#bae6fd'), hex('#38bdf8'), hex('#1d4ed8'));
  drawHorizontalRope(frame, 200, hex('#ffffff'), hex('#e2e8f0'), hex('#64748b'));

  // Apron rail + pale-blue dithered ring canvas mat
  const railTop = 228;
  frame.rect(0, railTop, INTRO_W, 2, hex('#091322'));
  frame.rect(0, railTop + 2, INTRO_W, 3, hex('#7dd3fc'));
  frame.rect(0, railTop + 5, INTRO_W, 7, hex('#3898c8'));
  frame.rect(0, railTop + 12, INTRO_W, 3, hex('#1d648f'));

  const matTop = 243;
  const matLight = hex('#96d6ec');
  const matMid = hex('#77c2de');
  const matDeep = hex('#5ba8c8');
  for (let y = matTop; y < INTRO_H; y++) {
    const t = (y - matTop) / (INTRO_H - matTop);
    for (let x = 0; x < INTRO_W; x++) {
      const d = bayer(x, y);
      let c = matMid;
      if (t < 0.16) {
        c = d < t / 0.16 ? matLight : matDeep;
      } else if (t < 0.56) {
        c = d < 0.65 ? matLight : matMid;
      } else {
        c = d < (t - 0.56) / 0.54 ? matDeep : matMid;
      }
      if (noise(x, y, 13) > 0.88) c = scaleColor(c, 0.96);
      frame.set(x, y, c);
    }
  }

  // Perspective floor championship medallion emblem
  const emX = INTRO_W / 2;
  const emY = 344;
  const rx = 90;
  const ry = 36;
  const ringDark = hex('#1e293b');
  const ringGold = hex('#d9a426');
  const ringGoldHi = hex('#fde047');
  const innerNavy = hex('#2c4478');
  const innerLight = hex('#4a69a8');
  const gloveRed = hex('#c82828');
  const gloveHi = hex('#f87171');
  const white = hex('#f8fafc');

  for (let y = emY - ry - 2; y <= emY + ry + 2; y++) {
    for (let x = emX - rx - 2; x <= emX + rx + 2; x++) {
      const nx = (x - emX) / rx;
      const ny = (y - emY) / ry;
      const r = Math.hypot(nx, ny);
      if (r > 1.03) continue;
      if (r > 0.97) {
        frame.set(x, y, ringDark);
      } else if (r > 0.78) {
        const band = ny < -0.2 ? ringGoldHi : ringGold;
        frame.set(x, y, bayer(x, y) > 0.7 ? mix(band, ringDark, 0.25) : band);
      } else if (r > 0.73) {
        frame.set(x, y, ringDark);
      } else {
        const stripe = Math.abs(ny + nx * 0.28) < 0.22;
        const inner = Math.hypot(nx * 1.6, ny * 1.6) < 0.55;
        if (inner) {
          frame.set(x, y, ny < 0 ? gloveHi : gloveRed);
        } else if (stripe) {
          frame.set(x, y, white);
        } else {
          frame.set(x, y, ny < 0 ? innerLight : innerNavy);
        }
      }
    }
  }

  cachedStaticIntro = frame;
  return frame;
}

const FLASH_STAGE_1: readonly string[] = [
  '.....b.....',
  '.....c.....',
  '.....w.....',
  '....cwc....',
  '...cwwwc...',
  'bcwwwwwwwcb',
  '...cwwwc...',
  '....cwc....',
  '.....w.....',
  '.....c.....',
  '.....b.....',
];

const FLASH_STAGE_2: readonly string[] = [
  'b.........b',
  '.cw.....wc.',
  '..cww.wwc..',
  '..bwwwwwb..',
  '...wwwww...',
  '..bwwwwwb..',
  '..cwwwwwc..',
  '.cw..w..wc.',
  'b.........b',
];

const FLASH_STAGE_3: readonly string[] = [
  '....b.w.b....',
  '..b.w.c.w.b..',
  '.b.cwwwwwc.b.',
  '..cwwwwwwwc..',
  'b.wwwwwwwww.b',
  '.cwwwwwwwwwc.',
  'w.wwwwwwwww.w',
  '.cwwwwwwwwwc.',
  'b.wwwwwwwww.b',
  '..cwwwwwwwc..',
  '.b.cwwwwwc.b.',
  '..b.w.c.w.b..',
  '....b.w.b....',
];

function drawCameraFlash(frame: Frame, cx: number, cy: number, stage: 1 | 2 | 3): void {
  const sprite = stage === 1 ? FLASH_STAGE_1 : stage === 2 ? FLASH_STAGE_2 : FLASH_STAGE_3;
  const blue = hex('#2563eb');
  const cyan = hex('#93c5fd');
  const white = hex('#ffffff');
  const ox = Math.round(cx - sprite[0].length / 2);
  const oy = Math.round(cy - sprite.length / 2);

  for (let r = 0; r < sprite.length; r++) {
    const row = sprite[r];
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch === '.') continue;
      frame.set(ox + c, oy + r, ch === 'w' ? white : ch === 'c' ? cyan : blue);
    }
  }
}

const CAMERA_FLASH_EVENTS: readonly (readonly [number, number, number, number])[] = [
  [38, 122, 2.9, 0.2],
  [172, 152, 3.4, 1.1],
  [58, 184, 3.1, 1.9],
  [146, 120, 4.1, 0.7],
  [112, 154, 3.7, 2.4],
  [186, 186, 2.7, 1.5],
  [26, 152, 3.9, 3.0],
  [92, 186, 3.3, 0.5],
];

const ACTIVE_MENU_STYLE = {
  cell: 2,
  bold: true,
  tracking: 1,
  fill: [hex('#fffbeb'), hex('#fde047'), hex('#f59e0b')],
  outline: hex('#050811'),
  shadow: { color: hex('#050811'), dx: 1, dy: 2 },
} as const;

const INACTIVE_MENU_STYLE = {
  cell: 2,
  bold: true,
  tracking: 1,
  fill: [hex('#ffffff'), hex('#e2e8f0'), hex('#cbd5e1')],
  outline: hex('#050811'),
  shadow: { color: hex('#050811'), dx: 1, dy: 2 },
} as const;

const SPEAKER_ON: readonly string[] = [
  '.....kk....k..',
  '....kSk...kwk.',
  '...kSSk.k..kwk',
  '.kkSSSkkwk..wk',
  'kSSsSSk.wk..wk',
  'kSSsSSk.wk..wk',
  'kSSsSSk.wk..wk',
  '.kkSSSkkwk..wk',
  '...kSSk.k..kwk',
  '....kSk...kwk.',
  '.....kk....k..',
];

const SPEAKER_MUTED: readonly string[] = [
  '.....kk.......',
  '....kSk.......',
  '...kSSk.k...k.',
  '.kkSSSkkrk.krk',
  'kSSsSSk.krkrk.',
  'kSSsSSk..krk..',
  'kSSsSSk.krkrk.',
  '.kkSSSkkrk.krk',
  '...kSSk.k...k.',
  '....kSk.......',
  '.....kk.......',
];

export const SOUND_ICON_W = 14;
export const SOUND_ICON_H = 11;

export function drawSoundIcon(frame: Frame, left: number, top: number, muted: boolean): void {
  const sprite = muted ? SPEAKER_MUTED : SPEAKER_ON;
  const outline = hex('#020617');
  const dark = hex('#94a3b8');
  const light = hex('#f8fafc');
  const wave = hex('#fde047');
  const red = hex('#ef4444');

  for (let r = 0; r < sprite.length; r++) {
    const row = sprite[r];
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch === '.') continue;
      const col =
        ch === 'k'
          ? outline
          : ch === 's'
            ? dark
            : ch === 'S'
              ? light
              : ch === 'w'
                ? wave
                : red;
      frame.set(left + c, top + r, col);
    }
  }
}

function drawCenteredMenuRow(frame: Frame, label: string, y: number, active: boolean): void {
  const style = {
    ...(active ? ACTIVE_MENU_STYLE : INACTIVE_MENU_STYLE),
    cell: 1,
  };
  const { w } = measureText(label, style);
  const labelX = Math.round(INTRO_W / 2 - w / 2);

  drawPixelText(frame, label, labelX, y, style);
  if (active) {
    drawPixelText(frame, '>', labelX - 10, y, style);
  }
}

export function renderIntroScene(frame: Frame, state: IntroRenderState): void {
  frame.copyFrom(buildStaticIntroFrame());

  for (const [fx, fy, period, offset] of CAMERA_FLASH_EVENTS) {
    const phase = (state.timeSec + offset) % period;
    if (phase < 0.07) {
      drawCameraFlash(frame, fx, fy, 1);
    } else if (phase < 0.14) {
      drawCameraFlash(frame, fx, fy, 2);
    } else if (phase < 0.25) {
      drawCameraFlash(frame, fx, fy, 3);
    } else if (phase < 0.32) {
      drawCameraFlash(frame, fx, fy, 2);
    } else if (phase < 0.38) {
      drawCameraFlash(frame, fx, fy, 1);
    }
  }

  if (state.phase !== 'attract') {
    drawSoundIcon(frame, INTRO_W - 22, 9, state.muted);
  }

  if (state.phase === 'attract') {
    const blinkOn = Math.floor(state.timeSec * 2.1) % 2 === 0;
    if (blinkOn) {
      drawPixelTextCentered(frame, 'PRESS START', INTRO_W / 2, 268, INACTIVE_MENU_STYLE);
    }
    return;
  }

  if (state.phase === 'menu') {
    drawCenteredMenuRow(frame, 'SELECT CHARACTER', 262, state.menuIndex === 0);
    drawCenteredMenuRow(frame, 'OPTIONS', 278, state.menuIndex === 1);
    return;
  }

  drawCenteredMenuRow(frame, `AUDIO: ${state.muted ? 'OFF' : 'ON'}`, 255, state.menuIndex === 0);
  drawCenteredMenuRow(
    frame,
    `DIFFICULTY: ${state.difficulty.toUpperCase()}`,
    270,
    state.menuIndex === 1,
  );
  drawCenteredMenuRow(frame, 'BACK', 285, state.menuIndex === 2);
}
