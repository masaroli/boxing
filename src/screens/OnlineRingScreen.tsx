import { useState, type FormEvent } from 'react';
import type { SfxId } from '../audio/soundEngine';
import { TouchPunchButton, VirtualJoystick } from '../components/MobileControls';
import { SoundIconCanvas } from '../components/PixelCanvases';
import type { MatchEvent } from '../engine/matchEngine';
import { createTouchController } from '../input/touchInput';
import { formatClock, formatOutcome } from '../matchHud';
import type { OnlineClient } from '../online/onlineClient';
import { ROOM_CODE_LENGTH } from '../online/protocol';
import { RING_VIEW_SIZE } from '../renderer/pixelRenderer';
import { useOnlineMatchSession } from '../useOnlineMatchSession';

export interface OnlineRingScreenProps {
  readonly onlineClient: OnlineClient;
  readonly muted: boolean;
  readonly touchEnabled: boolean;
  readonly onToggleMuted: () => void;
  readonly onPlaySfx?: (id: SfxId) => void;
  readonly onMatchEvents?: (events: readonly MatchEvent[]) => void;
  readonly onMainScreen: () => void;
}

export function OnlineRingScreen({
  onlineClient,
  muted,
  touchEnabled,
  onToggleMuted,
  onPlaySfx,
  onMatchEvents,
  onMainScreen,
}: OnlineRingScreenProps) {
  const [touchController] = useState(() => createTouchController());
  const [joinCode, setJoinCode] = useState('');

  const { canvasRef, sessionState, hud } = useOnlineMatchSession({
    onlineClient,
    touchController,
    onMatchEvents,
  });

  const handleBack = () => {
    onlineClient.disconnect();
    onMainScreen();
  };

  const handleCreateRoom = () => {
    onPlaySfx?.('menu-confirm');
    void onlineClient.createRoom();
  };

  const handleJoinSubmit = (event: FormEvent) => {
    event.preventDefault();
    onPlaySfx?.('menu-confirm');
    void onlineClient.joinRoom(joinCode);
  };

  const inRing = sessionState.phase === 'playing' || sessionState.phase === 'ended';

  if (!inRing) {
    return (
      <section className="online-room-panel" aria-label="Online Room">
        <header className="online-room-header">
          <h2 className="online-room-title">ONLINE ROOM</h2>
          <button
            type="button"
            className="hud-icon-btn hud-icon-btn--sound"
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            aria-pressed={muted}
            onClick={onToggleMuted}
          >
            <SoundIconCanvas muted={muted} scale={1.5} />
          </button>
        </header>

        {sessionState.phase === 'waiting' &&
        sessionState.roomCode &&
        sessionState.connectionStatus === 'connected' ? (
          <div className="online-room-waiting" role="status">
            <p className="online-room-label">ROOM CODE</p>
            <strong className="online-room-code" data-testid="online-room-code">
              {sessionState.roomCode}
            </strong>
            <p className="online-room-status">WAITING FOR RIVAL...</p>
          </div>
        ) : (
          <div className="online-room-controls">
            <button
              type="button"
              className="overlay-btn overlay-btn--primary"
              disabled={sessionState.connectionStatus === 'connecting'}
              onClick={handleCreateRoom}
            >
              CREATE ROOM
            </button>

            <form className="online-join-form" onSubmit={handleJoinSubmit}>
              <label className="sr-only" htmlFor="online-room-code-input">
                Room code
              </label>
              <input
                id="online-room-code-input"
                type="text"
                maxLength={ROOM_CODE_LENGTH}
                value={joinCode}
                placeholder="CODE"
                autoComplete="off"
                spellCheck={false}
                className="online-code-input"
                onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
              />
              <button
                type="submit"
                className="overlay-btn"
                disabled={sessionState.connectionStatus === 'connecting'}
              >
                JOIN ROOM
              </button>
            </form>
          </div>
        )}

        {sessionState.errorCode && (
          <p className="online-room-error" role="alert" data-testid="online-room-error">
            {sessionState.errorCode === 'ROOM_NOT_FOUND'
              ? 'ROOM NOT FOUND'
              : sessionState.errorCode === 'ROOM_FULL'
                ? 'ROOM FULL'
                : sessionState.errorMessage ?? 'CONNECTION ERROR'}
          </p>
        )}

        <button type="button" className="overlay-btn" onClick={handleBack}>
          MAIN SCREEN
        </button>
      </section>
    );
  }

  const viewerSeat = sessionState.seat ?? 'left';

  return (
    <section className={`ring-screen${touchEnabled ? ' ring-screen--touch' : ''}`}>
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
          <span className="hud-tag hud-tag--cpu">P2</span>
          <strong className="hud-score-num" data-testid="score-right">
            {String(hud.rightScore).padStart(2, '0')}
          </strong>
        </div>
      </header>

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

        {hud.ready && (
          <div className="ring-banner" role="status" aria-live="assertive">
            <strong>READY — FIGHT!</strong>
          </div>
        )}

        {hud.outcome ? (
          <div className="ring-overlay" role="status">
            <strong>{formatOutcome(hud.outcome, viewerSeat)}</strong>
            <p className="overlay-score">
              {hud.leftScore} – {hud.rightScore}
            </p>
            <div className="overlay-actions">
              <button
                type="button"
                className="overlay-btn overlay-btn--primary"
                onClick={handleBack}
              >
                MAIN SCREEN
              </button>
            </div>
          </div>
        ) : (
          (sessionState.connectionStatus === 'closed' ||
            sessionState.connectionStatus === 'error') && (
            <div className="ring-overlay" role="alert">
              <strong>DISCONNECTED</strong>
              <p className="overlay-score">
                {sessionState.errorMessage ?? 'Connection to server lost.'}
              </p>
              <div className="overlay-actions">
                <button
                  type="button"
                  className="overlay-btn overlay-btn--primary"
                  onClick={handleBack}
                >
                  MAIN SCREEN
                </button>
              </div>
            </div>
          )
        )}
      </div>

      {touchEnabled ? (
        <>
          <VirtualJoystick controller={touchController} disabled={hud.outcome !== null} />
          <TouchPunchButton controller={touchController} disabled={hud.outcome !== null} />
        </>
      ) : (
        <footer className="ring-footer">
          <p className="ring-controls-hint">
            ROOM {sessionState.roomCode} · WASD / ARROWS: MOVE · SPACE / J / ENTER: PUNCH
          </p>
        </footer>
      )}
    </section>
  );
}
