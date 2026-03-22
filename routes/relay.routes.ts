import { Router, Request, Response } from 'express';
import { IncomingMessage, Server } from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import jwt from 'jsonwebtoken';
import { requireAuth } from '../middleware/auth.middleware';
import { LiveRelayService } from '../services/relay/live-relay.service';
import { RelayNotFoundError, RelayValidationError, RelayUnsupportedModelError } from '../services/relay/relay.errors';
import { RelayEvent } from '../services/relay/live-relay.service';

export function createRelayRouter(liveRelayService: LiveRelayService): Router {
  const router = Router();

  router.use(requireAuth);

  // POST /handoff
  router.post('/handoff', async (req: Request, res: Response): Promise<void> => {
    try {
      const { sourceModel, targetModel, lmefProfile, personaId, sessionMetadata, targetSessionConfig } = req.body;

      if (!sourceModel) {
        res.status(400).json({ error: 'sourceModel is required' });
        return;
      }
      if (!targetModel) {
        res.status(400).json({ error: 'targetModel is required' });
        return;
      }
      if (!lmefProfile) {
        res.status(400).json({ error: 'lmefProfile is required' });
        return;
      }

      const userId = (req as any).user?.id;
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const result = await liveRelayService.executeHandoff({
        userId,
        personaId,
        sourceModel,
        targetModel,
        lmefProfile,
        sessionMetadata,
        targetSessionConfig,
      });

      res.status(200).json(result);
    } catch (err) {
      if (err instanceof RelayValidationError || err instanceof RelayUnsupportedModelError) {
        res.status(400).json({ error: (err as Error).message });
        return;
      }
      console.error('[RelayRoutes] POST /handoff error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // GET / — list relay sessions
  router.get('/', async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = (req as any).user?.id;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const limitParam = req.query.limit;
      let limit: number | undefined;

      if (limitParam !== undefined) {
        const parsed = parseInt(limitParam as string, 10);
        if (isNaN(parsed) || parsed <= 0) {
          res.status(400).json({ error: 'limit must be a positive integer' });
          return;
        }
        limit = parsed;
      }

      const sessions = await liveRelayService.listRelaySessions(userId, limit);
      res.status(200).json({ sessions });
    } catch (err) {
      console.error('[RelayRoutes] GET / error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // GET /:id — get single relay session
  router.get('/:id', async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      const userId = (req as any).user?.id;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const session = await liveRelayService.getRelaySession(id, userId);
      res.status(200).json(session);
    } catch (err) {
      if (err instanceof RelayNotFoundError) {
        res.status(404).json({ error: (err as Error).message });
        return;
      }
      console.error('[RelayRoutes] GET /:id error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  return router;
}

function authenticateWebSocketRequest(req: IncomingMessage): { userId: string; email: string } | null {
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) {
    console.error('[RelayWebSocket] JWT_SECRET not configured');
    return null;
  }

  let token: string | null = null;

  // Try query param first
  const url = req.url || '';
  const queryIndex = url.indexOf('?');
  if (queryIndex !== -1) {
    const queryString = url.slice(queryIndex + 1);
    const params = new URLSearchParams(queryString);
    const tokenParam = params.get('token');
    if (tokenParam) {
      token = tokenParam;
    }
  }

  // Fall back to Authorization header
  if (!token) {
    const authHeader = req.headers['authorization'];
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7);
    }
  }

  if (!token) {
    return null;
  }

  try {
    const decoded = jwt.verify(token, jwtSecret) as any;
    if (!decoded?.id || !decoded?.email) {
      return null;
    }
    return { userId: decoded.id, email: decoded.email };
  } catch (err) {
    console.error('[RelayWebSocket] JWT verification failed:', err);
    return null;
  }
}

function sendEvent(ws: WebSocket, event: RelayEvent): void {
  if (ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(event));
    } catch (err) {
      console.error('[RelayWebSocket] Failed to send event:', err);
    }
  }
}

function sendError(ws: WebSocket, message: string, code?: string): void {
  if (ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify({
        type: 'relay:error',
        timestamp: new Date().toISOString(),
        error: message,
        code: code || 'RELAY_ERROR',
      }));
    } catch (err) {
      console.error('[RelayWebSocket] Failed to send error:', err);
    }
  }
}

export function attachRelayWebSocket(server: Server, liveRelayService: LiveRelayService): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req: IncomingMessage, socket, head) => {
    const url = req.url || '';
    const pathname = url.split('?')[0];

    if (pathname !== '/ws/relay') {
      // Not our path, let other handlers deal with it
      return;
    }

    const user = authenticateWebSocketRequest(req);
    if (!user) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req, user);
    });
  });

  wss.on('connection', (ws: WebSocket, req: IncomingMessage, user: { userId: string; email: string }) => {
    console.log(`[RelayWebSocket] Client connected: userId=${user.userId}`);

    // Parse the handoff request from the URL query params or wait for message
    const url = req.url || '';
    const queryIndex = url.indexOf('?');
    const params = queryIndex !== -1 ? new URLSearchParams(url.slice(queryIndex + 1)) : new URLSearchParams();

    let handoffInitiated = false;

    const handleHandoffRequest = async (requestData: {
      sourceModel: string;
      targetModel: string;
      lmefProfile: any;
      personaId?: string;
      sessionMetadata?: any;
      targetSessionConfig?: any;
    }) => {
      if (handoffInitiated) {
        sendError(ws, 'Handoff already in progress', 'HANDOFF_IN_PROGRESS');
        return;
      }
      handoffInitiated = true;

      const { sourceModel, targetModel, lmefProfile, personaId, sessionMetadata, targetSessionConfig } = requestData;

      if (!sourceModel) {
        sendError(ws, 'sourceModel is required', 'VALIDATION_ERROR');
        ws.close(1008, 'Validation error');
        return;
      }
      if (!targetModel) {
        sendError(ws, 'targetModel is required', 'VALIDATION_ERROR');
        ws.close(1008, 'Validation error');
        return;
      }
      if (!lmefProfile) {
        sendError(ws, 'lmefProfile is required', 'VALIDATION_ERROR');
        ws.close(1008, 'Validation error');
        return;
      }

      // Subscribe to relay events for this connection
      const eventListener = (event: RelayEvent) => {
        sendEvent(ws, event);
      };

      liveRelayService.on('relay:started', eventListener);
      liveRelayService.on('relay:snapshot_captured', eventListener);
      liveRelayService.on('relay:injecting', eventListener);
      liveRelayService.on('relay:completed', eventListener);
      liveRelayService.on('relay:failed', eventListener);

      const cleanup = () => {
        liveRelayService.off('relay:started', eventListener);
        liveRelayService.off('relay:snapshot_captured', eventListener);
        liveRelayService.off('relay:injecting', eventListener);
        liveRelayService.off('relay:completed', eventListener);
        liveRelayService.off('relay:failed', eventListener);
      };

      ws.on('close', cleanup);
      ws.on('error', cleanup);

      try {
        const result = await liveRelayService.executeHandoff({
          userId: user.userId,
          personaId,
          sourceModel: sourceModel as any,
          targetModel: targetModel as any,
          lmefProfile,
          sessionMetadata,
          targetSessionConfig,
        });

        // Send final result summary
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({
            type: 'relay:result',
            timestamp: new Date().toISOString(),
            payload: result,
          }));
          ws.close(1000, 'Handoff complete');
        }
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'Unknown error';
        if (err instanceof RelayValidationError || err instanceof RelayUnsupportedModelError) {
          sendError(ws, errorMessage, 'VALIDATION_ERROR');
        } else {
          sendError(ws, errorMessage, 'INTERNAL_ERROR');
        }
        if (ws.readyState === WebSocket.OPEN) {
          ws.close(1011, 'Server error');
        }
      } finally {
        cleanup();
      }
    };

    ws.on('message', async (data: Buffer | string) => {
      try {
        const message = JSON.parse(data.toString());

        if (message.type === 'handoff:request') {
          await handleHandoffRequest(message.payload || message);
        } else if (message.type === 'ping') {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'pong', timestamp: new Date().toISOString() }));
          }
        } else {
          // Treat the entire message as handoff payload for convenience
          await handleHandoffRequest(message);
        }
      } catch (err) {
        if (err instanceof SyntaxError) {
          sendError(ws, 'Invalid JSON message', 'PARSE_ERROR');
        } else {
          const errorMessage = err instanceof Error ? err.message : 'Unknown error';
          sendError(ws, errorMessage, 'INTERNAL_ERROR');
        }
      }
    });

    ws.on('error', (err) => {
      console.error(`[RelayWebSocket] Socket error for userId=${user.userId}:`, err);
    });

    ws.on('close', (code, reason) => {
      console.log(`[RelayWebSocket] Client disconnected: userId=${user.userId}, code=${code}, reason=${reason}`);
    });

    // Send a welcome/ready message
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        type: 'relay:ready',
        timestamp: new Date().toISOString(),
        payload: {
          message: 'Connected to relay WebSocket. Send handoff:request to begin.',
          userId: user.userId,
        },
      }));
    }
  });

  console.log('[RelayWebSocket] WebSocket handler attached at /ws/relay');
  return wss;
}