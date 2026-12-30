// Shared 16-bit pixel UI icons (classic arcade speaker / mute sprite) used across all 3 screens.

import { Frame, hex } from './frame';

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
