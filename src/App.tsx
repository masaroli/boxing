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
} from './engine/matchEngine';
import { createKeyboardController } from './input/keyboardInput';
import { renderPlaceholderRing } from './renderer/placeholderRenderer';

const FIXED_STEP_MS = 1000 / TICK_RATE;
const MAX_FRAME_DELTA_MS = 100;

interface HudSnapshot {
  leftScore: number;
  rightScore: number;
  displaySeconds: number;
  outcome: MatchOutcome | null;
}

function toHudSnapshot(state: MatchState): HudSnapshot {
  return {
    leftScore: state.left.score,
    rightScore: state.right.score,
    displaySeconds: Math.ceil(state.ticksRemaining / TICK_RATE),
    outcome: state.outcome,
  };
}

function isSameHud(a: HudSnapshot, b: HudSnapshot): boolean {
  return (
    a.leftScore === b.leftScore &&
    a.rightScore === b.rightScore &&
    a.displaySeconds === b.displaySeconds &&
    a.outcome?.winner === b.outcome?.winner &&
    a.outcome?.reason === b.outcome?.reason
  );
}

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const minutes = Math.floor(clamped / 60);
  const seconds = clamped % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function formatOutcome(outcome: MatchOutcome): string {
  if (outcome.winner === 'draw') {
    return 'DRAW';
  }
  const label = outcome.winner === 'left' ? 'YOU WIN' : 'YOU LOSE';
  return outcome.reason === 'ko' ? `${label} — K.O.!` : `${label} — DECISION`;
}

export function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const matchRef = useRef<MatchState>(createMatch({ seed: 1 }));
  const [hud, setHud] = useState<HudSnapshot>(() => toHudSnapshot(matchRef.current));

  const handleRematch = useCallback(() => {
    const fresh = createMatch({ seed: (matchRef.current.seed + 1) >>> 0 });
    matchRef.current = fresh;
    setHud(toHudSnapshot(fresh));

    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) {
      renderPlaceholderRing(ctx, fresh);
    }
  }, []);

  useEffect(() => {
    const keyboard = createKeyboardController(window);
    const ctx = canvasRef.current?.getContext('2d') ?? null;
    if (ctx) {
      renderPlaceholderRing(ctx, matchRef.current);
    }

    let rafId = 0;
    let lastTimestamp: number | null = null;
    let accumulatorMs = 0;
    let lastHud = toHudSnapshot(matchRef.current);

    const frame = (timestamp: number) => {
      if (lastTimestamp === null) {
        lastTimestamp = timestamp;
      }
      const deltaMs = Math.min(MAX_FRAME_DELTA_MS, Math.max(0, timestamp - lastTimestamp));
      lastTimestamp = timestamp;
      accumulatorMs += deltaMs;

      while (accumulatorMs >= FIXED_STEP_MS) {
        if (matchRef.current.status === 'playing') {
          const p1Input = keyboard.readInput();
          const result = stepMatch(matchRef.current, p1Input, IDLE_INPUT);
          matchRef.current = result.state;
        }
        accumulatorMs -= FIXED_STEP_MS;
      }

      if (ctx) {
        renderPlaceholderRing(ctx, matchRef.current);
      }

      const nextHud = toHudSnapshot(matchRef.current);
      if (!isSameHud(lastHud, nextHud)) {
        lastHud = nextHud;
        setHud(nextHud);
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      keyboard.dispose();
    };
  }, []);

  return (
    <main className="arcade-shell">
      <header className="hud">
        <div className="hud-score">
          <span className="hud-label">P1</span>
          <strong data-testid="score-left">{hud.leftScore}</strong>
        </div>
        <div className="hud-clock" data-testid="match-clock">
          {formatClock(hud.displaySeconds)}
        </div>
        <div className="hud-score">
          <span className="hud-label">CPU</span>
          <strong data-testid="score-right">{hud.rightScore}</strong>
        </div>
      </header>

      <section className="ring-stage">
        <canvas
          ref={canvasRef}
          data-testid="ring-canvas"
          className="ring-canvas"
          width={ARENA_WIDTH}
          height={ARENA_HEIGHT}
        />

        {hud.outcome && (
          <div className="result-overlay" role="status">
            <p className="result-title">{formatOutcome(hud.outcome)}</p>
            <p className="result-score">
              {hud.leftScore} – {hud.rightScore}
            </p>
            <button type="button" className="arcade-button" onClick={handleRematch}>
              Rematch
            </button>
          </div>
        )}
      </section>

      <footer className="controls-hint">
        WASD / Arrows: Move · Space / J / Enter: Punch · First to 50 = K.O.
      </footer>
    </main>
  );
}
