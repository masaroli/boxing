import { MatchmakingQueueCore } from './matchmakingQueueCore';
import { allocateBoxingRoom } from './roomAllocation';
import { upgradeWebSocket } from './socketAdapter';

export interface MatchmakingQueueEnv {
  readonly BOXING_ROOM: DurableObjectNamespace;
}

/**
 * Singleton Cloudflare SQLite-backed Durable Object managing the FIFO Quickmatch queue.
 */
export class MatchmakingQueue implements DurableObject {
  private readonly core: MatchmakingQueueCore;

  constructor(_state: DurableObjectState, env: MatchmakingQueueEnv) {
    this.core = new MatchmakingQueueCore({
      allocateRoom: () => allocateBoxingRoom(env.BOXING_ROOM),
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/ws') {
      return upgradeWebSocket(request, {
        onConnect: (socket) => {
          this.core.enqueue(socket);
        },
        onMessage: (socket, data) => {
          this.core.handleMessage(socket, data);
        },
        onDisconnect: (socket) => {
          this.core.disconnect(socket);
        },
      });
    }

    return new Response('Not Found', { status: 404 });
  }
}
