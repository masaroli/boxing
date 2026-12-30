import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  createMatch,
  IDLE_INPUT,
  stepMatch,
  TICK_RATE,
  type MatchOutcome,
  type MatchState,
  type StreakColor,
  type StreakLabel,
} from './engine/matchEngine';
import { createKeyboardController, type KeyboardController } from './input/keyboardInput';
import {
  EMPTY_RING_EFFECTS,
  renderPlaceholderRing,
  stepRingEffects,
  type RingEffectsState,
} from './renderer/placeholderRenderer';

const FIXED_STEP_MS = 1000 / TICK_RATE;
const MAX_FRAME_DELTA_MS = 100;

export interface ActiveCalloutBadge {
  readonly label: StreakLabel;
  readonly color: StreakColor;
}

export interface HudSnapshot {
  readonly leftScore: number;
  readonly rightScore: number;
  readonly displaySeconds: number;
  readonly outcome: MatchOutcome | null;
  readonly callout: ActiveCalloutBadge | null;
}

function toHudSnapshot(state: MatchState, effects: RingEffectsState): HudSnapshot {
  return {
    leftScore: state.left.score,
    rightScore: state.right.score,
    displaySeconds: Math.ceil(state.ticksRemaining / TICK_RATE),
    outcome: state.outcome,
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
  const maxHeight = Math.max(ARENA_HEIGHT, window.innerHeight - 200);
  const scaleX = Math.floor(maxWidth / ARENA_WIDTH);
  const scaleY = Math.floor(maxHeight / ARENA_HEIGHT);
  return Math.max(1, Math.min(3, scaleX, scaleY));
}

export function useMatchSession() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const matchRef = useRef<MatchState | null>(null);
  if (matchRef.current === null) {
    matchRef.current = createMatch({ seed: 1 });
  }

  const effectsRef = useRef<RingEffectsState>(EMPTY_RING_EFFECTS);
  const accumulatorRef = useRef(0);
  const lastHudRef = useRef<HudSnapshot>(toHudSnapshot(matchRef.current, effectsRef.current));
  const keyboardRef = useRef<KeyboardController | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(() => lastHudRef.current);
  const [integerScale, setIntegerScale] = useState<number>(() => computeIntegerScale());

  const resetMatch = useCallback(() => {
    const currentSeed = matchRef.current?.seed ?? 1;
    const fresh = createMatch({ seed: (currentSeed + 1) >>> 0 });
    const freshEffects = EMPTY_RING_EFFECTS;
    const freshHud = toHudSnapshot(fresh, freshEffects);

    matchRef.current = fresh;
    effectsRef.current = freshEffects;
    accumulatorRef.current = 0;
    lastHudRef.current = freshHud;
    keyboardRef.current?.reset();
    setHud(freshHud);

    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) {
      renderPlaceholderRing(ctx, fresh, freshEffects);
    }
  }, []);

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
      renderPlaceholderRing(ctx, matchRef.current, effectsRef.current);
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
        if (current && current.status === 'playing') {
          const p1Input = keyboard.readInput();
          const result = stepMatch(current, p1Input, IDLE_INPUT);
          matchRef.current = result.state;
          effectsRef.current = stepRingEffects(effectsRef.current, result.events);
        } else {
          effectsRef.current = stepRingEffects(effectsRef.current, []);
        }
        accumulatorRef.current -= FIXED_STEP_MS;
      }

      const current = matchRef.current;
      if (current) {
        if (ctx) {
          renderPlaceholderRing(ctx, current, effectsRef.current);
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
    integerScale,
    resetMatch,
  };
}
