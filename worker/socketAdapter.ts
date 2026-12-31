import type { RoomSocket } from './roomSocket';

export type { RoomSocket } from './roomSocket';

export interface WebSocketUpgradeHandlers {
  readonly onConnect: (socket: RoomSocket) => void;
  readonly onMessage: (socket: RoomSocket, data: string) => void;
  readonly onDisconnect: (socket: RoomSocket) => void;
}

const WS_OPEN = 1;

/**
 * Shared Cloudflare Durable Object WebSocket upgrade helper.
 */
export function upgradeWebSocket(
  request: Request,
  handlers: WebSocketUpgradeHandlers,
): Response {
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
    isOpen: () => server.readyState === WS_OPEN,
  };

  server.addEventListener('message', (event: MessageEvent) => {
    if (typeof event.data === 'string') {
      handlers.onMessage(adapter, event.data);
    }
  });

  const handleClose = () => {
    handlers.onDisconnect(adapter);
  };
  server.addEventListener('close', handleClose);
  server.addEventListener('error', handleClose);

  handlers.onConnect(adapter);

  return new Response(null, {
    status: 101,
    webSocket: client,
  });
}
