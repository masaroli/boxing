import { useEffect, useRef, useState } from 'react';
import { ROSTER, type BoxerCosmetic } from './art/skins';
import { IDLE_INPUT, TICK_RATE, type MatchEvent, type MatchState } from './engine/matchEngine';
import { createKeyboardController } from './input/keyboardInput';
import { combinePlayerInputs, type TouchController } from './input/touchInput';
import {
  EMPTY_HUD_SNAPSHOT,
  isSameHud,
  toHudSnapshot,
  type HudSnapshot,
} from './matchHud';
import { createMovementPredictor } from './online/movementPredictor';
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
  const [predictor] = useState(() => createMovementPredictor());

  const sessionRef = useRef<OnlineSessionState>(sessionState);
  sessionRef.current = sessionState;

  const touchRef = useRef<TouchController | undefined>(touchController);
  touchRef.current = touchController;

  const onMatchEventsRef = useRef(onMatchEvents);
  onMatchEventsRef.current = onMatchEvents;

  const effectsRef = useRef<RingEffectsState>(EMPTY_RING_EFFECTS);
  const pendingEventsRef = useRef<MatchEvent[]>([]);
  const lastWalkTickRef = useRef<number>(-1);
  const lastReconciledTickRef = useRef<number>(-1);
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

  // Subscribe to online room state, reconcile incoming snapshots cleanly, and buffer discrete events
  useEffect(() => {
    const applyState = (next: OnlineSessionState) => {
      const prev = sessionRef.current;
      const prevPhase = prev.phase;
      const localSeat = next.seat ?? 'left';
      const seqRegressed =
        next.lastProcessedSeq[localSeat] < prev.lastProcessedSeq[localSeat];
      const finishedLocalReconnect = prev.isLocalReconnecting && !next.isLocalReconnecting;
      sessionRef.current = next;

      if (prevPhase !== 'playing' && next.phase === 'playing') {
        effectsRef.current = EMPTY_RING_EFFECTS;
        predictor.reset();
        pendingEventsRef.current = [];
        lastWalkTickRef.current = -1;
        lastReconciledTickRef.current = -1;
        hitStopSnapshotRef.current = null;
        accumulatorRef.current = 0;
        touchRef.current?.reset();
      } else if (finishedLocalReconnect || seqRegressed) {
        // Clear pre-disconnect pending predictions when server/client seq resets on mid-bout reconnect
        predictor.reset();
        lastReconciledTickRef.current = -1;
        touchRef.current?.reset();
      }
      setSessionState(next);

      if (next.matchState) {
        if (next.matchState.tick !== lastReconciledTickRef.current) {
          lastReconciledTickRef.current = next.matchState.tick;
          predictor.reconcileSnapshot(
            next.matchState,
            localSeat,
            next.lastProcessedSeq[localSeat],
          );
        }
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
    applyState(onlineClient.getState());

    return () => {
      unsubscribeState();
      unsubscribeEvents();
    };
  }, [onlineClient, predictor]);

  // Attach gameplay keyboard controller + 60 Hz fixed-step prediction/VFX loop ONLY while in the ring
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
      const localSeat = currentSession.seat ?? 'left';
      const isLiveConnected =
        currentSession.connectionStatus === 'connected' &&
        currentSession.phase === 'playing' &&
        currentSession.reconnectingSeat === null &&
        currentMatch?.status === 'playing';

      accumulatorRef.current += deltaMs;
      while (accumulatorRef.current >= FIXED_STEP_MS) {
        let sentSeq: number | null = null;
        let sampledInput = IDLE_INPUT;

        if (isLiveConnected && currentMatch) {
          const kbInput = keyboard.readInput();
          const touchInput = touchRef.current?.readInput();
          sampledInput = touchInput ? combinePlayerInputs(kbInput, touchInput) : kbInput;
          sentSeq = onlineClient.sendInput(sampledInput, {
            allowMovementTick: currentMatch.readyTicksRemaining === 0,
          });
        }

        const steppedVisual = currentMatch
          ? predictor.stepLocalTick(sentSeq, sampledInput, localSeat) ?? currentMatch
          : null;

        const prevHitStop = effectsRef.current.hitStopTicks;
        const prevWalk = effectsRef.current.walk;
        const batch = pendingEventsRef.current.length > 0 ? pendingEventsRef.current : [];
        if (batch.length > 0) {
          pendingEventsRef.current = [];
        }

        const hasFreshRivalPosition =
          currentMatch !== null && currentMatch.tick !== lastWalkTickRef.current;
        if (hasFreshRivalPosition && currentMatch) {
          lastWalkTickRef.current = currentMatch.tick;
        }

        const stepped = stepRingEffects(
          effectsRef.current,
          batch,
          steppedVisual
            ? {
                left: { x: steppedVisual.left.x, y: steppedVisual.left.y },
                right: { x: steppedVisual.right.x, y: steppedVisual.right.y },
              }
            : undefined,
        );
        const rivalSeat = localSeat === 'left' ? 'right' : 'left';
        effectsRef.current =
          !hasFreshRivalPosition && currentMatch !== null
            ? {
                ...stepped,
                walk: {
                  ...stepped.walk,
                  [rivalSeat]: prevWalk[rivalSeat],
                },
              }
            : stepped;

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
              : predictor.getVisualState(currentMatch);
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
  }, [isInRing, onlineClient, predictor]);

  return {
    canvasRef,
    sessionState,
    hud,
  };
}
