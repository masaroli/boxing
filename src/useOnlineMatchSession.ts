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
  const pendingEventsRef = useRef<MatchEvent[]>([]);
  const lastWalkTickRef = useRef<number>(-1);
  const hitStopSnapshotRef = useRef<MatchState | null>(null);
  const accumulatorRef = useRef(0);
  const lastHudRef = useRef<HudSnapshot>(hud);

  const isInRing = sessionState.phase === 'playing' || sessionState.phase === 'ended';

  const getSkins = (state: OnlineSessionState): PixelRenderOptions => ({
    leftSkin: resolveSkinById(state.leftSkinId),
    rightSkin: resolveSkinById(state.rightSkinId),
  });

  const syncHud = (nextHud: HudSnapshot) => {
    if (!isSameHud(lastHudRef.current, nextHud)) {
      lastHudRef.current = nextHud;
      setHud(nextHud);
    }
  };

  // Subscribe to online room state and buffer discrete authoritative match events
  useEffect(() => {
    const applyState = (next: OnlineSessionState) => {
      const prevPhase = sessionRef.current.phase;
      sessionRef.current = next;
      if (prevPhase !== 'playing' && next.phase === 'playing') {
        effectsRef.current = EMPTY_RING_EFFECTS;
        pendingEventsRef.current = [];
        lastWalkTickRef.current = -1;
        hitStopSnapshotRef.current = null;
        accumulatorRef.current = 0;
        touchRef.current?.reset();
      }
      setSessionState(next);

      if (next.matchState) {
        const hasPendingKo = pendingEventsRef.current.some(
          (e) => e.type === 'match-ended' && e.outcome.reason === 'ko',
        );
        const computed = toHudSnapshot(next.matchState, effectsRef.current);
        syncHud(hasPendingKo ? { ...computed, outcome: null } : computed);
      } else {
        syncHud(EMPTY_HUD_SNAPSHOT);
      }
    };

    const unsubscribeEvents = onlineClient.onEvents((events) => {
      onMatchEventsRef.current?.(events);
      pendingEventsRef.current.push(...events);
    });

    const unsubscribeState = onlineClient.subscribe(applyState);
    // Sync immediately in case client state transitioned between initial render and effect mount
    applyState(onlineClient.getState());

    return () => {
      unsubscribeState();
      unsubscribeEvents();
    };
  }, [onlineClient]);

  // Attach gameplay keyboard controller + 60 Hz VFX/presentation loop ONLY while in the ring
  useEffect(() => {
    if (!isInRing) {
      return;
    }

    const keyboard = createKeyboardController(window);
    keyboard.reset();
    touchRef.current?.reset();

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
        const prevHitStop = effectsRef.current.hitStopTicks;
        const prevWalk = effectsRef.current.walk;
        const batch = pendingEventsRef.current.length > 0 ? pendingEventsRef.current : [];
        if (batch.length > 0) {
          pendingEventsRef.current = [];
        }

        const hasFreshPosition =
          currentMatch !== null && currentMatch.tick !== lastWalkTickRef.current;
        if (hasFreshPosition && currentMatch) {
          lastWalkTickRef.current = currentMatch.tick;
        }

        const stepped = stepRingEffects(
          effectsRef.current,
          batch,
          hasFreshPosition && currentMatch
            ? {
                left: { x: currentMatch.left.x, y: currentMatch.left.y },
                right: { x: currentMatch.right.x, y: currentMatch.right.y },
              }
            : undefined,
        );
        // Preserve walk visual between 30 Hz snapshots so fighters never flicker out of walk cycle on odd 60 Hz frames
        effectsRef.current =
          !hasFreshPosition && currentMatch !== null ? { ...stepped, walk: prevWalk } : stepped;

        if (currentMatch && effectsRef.current.hitStopTicks > prevHitStop) {
          hitStopSnapshotRef.current =
            currentMatch.outcome?.reason === 'ko'
              ? { ...currentMatch, outcome: null }
              : currentMatch;
        } else if (effectsRef.current.hitStopTicks === 0) {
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

        syncHud(toHudSnapshot(currentMatch, effectsRef.current));
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      keyboard.dispose();
    };
  }, [isInRing, onlineClient]);

  return {
    canvasRef,
    sessionState,
    hud,
  };
}
