import type {
  AxisInput,
  FighterSide,
  MatchEvent,
  MatchOutcome,
  MatchState,
  PlayerInput,
} from '../engine/matchEngine';

export const PROTOCOL_VERSION = 1 as const;

/**
 * Unambiguous 32-character uppercase alphabet excluding O, 0, I, and 1.
 */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 4;
export const MAX_NICKNAME_LENGTH = 12;
export const SELECT_COUNTDOWN_SECONDS = 20;
export const RECONNECT_GRACE_SECONDS = 5;
const MAX_SESSION_TOKEN_LENGTH = 64;

export const ROSTER_SKIN_IDS = ['01', '02', '03', '04', '05', '06'] as const;
export type SkinId = (typeof ROSTER_SKIN_IDS)[number];
export const DEFAULT_ONLINE_LEFT_SKIN_ID: SkinId = ROSTER_SKIN_IDS[0];
export const DEFAULT_ONLINE_RIGHT_SKIN_ID: SkinId = ROSTER_SKIN_IDS[4];

const CONTRASTING_SKIN_MAP: Readonly<Record<string, string>> = {
  '01': '05',
  '02': '06',
  '03': '06',
  '04': '01',
  '05': '01',
  '06': '03',
};

export type RoomPhase = 'waiting' | 'selecting' | 'playing' | 'ended';
export type RoomErrorCode = 'ROOM_NOT_FOUND' | 'ROOM_FULL' | 'INVALID_MESSAGE';
export type PostMatchVote = 'rematch' | 'change-fighter';
export type PostMatchAction = PostMatchVote | 'leave';
export type PostMatchVotesSnapshot = Readonly<Record<FighterSide, PostMatchVote | null>>;

export const EMPTY_POST_MATCH_VOTES: PostMatchVotesSnapshot = {
  left: null,
  right: null,
};

export type OnlineMatchOutcome =
  | MatchOutcome
  | { readonly reason: 'forfeit'; readonly winner: FighterSide }
  | { readonly reason: 'disconnect'; readonly winner: FighterSide };

export interface ProcessedInputSeqs {
  readonly left: number;
  readonly right: number;
}

export interface SeatLobbyState {
  readonly connected: boolean;
  readonly nickname: string;
  readonly cursorSkinId: string;
  readonly lockedSkinId: string | null;
}

export type RoomSeatsSnapshot = Readonly<Record<FighterSide, SeatLobbyState>>;

export const EMPTY_ROOM_SEATS: RoomSeatsSnapshot = {
  left: {
    connected: false,
    nickname: '',
    cursorSkinId: DEFAULT_ONLINE_LEFT_SKIN_ID,
    lockedSkinId: null,
  },
  right: {
    connected: false,
    nickname: '',
    cursorSkinId: DEFAULT_ONLINE_RIGHT_SKIN_ID,
    lockedSkinId: null,
  },
};

/**
 * Structured terminal bout record emitted by BoxingRoom when an online match ends.
 * Serves as the clean persistence seam for v3 match history and global scores.
 */
export interface MatchResult {
  readonly roomCode: string;
  readonly leftSkinId: string;
  readonly rightSkinId: string;
  readonly leftNickname: string;
  readonly rightNickname: string;
  readonly leftScore: number;
  readonly rightScore: number;
  readonly outcome: OnlineMatchOutcome;
  readonly durationTicks: number;
}

export type ClientMessage =
  | {
      readonly type: 'input';
      readonly seq: number;
      readonly input: PlayerInput;
    }
  | {
      readonly type: 'set_nickname';
      readonly nickname: string;
    }
  | {
      readonly type: 'select_cursor';
      readonly skinId: string;
    }
  | {
      readonly type: 'select_lock';
      readonly skinId: string;
    }
  | {
      readonly type: 'ping';
      readonly sentAt: number;
    }
  | {
      readonly type: 'forfeit';
    }
  | {
      readonly type: 'post_match_action';
      readonly action: PostMatchAction;
    };

export type QueueClientMessage = {
  readonly type: 'queue_cancel';
};

export type QueueErrorCode = 'MATCHMAKING_FAILED';

export type QueueServerMessage =
  | {
      readonly type: 'queued';
      readonly position: number;
    }
  | {
      readonly type: 'matched';
      readonly roomCode: string;
      readonly seat: FighterSide;
    }
  | {
      readonly type: 'queue_error';
      readonly code: QueueErrorCode;
      readonly message: string;
    };

