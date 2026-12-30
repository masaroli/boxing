// Structured cosmetic boxer schema + 6 predefined palette-swappable skins.
// Every color ramp is a 5-step indexed progression: [outline, shadow, mid, light, highlight].

import { channels, hex } from './frame';

export type ColorRamp = readonly [
  outline: string,
  shadow: string,
  mid: string,
  light: string,
  highlight: string,
];

export type HairStyle = 'buzz' | 'mohawk' | 'curly' | 'slick' | 'locs' | 'headband';

export interface BoxerCosmetic {
  readonly id: string;
  readonly name: string;
  readonly skinTone: ColorRamp;
  readonly hairStyle: HairStyle;
  readonly hairColor: ColorRamp;
  readonly gloveColor: ColorRamp;
}

export const SKIN_TONES = {
  deepBrown: ['#1e0d09', '#4f2617', '#743a22', '#955233', '#b8714a'],
  tan: ['#30160d', '#8a4c2e', '#b8714a', '#d99668', '#f1ba8a'],
  fair: ['#3a1912', '#b05f48', '#de8d6e', '#f4b394', '#ffd8bf'],
  olive: ['#26180c', '#76502f', '#a47548', '#c69568', '#e0b585'],
  mediumBrown: ['#26140b', '#6b3d22', '#935d37', '#b67f4e', '#d39f6c'],
  peach: ['#381b13', '#a95c41', '#d98a67', '#f1ad87', '#ffd3b1'],
} as const satisfies Record<string, ColorRamp>;

export const HAIR_COLORS = {
  black: ['#08070a', '#17141a', '#29242d', '#3f3845', '#5b5163'],
  red: ['#2a0408', '#7d0e15', '#c8171e', '#f03c2c', '#ff8d5a'],
  ginger: ['#3a1206', '#8a3110', '#c9541c', '#ec7c32', '#ffae5e'],
  jet: ['#05060a', '#131826', '#222a3e', '#384664', '#7186b0'],
  blonde: ['#3a2808', '#9a6e1e', '#d2a234', '#eecd5c', '#fff2a6'],
  sandy: ['#2a190b', '#684320', '#93622e', '#b8854a', '#d8aa6c'],
} as const satisfies Record<string, ColorRamp>;

export const GLOVE_COLORS = {
  gold: ['#3a2104', '#9a5906', '#da950c', '#f8c632', '#fff4a8'],
  white: ['#262838', '#858ba6', '#c6cce0', '#eef1fa', '#ffffff'],
  green: ['#05260d', '#12662a', '#20a33f', '#57d85d', '#bcffa4'],
  purple: ['#1c0931', '#4e1c8a', '#7e35c8', '#ad67f1', '#e4bcff'],
  cyan: ['#03273a', '#0a6d96', '#11a8d7', '#4fd8f6', '#c6f9ff'],
  crimson: ['#2c0307', '#7f0f19', '#c3172a', '#ed4152', '#ffa3ab'],
} as const satisfies Record<string, ColorRamp>;

/** Fixed headband ramp baked into the 'headband' hair silhouette. */
export const HEADBAND_RAMP: ColorRamp = ['#2a0306', '#8c0d16', '#d61a24', '#ff4d43', '#ffb09a'];

export const ROSTER: readonly BoxerCosmetic[] = [
  {
    id: '01',
    name: 'BUZZSAW',
    skinTone: SKIN_TONES.deepBrown,
    hairStyle: 'buzz',
    hairColor: HAIR_COLORS.black,
    gloveColor: GLOVE_COLORS.gold,
  },
  {
    id: '02',
    name: 'RED SPIKE',
    skinTone: SKIN_TONES.tan,
    hairStyle: 'mohawk',
    hairColor: HAIR_COLORS.red,
    gloveColor: GLOVE_COLORS.white,
  },
  {
    id: '03',
    name: 'RUSTY',
    skinTone: SKIN_TONES.fair,
    hairStyle: 'curly',
    hairColor: HAIR_COLORS.ginger,
    gloveColor: GLOVE_COLORS.green,
  },
  {
    id: '04',
    name: 'SLICK',
    skinTone: SKIN_TONES.olive,
    hairStyle: 'slick',
    hairColor: HAIR_COLORS.jet,
    gloveColor: GLOVE_COLORS.purple,
  },
  {
    id: '05',
    name: 'VIPER',
    skinTone: SKIN_TONES.mediumBrown,
    hairStyle: 'locs',
    hairColor: HAIR_COLORS.blonde,
    gloveColor: GLOVE_COLORS.cyan,
  },
  {
    id: '06',
    name: 'RONIN',
    skinTone: SKIN_TONES.peach,
    hairStyle: 'headband',
    hairColor: HAIR_COLORS.sandy,
    gloveColor: GLOVE_COLORS.crimson,
  },
];

function hueOf(hexColor: string): number {
  const [rc, gc, bc] = channels(hex(hexColor));
  const r = rc / 255;
  const g = gc / 255;
  const b = bc / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d < 0.08) return -1;
  let h = 0;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

/** Auto-pick a visually contrasting opponent skin: farthest glove hue + distinct skin tone. */
export function pickContrastingOpponent(player: BoxerCosmetic): BoxerCosmetic {
  const playerHue = hueOf(player.gloveColor[2]);
  let best = ROSTER.find((skin) => skin.id !== player.id) ?? ROSTER[0];
  let bestScore = -1;

  for (const candidate of ROSTER) {
    if (candidate.id === player.id) continue;
    const candidateHue = hueOf(candidate.gloveColor[2]);
    let score: number;
    if (playerHue < 0 || candidateHue < 0) {
      score = playerHue === candidateHue ? 0 : 140;
    } else {
      const diff = Math.abs(playerHue - candidateHue);
      score = Math.min(diff, 360 - diff);
    }
    if (candidate.skinTone !== player.skinTone) {
      score += 15;
    }
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  return best;
}

/** Resolve player and CPU skins from persisted/requested IDs, guaranteeing they are always distinct. */
export function resolveMatchupSkins(
  playerSkinId: unknown,
  cpuSkinId: unknown,
): { readonly playerSkin: BoxerCosmetic; readonly cpuSkin: BoxerCosmetic } {
  const playerSkin = ROSTER.find((skin) => skin.id === playerSkinId) ?? ROSTER[0];
  const requestedCpu = ROSTER.find((skin) => skin.id === cpuSkinId);
  const cpuSkin =
    requestedCpu && requestedCpu.id !== playerSkin.id
      ? requestedCpu
      : pickContrastingOpponent(playerSkin);
  return { playerSkin, cpuSkin };
}
