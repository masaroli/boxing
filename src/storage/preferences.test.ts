import { describe, expect, it } from 'vitest';
import { pickContrastingOpponent, ROSTER } from '../art/skins';
import {
  DEFAULT_PREFERENCES,
  loadPreferences,
  PREFERENCES_STORAGE_KEY,
  savePreferences,
  type StoredPreferences,
} from './preferences';

function createMemoryStorage(initial: Record<string, string> = {}): Pick<Storage, 'getItem' | 'setItem'> {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

describe('localStorage player preferences', () => {
  it('returns valid defaults when storage is empty or corrupted', () => {
    expect(loadPreferences(createMemoryStorage())).toEqual(DEFAULT_PREFERENCES);
    expect(
      loadPreferences(createMemoryStorage({ [PREFERENCES_STORAGE_KEY]: '{not valid json' })),
    ).toEqual(DEFAULT_PREFERENCES);
  });

  it('saves and restores muted, difficulty, and distinct player/CPU skins', () => {
    const storage = createMemoryStorage();
    const prefs: StoredPreferences = {
      muted: true,
      difficulty: 'hard',
      playerSkinId: ROSTER[2].id,
      cpuSkinId: ROSTER[5].id,
      nickname: 'LITTLE MAC',
    };

    savePreferences(prefs, storage);
    expect(loadPreferences(storage)).toEqual(prefs);
  });

  it('repairs invalid values, sanitizes nickname, and guarantees CPU skin differs from player skin', () => {
    const storage = createMemoryStorage({
      [PREFERENCES_STORAGE_KEY]: JSON.stringify({
        muted: 'yes',
        difficulty: 'nightmare',
        playerSkinId: ROSTER[1].id,
        cpuSkinId: ROSTER[1].id, // duplicate!
        nickname: '  champ!! 1234567890 ',
      }),
    });

    const loaded = loadPreferences(storage);
    expect(loaded.muted).toBe(false);
    expect(loaded.difficulty).toBe('normal');
    expect(loaded.playerSkinId).toBe(ROSTER[1].id);
    expect(loaded.cpuSkinId).toBe(pickContrastingOpponent(ROSTER[1]).id);
    expect(loaded.cpuSkinId).not.toBe(loaded.playerSkinId);
    expect(loaded.nickname).toBe('CHAMP 123456');
  });
});