export type ServerMessage =
  | {
      readonly type: 'welcome';
      readonly roomCode: string;
      readonly seat: FighterSide;
      readonly phase: RoomPhase;
      readonly sessionToken: string;
      readonly leftSkinId: string;
      readonly rightSkinId: string;
    }
  | {
      readonly type: 'room_state';
      readonly roomCode: string;
      readonly phase: RoomPhase;
      readonly connectedSeats: readonly FighterSide[];
      readonly leftSkinId: string;
      readonly rightSkinId: string;
      readonly seats: RoomSeatsSnapshot;
      readonly selectSecondsRemaining: number | null;
      readonly reconnectingSeat: FighterSide | null;
      readonly reconnectSecondsRemaining: number | null;
      readonly postMatchVotes: PostMatchVotesSnapshot;
      readonly opponentLeft: boolean;
    }
  | {
      readonly type: 'snapshot';
      readonly tick: number;
      readonly state: MatchState;
      readonly events: readonly MatchEvent[];
      readonly lastProcessedSeq: ProcessedInputSeqs;
    }
  | {
      readonly type: 'match_end';
      readonly result: MatchResult;
      readonly state: MatchState;
      readonly events: readonly MatchEvent[];
      readonly lastProcessedSeq: ProcessedInputSeqs;
    }
  | {
      readonly type: 'error';
      readonly code: RoomErrorCode;
      readonly message: string;
    }
  | {
      readonly type: 'pong';
      readonly sentAt: number;
    };

export function isValidSkinId(value: unknown): value is SkinId {
  return typeof value === 'string' && (ROSTER_SKIN_IDS as readonly string[]).includes(value);
}

export function pickContrastingSkinId(takenSkinId: string): SkinId {
  const mapped = CONTRASTING_SKIN_MAP[takenSkinId];
  if (mapped && mapped !== takenSkinId && isValidSkinId(mapped)) {
    return mapped;
  }
  return ROSTER_SKIN_IDS.find((id) => id !== takenSkinId) ?? DEFAULT_ONLINE_LEFT_SKIN_ID;
}

export function generateRoomCode(random: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    const raw = random();
    const clamped = Number.isFinite(raw) ? Math.min(0.999999999, Math.max(0, raw)) : 0;
    const index = Math.floor(clamped * ROOM_CODE_ALPHABET.length);
    code += ROOM_CODE_ALPHABET[index];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string | null {
  const trimmed = raw.trim().toUpperCase();
  if (trimmed.length !== ROOM_CODE_LENGTH) {
    return null;
  }
  for (let i = 0; i < trimmed.length; i++) {
    if (!ROOM_CODE_ALPHABET.includes(trimmed[i])) {
      return null;
    }
  }
  return trimmed;
}

export function filterNicknameDraft(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9 _-]/g, '')
    .slice(0, MAX_NICKNAME_LENGTH);
}

export function sanitizeNickname(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9 _-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NICKNAME_LENGTH)
    .trimEnd();
}

export function resolveDisplayNickname(raw: string, seat: FighterSide): string {
  const sanitized = sanitizeNickname(raw);
  if (sanitized.length > 0) {
    return sanitized;
  }
  return seat === 'left' ? 'P1' : 'P2';
}

export function parseInviteRoomCode(search: string): string | null {
  const params = new URLSearchParams(search);
  const raw = params.get('room');
  return raw ? normalizeRoomCode(raw) : null;
}

export function buildInviteUrl(origin: string, pathname: string, roomCode: string): string {
  const url = new URL(pathname || '/', origin);
  url.searchParams.set('room', roomCode);
  return url.toString();
}

export function serializeMessage(
  message: ClientMessage | ServerMessage | QueueClientMessage | QueueServerMessage,
): string {
  return JSON.stringify({ v: PROTOCOL_VERSION, ...message });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidVersion(value: unknown): boolean {
  return value === undefined || value === PROTOCOL_VERSION;
}

function isAxis(value: unknown): value is AxisInput {
  return value === -1 || value === 0 || value === 1;
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isNonNegativeFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isFighterSide(value: unknown): value is FighterSide {
  return value === 'left' || value === 'right';
}

export function parsePreferredSeat(value: string | null): FighterSide | undefined {
  return isFighterSide(value) ? value : undefined;
}

export function parseSessionToken(value: string | null): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_SESSION_TOKEN_LENGTH) {
    return undefined;
  }
  return trimmed;
}

function isRoomPhase(value: unknown): value is RoomPhase {
  return value === 'waiting' || value === 'selecting' || value === 'playing' || value === 'ended';
}

function isRoomErrorCode(value: unknown): value is RoomErrorCode {
  return value === 'ROOM_NOT_FOUND' || value === 'ROOM_FULL' || value === 'INVALID_MESSAGE';
}

function isProcessedSeqs(value: unknown): value is ProcessedInputSeqs {
  return isRecord(value) && isNonNegativeInt(value.left) && isNonNegativeInt(value.right);
}

function isFighterStateLike(value: unknown): boolean {
  return (
    isRecord(value) &&
    isFighterSide(value.side) &&
    typeof value.x === 'number' &&
    typeof value.y === 'number' &&
    typeof value.score === 'number'
  );
}

