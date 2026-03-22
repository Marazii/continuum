import { Request, Response } from 'express';
import { EditElementBody, MutationResult } from '../../types/contextEdit';
import { mutateElement } from '../../services/contextMutationService';

interface AuthenticatedRequest<P = {}, ResBody = {}, ReqBody = {}> extends Request<P, ResBody, ReqBody> {
  user?: { userId: string };
}

export async function editContextElement(
  req: AuthenticatedRequest<{ elementId: string }, {}, EditElementBody>,
  res: Response
): Promise<void> {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } });
      return;
    }

    const { elementId } = req.params;
    const body = req.body;

    if (body === undefined || body === null || !('value' in body)) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request body must include a "value" field.',
        },
      });
      return;
    }

    if (body.value === undefined) {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: '"value" field is required and must not be undefined.',
        },
      });
      return;
    }

    const result: MutationResult = await mutateElement({
      userId,
      elementId,
      operation: 'edit',
      newValue: body.value,
    });

    res.status(200).json({ data: result });
  } catch (err: unknown) {
    handleControllerError(err, res);
  }
}

export async function deleteContextElement(
  req: AuthenticatedRequest<{ elementId: string }>,
  res: Response
): Promise<void> {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } });
      return;
    }

    const { elementId } = req.params;

    const result: MutationResult = await mutateElement({
      userId,
      elementId,
      operation: 'delete',
    });

    res.status(200).json({ data: result });
  } catch (err: unknown) {
    handleControllerError(err, res);
  }
}

export async function redactContextElement(
  req: AuthenticatedRequest<{ elementId: string }>,
  res: Response
): Promise<void> {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } });
      return;
    }

    const { elementId } = req.params;

    const result: MutationResult = await mutateElement({
      userId,
      elementId,
      operation: 'redact',
    });

    res.status(200).json({ data: result });
  } catch (err: unknown) {
    handleControllerError(err, res);
  }
}

function handleControllerError(err: unknown, res: Response): void {
  if (isAppError(err)) {
    if (err.code === 'NOT_FOUND') {
      res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: err.message || 'Context element not found.',
        },
      });
      return;
    }

    if (err.code === 'VALIDATION_ERROR') {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: err.message || 'Invalid request.',
        },
      });
      return;
    }

    if (err.code === 'UNAUTHORIZED') {
      res.status(401).json({
        error: {
          code: 'UNAUTHORIZED',
          message: err.message || 'Authentication required.',
        },
      });
      return;
    }
  }

  console.error('[editController] Unhandled error:', err);
  res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred. Please try again later.',
    },
  });
}

interface AppError extends Error {
  code: string;
}

function isAppError(err: unknown): err is AppError {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    typeof (err as Record<string, unknown>).code === 'string'
  );
}