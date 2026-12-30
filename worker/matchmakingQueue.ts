import type { RoomSocket } from './boxingRoomCore';
import { MatchmakingQueueCore } from './matchmakingQueueCore';
import { allocateBoxingRoom } from './roomAllocation';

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
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
        return new Response('Expected WebSocket upgrade.', { status: 426 });
      }

      const pair = new WebSocketPair();
      const client = pair[0];
      const server = pair[1];
      server.accept();

      const adapter: RoomSocket = {
        send: (payload: string) => server.send(payload),
        close: (code?: number, reason?: string) => server.close(code, reason),
      };

      server.addEventListener('message', (event: MessageEvent) => {
        if (typeof event.data === 'string') {
          this.core.handleMessage(adapter, event.data);
        }
      });

      const handleClose = () => {
        this.core.disconnect(adapter);
      };
      server.addEventListener('close', handleClose);
      server.addEventListener('error', handleClose);

      this.core.enqueue(adapter);

      return new Response(null, {
        status: 101,
        webSocket: client,
      });
    }

    return new Response('Not Found', { status: 404 });
  }
}