function isMatchOutcomeLike(value: unknown): value is MatchOutcome {
  if (!isRecord(value)) return false;
  if (value.reason === 'draw') return true;
  return (value.reason === 'ko' || value.reason === 'decision') && isFighterSide(value.winner);
}

function isOnlineMatchOutcomeLike(value: unknown): value is OnlineMatchOutcome {
  if (isMatchOutcomeLike(value)) return true;
  return (
    isRecord(value) &&
    (value.reason === 'forfeit' || value.reason === 'disconnect') &&
    isFighterSide(value.winner)
  );
}

function isPostMatchVote(value: unknown): value is PostMatchVote {
  return value === 'rematch' || value === 'change-fighter';
}

function isPostMatchAction(value: unknown): value is PostMatchAction {
  return isPostMatchVote(value) || value === 'leave';
}

function isPostMatchVotesSnapshotLike(value: unknown): value is PostMatchVotesSnapshot {
  return (
    isRecord(value) &&
    (value.left === null || isPostMatchVote(value.left)) &&
    (value.right === null || isPostMatchVote(value.right))
  );
}

function isMatchStateLike(value: unknown): value is MatchState {
  return (
    isRecord(value) &&
    isNonNegativeInt(value.tick) &&
    isNonNegativeInt(value.ticksRemaining) &&
    isNonNegativeInt(value.readyTicksRemaining) &&
    (value.status === 'playing' || value.status === 'finished') &&
    (value.outcome === null || isMatchOutcomeLike(value.outcome)) &&
    isFighterStateLike(value.left) &&
    isFighterStateLike(value.right)
  );
}

function isSeatLobbyStateLike(value: unknown): value is SeatLobbyState {
  return (
    isRecord(value) &&
    typeof value.connected === 'boolean' &&
    typeof value.nickname === 'string' &&
    isValidSkinId(value.cursorSkinId) &&
    (value.lockedSkinId === null || isValidSkinId(value.lockedSkinId))
  );
}

function isRoomSeatsSnapshotLike(value: unknown): value is RoomSeatsSnapshot {
  return isRecord(value) && isSeatLobbyStateLike(value.left) && isSeatLobbyStateLike(value.right);
}

function isMatchResultLike(value: unknown): value is MatchResult {
  return (
    isRecord(value) &&
    typeof value.roomCode === 'string' &&
    typeof value.leftSkinId === 'string' &&
    typeof value.rightSkinId === 'string' &&
    typeof value.leftNickname === 'string' &&
    typeof value.rightNickname === 'string' &&
    typeof value.leftScore === 'number' &&
    typeof value.rightScore === 'number' &&
    isNonNegativeInt(value.durationTicks) &&
    isOnlineMatchOutcomeLike(value.outcome)
  );
}

function parseVersionedEnvelope(raw: string): Record<string, unknown> | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || !isValidVersion(parsed.v)) {
    return null;
  }
  return parsed;
}

export function parseClientMessage(raw: string): ClientMessage | null {
  const parsed = parseVersionedEnvelope(raw);
  if (!parsed) return null;

  switch (parsed.type) {
    case 'input': {
      if (!isNonNegativeInt(parsed.seq) || !isRecord(parsed.input)) {
        return null;
      }
      const { moveX, moveY, punch } = parsed.input;
      if (!isAxis(moveX) || !isAxis(moveY) || typeof punch !== 'boolean') {
        return null;
      }
      return {
        type: 'input',
        seq: parsed.seq,
        input: { moveX, moveY, punch },
      };
    }

    case 'set_nickname':
      if (typeof parsed.nickname === 'string') {
        return { type: 'set_nickname', nickname: parsed.nickname };
      }
      return null;

    case 'select_cursor':
      if (isValidSkinId(parsed.skinId)) {
        return { type: 'select_cursor', skinId: parsed.skinId };
      }
      return null;

    case 'select_lock':
      if (isValidSkinId(parsed.skinId)) {
        return { type: 'select_lock', skinId: parsed.skinId };
      }
      return null;

    case 'ping':
      if (isNonNegativeFiniteNumber(parsed.sentAt)) {
        return { type: 'ping', sentAt: parsed.sentAt };
      }
      return null;

    case 'forfeit':
      return { type: 'forfeit' };

    case 'post_match_action':
      if (isPostMatchAction(parsed.action)) {
        return { type: 'post_match_action', action: parsed.action };
      }
      return null;

    default:
      return null;
  }
}

