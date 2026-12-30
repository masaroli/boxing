import {
  generateRoomCode,
  normalizeRoomCode,
  serializeMessage,
} from '../src/online/protocol';
import { ROOM_NOT_FOUND_CLOSE_CODE } from './boxingRoomCore';

export { BoxingRoom } from './boxingRoom';

export interface Env {
  readonly BOXING_ROOM: DurableObjectNamespace;
  readonly ASSETS: Fetcher;
}

const MAX_ROOM_CODE_ATTEMPTS = 5;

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
      for (let attempt = 0; attempt < MAX_ROOM_CODE_ATTEMPTS; attempt++) {
        const roomCode = generateRoomCode();
        const stub = env.BOXING_ROOM.get(env.BOXING_ROOM.idFromName(roomCode));
        const initRes = await stub.fetch('https://room/init', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomCode }),
        });
        if (initRes.status === 201) {
          return Response.json({ roomCode }, { status: 201 });
        }
      }
      return Response.json(
        { error: 'ROOM_ALLOCATION_FAILED', message: 'Unable to allocate room code.' },
        { status: 503 },
      );
    }

    // GET /api/rooms/:code — inspect room availability
    const roomApiMatch = url.pathname.match(/^\/api\/rooms\/([^/]+)$/);
    if (request.method === 'GET' && roomApiMatch) {
      const code = normalizeRoomCode(decodeURIComponent(roomApiMatch[1]));
      if (!code) {
        return Response.json({ error: 'ROOM_NOT_FOUND', message: 'Room not found.' }, { status: 404 });
      }
      const stub = env.BOXING_ROOM.get(env.BOXING_ROOM.idFromName(code));
      const statusRes = await stub.fetch('https://room/status');
      const info = (await statusRes.json()) as { exists: boolean; full: boolean; phase: string };
      if (!info.exists) {
        return Response.json({ error: 'ROOM_NOT_FOUND', message: 'Room not found.' }, { status: 404 });
      }
      if (info.full) {
        return Response.json({ error: 'ROOM_FULL', message: 'Room is already full.' }, { status: 409 });
      }
      return Response.json(info, { status: 200 });
    }

    // GET /ws/rooms/:code — upgrade to WebSocket inside the target BoxingRoom DO
    const roomWsMatch = url.pathname.match(/^\/ws\/rooms\/([^/]+)$/);
    if (roomWsMatch) {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
        return new Response('Expected WebSocket upgrade.', { status: 426 });
      }
      const code = normalizeRoomCode(decodeURIComponent(roomWsMatch[1]));
      if (!code) {
        return rejectWebSocketNotFound();
      }
      const stub = env.BOXING_ROOM.get(env.BOXING_ROOM.idFromName(code));
      return stub.fetch(
        new Request('https://room/ws', {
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
