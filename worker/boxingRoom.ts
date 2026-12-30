import { TICK_RATE } from '../src/engine/matchEngine';
import { normalizeRoomCode } from '../src/online/protocol';
import { BoxingRoomCore, type RoomSocket } from './boxingRoomCore';

const FIXED_STEP_MS = 1000 / TICK_RATE;
const MAX_STEPS_PER_WAKEUP = 4;

/**
 * Cloudflare SQLite-backed Durable Object hosting a single online boxing room.
 * Thin transport & timer adapter over the pure BoxingRoomCore state machine.
 */
export class BoxingRoom implements DurableObject {
  private readonly core: BoxingRoomCore;
  private readonly socketAdapters = new WeakMap<WebSocket, RoomSocket>();
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private lastTickAtMs = 0;
  private accumulatorMs = 0;

  constructor(_state: DurableObjectState) {
    this.core = new BoxingRoomCore({
      startLoop: (onTick) => this.startFixedLoop(onTick),
      stopLoop: () => this.stopFixedLoop(),
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'POST' && url.pathname === '/init') {
      let body: unknown = null;
      try {
        body = await request.json();
      } catch {
        return Response.json({ error: 'INVALID_BODY' }, { status: 400 });
      }
      const rawCode =
        typeof body === 'object' && body !== null && 'roomCode' in body
          ? (body as { roomCode?: unknown }).roomCode
          : null;
      const roomCode = typeof rawCode === 'string' ? normalizeRoomCode(rawCode) : null;
      if (!roomCode) {
        return Response.json({ error: 'INVALID_ROOM_CODE' }, { status: 400 });
      }
      const created = this.core.init(roomCode);
      if (!created) {
        return Response.json({ error: 'ROOM_EXISTS' }, { status: 409 });
      }
      return Response.json({ roomCode }, { status: 201 });
    }

    if (request.method === 'GET' && url.pathname === '/status') {
      return Response.json(this.core.getRoomInfo(), { status: 200 });
    }

    if (url.pathname === '/ws') {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
        return new Response('Expected WebSocket upgrade.', { status: 426 });
      }

      const pair = new WebSocketPair();
      const client = pair[0];
      const server = pair[1];
      server.accept();

      const adapter = this.getOrCreateAdapter(server);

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

      this.core.connect(adapter);

      return new Response(null, {
        status: 101,
        webSocket: client,
      });
    }

    return new Response('Not Found', { status: 404 });
  }

  private getOrCreateAdapter(ws: WebSocket): RoomSocket {
    const existing = this.socketAdapters.get(ws);
    if (existing) return existing;
    const adapter: RoomSocket = {
      send: (payload: string) => ws.send(payload),
      close: (code?: number, reason?: string) => ws.close(code, reason),
    };
    this.socketAdapters.set(ws, adapter);
    return adapter;
  }

  private startFixedLoop(onTick: () => void): void {
    this.stopFixedLoop();
    this.lastTickAtMs = Date.now();
    this.accumulatorMs = 0;

    this.intervalId = setInterval(() => {
      const now = Date.now();
      const delta = Math.max(0, Math.min(FIXED_STEP_MS * MAX_STEPS_PER_WAKEUP, now - this.lastTickAtMs));
      this.lastTickAtMs = now;
      this.accumulatorMs += delta;

      let steps = 0;
      while (this.accumulatorMs >= FIXED_STEP_MS && steps < MAX_STEPS_PER_WAKEUP) {
        this.accumulatorMs -= FIXED_STEP_MS;
        steps += 1;
        onTick();
        if (this.intervalId === null) {
          break;
        }
      }
    }, Math.floor(FIXED_STEP_MS));
  }

  private stopFixedLoop(): void {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.accumulatorMs = 0;
  }
}