export function parseServerMessage(raw: string): ServerMessage | null {
  const parsed = parseVersionedEnvelope(raw);
  if (!parsed || typeof parsed.type !== 'string') {
    return null;
  }

  switch (parsed.type) {
    case 'welcome':
      if (
        typeof parsed.roomCode === 'string' &&
        isFighterSide(parsed.seat) &&
        isRoomPhase(parsed.phase) &&
        typeof parsed.sessionToken === 'string' &&
        parsed.sessionToken.length > 0 &&
        typeof parsed.leftSkinId === 'string' &&
        typeof parsed.rightSkinId === 'string'
      ) {
        return {
          type: 'welcome',
          roomCode: parsed.roomCode,
          seat: parsed.seat,
          phase: parsed.phase,
          sessionToken: parsed.sessionToken,
          leftSkinId: parsed.leftSkinId,
          rightSkinId: parsed.rightSkinId,
        };
      }
      return null;

    case 'room_state':
      if (
        typeof parsed.roomCode === 'string' &&
        isRoomPhase(parsed.phase) &&
        Array.isArray(parsed.connectedSeats) &&
        parsed.connectedSeats.every(isFighterSide) &&
        typeof parsed.leftSkinId === 'string' &&
        typeof parsed.rightSkinId === 'string' &&
        isRoomSeatsSnapshotLike(parsed.seats) &&
        (parsed.selectSecondsRemaining === null || isNonNegativeInt(parsed.selectSecondsRemaining)) &&
        (parsed.reconnectingSeat === null || isFighterSide(parsed.reconnectingSeat)) &&
        (parsed.reconnectSecondsRemaining === null ||
          isNonNegativeInt(parsed.reconnectSecondsRemaining)) &&
        isPostMatchVotesSnapshotLike(parsed.postMatchVotes) &&
        typeof parsed.opponentLeft === 'boolean'
      ) {
        return {
          type: 'room_state',
          roomCode: parsed.roomCode,
          phase: parsed.phase,
          connectedSeats: parsed.connectedSeats,
          leftSkinId: parsed.leftSkinId,
          rightSkinId: parsed.rightSkinId,
          seats: parsed.seats,
          selectSecondsRemaining: parsed.selectSecondsRemaining,
          reconnectingSeat: parsed.reconnectingSeat,
          reconnectSecondsRemaining: parsed.reconnectSecondsRemaining,
          postMatchVotes: parsed.postMatchVotes,
          opponentLeft: parsed.opponentLeft,
        };
      }
      return null;

    case 'snapshot':
      if (
        isNonNegativeInt(parsed.tick) &&
        isMatchStateLike(parsed.state) &&
        Array.isArray(parsed.events) &&
        isProcessedSeqs(parsed.lastProcessedSeq)
      ) {
        return {
          type: 'snapshot',
          tick: parsed.tick,
          state: parsed.state,
          events: parsed.events as readonly MatchEvent[],
          lastProcessedSeq: parsed.lastProcessedSeq,
        };
      }
      return null;

    case 'match_end':
      if (
        isMatchResultLike(parsed.result) &&
        isMatchStateLike(parsed.state) &&
        Array.isArray(parsed.events) &&
        isProcessedSeqs(parsed.lastProcessedSeq)
      ) {
        return {
          type: 'match_end',
          result: parsed.result,
          state: parsed.state,
          events: parsed.events as readonly MatchEvent[],
          lastProcessedSeq: parsed.lastProcessedSeq,
        };
      }
      return null;

    case 'error':
      if (isRoomErrorCode(parsed.code) && typeof parsed.message === 'string') {
        return {
          type: 'error',
          code: parsed.code,
          message: parsed.message,
        };
      }
      return null;

    case 'pong':
      if (isNonNegativeFiniteNumber(parsed.sentAt)) {
        return { type: 'pong', sentAt: parsed.sentAt };
      }
      return null;

    default:
      return null;
  }
}

export function parseQueueClientMessage(raw: string): QueueClientMessage | null {
  const parsed = parseVersionedEnvelope(raw);
  if (!parsed) return null;
  if (parsed.type === 'queue_cancel') {
    return { type: 'queue_cancel' };
  }
  return null;
}

export function parseQueueServerMessage(raw: string): QueueServerMessage | null {
  const parsed = parseVersionedEnvelope(raw);
  if (!parsed || typeof parsed.type !== 'string') {
    return null;
  }

  switch (parsed.type) {
    case 'queued':
      if (isNonNegativeInt(parsed.position) && parsed.position >= 1) {
        return { type: 'queued', position: parsed.position };
      }
      return null;

    case 'matched':
      if (typeof parsed.roomCode === 'string' && isFighterSide(parsed.seat)) {
        const normalized = normalizeRoomCode(parsed.roomCode);
        if (normalized) {
          return { type: 'matched', roomCode: normalized, seat: parsed.seat };
        }
      }
      return null;

    case 'queue_error':
      if (parsed.code === 'MATCHMAKING_FAILED' && typeof parsed.message === 'string') {
        return { type: 'queue_error', code: parsed.code, message: parsed.message };
      }
      return null;

    default:
      return null;
  }
}
