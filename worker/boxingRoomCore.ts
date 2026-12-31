import {
  createMatch,
  IDLE_INPUT,
  READY_LOCK_TICKS,
  stepMatch,
  type FighterSide,
  type MatchEvent,
  type MatchState,
  type PlayerInput,
} from '../src/engine/matchEngine';
import {
  DEFAULT_ONLINE_LEFT_SKIN_ID,
  DEFAULT_ONLINE_RIGHT_SKIN_ID,
  parseClientMessage,
  pickContrastingSkinId,
  RECONNECT_GRACE_SECONDS,
  resolveDisplayNickname,
  sanitizeNickname,
  SELECT_COUNTDOWN_SECONDS,
  serializeMessage,
  type MatchResult,
  type OnlineMatchOutcome,
  type PostMatchVote,
  type PostMatchVotesSnapshot,
  type ProcessedInputSeqs,
  type RoomErrorCode,
  type RoomPhase,
  type RoomSeatsSnapshot,
  type SeatLobbyState,
  type ServerMessage,
} from '../src/online/protocol';
import type { RoomSocket } from './roomSocket';

export type { RoomSocket } from './roomSocket';

export const SNAPSHOT_INTERVAL_TICKS = 2; // 60 Hz sim -> 30 Hz snapshot broadcast
export const ROOM_NOT_FOUND_CLOSE_CODE = 4004;
export const ROOM_FULL_CLOSE_CODE = 4009;
const NORMAL_CLOSE_CODE = 1000;

export interface BoxingRoomCoreOptions {
  readonly startLoop: (onTick: () => void) => void;
  readonly stopLoop: () => void;
  readonly startSelectTimer: (onSecond: () => void) => void;
  readonly stopSelectTimer: () => void;
  readonly startReconnectTimer: (onSecond: () => void) => void;
  readonly stopReconnectTimer: () => void;
  readonly generateToken?: () => string;
  readonly onMatchResult?: (result: MatchResult) => void;
  readonly seed?: number;
}

export interface ConnectOptions {
  readonly preferredSeat?: FighterSide;
  readonly sessionToken?: string;
}

interface SeatSlot {
  socket: RoomSocket;
  nickname: string;
  cursorSkinId: string;
  lockedSkinId: string | null;
  input: PlayerInput;
  pendingPunch: boolean;
  pendingPunchRelease: boolean;
  lastReceivedSeq: number;
  lastProcessedSeq: number;
}

function defaultGenerateToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export class BoxingRoomCore {
  private readonly options: BoxingRoomCoreOptions;
  private created = false;
  private roomCode = '';
  private phase: RoomPhase = 'waiting';
  private leftSkinId: string = DEFAULT_ONLINE_LEFT_SKIN_ID;
  private rightSkinId: string = DEFAULT_ONLINE_RIGHT_SKIN_ID;
  private seatNicknames: Record<FighterSide, string> = { left: '', right: '' };
  private seatTokens: Record<FighterSide, string | null> = { left: null, right: null };
  private seatLastProcessedSeq: Record<FighterSide, number> = { left: 0, right: 0 };
  private seats: Record<FighterSide, SeatSlot | null> = { left: null, right: null };
  private selectSecondsRemaining: number | null = null;
  private selectTimerActive = false;
  private reconnectingSeat: FighterSide | null = null;
  private reconnectSecondsRemaining: number | null = null;
  private reconnectTimerActive = false;
  private postMatchVotes: Record<FighterSide, PostMatchVote | null> = { left: null, right: null };
  private opponentLeft = false;
  private matchState: MatchState | null = null;
  private matchRoundCount = 0;
  private tickCount = 0;
  private pendingEvents: MatchEvent[] = [];
  private loopActive = false;

  constructor(options: BoxingRoomCoreOptions) {
    this.options = options;
  }

  init(roomCode: string): boolean {
    if (this.created) {
      return false;
    }
    this.created = true;
    this.roomCode = roomCode;
    this.phase = 'waiting';
    this.leftSkinId = DEFAULT_ONLINE_LEFT_SKIN_ID;
    this.rightSkinId = DEFAULT_ONLINE_RIGHT_SKIN_ID;
    this.seatNicknames = { left: '', right: '' };
    this.seatTokens = { left: null, right: null };
    this.seatLastProcessedSeq = { left: 0, right: 0 };
    this.seats = { left: null, right: null };
    this.selectSecondsRemaining = null;
    this.reconnectingSeat = null;
    this.reconnectSecondsRemaining = null;
    this.postMatchVotes = { left: null, right: null };
    this.opponentLeft = false;
    this.matchState = null;
    this.matchRoundCount = 0;
    this.tickCount = 0;
    this.pendingEvents = [];
    return true;
  }

  connect(socket: RoomSocket, options?: ConnectOptions): FighterSide | null {
    if (!this.created) {
      this.sendErrorAndClose(
        socket,
        'ROOM_NOT_FOUND',
        'Room not found.',
        ROOM_NOT_FOUND_CLOSE_CODE,
      );
      return null;
    }

    // Attempt mid-bout session-token reconnect first
    if (options?.sessionToken) {
      const reattachedSeat = this.tryReattachSeat(socket, options.sessionToken);
      if (reattachedSeat) {
        return reattachedSeat;
      }
    }

    const seat = this.claimAvailableSeat(socket, options?.preferredSeat);
    if (!seat) {
      this.sendErrorAndClose(
        socket,
        'ROOM_FULL',
        'Room is already full.',
        ROOM_FULL_CLOSE_CODE,
      );
      return null;
    }

    const token = (this.options.generateToken ?? defaultGenerateToken)();
    this.seatTokens[seat] = token;

    this.safeSend(socket, {
      type: 'welcome',
      roomCode: this.roomCode,
      seat,
      phase: this.phase,
      sessionToken: token,
      leftSkinId: this.leftSkinId,
      rightSkinId: this.rightSkinId,
    });

    if (this.seats.left !== null && this.seats.right !== null && this.phase === 'waiting') {
      this.startCharacterSelect();
    } else {
      this.broadcastRoomState();
    }

    return seat;
  }

  handleMessage(socket: RoomSocket, raw: string): void {
    const seat = this.findSeatBySocket(socket);
    if (!seat) return;

    const parsed = parseClientMessage(raw);
    if (!parsed) {
      this.safeSend(socket, {
        type: 'error',
        code: 'INVALID_MESSAGE',
        message: 'Invalid client message.',
      });
      return;
    }

    const slot = this.seats[seat];
    if (!slot) return;

    switch (parsed.type) {
      case 'set_nickname': {
        if (this.phase !== 'waiting' && this.phase !== 'selecting') return;
        const cleaned = sanitizeNickname(parsed.nickname);
        if (slot.nickname !== cleaned) {
          slot.nickname = cleaned;
          this.seatNicknames[seat] = cleaned;
          this.broadcastRoomState();
        }
        break;
      }

      case 'select_cursor': {
        if (this.phase !== 'selecting' || slot.lockedSkinId !== null || this.opponentLeft) return;
        const rival = this.seats[otherSide(seat)];
        if (rival?.lockedSkinId === parsed.skinId) return;
        if (slot.cursorSkinId !== parsed.skinId) {
          slot.cursorSkinId = parsed.skinId;
          this.broadcastRoomState();
        }
        break;
      }

      case 'select_lock': {
        if (this.phase !== 'selecting' || slot.lockedSkinId !== null || this.opponentLeft) return;
        const rival = this.seats[otherSide(seat)];
        if (rival?.lockedSkinId === parsed.skinId) return;

        slot.cursorSkinId = parsed.skinId;
        slot.lockedSkinId = parsed.skinId;

        // Nudge rival's cursor to a contrasting fighter if they were hovering the newly claimed skin
        if (rival && rival.lockedSkinId === null && rival.cursorSkinId === parsed.skinId) {
          rival.cursorSkinId = pickContrastingSkinId(parsed.skinId);
        }

        if (this.seats.left?.lockedSkinId && this.seats.right?.lockedSkinId) {
          this.finalizeSelectionAndStartMatch();
        } else {
          this.broadcastRoomState();
        }
        break;
      }

      case 'ping': {
        this.safeSend(socket, { type: 'pong', sentAt: parsed.sentAt });
        break;
      }

      case 'forfeit': {
        if (this.phase !== 'playing' || !this.matchState) return;
        const winner = otherSide(seat);
        this.finishMatch({ reason: 'forfeit', winner }, false);
        break;
      }

      case 'post_match_action': {
        if (this.phase !== 'ended' || this.opponentLeft) return;
        if (parsed.action === 'leave') {
          this.opponentLeft = true;
          this.postMatchVotes = { left: null, right: null };
          this.seats[seat] = null;
          if (this.seats.left === null && this.seats.right === null) {
            this.resetEmptyRoom();
          } else {
            this.broadcastRoomState();
          }
          this.safeClose(socket, NORMAL_CLOSE_CODE, 'player_left');
          return;
        }

        this.postMatchVotes[seat] = parsed.action;
        const leftVote = this.postMatchVotes.left;
        const rightVote = this.postMatchVotes.right;

        if (leftVote !== null && rightVote !== null) {
          this.postMatchVotes = { left: null, right: null };
          if (leftVote === 'rematch' && rightVote === 'rematch') {
            this.startMatch();
          } else {
            this.matchState = null;
            this.startCharacterSelect();
          }
        } else {
          this.broadcastRoomState();
        }
        break;
      }

      case 'input': {
        if (parsed.seq <= slot.lastReceivedSeq) {
          return;
        }
        const prevPunch = slot.input.punch;
        slot.lastReceivedSeq = parsed.seq;
        slot.input = parsed.input;
        if (prevPunch && !parsed.input.punch) {
          slot.pendingPunchRelease = true;
        }
        if (parsed.input.punch) {
          slot.pendingPunch = true;
        }
        break;
      }
    }
  }

  disconnect(socket: RoomSocket): void {
    const seat = this.findSeatBySocket(socket);
    if (!seat) return;

    this.seats[seat] = null;

    if (this.seats.left === null && this.seats.right === null) {
      this.resetEmptyRoom();
      return;
    }

    if (this.phase === 'selecting') {
      this.stopSelectCountdown();
      this.selectSecondsRemaining = null;
      this.opponentLeft = true;
      this.broadcastRoomState();
      return;
    }

    if (this.phase === 'playing' && this.matchState) {
      this.stopSimulation();
      const staying = this.seats[otherSide(seat)];
      if (staying) {
        staying.input = IDLE_INPUT;
        staying.pendingPunch = false;
        staying.pendingPunchRelease = false;
      }
      this.reconnectingSeat = seat;
      this.reconnectSecondsRemaining = RECONNECT_GRACE_SECONDS;
      this.broadcastRoomState();
      this.startReconnectGrace();
      return;
    }

    if (this.phase === 'ended') {
      this.opponentLeft = true;
      this.postMatchVotes = { left: null, right: null };
      this.broadcastRoomState();
      return;
    }

    this.broadcastRoomState();
  }

  private tryReattachSeat(socket: RoomSocket, sessionToken: string): FighterSide | null {
    if (this.phase !== 'playing' || !this.matchState) {
      return null;
    }

    let targetSeat: FighterSide | null = null;
    if (this.seatTokens.left === sessionToken) {
      targetSeat = 'left';
    } else if (this.seatTokens.right === sessionToken) {
      targetSeat = 'right';
    }
    if (!targetSeat) {
      return null;
    }

    // Handle half-open mobile sockets: replace stale socket before closing it so its close event no-ops
    const staleSocket = this.seats[targetSeat]?.socket ?? null;
    const restoredSlot = createSeatSlot(socket, targetSeat);
    restoredSlot.nickname = this.seatNicknames[targetSeat];
    restoredSlot.cursorSkinId = targetSeat === 'left' ? this.leftSkinId : this.rightSkinId;
    restoredSlot.lockedSkinId = restoredSlot.cursorSkinId;
    restoredSlot.lastReceivedSeq = 0;
    restoredSlot.lastProcessedSeq = 0;
    this.seatLastProcessedSeq[targetSeat] = 0;
    this.seats[targetSeat] = restoredSlot;

    if (staleSocket && staleSocket !== socket) {
      this.safeClose(staleSocket, NORMAL_CLOSE_CODE, 'session_replaced');
    }

    const staying = this.seats[otherSide(targetSeat)];
    if (staying) {
      staying.input = IDLE_INPUT;
      staying.pendingPunch = false;
      staying.pendingPunchRelease = false;
    }

    if (this.reconnectingSeat === targetSeat) {
      this.stopReconnectGrace();
      this.reconnectingSeat = null;
      this.reconnectSecondsRemaining = null;
    }

    this.safeSend(socket, {
      type: 'welcome',
      roomCode: this.roomCode,
      seat: targetSeat,
      phase: this.phase,
      sessionToken,
      leftSkinId: this.leftSkinId,
      rightSkinId: this.rightSkinId,
    });

    this.broadcastRoomState();

    // Immediately sync authoritative match state to the reattached client
    this.safeSend(socket, {
      type: 'snapshot',
      tick: this.tickCount,
      state: this.matchState,
      events: [],
      lastProcessedSeq: this.getLastProcessedSeqs(),
    });

    if (this.seats.left !== null && this.seats.right !== null) {
      this.startSimulation();
    }

    return targetSeat;
  }

  private resetEmptyRoom(): void {
    this.stopSimulation();
    this.stopSelectCountdown();
    this.stopReconnectGrace();
    this.created = false;
    this.roomCode = '';
    this.phase = 'waiting';
    this.seatNicknames = { left: '', right: '' };
    this.seatTokens = { left: null, right: null };
    this.seatLastProcessedSeq = { left: 0, right: 0 };
    this.selectSecondsRemaining = null;
    this.reconnectingSeat = null;
    this.reconnectSecondsRemaining = null;
    this.postMatchVotes = { left: null, right: null };
    this.opponentLeft = false;
    this.matchState = null;
    this.matchRoundCount = 0;
    this.tickCount = 0;
    this.pendingEvents = [];
  }

  private claimAvailableSeat(
    socket: RoomSocket,
    preferredSeat?: FighterSide,
  ): FighterSide | null {
    if (this.phase !== 'waiting') return null;

    if (preferredSeat && this.seats[preferredSeat] === null) {
      this.seats[preferredSeat] = createSeatSlot(socket, preferredSeat);
      return preferredSeat;
    }
    if (this.seats.left === null) {
      this.seats.left = createSeatSlot(socket, 'left');
      return 'left';
    }
    if (this.seats.right === null) {
      this.seats.right = createSeatSlot(socket, 'right');
      return 'right';
    }
    return null;
  }

  private findSeatBySocket(socket: RoomSocket): FighterSide | null {
    if (this.seats.left?.socket === socket) return 'left';
    if (this.seats.right?.socket === socket) return 'right';
    return null;
  }

  private startCharacterSelect(): void {
    this.phase = 'selecting';
    this.opponentLeft = false;
    this.postMatchVotes = { left: null, right: null };
    this.selectSecondsRemaining = SELECT_COUNTDOWN_SECONDS;

    if (this.seats.left) {
      this.seats.left.cursorSkinId = DEFAULT_ONLINE_LEFT_SKIN_ID;
      this.seats.left.lockedSkinId = null;
    }
    if (this.seats.right) {
      this.seats.right.cursorSkinId = pickContrastingSkinId(DEFAULT_ONLINE_LEFT_SKIN_ID);
      this.seats.right.lockedSkinId = null;
    }

    this.broadcastRoomState();
    this.startSelectCountdown();
  }

  private startSelectCountdown(): void {
    if (this.selectTimerActive) return;
    this.selectTimerActive = true;
    this.options.startSelectTimer(() => this.tickSelectCountdown());
  }

  private stopSelectCountdown(): void {
    if (!this.selectTimerActive) return;
    this.selectTimerActive = false;
    this.options.stopSelectTimer();
  }

  private startReconnectGrace(): void {
    if (this.reconnectTimerActive) return;
    this.reconnectTimerActive = true;
    this.options.startReconnectTimer(() => this.tickReconnectGrace());
  }

  private stopReconnectGrace(): void {
    if (!this.reconnectTimerActive) return;
    this.reconnectTimerActive = false;
    this.options.stopReconnectTimer();
  }

  private tickReconnectGrace(): void {
    if (this.phase !== 'playing' || this.reconnectingSeat === null || !this.matchState) {
      this.stopReconnectGrace();
      return;
    }

    const next = Math.max(0, (this.reconnectSecondsRemaining ?? 1) - 1);
    this.reconnectSecondsRemaining = next;

    if (next > 0) {
      this.broadcastRoomState();
      return;
    }

    const droppedSeat = this.reconnectingSeat;
    const winner = otherSide(droppedSeat);
    this.stopReconnectGrace();
    this.reconnectingSeat = null;
    this.reconnectSecondsRemaining = null;
    this.finishMatch({ reason: 'disconnect', winner }, true);
  }

  private tickSelectCountdown(): void {
    if (this.phase !== 'selecting' || this.opponentLeft) {
      this.stopSelectCountdown();
      return;
    }

    const next = Math.max(0, (this.selectSecondsRemaining ?? 1) - 1);
    this.selectSecondsRemaining = next;

    if (next > 0) {
      this.broadcastRoomState();
      return;
    }

    // Countdown hit 0: auto-lock any unlocked players onto their highlighted fighters (guaranteeing distinct skins)
    const left = this.seats.left;
    const right = this.seats.right;
    if (!left || !right) {
      this.stopSelectCountdown();
      return;
    }

    if (left.lockedSkinId === null) {
      left.lockedSkinId =
        right.lockedSkinId !== null && left.cursorSkinId === right.lockedSkinId
          ? pickContrastingSkinId(right.lockedSkinId)
          : left.cursorSkinId;
      left.cursorSkinId = left.lockedSkinId;
    }

    if (right.lockedSkinId === null) {
      right.lockedSkinId =
        right.cursorSkinId === left.lockedSkinId
          ? pickContrastingSkinId(left.lockedSkinId)
          : right.cursorSkinId;
      right.cursorSkinId = right.lockedSkinId;
    }

    this.finalizeSelectionAndStartMatch();
  }

  private finalizeSelectionAndStartMatch(): void {
    this.stopSelectCountdown();
    this.selectSecondsRemaining = null;
    this.leftSkinId = this.seats.left?.lockedSkinId ?? DEFAULT_ONLINE_LEFT_SKIN_ID;
    const rawRight = this.seats.right?.lockedSkinId ?? DEFAULT_ONLINE_RIGHT_SKIN_ID;
    this.rightSkinId =
      rawRight === this.leftSkinId ? pickContrastingSkinId(this.leftSkinId) : rawRight;
    this.startMatch();
  }

  private startMatch(): void {
    const baseSeed = this.options.seed ?? deriveSeedFromRoomCode(this.roomCode);
    const seed = (baseSeed + this.matchRoundCount) >>> 0 || 1;
    this.matchRoundCount += 1;
    this.phase = 'playing';
    this.reconnectingSeat = null;
    this.reconnectSecondsRemaining = null;
    this.postMatchVotes = { left: null, right: null };
    this.opponentLeft = false;
    this.matchState = createMatch({ seed, readyLockTicks: READY_LOCK_TICKS });
    this.tickCount = 0;
    this.pendingEvents = [];

    for (const side of ['left', 'right'] as const) {
      const slot = this.seats[side];
      if (slot) {
        slot.input = IDLE_INPUT;
        slot.pendingPunch = false;
        slot.pendingPunchRelease = false;
      }
    }

    this.broadcastRoomState();
    this.broadcast({
      type: 'snapshot',
      tick: 0,
      state: this.matchState,
      events: [],
      lastProcessedSeq: this.getLastProcessedSeqs(),
    });

    this.startSimulation();
  }

  private finishMatch(outcome: OnlineMatchOutcome, markOpponentLeft: boolean): void {
    if (!this.matchState) return;
    this.stopSimulation();
    this.stopReconnectGrace();
    this.reconnectingSeat = null;
    this.reconnectSecondsRemaining = null;
    this.phase = 'ended';
    this.postMatchVotes = { left: null, right: null };
    this.opponentLeft =
      markOpponentLeft || this.seats.left === null || this.seats.right === null;

    const terminalState: MatchState =
      this.matchState.status === 'finished'
        ? this.matchState
        : {
            ...this.matchState,
            status: 'finished',
            outcome:
              outcome.reason === 'ko' || outcome.reason === 'decision' || outcome.reason === 'draw'
                ? outcome
                : null,
          };
    this.matchState = terminalState;

    const result: MatchResult = {
      roomCode: this.roomCode,
      leftSkinId: this.leftSkinId,
      rightSkinId: this.rightSkinId,
      leftNickname: resolveDisplayNickname(this.seatNicknames.left, 'left'),
      rightNickname: resolveDisplayNickname(this.seatNicknames.right, 'right'),
      leftScore: terminalState.left.score,
      rightScore: terminalState.right.score,
      outcome,
      durationTicks: this.tickCount,
    };

    const flushedEvents = this.pendingEvents;
    this.pendingEvents = [];
    this.options.onMatchResult?.(result);

    this.broadcastRoomState();
    this.broadcast({
      type: 'match_end',
      result,
      state: terminalState,
      events: flushedEvents,
      lastProcessedSeq: this.getLastProcessedSeqs(),
    });
  }

  private startSimulation(): void {
    if (this.loopActive) return;
    this.loopActive = true;
    this.options.startLoop(() => this.stepTick());
  }

  private stopSimulation(): void {
    if (!this.loopActive) return;
    this.loopActive = false;
    this.options.stopLoop();
  }

  private stepTick(): void {
    if (this.phase !== 'playing' || !this.matchState || this.reconnectingSeat !== null) {
      this.stopSimulation();
      return;
    }

    const leftInput = this.consumeSeatInput(
      'left',
      this.seats.left,
      this.matchState.readyTicksRemaining > 0,
    );
    const rightInput = this.consumeSeatInput(
      'right',
      this.seats.right,
      this.matchState.readyTicksRemaining > 0,
    );

    const stepResult = stepMatch(this.matchState, leftInput, rightInput);
    this.matchState = stepResult.state;
    this.tickCount += 1;

    if (stepResult.events.length > 0) {
      this.pendingEvents.push(...stepResult.events);
    }

    if (this.matchState.status === 'finished' && this.matchState.outcome !== null) {
      this.finishMatch(this.matchState.outcome, false);
      return;
    }

    if (this.tickCount % SNAPSHOT_INTERVAL_TICKS === 0) {
      const flushedEvents = this.pendingEvents;
      this.pendingEvents = [];
      this.broadcast({
        type: 'snapshot',
        tick: this.tickCount,
        state: this.matchState,
        events: flushedEvents,
        lastProcessedSeq: this.getLastProcessedSeqs(),
      });
    }
  }

  private consumeSeatInput(
    side: FighterSide,
    slot: SeatSlot | null,
    inReadyLock: boolean,
  ): PlayerInput {
    if (!slot) {
      return IDLE_INPUT;
    }
    slot.lastProcessedSeq = slot.lastReceivedSeq;
    this.seatLastProcessedSeq[side] = slot.lastProcessedSeq;
    if (inReadyLock) {
      slot.pendingPunch = false;
      slot.pendingPunchRelease = false;
      return IDLE_INPUT;
    }
    // Preserve rapid release->press rising edges arriving within one server tick
    if (slot.pendingPunchRelease) {
      slot.pendingPunchRelease = false;
      return {
        moveX: slot.input.moveX,
        moveY: slot.input.moveY,
        punch: false,
      };
    }
    const punch = slot.input.punch || slot.pendingPunch;
    slot.pendingPunch = false;
    return {
      moveX: slot.input.moveX,
      moveY: slot.input.moveY,
      punch,
    };
  }

  private getLastProcessedSeqs(): ProcessedInputSeqs {
    return {
      left: this.seats.left?.lastProcessedSeq ?? this.seatLastProcessedSeq.left,
      right: this.seats.right?.lastProcessedSeq ?? this.seatLastProcessedSeq.right,
    };
  }

  private buildSeatsSnapshot(): RoomSeatsSnapshot {
    const toSeatState = (side: FighterSide): SeatLobbyState => {
      const slot = this.seats[side];
      if (!slot) {
        return {
          connected: false,
          nickname: this.seatNicknames[side],
          cursorSkinId: side === 'left' ? this.leftSkinId : this.rightSkinId,
          lockedSkinId: null,
        };
      }
      return {
        connected: true,
        nickname: slot.nickname,
        cursorSkinId: slot.cursorSkinId,
        lockedSkinId: slot.lockedSkinId,
      };
    };

    return {
      left: toSeatState('left'),
      right: toSeatState('right'),
    };
  }

  private getPostMatchVotesSnapshot(): PostMatchVotesSnapshot {
    return {
      left: this.postMatchVotes.left,
      right: this.postMatchVotes.right,
    };
  }

  private broadcastRoomState(): void {
    const connectedSeats: FighterSide[] = [];
    if (this.seats.left) connectedSeats.push('left');
    if (this.seats.right) connectedSeats.push('right');
    this.broadcast({
      type: 'room_state',
      roomCode: this.roomCode,
      phase: this.phase,
      connectedSeats,
      leftSkinId: this.leftSkinId,
      rightSkinId: this.rightSkinId,
      seats: this.buildSeatsSnapshot(),
      selectSecondsRemaining: this.selectSecondsRemaining,
      reconnectingSeat: this.reconnectingSeat,
      reconnectSecondsRemaining: this.reconnectSecondsRemaining,
      postMatchVotes: this.getPostMatchVotesSnapshot(),
      opponentLeft: this.opponentLeft,
    });
  }

  private broadcast(message: ServerMessage): void {
    const payload = serializeMessage(message);
    if (this.seats.left) {
      this.safeSendRaw(this.seats.left.socket, payload);
    }
    if (this.seats.right) {
      this.safeSendRaw(this.seats.right.socket, payload);
    }
  }

  private sendErrorAndClose(
    socket: RoomSocket,
    code: RoomErrorCode,
    message: string,
    closeCode: number,
  ): void {
    this.safeSend(socket, { type: 'error', code, message });
    this.safeClose(socket, closeCode, code);
  }

  private safeSend(socket: RoomSocket, message: ServerMessage): void {
    this.safeSendRaw(socket, serializeMessage(message));
  }

  private safeSendRaw(socket: RoomSocket, payload: string): void {
    try {
      socket.send(payload);
    } catch {
      // Socket close cleanup runs through disconnect()
    }
  }

  private safeClose(socket: RoomSocket, code: number, reason: string): void {
    try {
      socket.close(code, reason);
    } catch {
      // Ignore already-closed sockets
    }
  }
}

function otherSide(side: FighterSide): FighterSide {
  return side === 'left' ? 'right' : 'left';
}

function createSeatSlot(socket: RoomSocket, side: FighterSide): SeatSlot {
  return {
    socket,
    nickname: '',
    cursorSkinId: side === 'left' ? DEFAULT_ONLINE_LEFT_SKIN_ID : DEFAULT_ONLINE_RIGHT_SKIN_ID,
    lockedSkinId: null,
    input: IDLE_INPUT,
    pendingPunch: false,
    pendingPunchRelease: false,
    lastReceivedSeq: 0,
    lastProcessedSeq: 0,
  };
}

function deriveSeedFromRoomCode(roomCode: string): number {
  let hash = 2166136261;
  for (let i = 0; i < roomCode.length; i++) {
    hash ^= roomCode.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) || 1;
}
