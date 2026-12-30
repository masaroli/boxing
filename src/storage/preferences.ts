import { pickContrastingOpponent, ROSTER } from '../art/skins';
import type { AiDifficulty } from '../engine/aiController';

export const PREFERENCES_STORAGE_KEY = 'boxing-v1-prefs';

export interface StoredPreferences {
  readonly muted: boolean;
  readonly difficulty: AiDifficulty;
  readonly playerSkinId: string;
  readonly cpuSkinId: string;
}

const VALID_DIFFICULTIES: readonly AiDifficulty[] = ['easy', 'normal', 'hard'];

export const DEFAULT_PREFERENCES: StoredPreferences = {
  muted: false,
  difficulty: 'normal',
  playerSkinId: ROSTER[0].id,
  cpuSkinId: pickContrastingOpponent(ROSTER[0]).id,
};

function getBrowserStorage(): Pick<Storage, 'getItem' | 'setItem'> | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function isDifficulty(value: unknown): value is AiDifficulty {
  return typeof value === 'string' && VALID_DIFFICULTIES.includes(value as AiDifficulty);
}

export function loadPreferences(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = getBrowserStorage(),
): StoredPreferences {
  if (!storage) return DEFAULT_PREFERENCES;

  try {
    const raw = storage.getItem(PREFERENCES_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return DEFAULT_PREFERENCES;

    const record = parsed as Record<string, unknown>;
    const muted = typeof record.muted === 'boolean' ? record.muted : DEFAULT_PREFERENCES.muted;
    const difficulty = isDifficulty(record.difficulty)
      ? record.difficulty
      : DEFAULT_PREFERENCES.difficulty;

    const playerSkin =
      ROSTER.find((skin) => skin.id === record.playerSkinId) ?? ROSTER[0];
    const requestedCpu = ROSTER.find((skin) => skin.id === record.cpuSkinId);
    const cpuSkin =
      requestedCpu && requestedCpu.id !== playerSkin.id
        ? requestedCpu
        : pickContrastingOpponent(playerSkin);

    return {
      muted,
      difficulty,
      playerSkinId: playerSkin.id,
      cpuSkinId: cpuSkin.id,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(
  prefs: StoredPreferences,
  storage: Pick<Storage, 'getItem' | 'setItem'> | null = getBrowserStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private-mode restrictions cleanly
  }
}
