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
  serializeMessage,
  type MatchResult,
  type ProcessedInputSeqs,
  type RoomErrorCode,
  type RoomPhase,
  type ServerMessage,
} from '../src/online/protocol';

export const SNAPSHOT_INTERVAL_TICKS = 2; // 60 Hz sim -> 30 Hz snapshot broadcast
export const ROOM_NOT_FOUND_CLOSE_CODE = 4004;
export const ROOM_FULL_CLOSE_CODE = 4009;

export interface RoomSocket {
  send(payload: string): void;
  close(code?: number, reason?: string): void;
}

export interface BoxingRoomCoreOptions {
  readonly startLoop: (onTick: () => void) => void;
  readonly stopLoop: () => void;
  readonly onMatchResult?: (result: MatchResult) => void;
  readonly seed?: number;
}

interface SeatSlot {
  socket: RoomSocket;
  input: PlayerInput;
  pendingPunch: boolean;
  pendingPunchRelease: boolean;
  lastReceivedSeq: number;
  lastProcessedSeq: number;
}

export class BoxingRoomCore {
  private readonly options: BoxingRoomCoreOptions;
  private created = false;
  private roomCode = '';
  private phase: RoomPhase = 'waiting';
  private leftSkinId: string = DEFAULT_ONLINE_LEFT_SKIN_ID;
  private rightSkinId: string = DEFAULT_ONLINE_RIGHT_SKIN_ID;
  private seats: Record<FighterSide, SeatSlot | null> = { left: null, right: null };
  private matchState: MatchState | null = null;
  private tickCount = 0;
  private pendingEvents: MatchEvent[] = [];
  private loopActive = false;

  constructor(options: BoxingRoomCoreOptions) {
    this.options = options;
  }

  init(roomCode: string, skins?: { leftSkinId?: string; rightSkinId?: string }): boolean {
    if (this.created) {
      return false;
    }
    this.created = true;
    this.roomCode = roomCode;
    this.phase = 'waiting';
    this.leftSkinId = skins?.leftSkinId ?? DEFAULT_ONLINE_LEFT_SKIN_ID;
    this.rightSkinId = skins?.rightSkinId ?? DEFAULT_ONLINE_RIGHT_SKIN_ID;
    this.seats = { left: null, right: null };
    this.matchState = null;
    this.tickCount = 0;
    this.pendingEvents = [];
    return true;
  }

  connect(socket: RoomSocket, preferredSeat?: FighterSide): FighterSide | null {
    if (!this.created) {
      this.sendErrorAndClose(
        socket,
        'ROOM_NOT_FOUND',
        'Room not found.',
        ROOM_NOT_FOUND_CLOSE_CODE,
      );
      return null;
    }

    const seat = this.claimAvailableSeat(socket, preferredSeat);
    if (!seat) {
      this.sendErrorAndClose(
        socket,
        'ROOM_FULL',
        'Room is already full.',
        ROOM_FULL_CLOSE_CODE,
      );
      return null;
    }

    this.safeSend(socket, {
      type: 'welcome',
      roomCode: this.roomCode,
      seat,
      phase: this.phase,
      leftSkinId: this.leftSkinId,
      rightSkinId: this.rightSkinId,
    });

    if (this.seats.left !== null && this.seats.right !== null && this.phase === 'waiting') {
      this.startMatch();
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

    if (parsed.type === 'input') {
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

    this.broadcastRoomState();
  }

  private resetEmptyRoom(): void {
    this.stopSimulation();
    this.created = false;
    this.roomCode = '';
    this.phase = 'waiting';
    this.matchState = null;
    this.tickCount = 0;
    this.pendingEvents = [];
  }

  private claimAvailableSeat(
    socket: RoomSocket,
    preferredSeat?: FighterSide,
  ): FighterSide | null {
    if (this.phase !== 'waiting') return null;

    if (preferredSeat && this.seats[preferredSeat] === null) {
      this.seats[preferredSeat] = createSeatSlot(socket);
      return preferredSeat;
    }
    if (this.seats.left === null) {
      this.seats.left = createSeatSlot(socket);
      return 'left';
    }
    if (this.seats.right === null) {
      this.seats.right = createSeatSlot(socket);
      return 'right';
    }
    return null;
  }

  private findSeatBySocket(socket: RoomSocket): FighterSide | null {
    if (this.seats.left?.socket === socket) return 'left';
    if (this.seats.right?.socket === socket) return 'right';
    return null;
  }

  private startMatch(): void {
    const seed = this.options.seed ?? deriveSeedFromRoomCode(this.roomCode);
    this.phase = 'playing';
    this.matchState = createMatch({ seed, readyLockTicks: READY_LOCK_TICKS });
    this.tickCount = 0;
    this.pendingEvents = [];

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
    if (this.phase !== 'playing' || !this.matchState) {
      this.stopSimulation();
      return;
    }

    const leftInput = this.consumeSeatInput(this.seats.left, this.matchState.readyTicksRemaining > 0);
    const rightInput = this.consumeSeatInput(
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
      this.stopSimulation();
      this.phase = 'ended';
      const result: MatchResult = {
        roomCode: this.roomCode,
        leftSkinId: this.leftSkinId,
        rightSkinId: this.rightSkinId,
        leftScore: this.matchState.left.score,
        rightScore: this.matchState.right.score,
        outcome: this.matchState.outcome,
        durationTicks: this.tickCount,
      };
      const flushedEvents = this.pendingEvents;
      this.pendingEvents = [];
      this.options.onMatchResult?.(result);
      this.broadcast({
        type: 'match_end',
        result,
        state: this.matchState,
        events: flushedEvents,
        lastProcessedSeq: this.getLastProcessedSeqs(),
      });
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

  private consumeSeatInput(slot: SeatSlot | null, inReadyLock: boolean): PlayerInput {
    if (!slot) {
      return IDLE_INPUT;
    }
    slot.lastProcessedSeq = slot.lastReceivedSeq;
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
      left: this.seats.left?.lastProcessedSeq ?? 0,
      right: this.seats.right?.lastProcessedSeq ?? 0,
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
    try {
      socket.close(closeCode, code);
    } catch {
      // Ignore already-closed sockets
    }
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
}

function createSeatSlot(socket: RoomSocket): SeatSlot {
  return {
    socket,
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
