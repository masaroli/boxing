// Approved Variant D 9:16 Super Punch-Out!!-inspired 16-bit pixel-art intro screen.
// Logical resolution 216x384 (exact 9:16) painted pixel-by-pixel into Frame.

import type { AiDifficulty } from '../engine/aiController';
import { bayer, type Color, Frame, hex, mix, noise, scaleColor } from './frame';
import { drawPixelText, drawPixelTextCentered, measureText } from './pixelFont';
import { drawSoundIcon } from './uiIcons';

export const INTRO_W = 216;
export const INTRO_H = 384;

export type IntroPhase = 'attract' | 'menu' | 'options';
export type IntroMenuItemId = 'select' | 'online' | 'options' | 'audio' | 'difficulty' | 'back';

export interface IntroMenuRow {
  readonly id: IntroMenuItemId;
  readonly label: string;
  readonly ariaLabel: string;
  readonly y: number;
}

export interface IntroRenderState {
  readonly timeSec: number;
  readonly phase: IntroPhase;
  readonly selectedItemId: IntroMenuItemId;
  readonly muted: boolean;
  readonly difficulty: AiDifficulty;
  readonly pendingInviteCode?: string | null;
}

/** Single source of truth for Screen 1's pixel-painted menu rows AND DOM hit-targets. */
export function getIntroMenuRows(
  phase: Exclude<IntroPhase, 'attract'>,
  muted: boolean,
  difficulty: AiDifficulty,
): readonly IntroMenuRow[] {
  if (phase === 'menu') {
    return [
      { id: 'select', label: '1P VS CPU', ariaLabel: '1P vs CPU', y: 255 },
      { id: 'online', label: 'ONLINE FIGHT', ariaLabel: 'Online Fight', y: 270 },
      { id: 'options', label: 'OPTIONS', ariaLabel: 'Options', y: 285 },
    ];
  }
  return [
    {
      id: 'audio',
      label: `AUDIO: ${muted ? 'OFF' : 'ON'}`,
      ariaLabel: `Audio ${muted ? 'Off' : 'On'}`,
      y: 255,
    },
    {
      id: 'difficulty',
      label: `DIFFICULTY: ${difficulty.toUpperCase()}`,
      ariaLabel: `Difficulty ${difficulty}`,
      y: 270,
    },
    { id: 'back', label: 'BACK', ariaLabel: 'Back', y: 285 },
  ];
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

interface CrowdBandSpec {
  readonly yTop: number;
  readonly spacing: number;
  readonly offsetX: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly rowSeed: number;
  readonly brightness: number;
}

const CROWD_BANDS: readonly CrowdBandSpec[] = [
  { yTop: 93, spacing: 14, offsetX: 7, scaleX: 1, scaleY: 1, rowSeed: 0, brightness: 0.34 },
  { yTop: 111, spacing: 17, offsetX: 6, scaleX: 1.15, scaleY: 1.75, rowSeed: 1, brightness: 0.56 },
  { yTop: 142, spacing: 21, offsetX: 13, scaleX: 1.35, scaleY: 2.0, rowSeed: 2, brightness: 0.74 },
  { yTop: 173, spacing: 25, offsetX: 4, scaleX: 1.55, scaleY: 2.15, rowSeed: 3, brightness: 0.9 },
  { yTop: 203, spacing: 34, offsetX: 18, scaleX: 2.0, scaleY: 2.2, rowSeed: 4, brightness: 1.04 },
];

interface CameraFlashEvent {
  readonly x: number;
  readonly y: number;
  readonly periodSec: number;
  readonly phaseOffsetSec: number;
}

const CAMERA_FLASH_EVENTS: readonly CameraFlashEvent[] = [
  { x: 38, y: 122, periodSec: 2.9, phaseOffsetSec: 0.2 },
  { x: 172, y: 152, periodSec: 3.4, phaseOffsetSec: 1.1 },
  { x: 58, y: 184, periodSec: 3.1, phaseOffsetSec: 1.9 },
  { x: 146, y: 120, periodSec: 4.1, phaseOffsetSec: 0.7 },
  { x: 112, y: 154, periodSec: 3.7, phaseOffsetSec: 2.4 },
  { x: 186, y: 186, periodSec: 2.7, phaseOffsetSec: 1.5 },
  { x: 26, y: 152, periodSec: 3.9, phaseOffsetSec: 3.0 },
  { x: 92, y: 186, periodSec: 3.3, phaseOffsetSec: 0.5 },
];

let cachedStaticIntro: Frame | null = null;

function stampSpectator(
  frame: Frame,
  sprite: readonly string[],
  cx: number,
  topY: number,
  band: Pick<CrowdBandSpec, 'scaleX' | 'scaleY' | 'brightness'>,
  seed: number,
): void {
  const { scaleX, scaleY, brightness } = band;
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
      frame.rect(px, py, Math.max(1, Math.ceil(scaleX)), Math.max(1, Math.ceil(scaleY)), col);
    }
  }
}

