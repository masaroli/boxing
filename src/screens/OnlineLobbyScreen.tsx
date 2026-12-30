import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { SfxId } from '../audio/soundEngine';
import { SoundIconCanvas } from '../components/PixelCanvases';
import { formatClock } from '../matchHud';
import type { OnlineSessionState } from '../online/onlineClient';
import {
  buildInviteUrl,
  filterNicknameDraft,
  MAX_NICKNAME_LENGTH,
  normalizeRoomCode,
  ROOM_CODE_LENGTH,
  sanitizeNickname,
} from '../online/protocol';

export interface OnlineLobbyScreenProps {
  readonly sessionState: OnlineSessionState;
  readonly nickname: string;
  readonly muted: boolean;
  readonly onChangeNickname: (nickname: string) => void;
  readonly onToggleMuted: () => void;
  readonly onPlaySfx?: (id: SfxId) => void;
  readonly onQuickmatch: () => void;
  readonly onCancelQuickmatch: () => void;
  readonly onCreateRoom: () => void;
  readonly onJoinRoom: (code: string) => void;
  readonly onCancelRoom: () => void;
  readonly onBack: () => void;
}

const COPY_FEEDBACK_MS = 2000;

function formatServerError(sessionState: OnlineSessionState): string | null {
  if (!sessionState.errorCode) return null;
  if (sessionState.errorCode === 'ROOM_NOT_FOUND') return 'ROOM NOT FOUND';
  if (sessionState.errorCode === 'ROOM_FULL') return 'ROOM FULL';
  return sessionState.errorMessage ?? 'CONNECTION ERROR';
}

