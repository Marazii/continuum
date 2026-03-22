import { WebSocket, WebSocketServer } from 'ws';
import { IncomingMessage, Server } from 'http';
import { URL } from 'url';
import jwt from 'jsonwebtoken';
import { LiveRelayService, RelayEvent } from '../services/relay/live-relay.service';

interface AuthenticatedClient {
  ws: WebSocket;
  userId: string;
  email: string;
  subscribedSessionIds: Set<string>;
}

interface JwtPayload {
  id: string;
  email: string;
  iat?: number;
  exp?: number;
}

function extractToken(req: IncomingMessage): string | null {
  // Try query param first
  const rawUrl = req.url || '';
  try {
    const parsed = new URL(rawUrl, 'ws://localhost');
    const token = parsed.searchParams.get('token');
    if (token) return token;
  } catch {
    // ignore parse error
  }

  // Try Authorization header
  const authHeader = req.headers['authorization'];
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7);
  }

  return null;
}

function verifyToken(token: string): JwtPayload {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not configured');
  }
  return jwt.verify(token, secret) as JwtPayload;
}

function sendJson(ws: WebSocket, data: Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(data));
  }
}

export function setupRelayWebSocket(
  server: Server,
  liveRelayService: LiveRelayService
): WebSocketServer {
  const wss = new WebSocketServer({
    server,
    path: '/ws/relay',
  });

  const clients = new Map<WebSocket, AuthenticatedClient>();

  // Forward relay events from the service to subscribed clients
  const handleRelayEvent = (event: RelayEvent): void => {
    for (const [ws, client] of clients.entries()) {
      if (ws.readyState !== WebSocket.OPEN) continue;

      const isSubscribed =
        client.subscribedSessionIds.size === 0 ||
        client.subscribedSessionIds.has(event.relaySessionId);

      if (isSubscribed) {
        sendJson(ws, {
          type: 'relay_event',
          event,
        });
      }
    }
  };

  liveRelayService.on('relay:started', handleRelayEvent);
  liveRelayService.on('relay:snapshot_captured', handleRelayEvent);
  liveRelayService.on('relay:injecting', handleRelayEvent);
  liveRelayService.on('relay:completed', handleRelayEvent);
  liveRelayService.on('relay:failed', handleRelayEvent);

  wss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
    // Authenticate the connection
    const token = extractToken(req);

    if (!token) {
      sendJson(ws, {
        type: 'error',
        code: 'UNAUTHORIZED',
        message: 'Authentication token is required',
      });
      ws.close(4001, 'Unauthorized: missing token');
      return;
    }

    let payload: JwtPayload;
    try {
      payload = verifyToken(token);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid token';
      sendJson(ws, {
        type: 'error',
        code: 'UNAUTHORIZED',
        message: `Authentication failed: ${message}`,
      });
      ws.close(4001, 'Unauthorized: invalid token');
      return;
    }

    const client: AuthenticatedClient = {
      ws,
      userId: payload.id,
      email: payload.email,
      subscribedSessionIds: new Set(),
    };

    clients.set(ws, client);

    // Send welcome message
    sendJson(ws, {
      type: 'connected',
      userId: payload.id,
      message: 'Connected to relay WebSocket',
    });

    ws.on('message', (raw: Buffer | string) => {
      let data: Record<string, unknown>;
      try {
        data = JSON.parse(raw.toString());
      } catch {
        sendJson(ws, {
          type: 'error',
          code: 'INVALID_JSON',
          message: 'Message must be valid JSON',
        });
        return;
      }

      const msgType = data['type'];

      if (msgType === 'subscribe') {
        // Subscribe to specific relay session IDs
        const sessionIds = data['sessionIds'];
        if (!Array.isArray(sessionIds)) {
          sendJson(ws, {
            type: 'error',
            code: 'INVALID_PAYLOAD',
            message: 'subscribe requires sessionIds: string[]',
          });
          return;
        }

        for (const id of sessionIds) {
          if (typeof id === 'string') {
            client.subscribedSessionIds.add(id);
          }
        }

        sendJson(ws, {
          type: 'subscribed',
          sessionIds: Array.from(client.subscribedSessionIds),
        });
      } else if (msgType === 'unsubscribe') {
        // Unsubscribe from specific relay session IDs
        const sessionIds = data['sessionIds'];
        if (!Array.isArray(sessionIds)) {
          sendJson(ws, {
            type: 'error',
            code: 'INVALID_PAYLOAD',
            message: 'unsubscribe requires sessionIds: string[]',
          });
          return;
        }

        for (const id of sessionIds) {
          if (typeof id === 'string') {
            client.subscribedSessionIds.delete(id);
          }
        }

        sendJson(ws, {
          type: 'unsubscribed',
          sessionIds: Array.from(client.subscribedSessionIds),
        });
      } else if (msgType === 'subscribe_all') {
        // Subscribe to all relay events (clear the filter set)
        client.subscribedSessionIds.clear();
        sendJson(ws, {
          type: 'subscribed_all',
          message: 'Now receiving all relay events',
        });
      } else if (msgType === 'ping') {
        sendJson(ws, { type: 'pong', timestamp: new Date().toISOString() });
      } else {
        sendJson(ws, {
          type: 'error',
          code: 'UNKNOWN_MESSAGE_TYPE',
          message: `Unknown message type: ${String(msgType)}`,
        });
      }
    });

    ws.on('close', () => {
      clients.delete(ws);
    });

    ws.on('error', (err: Error) => {
      console.error(`[RelayWS] Client error for user ${client.userId}:`, err.message);
      clients.delete(ws);
    });
  });

  wss.on('error', (err: Error) => {
    console.error('[RelayWS] WebSocketServer error:', err.message);
  });

  // Cleanup listeners when wss closes
  wss.on('close', () => {
    liveRelayService.off('relay:started', handleRelayEvent);
    liveRelayService.off('relay:snapshot_captured', handleRelayEvent);
    liveRelayService.off('relay:injecting', handleRelayEvent);
    liveRelayService.off('relay:completed', handleRelayEvent);
    liveRelayService.off('relay:failed', handleRelayEvent);
    clients.clear();
  });

  return wss;
}