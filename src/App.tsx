import { useCallback, useEffect, useMemo, useState } from 'react';
import { pickContrastingOpponent, resolveMatchupSkins, ROSTER } from './art/skins';
import { AI_DIFFICULTIES } from './engine/aiController';
import { RingScreen } from './screens/RingScreen';
import { SelectCharacterScreen } from './screens/SelectCharacterScreen';
import { TitleScreen } from './screens/TitleScreen';
import { loadPreferences, savePreferences, type StoredPreferences } from './storage/preferences';

type ScreenId = 'title' | 'select' | 'ring';

export function App() {
  const [screen, setScreen] = useState<ScreenId>('title');
  const [hasUnlockedTitle, setHasUnlockedTitle] = useState(false);
  const [prefs, setPrefs] = useState<StoredPreferences>(() => loadPreferences());

  useEffect(() => {
    savePreferences(prefs);
  }, [prefs]);

  const { playerSkin, cpuSkin } = useMemo(
    () => resolveMatchupSkins(prefs.playerSkinId, prefs.cpuSkinId),
    [prefs.playerSkinId, prefs.cpuSkinId],
  );

  const toggleMuted = useCallback(() => {
    setPrefs((prev) => ({ ...prev, muted: !prev.muted }));
  }, []);

  const cycleDifficulty = useCallback((delta: 1 | -1 = 1) => {
    setPrefs((prev) => {
      const idx = AI_DIFFICULTIES.indexOf(prev.difficulty);
      const next = AI_DIFFICULTIES[(idx + delta + AI_DIFFICULTIES.length) % AI_DIFFICULTIES.length];
      return { ...prev, difficulty: next };
    });
  }, []);

  const selectPlayerSkin = useCallback((id: string) => {
    setPrefs((prev) => {
      const chosen = ROSTER.find((skin) => skin.id === id) ?? ROSTER[0];
      // Keep saved CPU when re-confirming the same P1; auto-pick a contrasting CPU when switching P1
      const keepSavedCpu = chosen.id === prev.playerSkinId && prev.cpuSkinId !== chosen.id;
      const nextCpuId = keepSavedCpu ? prev.cpuSkinId : pickContrastingOpponent(chosen).id;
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
            onPressStart={() => setHasUnlockedTitle(true)}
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
