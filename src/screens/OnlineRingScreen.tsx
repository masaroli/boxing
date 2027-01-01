import { useEffect, useState } from 'react';
import { resolveSkinById } from '../art/skins';
import type { SfxId } from '../audio/soundEngine';
import { TouchPunchButton, VirtualJoystick } from '../components/MobileControls';
import { SoundIconCanvas } from '../components/PixelCanvases';
import { PostMatchScreen, type PostMatchAction } from '../components/PostMatchScreen';
import type { FighterSide, MatchEvent } from '../engine/matchEngine';
import { createTouchController } from '../input/touchInput';
import { formatClock, formatOutcome } from '../matchHud';
import type { OnlineClient } from '../online/onlineClient';
import {
  RECONNECT_GRACE_SECONDS,
  resolveDisplayNickname,
  type OnlineMatchOutcome,
} from '../online/protocol';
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

function formatOnlineOutcome(outcome: OnlineMatchOutcome, viewerSide: FighterSide): string {
  if (outcome.reason === 'disconnect') {
    return outcome.winner === viewerSide
      ? 'OPPONENT DISCONNECTED — YOU WIN'
      : 'YOU LOSE — DISCONNECTED';
  }
  if (outcome.reason === 'forfeit') {
    return outcome.winner === viewerSide
      ? 'OPPONENT FORFEITED — YOU WIN'
      : 'YOU FORFEITED — YOU LOSE';
  }
  return formatOutcome(outcome, viewerSide);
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
  const [forfeitMenuOpen, setForfeitMenuOpen] = useState(false);

  const { canvasRef, sessionState, hud } = useOnlineMatchSession({
    onlineClient,
    touchController,
    onMatchEvents,
  });

  const inSelect = sessionState.phase === 'selecting';
  const inRing = sessionState.phase === 'playing' || sessionState.phase === 'ended';

  const resultOutcome = sessionState.matchResult?.outcome ?? null;
  const terminalOutcome: OnlineMatchOutcome | null =
    resultOutcome !== null
      ? resultOutcome.reason === 'ko' && hud.outcome === null
        ? null
        : resultOutcome
      : hud.outcome;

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

  const isAnyReconnecting =
    sessionState.isLocalReconnecting ||
    (sessionState.phase === 'playing' && sessionState.reconnectingSeat !== null);

  // Close non-freezing forfeit overlay whenever bout leaves playing state or enters reconnect grace
  useEffect(() => {
    if (sessionState.phase !== 'playing' || terminalOutcome !== null || isAnyReconnecting) {
      setForfeitMenuOpen(false);
    }
  }, [sessionState.phase, terminalOutcome, isAnyReconnecting]);

  // Esc / P toggles the non-freezing online match menu while bout runs live underneath
  useEffect(() => {
    if (!inRing || sessionState.phase !== 'playing' || terminalOutcome !== null || isAnyReconnecting) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (event.key === 'Escape' || event.code === 'KeyP') {
        event.preventDefault();
        onPlaySfx?.('menu-move');
        setForfeitMenuOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inRing, sessionState.phase, terminalOutcome, isAnyReconnecting, onPlaySfx]);

  const leaveCurrentRoom = () => {
    if (sessionState.phase === 'ended' && !sessionState.opponentLeft) {
      onlineClient.sendPostMatchAction('leave');
    } else {
      onlineClient.disconnect();
    }
  };

  const handleBackToMain = () => {
    leaveCurrentRoom();
    onMainScreen();
  };

  const handleBackToLobby = () => {
    onPlaySfx?.('menu-back');
    leaveCurrentRoom();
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
  const rivalSeat: FighterSide = viewerSeat === 'left' ? 'right' : 'left';
  const leftHudName = resolveDisplayNickname(sessionState.seats.left.nickname, 'left');
  const rightHudName = resolveDisplayNickname(sessionState.seats.right.nickname, 'right');
  const myPostMatchVote = sessionState.postMatchVotes[viewerSeat];
  const rivalPostMatchVote = sessionState.postMatchVotes[rivalSeat];
  const pingTier =
    sessionState.pingMs === null
      ? ''
      : sessionState.pingMs < 80
        ? ' hud-ping--good'
        : sessionState.pingMs <= 150
          ? ' hud-ping--warn'
          : ' hud-ping--high';

  const isOpponentReconnecting =
    !sessionState.isLocalReconnecting &&
    sessionState.phase === 'playing' &&
    sessionState.reconnectingSeat !== null &&
    sessionState.reconnectingSeat !== viewerSeat;

  const isDisconnectedHard =
    !terminalOutcome &&
    !sessionState.isLocalReconnecting &&
    (sessionState.connectionStatus === 'closed' || sessionState.connectionStatus === 'error');

  const isPostMatchOpen = terminalOutcome !== null;
  const displayRoomCode = sessionState.matchResult?.roomCode ?? sessionState.roomCode;
  const leftSkin = resolveSkinById(sessionState.leftSkinId);
  const rightSkin = resolveSkinById(sessionState.rightSkinId);
  const headlineTone =
    terminalOutcome === null || terminalOutcome.reason === 'draw'
      ? 'draw'
      : terminalOutcome.winner === viewerSeat
        ? 'win'
        : 'lose';

  const resolveOnlinePostMatchControls = (): {
    readonly statusBanner: string | null;
    readonly actions: readonly PostMatchAction[];
  } => {
    if (
      sessionState.opponentLeft ||
      sessionState.connectionStatus === 'closed' ||
      sessionState.connectionStatus === 'error'
    ) {
      return {
        statusBanner: sessionState.opponentLeft ? 'OPPONENT LEFT' : 'DISCONNECTED',
        actions: [
          { label: 'ONLINE LOBBY', variant: 'primary', onClick: handleBackToLobby },
          { label: 'MAIN SCREEN', variant: 'secondary', onClick: handleBackToMain },
        ],
      };
    }

    if (myPostMatchVote !== null) {
      return {
        statusBanner: 'WAITING FOR RIVAL...',
        actions: [{ label: 'MAIN SCREEN', variant: 'secondary', onClick: handleBackToMain }],
      };
    }

    const statusBanner =
      rivalPostMatchVote === 'rematch'
        ? 'RIVAL WANTS REMATCH'
        : rivalPostMatchVote === 'change-fighter'
          ? 'RIVAL WANTS TO CHANGE FIGHTER'
          : null;

    return {
      statusBanner,
      actions: [
        {
          label: 'REMATCH',
          variant: 'primary',
          onClick: () => {
            onPlaySfx?.('menu-confirm');
            onlineClient.sendPostMatchAction('rematch');
          },
        },
        {
          label: 'CHANGE FIGHTER',
          variant: 'accent',
          onClick: () => {
            onPlaySfx?.('menu-confirm');
            onlineClient.sendPostMatchAction('change-fighter');
          },
        },
        { label: 'MAIN SCREEN', variant: 'secondary', onClick: handleBackToMain },
      ],
    };
  };

  const postMatchControls = terminalOutcome ? resolveOnlinePostMatchControls() : null;

  return (
    <section className={`ring-screen${touchEnabled ? ' ring-screen--touch' : ''}`}>
      <header className="ring-hud" aria-hidden={isPostMatchOpen}>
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
            <button
              type="button"
              className="hud-icon-btn"
              disabled={terminalOutcome !== null || isAnyReconnecting}
              aria-label={forfeitMenuOpen ? 'Close match menu' : 'Open match menu'}
              title={forfeitMenuOpen ? 'Resume (Esc / P)' : 'Menu (Esc / P)'}
              onClick={(event) => {
                event.currentTarget.blur();
                onPlaySfx?.('menu-move');
                setForfeitMenuOpen((prev) => !prev);
              }}
            >
              {forfeitMenuOpen ? '▶' : 'II'}
            </button>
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
              disabled={isPostMatchOpen}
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
              <span className="hud-you-badge" data-testid="hud-you-badge">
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

        {hud.ready && !forfeitMenuOpen && !isOpponentReconnecting && !sessionState.isLocalReconnecting && (
          <div className="ring-banner" role="status" aria-live="assertive">
            <strong>READY — FIGHT!</strong>
          </div>
        )}

        {isOpponentReconnecting && (
          <div className="ring-overlay ring-overlay--reconnect" role="status" data-testid="reconnect-banner">
            <strong>OPPONENT RECONNECTING...</strong>
            <p className="overlay-score">
              {sessionState.reconnectSecondsRemaining ?? RECONNECT_GRACE_SECONDS}s
            </p>
          </div>
        )}

        {sessionState.isLocalReconnecting && (
          <div className="ring-overlay ring-overlay--reconnect" role="status">
            <strong>RECONNECTING...</strong>
            <p className="overlay-score">Restoring match connection</p>
            <div className="overlay-actions">
              <button type="button" className="overlay-btn" onClick={handleBackToMain}>
                MAIN SCREEN
              </button>
            </div>
          </div>
        )}

        {forfeitMenuOpen && terminalOutcome === null && !isDisconnectedHard && (
          <div className="ring-overlay ring-overlay--live-menu" role="dialog" aria-label="Online match menu">
            <strong>MATCH MENU</strong>
            <p className="overlay-status">BOUT CONTINUES LIVE</p>
            <div className="overlay-actions">
              <button
                type="button"
                className="overlay-btn overlay-btn--primary"
                onClick={() => {
                  onPlaySfx?.('menu-confirm');
                  setForfeitMenuOpen(false);
                }}
              >
                RESUME
              </button>
              <button
                type="button"
                className="overlay-btn overlay-btn--danger"
                onClick={() => {
                  onPlaySfx?.('menu-back');
                  setForfeitMenuOpen(false);
                  onlineClient.forfeit();
                }}
              >
                FORFEIT MATCH
              </button>
            </div>
          </div>
        )}

        {!terminalOutcome && isDisconnectedHard && (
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
        )}
      </div>

      {touchEnabled ? (
        <>
          <VirtualJoystick
            controller={touchController}
            disabled={terminalOutcome !== null || isOpponentReconnecting}
          />
          <TouchPunchButton
            controller={touchController}
            disabled={terminalOutcome !== null || isOpponentReconnecting}
          />
        </>
      ) : (
        <footer className="ring-footer">
          <p className="ring-controls-hint">
            ROOM {sessionState.roomCode} · WASD / ARROWS: MOVE · SPACE / J / ENTER: PUNCH · P / ESC: MENU
          </p>
        </footer>
      )}

      {terminalOutcome && postMatchControls && (
        <PostMatchScreen
          modeTag={displayRoomCode ? `ONLINE BOUT · ROOM ${displayRoomCode}` : 'ONLINE BOUT'}
          headline={formatOnlineOutcome(terminalOutcome, viewerSeat)}
          headlineTone={headlineTone}
          outcome={terminalOutcome}
          leftScore={sessionState.matchResult?.leftScore ?? hud.leftScore}
          rightScore={sessionState.matchResult?.rightScore ?? hud.rightScore}
          leftCorner={{
            roleLabel: viewerSeat === 'left' ? 'YOU (P1)' : 'RIVAL (P1)',
            nickname: leftHudName,
            skin: leftSkin,
          }}
          rightCorner={{
            roleLabel: viewerSeat === 'right' ? 'YOU (P2)' : 'RIVAL (P2)',
            nickname: rightHudName,
            skin: rightSkin,
          }}
          statusBanner={postMatchControls.statusBanner}
          actions={postMatchControls.actions}
        />
      )}
    </section>
  );
}
