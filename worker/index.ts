import {
  normalizeRoomCode,
  parsePreferredSeat,
  parseSessionToken,
  serializeMessage,
} from '../src/online/protocol';
import { ROOM_NOT_FOUND_CLOSE_CODE } from './boxingRoomCore';
import { allocateBoxingRoom } from './roomAllocation';

export { BoxingRoom } from './boxingRoom';
export { MatchmakingQueue } from './matchmakingQueue';

export interface Env {
  readonly BOXING_ROOM: DurableObjectNamespace;
  readonly MATCHMAKING_QUEUE: DurableObjectNamespace;
  readonly ASSETS: Fetcher;
}

const GLOBAL_QUEUE_ID = 'global';

function decodeRoomCodeParam(rawParam: string): string | null {
  try {
    return normalizeRoomCode(decodeURIComponent(rawParam));
  } catch {
    return null;
  }
}

function rejectWebSocketNotFound(): Response {
  const pair = new WebSocketPair();
  const client = pair[0];
  const server = pair[1];
  server.accept();
  server.send(
    serializeMessage({
      type: 'error',
      code: 'ROOM_NOT_FOUND',
      message: 'Room not found.',
    }),
  );
  server.close(ROOM_NOT_FOUND_CLOSE_CODE, 'ROOM_NOT_FOUND');
  return new Response(null, { status: 101, webSocket: client });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // POST /api/rooms — allocate a unique 4-character room code and initialize its BoxingRoom DO
    if (request.method === 'POST' && url.pathname === '/api/rooms') {
      const roomCode = await allocateBoxingRoom(env.BOXING_ROOM);
      if (roomCode) {
        return Response.json({ roomCode }, { status: 201 });
      }
      return Response.json(
        { error: 'ROOM_ALLOCATION_FAILED', message: 'Unable to allocate room code.' },
        { status: 503 },
      );
    }

    // GET /ws/quickmatch — join the singleton FIFO MatchmakingQueue DO
    if (url.pathname === '/ws/quickmatch') {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
        return new Response('Expected WebSocket upgrade.', { status: 426 });
      }
      const stub = env.MATCHMAKING_QUEUE.get(env.MATCHMAKING_QUEUE.idFromName(GLOBAL_QUEUE_ID));
      return stub.fetch(
        new Request('https://queue/ws', {
          method: 'GET',
          headers: request.headers,
        }),
      );
    }

    // GET /ws/rooms/:code — upgrade to WebSocket inside the target BoxingRoom DO
    const roomWsMatch = url.pathname.match(/^\/ws\/rooms\/([^/]+)$/);
    if (roomWsMatch) {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
        return new Response('Expected WebSocket upgrade.', { status: 426 });
      }
      const code = decodeRoomCodeParam(roomWsMatch[1]);
      if (!code) {
        return rejectWebSocketNotFound();
      }
      const preferredSeat = parsePreferredSeat(url.searchParams.get('seat'));
      const sessionToken = parseSessionToken(url.searchParams.get('token'));
      const targetUrl = new URL('https://room/ws');
      if (preferredSeat) {
        targetUrl.searchParams.set('seat', preferredSeat);
      }
      if (sessionToken) {
        targetUrl.searchParams.set('token', sessionToken);
      }
      const stub = env.BOXING_ROOM.get(env.BOXING_ROOM.idFromName(code));
      return stub.fetch(
        new Request(targetUrl.toString(), {
          method: 'GET',
          headers: request.headers,
        }),
      );
    }

    if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/ws/')) {
      return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
    }

    return env.ASSETS.fetch(request);
  },
};
