// Structured cosmetic boxer schema + 6 World Circuit palette-swappable skins.
// Every color ramp is a 5-step indexed progression: [outline, shadow, mid, light, highlight].

import { channels, hex } from './frame';

export type ColorRamp = readonly [
  outline: string,
  shadow: string,
  mid: string,
  light: string,
  highlight: string,
];

export type CountryCode = 'ARG' | 'MEX' | 'USA' | 'RUS' | 'ESP' | 'ENG';

export type FaceArchetype = 'roque' | 'canelo' | 'cassius' | 'ivan' | 'paco' | 'lennox';

export type HairStyle = 'mopTop' | 'gingerCrop' | 'fade' | 'flattop' | 'slick' | 'locs';

export interface BoxerCosmetic {
  readonly id: string;
  readonly name: string;
  readonly countryName: string;
  readonly countryCode: CountryCode;
  readonly faceArchetype: FaceArchetype;
  readonly skinTone: ColorRamp;
  readonly hairStyle: HairStyle;
  readonly hairColor: ColorRamp;
  readonly gloveColor: ColorRamp;
  readonly eyeHex: string;
  readonly victoryQuote: string;
}

export const DRAW_QUOTE = 'NO QUARTER GIVEN — STILL DEADLOCKED AT THE BELL!';

export const SKIN_TONES = {
  fairWarm: ['#3a1912', '#a85a43', '#d68567', '#efa98b', '#ffd0b6'],
  peach: ['#381b13', '#a95c41', '#d98a67', '#f1ad87', '#ffd3b1'],
  deepBrown: ['#1e0d09', '#4f2617', '#743a22', '#955233', '#b8714a'],
  pale: ['#351918', '#a05f58', '#d28f86', '#edb7ae', '#ffddd6'],
  olive: ['#26180c', '#76502f', '#a47548', '#c69568', '#e0b585'],
  mediumBrown: ['#26140b', '#6b3d22', '#935d37', '#b67f4e', '#d39f6c'],
} as const satisfies Record<string, ColorRamp>;

export const HAIR_COLORS = {
  black: ['#08070a', '#17141a', '#29242d', '#3f3845', '#5b5163'],
  ginger: ['#3a1206', '#8a3110', '#c9541c', '#ec7c32', '#ffae5e'],
  jet: ['#05060a', '#131826', '#222a3e', '#384664', '#86a2d4'],
  blonde: ['#3a2808', '#9a6e1e', '#d2a234', '#eecd5c', '#fff2a6'],
} as const satisfies Record<string, ColorRamp>;

export const GLOVE_COLORS = {
  celeste: ['#062b42', '#1372a3', '#38bdf8', '#7dd3fc', '#e0f2fe'],
  green: ['#05260d', '#12662a', '#20a33f', '#57d85d', '#bcffa4'],
  crimson: ['#2c0307', '#7f0f19', '#c3172a', '#ed4152', '#ffa3ab'],
  white: ['#262838', '#858ba6', '#c6cce0', '#eef1fa', '#ffffff'],
  gold: ['#3a2104', '#9a5906', '#da950c', '#f8c632', '#fff4a8'],
  purple: ['#1c0931', '#4e1c8a', '#7e35c8', '#ad67f1', '#e4bcff'],
} as const satisfies Record<string, ColorRamp>;

export const ROSTER: readonly BoxerCosmetic[] = [
  {
    id: '01',
    name: 'ROQUE',
    countryName: 'ARGENTINA',
    countryCode: 'ARG',
    faceArchetype: 'roque',
    skinTone: SKIN_TONES.fairWarm,
    hairStyle: 'mopTop',
    hairColor: HAIR_COLORS.black,
    gloveColor: GLOVE_COLORS.celeste,
    eyeHex: '#1b1419',
    victoryQuote: 'STEEL CHIN. CHAMPION HEART.',
  },
  {
    id: '02',
    name: 'CANELO',
    countryName: 'MEXICO',
    countryCode: 'MEX',
    faceArchetype: 'canelo',
    skinTone: SKIN_TONES.peach,
    hairStyle: 'gingerCrop',
    hairColor: HAIR_COLORS.ginger,
    gloveColor: GLOVE_COLORS.green,
    eyeHex: '#2f855a',
    victoryQuote: 'NO BOXING, NO LIFE!',
  },
  {
    id: '03',
    name: 'CASSIUS',
    countryName: 'USA',
    countryCode: 'USA',
    faceArchetype: 'cassius',
    skinTone: SKIN_TONES.deepBrown,
    hairStyle: 'fade',
    hairColor: HAIR_COLORS.black,
    gloveColor: GLOVE_COLORS.crimson,
    eyeHex: '#1e100c',
    victoryQuote: 'FLOAT LIKE A BUTTERFLY, STING LIKE A BEE!',
  },
  {
    id: '04',
    name: 'IVAN',
    countryName: 'RUSSIA',
    countryCode: 'RUS',
    faceArchetype: 'ivan',
    skinTone: SKIN_TONES.pale,
    hairStyle: 'flattop',
    hairColor: HAIR_COLORS.blonde,
    gloveColor: GLOVE_COLORS.white,
    eyeHex: '#60a5fa',
    victoryQuote: 'YOU CANNOT BREAK IRON.',
  },
  {
    id: '05',
    name: 'PACO',
    countryName: 'SPAIN',
    countryCode: 'ESP',
    faceArchetype: 'paco',
    skinTone: SKIN_TONES.olive,
    hairStyle: 'slick',
    hairColor: HAIR_COLORS.jet,
    gloveColor: GLOVE_COLORS.gold,
    eyeHex: '#1a120b',
    victoryQuote: 'TOO FAST FOR YOU TO TOUCH!',
  },
  {
    id: '06',
    name: 'LENNOX',
    countryName: 'ENGLAND',
    countryCode: 'ENG',
    faceArchetype: 'lennox',
    skinTone: SKIN_TONES.mediumBrown,
    hairStyle: 'locs',
    hairColor: HAIR_COLORS.black,
    gloveColor: GLOVE_COLORS.purple,
    eyeHex: '#1a110a',
    victoryQuote: 'THE CROWN STAYS IN ENGLAND.',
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

/** Resolve a boxer cosmetic skin by ID, falling back to the first roster fighter. */
export function resolveSkinById(id: string): BoxerCosmetic {
  return ROSTER.find((skin) => skin.id === id) ?? ROSTER[0];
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
