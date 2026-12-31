import { TICK_RATE } from '../src/engine/matchEngine';
import {
  normalizeRoomCode,
  parsePreferredSeat,
  parseSessionToken,
} from '../src/online/protocol';
import { BoxingRoomCore } from './boxingRoomCore';
import { upgradeWebSocket } from './socketAdapter';

const FIXED_STEP_MS = 1000 / TICK_RATE;
const MAX_STEPS_PER_WAKEUP = 4;

/**
 * Cloudflare SQLite-backed Durable Object hosting a single online boxing room.
 * Thin transport & timer adapter over the pure BoxingRoomCore state machine.
 */
export class BoxingRoom implements DurableObject {
  private readonly core: BoxingRoomCore;
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private selectTimerId: ReturnType<typeof setInterval> | null = null;
  private reconnectTimerId: ReturnType<typeof setInterval> | null = null;
  private lastTickAtMs = 0;
  private accumulatorMs = 0;

  constructor(_state: DurableObjectState) {
    this.core = new BoxingRoomCore({
      startLoop: (onTick) => this.startFixedLoop(onTick),
      stopLoop: () => this.stopFixedLoop(),
      startSelectTimer: (onSecond) => this.startSelectCountdown(onSecond),
      stopSelectTimer: () => this.stopSelectCountdown(),
      startReconnectTimer: (onSecond) => this.startReconnectCountdown(onSecond),
      stopReconnectTimer: () => this.stopReconnectCountdown(),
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

    if (url.pathname === '/ws') {
      const preferredSeat = parsePreferredSeat(url.searchParams.get('seat'));
      const sessionToken = parseSessionToken(url.searchParams.get('token'));
      return upgradeWebSocket(request, {
        onConnect: (socket) => {
          this.core.connect(socket, { preferredSeat, sessionToken });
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

  private startSelectCountdown(onSecond: () => void): void {
    this.stopSelectCountdown();
    this.selectTimerId = setInterval(() => {
      onSecond();
    }, 1000);
  }

  private stopSelectCountdown(): void {
    if (this.selectTimerId !== null) {
      clearInterval(this.selectTimerId);
      this.selectTimerId = null;
    }
  }

  private startReconnectCountdown(onSecond: () => void): void {
    this.stopReconnectCountdown();
    this.reconnectTimerId = setInterval(() => {
      onSecond();
    }, 1000);
  }

  private stopReconnectCountdown(): void {
    if (this.reconnectTimerId !== null) {
      clearInterval(this.reconnectTimerId);
      this.reconnectTimerId = null;
    }
  }
}
