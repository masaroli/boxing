import {
  parseQueueClientMessage,
  serializeMessage,
  type QueueServerMessage,
} from '../src/online/protocol';
import type { RoomSocket } from './roomSocket';

export interface MatchmakingQueueCoreOptions {
  readonly allocateRoom: () => Promise<string | null>;
}

interface QueueEntry {
  readonly socket: RoomSocket;
  cancelled: boolean;
}

const NORMAL_CLOSE_CODE = 1000;

/**
 * Pure FIFO Quickmatch queue state machine.
 * Handles cancel and disconnect races safely—even while room allocation is in flight—
 * so a surviving searcher is never paired into an abandoned ghost room.
 */
export class MatchmakingQueueCore {
  private readonly options: MatchmakingQueueCoreOptions;
  private readonly waiting: QueueEntry[] = [];
  private readonly entriesBySocket = new Map<RoomSocket, QueueEntry>();
  private draining = false;

  constructor(options: MatchmakingQueueCoreOptions) {
    this.options = options;
  }

  getWaitingCount(): number {
    return this.waiting.length;
  }

  enqueue(socket: RoomSocket): void {
    if (this.entriesBySocket.has(socket)) {
      return;
    }
    if (socket.isOpen && !socket.isOpen()) {
      return;
    }
    const entry: QueueEntry = { socket, cancelled: false };
    this.entriesBySocket.set(socket, entry);
    this.waiting.push(entry);
    if (!this.safeSend(entry, { type: 'queued', position: this.waiting.length })) {
      return;
    }
    void this.drainPairs();
  }

  handleMessage(socket: RoomSocket, raw: string): void {
    const msg = parseQueueClientMessage(raw);
    if (!msg) return;
    if (msg.type === 'queue_cancel') {
      this.removeSocket(socket, true);
    }
  }

  disconnect(socket: RoomSocket): void {
    this.removeSocket(socket, false);
  }

  private removeSocket(socket: RoomSocket, shouldClose: boolean): void {
    const entry = this.entriesBySocket.get(socket);
    if (!entry) return;

    entry.cancelled = true;
    this.entriesBySocket.delete(socket);

    const idx = this.waiting.indexOf(entry);
    if (idx !== -1) {
      this.waiting.splice(idx, 1);
    }

    if (shouldClose) {
      this.safeClose(socket, NORMAL_CLOSE_CODE, 'queue_cancelled');
    }
  }

  private isEntryAlive(entry: QueueEntry): boolean {
    if (entry.cancelled) return false;
    if (entry.socket.isOpen && !entry.socket.isOpen()) {
      this.removeSocket(entry.socket, false);
      return false;
    }
    return true;
  }

  private async drainPairs(): Promise<void> {
    if (this.draining) return;
    this.draining = true;

    try {
      while (this.waiting.length >= 2) {
        const first = this.waiting.shift()!;
        const second = this.waiting.shift()!;

        if (!this.isEntryAlive(first) || !this.isEntryAlive(second)) {
          this.requeueIfAlive(second);
          this.requeueIfAlive(first);
          continue;
        }

        let roomCode: string | null = null;
        try {
          roomCode = await this.options.allocateRoom();
        } catch {
          roomCode = null;
        }

        // Re-check liveness for BOTH entries after async allocation before notifying either player
        if (!this.isEntryAlive(first) || !this.isEntryAlive(second)) {
          this.requeueIfAlive(second);
          this.requeueIfAlive(first);
          continue;
        }

        if (!roomCode) {
          this.failEntry(first);
          this.failEntry(second);
          continue;
        }

        const sentFirst = this.safeSend(first, {
          type: 'matched',
          roomCode,
          seat: 'left',
        });
        if (!sentFirst) {
          this.requeueIfAlive(second);
          continue;
        }

        const sentSecond = this.safeSend(second, {
          type: 'matched',
          roomCode,
          seat: 'right',
        });
        if (!sentSecond) {
          this.entriesBySocket.delete(first.socket);
          this.safeClose(first.socket, NORMAL_CLOSE_CODE, 'matched');
          continue;
        }

        this.entriesBySocket.delete(first.socket);
        this.entriesBySocket.delete(second.socket);
        this.safeClose(first.socket, NORMAL_CLOSE_CODE, 'matched');
        this.safeClose(second.socket, NORMAL_CLOSE_CODE, 'matched');
      }
    } finally {
      this.draining = false;
    }
  }

  private requeueIfAlive(entry: QueueEntry): void {
    if (!this.isEntryAlive(entry)) return;
    if (!this.waiting.includes(entry)) {
      this.waiting.unshift(entry);
    }
    this.safeSend(entry, { type: 'queued', position: 1 });
  }

  private failEntry(entry: QueueEntry): void {
    if (!this.isEntryAlive(entry)) return;
    this.safeSend(entry, {
      type: 'queue_error',
      code: 'MATCHMAKING_FAILED',
      message: 'Unable to find a match right now.',
    });
    this.removeSocket(entry.socket, false);
    this.safeClose(entry.socket, NORMAL_CLOSE_CODE, 'matchmaking_failed');
  }

  private safeSend(entry: QueueEntry, message: QueueServerMessage): boolean {
    if (entry.cancelled) return false;
    try {
      entry.socket.send(serializeMessage(message));
      return true;
    } catch {
      this.removeSocket(entry.socket, false);
      return false;
    }
  }

  private safeClose(socket: RoomSocket, code: number, reason: string): void {
    try {
      socket.close(code, reason);
    } catch {
      // Ignore already-closed socket
    }
  }
}
