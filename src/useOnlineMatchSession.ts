import { useEffect, useRef, useState } from 'react';
import { ROSTER, type BoxerCosmetic } from './art/skins';
import { TICK_RATE, type MatchEvent, type MatchState } from './engine/matchEngine';
import { createKeyboardController } from './input/keyboardInput';
import { combinePlayerInputs, type TouchController } from './input/touchInput';
import {
  EMPTY_HUD_SNAPSHOT,
  isSameHud,
  toHudSnapshot,
  type HudSnapshot,
} from './matchHud';
import type { OnlineClient, OnlineSessionState } from './online/onlineClient';
import { renderMatchRing, type PixelRenderOptions } from './renderer/pixelRenderer';
import { EMPTY_RING_EFFECTS, stepRingEffects, type RingEffectsState } from './ringEffects';

const FIXED_STEP_MS = 1000 / TICK_RATE;
const MAX_FRAME_DELTA_MS = 100;

export interface OnlineMatchSessionConfig {
  readonly onlineClient: OnlineClient;
  readonly touchController?: TouchController;
  readonly onMatchEvents?: (events: readonly MatchEvent[]) => void;
}

function resolveSkinById(id: string): BoxerCosmetic {
  return ROSTER.find((skin) => skin.id === id) ?? ROSTER[0];
}

export function useOnlineMatchSession(config: OnlineMatchSessionConfig) {
  const { onlineClient, touchController, onMatchEvents } = config;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [sessionState, setSessionState] = useState<OnlineSessionState>(() =>
    onlineClient.getState(),
  );
  const [hud, setHud] = useState<HudSnapshot>(() => {
    const initial = onlineClient.getState().matchState;
    return initial ? toHudSnapshot(initial, EMPTY_RING_EFFECTS) : EMPTY_HUD_SNAPSHOT;
  });

  const sessionRef = useRef<OnlineSessionState>(sessionState);
  sessionRef.current = sessionState;

  const touchRef = useRef<TouchController | undefined>(touchController);
  touchRef.current = touchController;

  const onMatchEventsRef = useRef(onMatchEvents);
  onMatchEventsRef.current = onMatchEvents;

  const effectsRef = useRef<RingEffectsState>(EMPTY_RING_EFFECTS);
  const hitStopSnapshotRef = useRef<MatchState | null>(null);
  const accumulatorRef = useRef(0);
  const lastHudRef = useRef<HudSnapshot>(hud);

  const getSkins = (state: OnlineSessionState): PixelRenderOptions => ({
    leftSkin: resolveSkinById(state.leftSkinId),
    rightSkin: resolveSkinById(state.rightSkinId),
  });

  // Subscribe to online room state and discrete authoritative match events
  useEffect(() => {
    const unsubscribeState = onlineClient.subscribe((next) => {
      const prevPhase = sessionRef.current.phase;
      sessionRef.current = next;
      if (prevPhase !== 'playing' && next.phase === 'playing') {
        effectsRef.current = EMPTY_RING_EFFECTS;
        hitStopSnapshotRef.current = null;
        accumulatorRef.current = 0;
      }
      setSessionState(next);
      if (next.matchState) {
        const nextHud = toHudSnapshot(next.matchState, effectsRef.current);
        if (!isSameHud(lastHudRef.current, nextHud)) {
          lastHudRef.current = nextHud;
          setHud(nextHud);
        }
      } else if (!isSameHud(lastHudRef.current, EMPTY_HUD_SNAPSHOT)) {
        lastHudRef.current = EMPTY_HUD_SNAPSHOT;
        setHud(EMPTY_HUD_SNAPSHOT);
      }
    });

    const unsubscribeEvents = onlineClient.onEvents((events) => {
      onMatchEventsRef.current?.(events);
      const currentMatch = sessionRef.current.matchState;
      const prevHitStop = effectsRef.current.hitStopTicks;
      effectsRef.current = stepRingEffects(
        effectsRef.current,
        events,
        currentMatch
          ? {
              left: { x: currentMatch.left.x, y: currentMatch.left.y },
              right: { x: currentMatch.right.x, y: currentMatch.right.y },
            }
          : undefined,
      );
      if (currentMatch && effectsRef.current.hitStopTicks > prevHitStop) {
        hitStopSnapshotRef.current =
          currentMatch.outcome?.reason === 'ko'
            ? { ...currentMatch, outcome: null }
            : currentMatch;
      }
    });

    return () => {
      unsubscribeState();
      unsubscribeEvents();
    };
  }, [onlineClient]);

  // 60 Hz input sampling + visual VFX stepping + canvas presentation
  useEffect(() => {
    const keyboard = createKeyboardController(window);
    let rafId = 0;
    let lastTimestamp: number | null = null;

    const frame = (timestamp: number) => {
      if (lastTimestamp === null) {
        lastTimestamp = timestamp;
      }
      const deltaMs = Math.min(MAX_FRAME_DELTA_MS, Math.max(0, timestamp - lastTimestamp));
      lastTimestamp = timestamp;

      const currentSession = sessionRef.current;
      const currentMatch = currentSession.matchState;

      if (currentSession.phase === 'playing' && currentMatch?.status === 'playing') {
        const kbInput = keyboard.readInput();
        const touchInput = touchRef.current?.readInput();
        const combined = touchInput ? combinePlayerInputs(kbInput, touchInput) : kbInput;
        onlineClient.sendInput(combined);
      }

      accumulatorRef.current += deltaMs;
      while (accumulatorRef.current >= FIXED_STEP_MS) {
        effectsRef.current = stepRingEffects(effectsRef.current, []);
        if (effectsRef.current.hitStopTicks === 0) {
          hitStopSnapshotRef.current = null;
        }
        accumulatorRef.current -= FIXED_STEP_MS;
      }

      if (currentMatch) {
        const ctx = canvasRef.current?.getContext('2d') ?? null;
        if (ctx) {
          const visualState =
            effectsRef.current.hitStopTicks > 0 && hitStopSnapshotRef.current !== null
              ? hitStopSnapshotRef.current
              : currentMatch;
          renderMatchRing(ctx, visualState, effectsRef.current, getSkins(currentSession));
        }

        const nextHud = toHudSnapshot(currentMatch, effectsRef.current);
        if (!isSameHud(lastHudRef.current, nextHud)) {
          lastHudRef.current = nextHud;
          setHud(nextHud);
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      keyboard.dispose();
    };
  }, [onlineClient]);

  return {
    canvasRef,
    sessionState,
    hud,
  };
}
