import type { AiDifficulty } from './engine/aiController';
import { ARENA_HEIGHT, ARENA_WIDTH, type MatchOutcome } from './engine/matchEngine';
import { useMatchSession } from './useMatchSession';

const DIFFICULTIES: readonly { readonly id: AiDifficulty; readonly label: string }[] = [
  { id: 'easy', label: 'Easy' },
  { id: 'normal', label: 'Normal' },
  { id: 'hard', label: 'Hard' },
];

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const minutes = Math.floor(clamped / 60);
  const seconds = clamped % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function formatOutcome(outcome: MatchOutcome): string {
  if (outcome.reason === 'draw') {
    return 'DRAW';
  }
  const label = outcome.winner === 'left' ? 'YOU WIN' : 'YOU LOSE';
  return outcome.reason === 'ko' ? `${label} — K.O.!` : `${label} — DECISION`;
}

export function App() {
  const { canvasRef, difficulty, hud, integerScale, resetMatch, setDifficulty } = useMatchSession();
  const displayWidth = ARENA_WIDTH * integerScale;
  const displayHeight = ARENA_HEIGHT * integerScale;
  const chromeWidth = Math.max(360, displayWidth);

  return (
    <main className="arcade-shell">
      <div className="difficulty-bar" role="group" aria-label="AI Difficulty" style={{ width: chromeWidth }}>
        <span className="difficulty-label">CPU AI:</span>
        <div className="difficulty-buttons">
          {DIFFICULTIES.map((tier) => (
            <button
              key={tier.id}
              type="button"
              className={`difficulty-button${difficulty === tier.id ? ' difficulty-button--active' : ''}`}
              aria-pressed={difficulty === tier.id}
              onClick={(event) => {
                event.currentTarget.blur();
                setDifficulty(tier.id);
              }}
            >
              {tier.label}
            </button>
          ))}
        </div>
      </div>

      <header className="hud" style={{ width: chromeWidth }}>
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
          style={{ width: displayWidth, height: displayHeight }}
        />

        {hud.callout && (
          <div className="sr-only" data-testid="streak-callout" aria-live="polite">
            {hud.callout.label}
          </div>
        )}

        {hud.outcome && (
          <div className="result-overlay" role="status">
            <p className="result-title">{formatOutcome(hud.outcome)}</p>
            <p className="result-score">
              {hud.leftScore} – {hud.rightScore}
            </p>
            <button
              type="button"
              className="arcade-button"
              onClick={(event) => {
                event.currentTarget.blur();
                resetMatch();
              }}
            >
              Play Again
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
