import { useCallback, useEffect, useRef, useState } from 'react';
import type { BoxerCosmetic } from './art/skins';
import {
  computeAiInput,
  createAiState,
  type AiDifficulty,
  type AiState,
} from './engine/aiController';
import {
  createMatch,
  IDLE_INPUT,
  READY_LOCK_TICKS,
  stepMatch,
  TICK_RATE,
  type MatchEvent,
  type MatchOutcome,
  type MatchState,
  type StreakCallout,
} from './engine/matchEngine';
import { createKeyboardController, type KeyboardController } from './input/keyboardInput';
import { combinePlayerInputs, type TouchController } from './input/touchInput';
import { renderMatchRing, type PixelRenderOptions } from './renderer/pixelRenderer';
import { EMPTY_RING_EFFECTS, stepRingEffects, type RingEffectsState } from './ringEffects';

const FIXED_STEP_MS = 1000 / TICK_RATE;
const MAX_FRAME_DELTA_MS = 100;

export interface MatchSessionConfig {
  readonly difficulty: AiDifficulty;
  readonly leftSkin: BoxerCosmetic;
  readonly rightSkin: BoxerCosmetic;
  readonly paused: boolean;
  readonly touchController?: TouchController;
  readonly onMatchEvents?: (events: readonly MatchEvent[]) => void;
}

export interface HudSnapshot {
  readonly leftScore: number;
  readonly rightScore: number;
  readonly displaySeconds: number;
  readonly outcome: MatchOutcome | null;
  readonly callout: StreakCallout | null;
  readonly ready: boolean;
}

function toHudSnapshot(state: MatchState, effects: RingEffectsState): HudSnapshot {
  const showOutcome =
    state.outcome?.reason === 'ko' && effects.hitStopTicks > 0 ? null : state.outcome;
  return {
    leftScore: state.left.score,
    rightScore: state.right.score,
    displaySeconds: Math.ceil(state.ticksRemaining / TICK_RATE),
    outcome: showOutcome,
    callout: effects.callout
      ? { label: effects.callout.label, color: effects.callout.color }
      : null,
    ready: state.readyTicksRemaining > 0 && state.status === 'playing',
  };
}

function isSameOutcome(a: MatchOutcome | null, b: MatchOutcome | null): boolean {
  if (a === b) return true;
  if (a === null || b === null) return false;
  if (a.reason !== b.reason) return false;
  if (a.reason === 'draw' || b.reason === 'draw') return true;
  return a.winner === b.winner;
}

function isSameHud(a: HudSnapshot, b: HudSnapshot): boolean {
  return (
    a.leftScore === b.leftScore &&
    a.rightScore === b.rightScore &&
    a.displaySeconds === b.displaySeconds &&
    a.ready === b.ready &&
    isSameOutcome(a.outcome, b.outcome) &&
    a.callout?.label === b.callout?.label &&
    a.callout?.color === b.callout?.color
  );
}

