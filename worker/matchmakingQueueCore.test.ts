import { describe, expect, it, vi } from 'vitest';
import {
  parseQueueServerMessage,
  serializeMessage,
  type QueueServerMessage,
} from '../src/online/protocol';
import type { RoomSocket } from './roomSocket';
import { MatchmakingQueueCore } from './matchmakingQueueCore';

class FakeQueueSocket implements RoomSocket {
  readonly sent: QueueServerMessage[] = [];
  closed = false;
  closeCode: number | undefined;
  closeReason: string | undefined;

  send(payload: string): void {
    if (this.closed) {
      throw new Error('Cannot send on closed socket');
    }
    const parsed = parseQueueServerMessage(payload);
    if (!parsed) {
      throw new Error(`Invalid queue server payload: ${payload}`);
    }
    this.sent.push(parsed);
  }

  close(code?: number, reason?: string): void {
    this.closed = true;
    this.closeCode = code;
    this.closeReason = reason;
  }
}

describe('MatchmakingQueueCore', () => {
  it('pairs waiting players strictly FIFO into freshly allocated 4-character rooms', async () => {
    const codes = ['ABCD', 'WXYZ'];
    let nextIdx = 0;
    const queue = new MatchmakingQueueCore({
      allocateRoom: async () => codes[nextIdx++] ?? null,
    });

    const a = new FakeQueueSocket();
    const b = new FakeQueueSocket();
    const c = new FakeQueueSocket();
    const d = new FakeQueueSocket();

    queue.enqueue(a);
    expect(a.sent).toEqual([{ type: 'queued', position: 1 }]);
    expect(queue.getWaitingCount()).toBe(1);

    queue.enqueue(b);
    queue.enqueue(c);
    queue.enqueue(d);

    await vi.waitFor(() => {
      expect(d.sent.some((m) => m.type === 'matched')).toBe(true);
    });

    expect(a.sent).toContainEqual({ type: 'matched', roomCode: 'ABCD', seat: 'left' });
    expect(b.sent).toContainEqual({ type: 'matched', roomCode: 'ABCD', seat: 'right' });
    expect(c.sent).toContainEqual({ type: 'matched', roomCode: 'WXYZ', seat: 'left' });
    expect(d.sent).toContainEqual({ type: 'matched', roomCode: 'WXYZ', seat: 'right' });
    expect(a.closed && b.closed && c.closed && d.closed).toBe(true);
    expect(queue.getWaitingCount()).toBe(0);
  });

  it('removes cancelled or disconnected searchers immediately so no player enters a ghost room', async () => {
    const allocateRoom = vi.fn(async () => 'K9M2');
    const queue = new MatchmakingQueueCore({ allocateRoom });

    const a = new FakeQueueSocket();
    const b = new FakeQueueSocket();
    const c = new FakeQueueSocket();
    const d = new FakeQueueSocket();

    queue.enqueue(a);
    queue.handleMessage(a, serializeMessage({ type: 'queue_cancel' }));
    expect(a.closed).toBe(true);
    expect(queue.getWaitingCount()).toBe(0);

    queue.enqueue(b);
    queue.disconnect(b);
    expect(queue.getWaitingCount()).toBe(0);

    queue.enqueue(c);
    expect(allocateRoom).not.toHaveBeenCalled();
    expect(c.sent).toEqual([{ type: 'queued', position: 1 }]);

    queue.enqueue(d);
    await vi.waitFor(() => {
      expect(c.sent.some((m) => m.type === 'matched')).toBe(true);
    });

    expect(allocateRoom).toHaveBeenCalledTimes(1);
    expect(c.sent).toContainEqual({ type: 'matched', roomCode: 'K9M2', seat: 'left' });
    expect(d.sent).toContainEqual({ type: 'matched', roomCode: 'K9M2', seat: 'right' });
  });

  it('re-queues a surviving player at FIFO front if their partner disconnects mid-allocation', async () => {
    let resolveFirstAlloc!: (code: string | null) => void;
    let allocCount = 0;
    const queue = new MatchmakingQueueCore({
      allocateRoom: () => {
        allocCount += 1;
        if (allocCount === 1) {
          return new Promise<string | null>((resolve) => {
            resolveFirstAlloc = resolve;
          });
        }
        return Promise.resolve('R7T8');
      },
    });

    const a = new FakeQueueSocket();
    const b = new FakeQueueSocket();
    const c = new FakeQueueSocket();

    queue.enqueue(a);
    queue.enqueue(b);

    // While allocation 1 is still in flight, A disconnects and C enters the queue
    queue.disconnect(a);
    queue.enqueue(c);

    // Now allocation 1 resolves: B must NOT be matched into the orphaned room; B pairs with C in R7T8!
    resolveFirstAlloc('G4H5');

    await vi.waitFor(() => {
      expect(b.sent.some((m) => m.type === 'matched')).toBe(true);
    });

    expect(a.sent.some((m) => m.type === 'matched')).toBe(false);
    expect(b.sent).not.toContainEqual({ type: 'matched', roomCode: 'G4H5', seat: 'right' });
    expect(b.sent).toContainEqual({ type: 'matched', roomCode: 'R7T8', seat: 'left' });
    expect(c.sent).toContainEqual({ type: 'matched', roomCode: 'R7T8', seat: 'right' });
  });

  it('reports MATCHMAKING_FAILED cleanly if room allocation fails', async () => {
    const queue = new MatchmakingQueueCore({
      allocateRoom: async () => null,
    });

    const a = new FakeQueueSocket();
    const b = new FakeQueueSocket();
    queue.enqueue(a);
    queue.enqueue(b);

    await vi.waitFor(() => {
      expect(a.closed && b.closed).toBe(true);
    });

    expect(a.sent).toContainEqual(expect.objectContaining({ type: 'queue_error', code: 'MATCHMAKING_FAILED' }));
    expect(b.sent).toContainEqual(expect.objectContaining({ type: 'queue_error', code: 'MATCHMAKING_FAILED' }));
  });

  it('evicts dead sockets cleanly if initial send throws without leaving a zombie waiting entry', () => {
    const queue = new MatchmakingQueueCore({ allocateRoom: async () => 'ABCD' });
    const broken: RoomSocket = {
      send() {
        throw new Error('broken pipe');
      },
      close() {},
    };
    const healthy = new FakeQueueSocket();

    queue.enqueue(broken);
    expect(queue.getWaitingCount()).toBe(0);

    queue.enqueue(healthy);
    expect(queue.getWaitingCount()).toBe(1);
    expect(healthy.sent).toEqual([{ type: 'queued', position: 1 }]);
  });
});