export function OnlineLobbyScreen({
  sessionState,
  nickname,
  muted,
  onChangeNickname,
  onToggleMuted,
  onPlaySfx,
  onQuickmatch,
  onCancelQuickmatch,
  onCreateRoom,
  onJoinRoom,
  onCancelRoom,
  onBack,
}: OnlineLobbyScreenProps) {
  const [nicknameDraft, setNicknameDraft] = useState(nickname);
  const [joinCode, setJoinCode] = useState('');
  const [pendingAction, setPendingAction] = useState<'create' | 'join' | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [serverErrorDismissed, setServerErrorDismissed] = useState(false);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [searchElapsedSec, setSearchElapsedSec] = useState(0);

  const isMountedRef = useRef(true);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearCopyTimer = () => {
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
  };

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearCopyTimer();
    };
  }, []);

  // Only resync draft from persisted nickname when they diverge semantically (preserves trailing spaces while editing)
  useEffect(() => {
    setNicknameDraft((prev) => (sanitizeNickname(prev) === nickname ? prev : nickname));
  }, [nickname]);

  const isSearching = sessionState.quickmatchStatus === 'searching';
  const isQuickmatchMatched = sessionState.quickmatchStatus === 'matched';
  const isQuickmatchActive = isSearching || isQuickmatchMatched;
  const isConnecting = sessionState.connectionStatus === 'connecting';

  useEffect(() => {
    if (!isConnecting) {
      setPendingAction(null);
    }
  }, [isConnecting]);

  // Live 1-second elapsed timer while searching in the Quickmatch queue
  useEffect(() => {
    if (!isSearching) {
      setSearchElapsedSec(0);
      return;
    }
    setSearchElapsedSec(0);
    const id = setInterval(() => {
      setSearchElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [isSearching]);

  // Surface fresh server errors whenever errorCode/errorMessage changes
  useEffect(() => {
    if (sessionState.errorCode) {
      setServerErrorDismissed(false);
    }
  }, [sessionState.errorCode, sessionState.errorMessage]);

  const isWaitingInRoom =
    sessionState.phase === 'waiting' &&
    sessionState.roomCode !== null &&
    sessionState.connectionStatus === 'connected';

  const commitNickname = (raw: string) => {
    const cleaned = sanitizeNickname(raw);
    setNicknameDraft(cleaned);
    onChangeNickname(cleaned);
  };

  const handleNicknameChange = (raw: string) => {
    const filtered = filterNicknameDraft(raw);
    setNicknameDraft(filtered);
    onChangeNickname(sanitizeNickname(filtered));
  };

  const handleCreateRoom = () => {
    clearCopyTimer();
    setLocalError(null);
    setServerErrorDismissed(false);
    setCopyStatus('idle');
    setPendingAction('create');
    onPlaySfx?.('menu-confirm');
    onCreateRoom();
  };

  const handleQuickmatch = () => {
    clearCopyTimer();
    setLocalError(null);
    setServerErrorDismissed(false);
    setPendingAction(null);
    onPlaySfx?.('menu-confirm');
    onQuickmatch();
  };

  const handleJoinSubmit = (event: FormEvent) => {
    event.preventDefault();
    const normalized = normalizeRoomCode(joinCode);
    if (!normalized) {
      onPlaySfx?.('menu-back');
      setServerErrorDismissed(true);
      setLocalError('ROOM NOT FOUND');
      return;
    }
    setLocalError(null);
    setServerErrorDismissed(false);
    setPendingAction('join');
    onPlaySfx?.('menu-confirm');
    onJoinRoom(normalized);
  };

  const handleCopyInviteLink = async () => {
    if (!sessionState.roomCode) return;
    const inviteUrl = buildInviteUrl(
      window.location.origin,
      window.location.pathname,
      sessionState.roomCode,
    );
    onPlaySfx?.('menu-confirm');
    clearCopyTimer();
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable');
      }
      await navigator.clipboard.writeText(inviteUrl);
      if (!isMountedRef.current) return;
      setCopyStatus('copied');
    } catch {
      if (!isMountedRef.current) return;
      setCopyStatus('failed');
    }
    copyTimerRef.current = setTimeout(() => {
      if (!isMountedRef.current) return;
      setCopyStatus('idle');
      copyTimerRef.current = null;
    }, COPY_FEEDBACK_MS);
  };

  const errorText = localError ?? (serverErrorDismissed ? null : formatServerError(sessionState));

  return (
    <section className="online-lobby" aria-label="Online Lobby">
      <header className="online-lobby-header">
        <h2 className="online-lobby-title">ONLINE FIGHT</h2>
        <button
          type="button"
          className="hud-icon-btn hud-icon-btn--sound"
          aria-label={muted ? 'Unmute sound' : 'Mute sound'}
          aria-pressed={muted}
          title={muted ? 'Unmute sound' : 'Mute sound'}
          onClick={onToggleMuted}
        >
          <SoundIconCanvas muted={muted} scale={1.5} />
        </button>
      </header>

      <div className="online-card">
        <label className="online-field-label" htmlFor="online-nickname-input">
          NICKNAME (OPTIONAL)
        </label>
        <input
          id="online-nickname-input"
          type="text"
          maxLength={MAX_NICKNAME_LENGTH}
          value={nicknameDraft}
          placeholder="P1 / P2"
          autoComplete="off"
          spellCheck={false}
          disabled={isWaitingInRoom || isConnecting || isQuickmatchActive}
          className="online-text-input"
          onChange={(event) => handleNicknameChange(event.target.value)}
          onBlur={() => commitNickname(nicknameDraft)}
        />
        <p className="online-field-hint">
          {nickname ? `FIGHTING AS ${nickname}` : 'BLANK DEFAULTS TO P1 / P2'}
        </p>
      </div>

      {isQuickmatchActive ? (
        <div className="online-card online-card--waiting" role="status">
          <p className="online-room-label">QUICKMATCH</p>
          <p className="online-room-status">
            {isQuickmatchMatched ? 'RIVAL FOUND — JOINING...' : 'SEARCHING FOR RIVAL...'}
          </p>
          {isSearching && (
            <strong className="online-search-timer" data-testid="quickmatch-timer">
              {formatClock(searchElapsedSec)}
            </strong>
          )}
          <button
            type="button"
            className="overlay-btn online-full-btn"
            onClick={() => {
              onPlaySfx?.('menu-back');
              onCancelQuickmatch();
            }}
          >
            CANCEL
          </button>
        </div>
      ) : isWaitingInRoom && sessionState.roomCode ? (
        <div className="online-card online-card--waiting" role="status">
          <p className="online-room-label">ROOM CODE</p>
          <strong className="online-room-code" data-testid="online-room-code">
            {sessionState.roomCode}
          </strong>
          <p className="online-room-status">WAITING FOR RIVAL...</p>

          <button
            type="button"
            className="overlay-btn overlay-btn--primary online-full-btn"
            onClick={() => void handleCopyInviteLink()}
          >
            {copyStatus === 'copied'
              ? 'LINK COPIED!'
              : copyStatus === 'failed'
                ? 'COPY FAILED — SHARE CODE'
                : 'COPY INVITE LINK'}
          </button>

          <button
            type="button"
            className="overlay-btn online-full-btn"
            onClick={() => {
              clearCopyTimer();
              onPlaySfx?.('menu-back');
              setCopyStatus('idle');
              onCancelRoom();
            }}
          >
            CANCEL ROOM
          </button>
        </div>
      ) : (
        <div className="online-lobby-actions">
          <button
            type="button"
            className="overlay-btn overlay-btn--accent online-full-btn"
            disabled={isConnecting}
            onClick={handleQuickmatch}
          >
            QUICKMATCH
          </button>

          <button
            type="button"
            className="overlay-btn overlay-btn--primary online-full-btn"
            disabled={isConnecting}
            onClick={handleCreateRoom}
          >
            {isConnecting && pendingAction === 'create' ? 'CREATING...' : 'CREATE ROOM'}
          </button>

          <form className="online-card online-join-card" onSubmit={handleJoinSubmit}>
            <label className="online-field-label" htmlFor="online-room-code-input">
              JOIN CODE
            </label>
            <div className="online-join-row">
              <input
                id="online-room-code-input"
                type="text"
                maxLength={ROOM_CODE_LENGTH}
                value={joinCode}
                placeholder="ABCD"
                autoComplete="off"
                spellCheck={false}
                className="online-code-input"
                onChange={(event) => {
                  setLocalError(null);
                  setServerErrorDismissed(true);
                  setJoinCode(event.target.value.toUpperCase());
                }}
              />
              <button type="submit" className="overlay-btn" disabled={isConnecting}>
                {isConnecting && pendingAction === 'join' ? 'JOINING...' : 'JOIN'}
              </button>
            </div>
          </form>
        </div>
      )}

      {errorText && (
        <p className="online-room-error" role="alert" data-testid="online-room-error">
          {errorText}
        </p>
      )}

      <button type="button" className="overlay-btn online-back-btn" onClick={onBack}>
        BACK
      </button>
    </section>
  );
}
