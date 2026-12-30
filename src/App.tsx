import { ARENA_HEIGHT, ARENA_WIDTH, type MatchOutcome } from './engine/matchEngine';
import { useMatchSession } from './useMatchSession';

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
  const { canvasRef, hud, integerScale, resetMatch } = useMatchSession();
  const displayWidth = ARENA_WIDTH * integerScale;
  const displayHeight = ARENA_HEIGHT * integerScale;

  return (
    <main className="arcade-shell">
      <header className="hud" style={{ width: displayWidth }}>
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
          <div
            className={`streak-callout streak-callout--${hud.callout.color}`}
            data-testid="streak-callout"
            aria-live="polite"
          >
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
