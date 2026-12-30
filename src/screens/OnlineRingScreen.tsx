import { useEffect, useState } from 'react';
import type { SfxId } from '../audio/soundEngine';
import { TouchPunchButton, VirtualJoystick } from '../components/MobileControls';
import { SoundIconCanvas } from '../components/PixelCanvases';
import type { MatchEvent } from '../engine/matchEngine';
import { createTouchController } from '../input/touchInput';
import { formatClock, formatOutcome } from '../matchHud';
import type { OnlineClient } from '../online/onlineClient';
import { resolveDisplayNickname } from '../online/protocol';
import { RING_VIEW_SIZE } from '../renderer/pixelRenderer';
import { useOnlineMatchSession } from '../useOnlineMatchSession';
import { OnlineCharacterSelectScreen } from './OnlineCharacterSelectScreen';
import { OnlineLobbyScreen } from './OnlineLobbyScreen';

export interface OnlineRingScreenProps {
  readonly onlineClient: OnlineClient;
  readonly initialJoinCode?: string | null;
  readonly nickname: string;
  readonly muted: boolean;
  readonly touchEnabled: boolean;
  readonly onInitialJoinConsumed?: () => void;
  readonly onInRingChange?: (inRing: boolean) => void;
  readonly onChangeNickname: (nickname: string) => void;
  readonly onToggleMuted: () => void;
  readonly onPlaySfx?: (id: SfxId) => void;
  readonly onMatchEvents?: (events: readonly MatchEvent[]) => void;
  readonly onMainScreen: () => void;
}

export function OnlineRingScreen({
  onlineClient,
  initialJoinCode = null,
  nickname,
  muted,
  touchEnabled,
  onInitialJoinConsumed,
  onInRingChange,
  onChangeNickname,
  onToggleMuted,
  onPlaySfx,
  onMatchEvents,
  onMainScreen,
}: OnlineRingScreenProps) {
  const [touchController] = useState(() => createTouchController());

  const { canvasRef, sessionState, hud } = useOnlineMatchSession({
    onlineClient,
    touchController,
    onMatchEvents,
  });

  const inSelect = sessionState.phase === 'selecting';
  const inRing = sessionState.phase === 'playing' || sessionState.phase === 'ended';

  // Keep onlineClient's active nickname synced with persisted player preferences
  useEffect(() => {
    onlineClient.setNickname(nickname);
  }, [onlineClient, nickname]);

  // Initiate deep-linked ?room= join only after useOnlineMatchSession has subscribed
  useEffect(() => {
    if (!initialJoinCode) return;
    onInitialJoinConsumed?.();
    void onlineClient.joinRoom(initialJoinCode);
  }, [initialJoinCode, onlineClient, onInitialJoinConsumed]);

  useEffect(() => {
    onInRingChange?.(inRing);
    return () => {
      onInRingChange?.(false);
    };
  }, [inRing, onInRingChange]);

  const handleBackToMain = () => {
    onlineClient.disconnect();
    onMainScreen();
  };

  const handleBackToLobby = () => {
    onPlaySfx?.('menu-back');
    onlineClient.disconnect();
  };

  if (inSelect) {
    return (
      <OnlineCharacterSelectScreen
        sessionState={sessionState}
        muted={muted}
        touchEnabled={touchEnabled}
        onToggleMuted={onToggleMuted}
        onPlaySfx={onPlaySfx}
        onSelectCursor={(skinId) => onlineClient.selectCursor(skinId)}
        onLockFighter={(skinId) => onlineClient.lockFighter(skinId)}
        onBackToLobby={handleBackToLobby}
        onMainScreen={handleBackToMain}
      />
    );
  }

  if (!inRing) {
    return (
      <OnlineLobbyScreen
        sessionState={sessionState}
        nickname={nickname}
        muted={muted}
        onChangeNickname={onChangeNickname}
        onToggleMuted={onToggleMuted}
        onPlaySfx={onPlaySfx}
        onQuickmatch={() => {
          onlineClient.startQuickmatch();
        }}
        onCancelQuickmatch={() => {
          onlineClient.cancelQuickmatch();
        }}
        onCreateRoom={() => {
          void onlineClient.createRoom();
        }}
        onJoinRoom={(code) => {
          void onlineClient.joinRoom(code);
        }}
        onCancelRoom={() => {
          onlineClient.disconnect();
        }}
        onBack={handleBackToMain}
      />
    );
  }

  const viewerSeat = sessionState.seat ?? 'left';
  const leftHudName = resolveDisplayNickname(sessionState.seats.left.nickname, 'left');
  const rightHudName = resolveDisplayNickname(sessionState.seats.right.nickname, 'right');
  const pingTier =
    sessionState.pingMs === null
      ? ''
      : sessionState.pingMs < 80
        ? ' hud-ping--good'
        : sessionState.pingMs <= 150
          ? ' hud-ping--warn'
          : ' hud-ping--high';

  return (
    <section className={`ring-screen${touchEnabled ? ' ring-screen--touch' : ''}`}>
      <header className="ring-hud">
        <div className="hud-side">
          <div className="hud-name-row">
            <span className="hud-tag hud-tag--p1 hud-tag--name" data-testid="hud-name-left">
              {leftHudName}
            </span>
            {viewerSeat === 'left' && (
              <span className="hud-you-badge" data-testid="hud-you-badge">
                YOU
              </span>
            )}
          </div>
          <strong className="hud-score-num" data-testid="score-left">
            {String(hud.leftScore).padStart(2, '0')}
          </strong>
        </div>

        <div className="hud-center">
          <div className="hud-clock-num" data-testid="match-clock">
            {formatClock(hud.displaySeconds)}
          </div>
          <div className="hud-mini-actions">
            {sessionState.pingMs !== null && (
              <span
                className={`hud-ping${pingTier}`}
                data-testid="hud-ping"
                aria-label={`Ping ${sessionState.pingMs} milliseconds`}
              >
                {sessionState.pingMs}ms
              </span>
            )}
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
          <div className="hud-name-row hud-name-row--right">
            {viewerSeat === 'right' && (
              <span className="hud-you-badge hud-you-badge--p2" data-testid="hud-you-badge">
                YOU
              </span>
            )}
            <span className="hud-tag hud-tag--cpu hud-tag--name" data-testid="hud-name-right">
              {rightHudName}
            </span>
          </div>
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
                onClick={handleBackToMain}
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
                  onClick={handleBackToMain}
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
