import { useCallback, useEffect, useMemo, useState } from 'react';
import { pickContrastingOpponent, ROSTER } from './art/skins';
import type { AiDifficulty } from './engine/aiController';
import { RingScreen } from './screens/RingScreen';
import { SelectCharacterScreen } from './screens/SelectCharacterScreen';
import { TitleScreen } from './screens/TitleScreen';
import { loadPreferences, savePreferences, type StoredPreferences } from './storage/preferences';

type ScreenId = 'title' | 'select' | 'ring';

const DIFFICULTIES: readonly AiDifficulty[] = ['easy', 'normal', 'hard'];

export function App() {
  const [screen, setScreen] = useState<ScreenId>('title');
  const [hasUnlockedTitle, setHasUnlockedTitle] = useState(false);
  const [prefs, setPrefs] = useState<StoredPreferences>(() => loadPreferences());

  useEffect(() => {
    savePreferences(prefs);
  }, [prefs]);

  const playerSkin = useMemo(
    () => ROSTER.find((skin) => skin.id === prefs.playerSkinId) ?? ROSTER[0],
    [prefs.playerSkinId],
  );

  const cpuSkin = useMemo(() => {
    const found = ROSTER.find((skin) => skin.id === prefs.cpuSkinId);
    return found && found.id !== playerSkin.id ? found : pickContrastingOpponent(playerSkin);
  }, [prefs.cpuSkinId, playerSkin]);

  const toggleMuted = useCallback(() => {
    setPrefs((prev) => ({ ...prev, muted: !prev.muted }));
  }, []);

  const cycleDifficulty = useCallback((delta: 1 | -1 = 1) => {
    setPrefs((prev) => {
      const idx = DIFFICULTIES.indexOf(prev.difficulty);
      const next = DIFFICULTIES[(idx + delta + DIFFICULTIES.length) % DIFFICULTIES.length];
      return { ...prev, difficulty: next };
    });
  }, []);

  const selectPlayerSkin = useCallback((id: string) => {
    setPrefs((prev) => {
      const chosen = ROSTER.find((skin) => skin.id === id) ?? ROSTER[0];
      const nextCpuId =
        prev.cpuSkinId === chosen.id ? pickContrastingOpponent(chosen).id : prev.cpuSkinId;
      return { ...prev, playerSkinId: chosen.id, cpuSkinId: nextCpuId };
    });
  }, []);

  const selectCpuSkin = useCallback((id: string) => {
    setPrefs((prev) => {
      if (id === prev.playerSkinId) return prev;
      const chosen = ROSTER.find((skin) => skin.id === id);
      return chosen ? { ...prev, cpuSkinId: chosen.id } : prev;
    });
  }, []);

  return (
    <main className="arcade-backdrop">
      <div className="arcade-frame">
        {screen === 'title' && (
          <TitleScreen
            initialPhase={hasUnlockedTitle ? 'menu' : 'attract'}
            muted={prefs.muted}
            difficulty={prefs.difficulty}
            onUnlockAudio={() => setHasUnlockedTitle(true)}
            onToggleMuted={toggleMuted}
            onCycleDifficulty={cycleDifficulty}
            onSelectCharacter={() => setScreen('select')}
          />
        )}

        {screen === 'select' && (
          <SelectCharacterScreen
            playerSkin={playerSkin}
            cpuSkin={cpuSkin}
            muted={prefs.muted}
            onToggleMuted={toggleMuted}
            onSelectPlayerSkin={selectPlayerSkin}
            onSelectCpuSkin={selectCpuSkin}
            onStartBout={() => setScreen('ring')}
            onBackToTitle={() => setScreen('title')}
          />
        )}

        {screen === 'ring' && (
          <RingScreen
            difficulty={prefs.difficulty}
            playerSkin={playerSkin}
            cpuSkin={cpuSkin}
            muted={prefs.muted}
            onToggleMuted={toggleMuted}
            onMainScreen={() => {
              setHasUnlockedTitle(true);
              setScreen('title');
            }}
          />
        )}
      </div>
    </main>
  );
}
