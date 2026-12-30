import { pickContrastingOpponent, resolveMatchupSkins, ROSTER } from '../art/skins';
import { AI_DIFFICULTIES, type AiDifficulty } from '../engine/aiController';
import { sanitizeNickname } from '../online/protocol';

export const PREFERENCES_STORAGE_KEY = 'boxing-v1-prefs';

export interface StoredPreferences {
  readonly muted: boolean;
  readonly difficulty: AiDifficulty;
  readonly playerSkinId: string;
  readonly cpuSkinId: string;
  readonly nickname: string;
}

export const DEFAULT_PREFERENCES: StoredPreferences = {
  muted: false,
  difficulty: 'normal',
  playerSkinId: ROSTER[0].id,
  cpuSkinId: pickContrastingOpponent(ROSTER[0]).id,
  nickname: '',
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
  return typeof value === 'string' && AI_DIFFICULTIES.includes(value as AiDifficulty);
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

    const { playerSkin, cpuSkin } = resolveMatchupSkins(record.playerSkinId, record.cpuSkinId);
    const nickname =
      typeof record.nickname === 'string'
        ? sanitizeNickname(record.nickname)
        : DEFAULT_PREFERENCES.nickname;

    return {
      muted,
      difficulty,
      playerSkinId: playerSkin.id,
      cpuSkinId: cpuSkin.id,
      nickname,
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
