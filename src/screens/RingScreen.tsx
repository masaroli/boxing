import { useEffect, useState } from 'react';
import type { BoxerCosmetic } from '../art/skins';
import type { SfxId } from '../audio/soundEngine';
import { TouchPunchButton, VirtualJoystick } from '../components/MobileControls';
import { SoundIconCanvas } from '../components/PixelCanvases';
import type { AiDifficulty } from '../engine/aiController';
import type { MatchEvent, MatchOutcome } from '../engine/matchEngine';
import { createTouchController, useTouchEnabled } from '../input/touchInput';
import { RING_VIEW_SIZE } from '../renderer/pixelRenderer';
import { useMatchSession } from '../useMatchSession';

export interface RingScreenProps {
  readonly difficulty: AiDifficulty;
  readonly playerSkin: BoxerCosmetic;
  readonly cpuSkin: BoxerCosmetic;
  readonly muted: boolean;
  readonly onToggleMuted: () => void;
  readonly onPlaySfx?: (id: SfxId) => void;
  readonly onMatchEvents?: (events: readonly MatchEvent[]) => void;
  readonly onMainScreen: () => void;
}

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

export function RingScreen({
  difficulty,
  playerSkin,
  cpuSkin,
  muted,
  onToggleMuted,
  onPlaySfx,
  onMatchEvents,
  onMainScreen,
}: RingScreenProps) {
  const [paused, setPaused] = useState(false);
  const touchEnabled = useTouchEnabled();
  const [touchController] = useState(() => createTouchController());

  const { canvasRef, hud, rematch } = useMatchSession({
    difficulty,
    leftSkin: playerSkin,
    rightSkin: cpuSkin,
    paused,
    touchController,
    onMatchEvents,
  });

  const togglePaused = () => {
    onPlaySfx?.('menu-move');
    setPaused((prev) => !prev);
  };

  // Pause toggle via Esc or P during live/ready bout (ignore OS key-repeat so holding doesn't flicker)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (hud.outcome !== null || event.repeat) return;
      if (event.key === 'Escape' || event.code === 'KeyP') {
        event.preventDefault();
        togglePaused();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hud.outcome, onPlaySfx]);

  const handleRematch = () => {
    onPlaySfx?.('menu-confirm');
    setPaused(false);
    rematch();
  };

  return (
    <section className={`ring-screen${touchEnabled ? ' ring-screen--touch' : ''}`}>
      {/* Unboxed large arcade score HUD over uniform intro blue */}
      <header className="ring-hud">
        <div className="hud-side">
          <span className="hud-tag hud-tag--p1">P1</span>
          <strong className="hud-score-num" data-testid="score-left">
            {String(hud.leftScore).padStart(2, '0')}
          </strong>
        </div>

        <div className="hud-center">
          <div className="hud-clock-num" data-testid="match-clock">
            {formatClock(hud.displaySeconds)}
          </div>
          <div className="hud-mini-actions">
            <button
              type="button"
              className="hud-icon-btn"
              disabled={hud.outcome !== null}
              aria-label={paused ? 'Resume match' : 'Pause match'}
              title={paused ? 'Resume (Esc / P)' : 'Pause (Esc / P)'}
              onClick={(event) => {
                event.currentTarget.blur();
                togglePaused();
              }}
            >
              {paused ? '▶' : 'II'}
            </button>
            <button
              type="button"
              className="hud-icon-btn hud-icon-btn--sound"
              aria-label={muted ? 'Unmute sound' : 'Mute sound'}
              aria-pressed={muted}
              title={muted ? 'Unmute sound' : 'Mute sound'}
              onClick={(event) => {
                event.currentTarget.blur();
                onToggleMuted();
              }}
            >
              <SoundIconCanvas muted={muted} scale={1.5} />
            </button>
          </div>
        </div>

        <div className="hud-side hud-side--right">
          <span className="hud-tag hud-tag--cpu">CPU</span>
          <strong className="hud-score-num" data-testid="score-right">
            {String(hud.rightScore).padStart(2, '0')}
          </strong>
        </div>
      </header>

      {/* Near-full-width square 16-bit boxing ring */}
      <div className="ring-wrap">
        <canvas
          ref={canvasRef}
          data-testid="ring-canvas"
          className="pixel-canvas ring-canvas"
          width={RING_VIEW_SIZE}
          height={RING_VIEW_SIZE}
        />

        {hud.callout && (
          <div className="sr-only" data-testid="streak-callout" aria-live="polite">
            {hud.callout.label}
          </div>
        )}

        {hud.ready && !paused && (
          <div className="ring-banner" role="status" aria-live="assertive">
            <strong>READY — FIGHT!</strong>
          </div>
        )}

        {paused && hud.outcome === null && (
          <div className="ring-overlay" role="dialog" aria-label="Match paused">
            <strong>PAUSED</strong>
            <div className="overlay-actions">
              <button
                type="button"
                className="overlay-btn overlay-btn--primary"
                onClick={() => {
                  onPlaySfx?.('menu-confirm');
                  setPaused(false);
                }}
              >
                RESUME
              </button>
              <button type="button" className="overlay-btn" onClick={handleRematch}>
                REMATCH
              </button>
              <button type="button" className="overlay-btn" onClick={onMainScreen}>
                MAIN SCREEN
              </button>
            </div>
          </div>
        )}

        {hud.outcome && (
          <div className="ring-overlay" role="status">
            <strong>{formatOutcome(hud.outcome)}</strong>
            <p className="overlay-score">
              {hud.leftScore} – {hud.rightScore}
            </p>
            <div className="overlay-actions">
              <button
                type="button"
                className="overlay-btn overlay-btn--primary"
                onClick={handleRematch}
              >
                REMATCH
              </button>
              <button type="button" className="overlay-btn" onClick={onMainScreen}>
                MAIN SCREEN
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Touch controls auto-enable on touch devices (below ring in portrait, flanking in landscape) */}
      {touchEnabled ? (
        <>
          <VirtualJoystick
            controller={touchController}
            disabled={paused || hud.outcome !== null}
          />
          <TouchPunchButton
            controller={touchController}
            disabled={paused || hud.outcome !== null}
          />
        </>
      ) : (
        <footer className="ring-footer">
          <p className="ring-controls-hint">
            WASD / ARROWS: MOVE · SPACE / J / ENTER: PUNCH · P / ESC: PAUSE
          </p>
        </footer>
      )}
    </section>
  );
}
