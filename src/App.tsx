import { useCallback, useEffect, useMemo, useState } from 'react';
import { pickContrastingOpponent, resolveMatchupSkins, ROSTER } from './art/skins';
import {
  createWebAudioSoundEngine,
  dispatchMatchEventsToAudio,
  type SfxId,
  type SoundEngine,
} from './audio/soundEngine';
import { useTouchEnabled } from './components/MobileControls';
import { AI_DIFFICULTIES } from './engine/aiController';
import type { MatchEvent } from './engine/matchEngine';
import {
  createWebSocketOnlineClient,
  type OnlineClient,
} from './online/onlineClient';
import { parseInviteRoomCode, sanitizeNickname } from './online/protocol';
import { OnlineRingScreen } from './screens/OnlineRingScreen';
import { RingScreen } from './screens/RingScreen';
import { SelectCharacterScreen } from './screens/SelectCharacterScreen';
import { TitleScreen } from './screens/TitleScreen';
import { loadPreferences, savePreferences, type StoredPreferences } from './storage/preferences';

type ScreenId = 'title' | 'select' | 'ring' | 'online';

export interface AppProps {
  readonly audioEngine?: SoundEngine;
  readonly onlineClient?: OnlineClient;
}

function readInitialInviteCode(): string | null {
  if (typeof window === 'undefined') return null;
  return parseInviteRoomCode(window.location.search);
}

function clearInviteQueryParam(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('room')) return;
    url.searchParams.delete('room');
    const nextUrl = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState(null, '', nextUrl);
  } catch {
    // Ignore restricted history API environments
  }
}