export function useMatchSession(config: MatchSessionConfig) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const skinsRef = useRef<PixelRenderOptions>({
    leftSkin: config.leftSkin,
    rightSkin: config.rightSkin,
  });
  skinsRef.current = { leftSkin: config.leftSkin, rightSkin: config.rightSkin };

  const difficultyRef = useRef<AiDifficulty>(config.difficulty);
  difficultyRef.current = config.difficulty;

  const pausedRef = useRef<boolean>(config.paused);
  pausedRef.current = config.paused;

  const touchRef = useRef<TouchController | undefined>(config.touchController);
  touchRef.current = config.touchController;

  const onMatchEventsRef = useRef(config.onMatchEvents);
  onMatchEventsRef.current = config.onMatchEvents;

  const matchRef = useRef<MatchState | null>(null);
  if (matchRef.current === null) {
    matchRef.current = createMatch({ seed: 1, readyLockTicks: READY_LOCK_TICKS });
  }

  const aiRef = useRef<AiState | null>(null);
  if (aiRef.current === null) {
    aiRef.current = createAiState(config.difficulty, matchRef.current.seed);
  }

  const effectsRef = useRef<RingEffectsState>(EMPTY_RING_EFFECTS);
  const hitStopSnapshotRef = useRef<MatchState | null>(null);
  const accumulatorRef = useRef(0);
  const lastHudRef = useRef<HudSnapshot>(toHudSnapshot(matchRef.current, effectsRef.current));
  const keyboardRef = useRef<KeyboardController | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(() => lastHudRef.current);

  const rematch = useCallback(() => {
    const currentSeed = matchRef.current?.seed ?? 1;
    const nextSeed = (currentSeed + 1) >>> 0;
    const fresh = createMatch({ seed: nextSeed, readyLockTicks: READY_LOCK_TICKS });
    const freshAi = createAiState(difficultyRef.current, nextSeed);
    const freshEffects = EMPTY_RING_EFFECTS;
    const freshHud = toHudSnapshot(fresh, freshEffects);

    matchRef.current = fresh;
    aiRef.current = freshAi;
    effectsRef.current = freshEffects;
    hitStopSnapshotRef.current = null;
    accumulatorRef.current = 0;
    lastHudRef.current = freshHud;
    keyboardRef.current?.reset();
    touchRef.current?.reset();
    setHud(freshHud);

    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) {
      renderMatchRing(ctx, fresh, freshEffects, skinsRef.current);
    }
  }, []);

  // Reset held & latched inputs on BOTH pause entry AND resume so inputs tapped while paused never fire on resume
  useEffect(() => {
    keyboardRef.current?.reset();
    touchRef.current?.reset();
  }, [config.paused]);

  useEffect(() => {
    const keyboard = createKeyboardController(window);
    keyboardRef.current = keyboard;

    const ctx = canvasRef.current?.getContext('2d') ?? null;
    if (ctx && matchRef.current) {
      renderMatchRing(ctx, matchRef.current, effectsRef.current, skinsRef.current);
    }

    let rafId = 0;
    let lastTimestamp: number | null = null;

    const frame = (timestamp: number) => {
      if (lastTimestamp === null) {
        lastTimestamp = timestamp;
      }
      const deltaMs = Math.min(MAX_FRAME_DELTA_MS, Math.max(0, timestamp - lastTimestamp));
      lastTimestamp = timestamp;

      if (!pausedRef.current) {
        accumulatorRef.current += deltaMs;

        while (accumulatorRef.current >= FIXED_STEP_MS) {
          const current = matchRef.current;
          const currentAi = aiRef.current;

          if (current && currentAi && current.status === 'playing') {
            const prevHitStop = effectsRef.current.hitStopTicks;
            const kbInput = keyboard.readInput();
            const touchInput = touchRef.current?.readInput();
            const p1Input = touchInput ? combinePlayerInputs(kbInput, touchInput) : kbInput;
            let result;
            if (current.readyTicksRemaining > 0) {
              // Deterministic 1.5s pre-round lock runs through stepMatch; AI stays idle until bell
              result = stepMatch(current, IDLE_INPUT, IDLE_INPUT);
            } else {
              const aiStep = computeAiInput(currentAi, current, 'right');
              aiRef.current = aiStep.nextAiState;
              result = stepMatch(current, p1Input, aiStep.input);
            }
            matchRef.current = result.state;
            if (result.events.length > 0) {
              onMatchEventsRef.current?.(result.events);
            }
            effectsRef.current = stepRingEffects(effectsRef.current, result.events, {
              left: { x: result.state.left.x, y: result.state.left.y },
              right: { x: result.state.right.x, y: result.state.right.y },
            });
            if (effectsRef.current.hitStopTicks > prevHitStop) {
              hitStopSnapshotRef.current =
                result.state.outcome?.reason === 'ko'
                  ? { ...result.state, outcome: null }
                  : result.state;
            } else if (effectsRef.current.hitStopTicks === 0) {
              hitStopSnapshotRef.current = null;
            }
          } else {
            effectsRef.current = stepRingEffects(effectsRef.current, []);
            if (effectsRef.current.hitStopTicks === 0) {
              hitStopSnapshotRef.current = null;
            }
          }
          accumulatorRef.current -= FIXED_STEP_MS;
        }
      }

      const current = matchRef.current;
      if (current) {
        if (ctx) {
          const visualState =
            effectsRef.current.hitStopTicks > 0 && hitStopSnapshotRef.current !== null
              ? hitStopSnapshotRef.current
              : current;
          renderMatchRing(ctx, visualState, effectsRef.current, skinsRef.current);
        }

        const nextHud = toHudSnapshot(current, effectsRef.current);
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
      keyboardRef.current = null;
    };
  }, []);

  return {
    canvasRef,
    hud,
    rematch,
  };
}