function drawCrowdBand(frame: Frame, band: CrowdBandSpec): void {
  let idx = 0;
  for (let x = band.offsetX; x < INTRO_W + band.spacing; x += band.spacing) {
    const seed = band.rowSeed * 37 + idx * 13;
    const sprite = FAN_SPRITES[(seed + band.rowSeed) % FAN_SPRITES.length];
    const jitterY = (seed % 3) - 1;
    stampSpectator(frame, sprite, x, band.yTop + jitterY, band, seed);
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

  drawPixelTextCentered(frame, 'BOXING', INTRO_W / 2, 32, {
    cell: 4,
    bold: true,
    italic: 3,
    tracking: 1,
    fill: [hex('#ffffff'), hex('#bae6fd'), hex('#38bdf8'), hex('#2563eb'), hex('#1e3a8a')],
    bevel: { light: hex('#ffffff'), dark: hex('#082f49') },
    outline: hex('#020617'),
    outerOutline: hex('#ef4444'),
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

  frame.rect(0, 98, INTRO_W, 134, hex('#060408'));
  for (const band of CROWD_BANDS) {
    drawCrowdBand(frame, band);
  }

  drawHorizontalRope(frame, 104, hex('#fca5a5'), hex('#dc2626'), hex('#7f1d1d'));
  drawHorizontalRope(frame, 136, hex('#ffffff'), hex('#e2e8f0'), hex('#64748b'));
  drawHorizontalRope(frame, 168, hex('#bae6fd'), hex('#38bdf8'), hex('#1d4ed8'));
  drawHorizontalRope(frame, 200, hex('#ffffff'), hex('#e2e8f0'), hex('#64748b'));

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

  for (const flash of CAMERA_FLASH_EVENTS) {
    const phase = (state.timeSec + flash.phaseOffsetSec) % flash.periodSec;
    if (phase < 0.07) {
      drawCameraFlash(frame, flash.x, flash.y, 1);
    } else if (phase < 0.14) {
      drawCameraFlash(frame, flash.x, flash.y, 2);
    } else if (phase < 0.25) {
      drawCameraFlash(frame, flash.x, flash.y, 3);
    } else if (phase < 0.32) {
      drawCameraFlash(frame, flash.x, flash.y, 2);
    } else if (phase < 0.38) {
      drawCameraFlash(frame, flash.x, flash.y, 1);
    }
  }

  if (state.phase !== 'attract') {
    drawSoundIcon(frame, INTRO_W - 22, 9, state.muted);
  }

  if (state.phase === 'attract') {
    if (state.pendingInviteCode) {
      drawPixelTextCentered(frame, `JOINING ROOM ${state.pendingInviteCode}`, INTRO_W / 2, 252, {
        ...ACTIVE_MENU_STYLE,
        cell: 1,
      });
    }
    const blinkOn = Math.floor(state.timeSec * 2.1) % 2 === 0;
    if (blinkOn) {
      drawPixelTextCentered(
        frame,
        'PRESS START',
        INTRO_W / 2,
        state.pendingInviteCode ? 272 : 268,
        INACTIVE_MENU_STYLE,
      );
    }
    return;
  }

  const rows = getIntroMenuRows(state.phase, state.muted, state.difficulty);
  for (const row of rows) {
    drawCenteredMenuRow(frame, row.label, row.y, row.id === state.selectedItemId);
  }
}