export function App({ audioEngine, onlineClient }: AppProps = {}) {
  const [screen, setScreen] = useState<ScreenId>('title');
  const [hasUnlockedTitle, setHasUnlockedTitle] = useState(false);
  const [pendingInviteCode, setPendingInviteCode] = useState<string | null>(() =>
    readInitialInviteCode(),
  );
  const [activeInviteJoinCode, setActiveInviteJoinCode] = useState<string | null>(null);
  const [onlineInRing, setOnlineInRing] = useState(false);
  const [prefs, setPrefs] = useState<StoredPreferences>(() => loadPreferences());
  const touchEnabled = useTouchEnabled();

  // Stable SoundEngine instance across React <StrictMode> double-invocation (never orphaned!)
  const [ownedAudio] = useState<SoundEngine | null>(() =>
    audioEngine ? null : createWebAudioSoundEngine({ initialMuted: prefs.muted }),
  );
  const audio = audioEngine ?? ownedAudio!;

  const [ownedOnlineClient] = useState<OnlineClient | null>(() =>
    onlineClient ? null : createWebSocketOnlineClient(),
  );
  const online = onlineClient ?? ownedOnlineClient!;

  useEffect(() => {
    return () => {
      ownedAudio?.dispose();
      ownedOnlineClient?.disconnect();
    };
  }, [ownedAudio, ownedOnlineClient]);

  useEffect(() => {
    savePreferences(prefs);
  }, [prefs]);

  useEffect(() => {
    audio.setMuted(prefs.muted);
  }, [audio, prefs.muted]);

  useEffect(() => {
    if (screen !== 'title') {
      audio.stopIntroTrack();
    }
  }, [audio, screen]);

  const playSfx = useCallback(
    (id: SfxId) => {
      audio.playSfx(id);
    },
    [audio],
  );

  const handleMatchEvents = useCallback(
    (events: readonly MatchEvent[]) => {
      dispatchMatchEventsToAudio(audio, events);
    },
    [audio],
  );

  const { playerSkin, cpuSkin } = useMemo(
    () => resolveMatchupSkins(prefs.playerSkinId, prefs.cpuSkinId),
    [prefs.playerSkinId, prefs.cpuSkinId],
  );

  const toggleMuted = useCallback(() => {
    setPrefs((prev) => {
      const nextMuted = !prev.muted;
      // Apply synchronously so unmuting lets a confirmation blip sound right away
      audio.setMuted(nextMuted);
      if (!nextMuted) {
        audio.playSfx('menu-confirm');
      }
      return { ...prev, muted: nextMuted };
    });
  }, [audio]);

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

  const setNickname = useCallback((rawNickname: string) => {
    const cleaned = sanitizeNickname(rawNickname);
    setPrefs((prev) => (prev.nickname === cleaned ? prev : { ...prev, nickname: cleaned }));
  }, []);

  const consumeActiveInviteJoin = useCallback(() => {
    setActiveInviteJoinCode(null);
  }, []);

  const returnToMainScreen = useCallback(() => {
    audio.playSfx('menu-back');
    setHasUnlockedTitle(true);
    setOnlineInRing(false);
    audio.startIntroTrack();
    setScreen('title');
  }, [audio]);

  const isTouchRing = (screen === 'ring' || (screen === 'online' && onlineInRing)) && touchEnabled;

  return (
    <main className={`arcade-backdrop${isTouchRing ? ' arcade-backdrop--touch-ring' : ''}`}>
      <div className={`arcade-frame${isTouchRing ? ' arcade-frame--touch-ring' : ''}`}>
        {screen === 'title' && (
          <TitleScreen
            initialPhase={hasUnlockedTitle ? 'menu' : 'attract'}
            muted={prefs.muted}
            difficulty={prefs.difficulty}
            pendingInviteCode={pendingInviteCode}
            onPressStart={() => {
              setHasUnlockedTitle(true);
              audio.unlock();
              audio.playSfx('menu-confirm');
              if (pendingInviteCode) {
                const code = pendingInviteCode;
                setPendingInviteCode(null);
                clearInviteQueryParam();
                setActiveInviteJoinCode(code);
                setScreen('online');
              } else {
                audio.startIntroTrack();
              }
            }}
            onToggleMuted={toggleMuted}
            onCycleDifficulty={cycleDifficulty}
            onPlaySfx={playSfx}
            onSelectCharacter={() => {
              audio.stopIntroTrack();
              audio.playSfx('menu-confirm');
              setScreen('select');
            }}
            onOpenOnlineFight={() => {
              audio.stopIntroTrack();
              audio.playSfx('menu-confirm');
              setScreen('online');
            }}
          />
        )}

        {screen === 'select' && (
          <SelectCharacterScreen
            playerSkin={playerSkin}
            cpuSkin={cpuSkin}
            muted={prefs.muted}
            touchEnabled={touchEnabled}
            onToggleMuted={toggleMuted}
            onPlaySfx={playSfx}
            onSelectPlayerSkin={selectPlayerSkin}
            onSelectCpuSkin={selectCpuSkin}
            onStartBout={() => {
              audio.playSfx('menu-confirm');
              setScreen('ring');
            }}
            onBackToTitle={returnToMainScreen}
          />
        )}

        {screen === 'ring' && (
          <RingScreen
            difficulty={prefs.difficulty}
            playerSkin={playerSkin}
            cpuSkin={cpuSkin}
            muted={prefs.muted}
            touchEnabled={touchEnabled}
            onToggleMuted={toggleMuted}
            onPlaySfx={playSfx}
            onMatchEvents={handleMatchEvents}
            onChangeFighter={() => {
              audio.playSfx('menu-confirm');
              setScreen('select');
            }}
            onMainScreen={returnToMainScreen}
          />
        )}

        {screen === 'online' && (
          <OnlineRingScreen
            onlineClient={online}
            initialJoinCode={activeInviteJoinCode}
            nickname={prefs.nickname}
            muted={prefs.muted}
            touchEnabled={touchEnabled}
            onInitialJoinConsumed={consumeActiveInviteJoin}
            onInRingChange={setOnlineInRing}
            onChangeNickname={setNickname}
            onToggleMuted={toggleMuted}
            onPlaySfx={playSfx}
            onMatchEvents={handleMatchEvents}
            onMainScreen={returnToMainScreen}
          />
        )}
      </div>
    </main>
  );
}
