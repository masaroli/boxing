import { useEffect, useState } from 'react';
import { ROSTER, type BoxerCosmetic } from '../art/skins';
import type { SfxId } from '../audio/soundEngine';
import { BoxerAvatarCanvas, SoundIconCanvas, VsPixelCanvas } from '../components/PixelCanvases';
import type { OnlineSessionState } from '../online/onlineClient';
import { resolveDisplayNickname, SELECT_COUNTDOWN_SECONDS } from '../online/protocol';

export interface OnlineCharacterSelectScreenProps {
  readonly sessionState: OnlineSessionState;
  readonly muted: boolean;
  readonly touchEnabled?: boolean;
  readonly onToggleMuted: () => void;
  readonly onPlaySfx?: (id: SfxId) => void;
  readonly onSelectCursor: (skinId: string) => void;
  readonly onLockFighter: (skinId: string) => void;
  readonly onBackToLobby: () => void;
  readonly onMainScreen: () => void;
}

function findSkin(skinId: string): BoxerCosmetic {
  return ROSTER.find((skin) => skin.id === skinId) ?? ROSTER[0];
}

function findRosterIndex(skinId: string): number {
  const idx = ROSTER.findIndex((skin) => skin.id === skinId);
  return idx >= 0 ? idx : 0;
}

