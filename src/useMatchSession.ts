import { useCallback, useEffect, useRef, useState } from 'react';
import {
  computeAiInput,
  createAiState,
  type AiDifficulty,
  type AiState,
} from './engine/aiController';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  createMatch,
  stepMatch,
  TICK_RATE,
  type MatchOutcome,
  type MatchState,
  type StreakCallout,
} from './engine/matchEngine';
import { createKeyboardController, type KeyboardController } from './input/keyboardInput';
import {
  DEFAULT_RENDER_SKINS,
  renderMatchRing,
  type PixelRenderOptions,
} from './renderer/pixelRenderer';
import { EMPTY_RING_EFFECTS, stepRingEffects, type RingEffectsState } from './ringEffects';

const FIXED_STEP_MS = 1000 / TICK_RATE;
const MAX_FRAME_DELTA_MS = 100;
const INITIAL_DIFFICULTY: AiDifficulty = 'normal';

export interface HudSnapshot {
  readonly leftScore: number;
  readonly rightScore: number;
  readonly displaySeconds: number;
  readonly outcome: MatchOutcome | null;
  readonly callout: StreakCallout | null;
}

function toHudSnapshot(state: MatchState, effects: RingEffectsState): HudSnapshot {
  // Hold the KO result overlay until the brief KO impact hit-stop completes so the punch freeze reads clearly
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
    isSameOutcome(a.outcome, b.outcome) &&
    a.callout?.label === b.callout?.label &&
    a.callout?.color === b.callout?.color
  );
}

function computeIntegerScale(): number {
  const maxWidth = Math.max(ARENA_WIDTH, window.innerWidth - 48);
  const maxHeight = Math.max(ARENA_HEIGHT, window.innerHeight - 230);
  const scaleX = Math.floor(maxWidth / ARENA_WIDTH);
  const scaleY = Math.floor(maxHeight / ARENA_HEIGHT);
  return Math.max(1, Math.min(3, scaleX, scaleY));
}

export function useMatchSession(renderSkins: PixelRenderOptions = DEFAULT_RENDER_SKINS) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const skinsRef = useRef<PixelRenderOptions>(renderSkins);
  skinsRef.current = renderSkins;

  const matchRef = useRef<MatchState | null>(null);
  if (matchRef.current === null) {
    matchRef.current = createMatch({ seed: 1 });
  }

  const aiRef = useRef<AiState | null>(null);
  if (aiRef.current === null) {
    aiRef.current = createAiState(INITIAL_DIFFICULTY, matchRef.current.seed);
  }

  const effectsRef = useRef<RingEffectsState>(EMPTY_RING_EFFECTS);
  const hitStopSnapshotRef = useRef<MatchState | null>(null);
  const accumulatorRef = useRef(0);
  const lastHudRef = useRef<HudSnapshot>(toHudSnapshot(matchRef.current, effectsRef.current));
  const keyboardRef = useRef<KeyboardController | null>(null);

  const [difficulty, setDifficultyState] = useState<AiDifficulty>(INITIAL_DIFFICULTY);
  const [hud, setHud] = useState<HudSnapshot>(() => lastHudRef.current);
  const [integerScale, setIntegerScale] = useState<number>(() => computeIntegerScale());

  const startFreshMatch = useCallback((nextDifficulty: AiDifficulty) => {
    const currentSeed = matchRef.current?.seed ?? 1;
    const nextSeed = (currentSeed + 1) >>> 0;
    const fresh = createMatch({ seed: nextSeed });
    const freshAi = createAiState(nextDifficulty, nextSeed);
    const freshEffects = EMPTY_RING_EFFECTS;
    const freshHud = toHudSnapshot(fresh, freshEffects);

    matchRef.current = fresh;
    aiRef.current = freshAi;
    effectsRef.current = freshEffects;
    hitStopSnapshotRef.current = null;
    accumulatorRef.current = 0;
    lastHudRef.current = freshHud;
    keyboardRef.current?.reset();
    setDifficultyState(nextDifficulty);
    setHud(freshHud);

    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) {
      renderMatchRing(ctx, fresh, freshEffects, skinsRef.current);
    }
  }, []);

  const resetMatch = useCallback(() => {
    startFreshMatch(aiRef.current?.difficulty ?? INITIAL_DIFFICULTY);
  }, [startFreshMatch]);

  const setDifficulty = useCallback(
    (nextDifficulty: AiDifficulty) => {
      const currentDifficulty = aiRef.current?.difficulty ?? INITIAL_DIFFICULTY;
      if (nextDifficulty === currentDifficulty && matchRef.current?.status === 'playing') {
        return;
      }
      startFreshMatch(nextDifficulty);
    },
    [startFreshMatch],
  );

  useEffect(() => {
    const onResize = () => setIntegerScale(computeIntegerScale());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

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
      accumulatorRef.current += deltaMs;

      while (accumulatorRef.current >= FIXED_STEP_MS) {
        const current = matchRef.current;
        const currentAi = aiRef.current;
        const prevHitStop = effectsRef.current.hitStopTicks;
        if (current && currentAi && current.status === 'playing') {
          const p1Input = keyboard.readInput();
          const aiStep = computeAiInput(currentAi, current, 'right');
          aiRef.current = aiStep.nextAiState;
          const result = stepMatch(current, p1Input, aiStep.input);
          matchRef.current = result.state;
          effectsRef.current = stepRingEffects(effectsRef.current, result.events, {
            left: { x: result.state.left.x, y: result.state.left.y },
            right: { x: result.state.right.x, y: result.state.right.y },
          });
          if (effectsRef.current.hitStopTicks > prevHitStop) {
            // On KO, freeze the decisive impact pose BEFORE the opponent collapses flat onto the mat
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
    difficulty,
    hud,
    integerScale,
    resetMatch,
    setDifficulty,
  };
}