export function OnlineCharacterSelectScreen({
  sessionState,
  muted,
  touchEnabled = false,
  onToggleMuted,
  onPlaySfx,
  onSelectCursor,
  onLockFighter,
  onBackToLobby,
  onMainScreen,
}: OnlineCharacterSelectScreenProps) {
  const mySeat = sessionState.seat ?? 'left';
  const rivalSeat = mySeat === 'left' ? 'right' : 'left';
  const myState = sessionState.seats[mySeat];
  const rivalState = sessionState.seats[rivalSeat];

  const isMyLocked = myState.lockedSkinId !== null;
  const rivalLockedId = rivalState.lockedSkinId;
  const opponentLeft = sessionState.opponentLeft;
  const interactionDisabled = isMyLocked || opponentLeft;

  const [localCursorId, setLocalCursorId] = useState<string>(myState.cursorSkinId);

  // Sync local cursor whenever the server updates our seat (e.g. initial contrasting slot or cursor nudge)
  useEffect(() => {
    setLocalCursorId(myState.cursorSkinId);
  }, [myState.cursorSkinId]);

  const activeMySkinId =
    myState.lockedSkinId ??
    (localCursorId === rivalLockedId ? myState.cursorSkinId : localCursorId);
  const activeMyIndex = findRosterIndex(activeMySkinId);

  const leftSkin = findSkin(
    mySeat === 'left' ? activeMySkinId : (sessionState.seats.left.lockedSkinId ?? sessionState.seats.left.cursorSkinId),
  );
  const rightSkin = findSkin(
    mySeat === 'right' ? activeMySkinId : (sessionState.seats.right.lockedSkinId ?? sessionState.seats.right.cursorSkinId),
  );

  const leftPlayerName = resolveDisplayNickname(sessionState.seats.left.nickname, 'left');
  const rightPlayerName = resolveDisplayNickname(sessionState.seats.right.nickname, 'right');
  const leftLocked = sessionState.seats.left.lockedSkinId !== null;
  const rightLocked = sessionState.seats.right.lockedSkinId !== null;
  const secondsRemaining = sessionState.selectSecondsRemaining ?? SELECT_COUNTDOWN_SECONDS;

  const moveCursorTo = (skinId: string) => {
    if (interactionDisabled || skinId === rivalLockedId || skinId === activeMySkinId) return;
    onPlaySfx?.('menu-move');
    setLocalCursorId(skinId);
    onSelectCursor(skinId);
  };

  const lockSkin = (skinId: string) => {
    if (interactionDisabled || skinId === rivalLockedId) return;
    onPlaySfx?.('menu-confirm');
    setLocalCursorId(skinId);
    onLockFighter(skinId);
  };

  const handleTileClick = (skinId: string) => {
    if (interactionDisabled || skinId === rivalLockedId) return;
    if (touchEnabled && skinId !== activeMySkinId) {
      moveCursorTo(skinId);
      return;
    }
    lockSkin(skinId);
  };

  useEffect(() => {
    const stepCursor = (delta: number) => {
      if (interactionDisabled) return;
      const count = ROSTER.length;
      let nextIdx = (activeMyIndex + delta + count) % count;
      if (ROSTER[nextIdx]?.id === rivalLockedId) {
        nextIdx =
          Math.abs(delta) === 3 ? (nextIdx + 1) % count : (nextIdx + delta + count) % count;
      }
      const nextSkin = ROSTER[nextIdx];
      if (nextSkin && nextSkin.id !== rivalLockedId) {
        moveCursorTo(nextSkin.id);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (opponentLeft) return;
      const cols = 3;

      if (event.key === 'ArrowRight' || event.code === 'KeyD') {
        event.preventDefault();
        stepCursor(1);
      } else if (event.key === 'ArrowLeft' || event.code === 'KeyA') {
        event.preventDefault();
        stepCursor(-1);
      } else if (event.key === 'ArrowDown' || event.code === 'KeyS') {
        event.preventDefault();
        stepCursor(cols);
      } else if (event.key === 'ArrowUp' || event.code === 'KeyW') {
        event.preventDefault();
        stepCursor(-cols);
      } else if (event.key === 'Enter' || event.key === ' ') {
        if (event.target instanceof HTMLButtonElement && !event.target.dataset.keyboardDelegated) {
          return;
        }
        event.preventDefault();
        lockSkin(activeMySkinId);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <section className="select-screen select-screen--online" aria-label="Online Character Select">
      <div className="hero-matchup">
        <div className="hero-spotlights" aria-hidden="true" />
        <button
          type="button"
          className="sound-corner-btn"
          aria-label={muted ? 'Unmute sound' : 'Mute sound'}
          aria-pressed={muted}
          title={muted ? 'Unmute sound' : 'Mute sound'}
          onClick={onToggleMuted}
        >
          <SoundIconCanvas muted={muted} scale={2} />
        </button>

        <div
          className={`hero-corner hero-corner--p1${!leftLocked ? ' hero-corner--picking' : ''}`}
          data-testid="online-hero-left"
        >
          <span className="hero-player-label hero-player-label--p1">
            {leftPlayerName}
            {leftLocked ? ' ✓' : ''}
          </span>
          <strong className="hero-name hero-name--p1">{leftSkin.name}</strong>
          <div className="hero-avatar-wrap">
            <BoxerAvatarCanvas
              skin={leftSkin}
              facing={1}
              bgMode="hero"
              animate
              className="hero-avatar"
            />
          </div>
        </div>

        <div className="hero-vs hero-vs--online">
          <VsPixelCanvas className="hero-vs-canvas" />
          <div
            className={`select-countdown${secondsRemaining <= 5 ? ' select-countdown--urgent' : ''}`}
            data-testid="select-countdown"
            aria-label={`${secondsRemaining} seconds remaining`}
          >
            {secondsRemaining}
          </div>
        </div>

        <div
          className={`hero-corner hero-corner--cpu${!rightLocked ? ' hero-corner--picking' : ''}`}
          data-testid="online-hero-right"
        >
          <span className="hero-player-label hero-player-label--p2">
            {rightPlayerName}
            {rightLocked ? ' ✓' : ''}
          </span>
          <strong className="hero-name hero-name--cpu">{rightSkin.name}</strong>
          <div className="hero-avatar-wrap">
            <BoxerAvatarCanvas
              skin={rightSkin}
              facing={-1}
              bgMode="hero"
              animate
              className="hero-avatar"
            />
          </div>
        </div>
      </div>

      <div className="section-block">
        <div className="section-header">
          <h2 className={`section-title${mySeat === 'right' ? ' section-title--cpu' : ''}`}>
            {isMyLocked ? 'FIGHTER LOCKED' : 'SELECT YOUR FIGHTER'}
          </h2>
          <button type="button" className="step-back-btn" onClick={onBackToLobby}>
            ← LEAVE
          </button>
        </div>

        <div className="roster-grid" role="listbox" aria-label="Select your fighter">
          {ROSTER.map((fighter) => {
            const isLeftHere =
              (mySeat === 'left' ? activeMySkinId : sessionState.seats.left.cursorSkinId) ===
                fighter.id || sessionState.seats.left.lockedSkinId === fighter.id;
            const isRightHere =
              (mySeat === 'right' ? activeMySkinId : sessionState.seats.right.cursorSkinId) ===
                fighter.id || sessionState.seats.right.lockedSkinId === fighter.id;
            const isMyCursor = fighter.id === activeMySkinId && !isMyLocked;
            const isMyLockedTile = myState.lockedSkinId === fighter.id;
            const isTakenByRival = rivalLockedId === fighter.id;
            const shouldBobInside = isLeftHere || isRightHere;

            return (
              <button
                key={fighter.id}
                type="button"
                role="option"
                data-keyboard-delegated="true"
                aria-selected={fighter.id === activeMySkinId}
                aria-disabled={isTakenByRival || undefined}
                disabled={isTakenByRival || opponentLeft}
                className={[
                  'avatar-tile',
                  sessionState.seats.left.lockedSkinId === fighter.id ? 'avatar-tile--p1' : '',
                  sessionState.seats.right.lockedSkinId === fighter.id ? 'avatar-tile--cpu' : '',
                  isTakenByRival ? 'avatar-tile--taken' : '',
                  isMyCursor && mySeat === 'left' ? 'avatar-tile--cursor-p1' : '',
                  isMyCursor && mySeat === 'right' ? 'avatar-tile--cursor-cpu' : '',
                  isMyLockedTile ? (mySeat === 'left' ? 'avatar-tile--p1' : 'avatar-tile--cpu') : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onMouseEnter={() => {
                  if (touchEnabled || interactionDisabled || isTakenByRival) return;
                  moveCursorTo(fighter.id);
                }}
                onClick={() => handleTileClick(fighter.id)}
              >
                {isLeftHere && (
                  <span className="tile-badge tile-badge--p1">
                    {leftLocked ? 'P1 ✓' : 'P1'}
                  </span>
                )}
                {isRightHere && (
                  <span
                    className={`tile-badge tile-badge--cpu${isLeftHere ? ' tile-badge--right' : ''}`}
                  >
                    {rightLocked ? 'P2 ✓' : 'P2'}
                  </span>
                )}
                {touchEnabled && isMyCursor && !isTakenByRival && (
                  <span
                    className={`tile-select-pill${mySeat === 'right' ? ' tile-select-pill--cpu' : ''}`}
                  >
                    SELECT
                  </span>
                )}
                <BoxerAvatarCanvas
                  skin={fighter}
                  facing={1}
                  bgMode="tile"
                  animate={shouldBobInside}
                  className="tile-canvas"
                />
                <span className="tile-name">{fighter.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        data-keyboard-delegated="true"
        disabled={interactionDisabled}
        className={`fight-btn${!isMyLocked ? ' fight-btn--ready' : ''}`}
        onClick={() => lockSkin(activeMySkinId)}
      >
        {isMyLocked ? 'WAITING FOR RIVAL...' : 'LOCK FIGHTER →'}
      </button>

      {opponentLeft && (
        <div className="ring-overlay online-select-overlay" role="status">
          <strong>OPPONENT LEFT</strong>
          <p className="overlay-score">Your rival disconnected from the lobby.</p>
          <div className="overlay-actions">
            <button
              type="button"
              className="overlay-btn overlay-btn--primary"
              onClick={onBackToLobby}
            >
              ONLINE LOBBY
            </button>
            <button type="button" className="overlay-btn" onClick={onMainScreen}>
              MAIN SCREEN
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
