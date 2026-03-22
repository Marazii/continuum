import { Router, Request, Response } from 'express';
import { requireAuth } from '../../lib/auth';
import { ClaudeInjectionRequestSchema } from '../../services/injection/schemas/claude-injection.schema';
import { InjectionService } from '../../services/injection/injection.service';
import { ClaudeInjectionRequest } from '../../services/injection/types';

const router = Router();

function validateBody(schema: typeof ClaudeInjectionRequestSchema) {
  return (req: Request, res: Response, next: Function): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({
        success: false,
        error: 'Validation failed',
        details: result.error.flatten().fieldErrors,
      });
      return;
    }
    req.body = result.data;
    next();
  };
}

const injectionService = new InjectionService();

async function injectClaudeHandler(req: Request, res: Response): Promise<void> {
  try {
    const userId = (req as any).user?.id as string;

    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Unauthorized: user identity missing from token',
      });
      return;
    }

    const requestBody: ClaudeInjectionRequest = req.body;

    let result;
    try {
      result = await injectionService.injectToModel('claude', requestBody, userId);
    } catch (err: any) {
      if (err?.code === 'PROFILE_NOT_FOUND' || err?.message?.includes('not found')) {
        res.status(404).json({
          success: false,
          error: 'Profile not found',
        });
        return;
      }

      if (err?.code === 'PROFILE_FORBIDDEN' || err?.message?.includes('does not belong')) {
        res.status(403).json({
          success: false,
          error: 'Forbidden: profile belongs to a different user',
        });
        return;
      }

      // Attempt failure log is handled inside the adapter/service itself
      console.error('[injectClaudeHandler] Injection error:', err);
      res.status(500).json({
        success: false,
        error: err?.message ?? 'Internal server error during injection',
      });
      return;
    }

    if (!result.success) {
      res.status(500).json({
        success: false,
        error: result.error ?? 'Injection failed',
        injection_log_id: result.injection_log_id ?? null,
      });
      return;
    }

    res.status(200).json({
      success: true,
      system_prompt: result.system_prompt,
      token_count: result.token_count,
      injection_log_id: result.injection_log_id,
      ...(result.claude_session_id ? { claude_session_id: result.claude_session_id } : {}),
    });
  } catch (err: any) {
    console.error('[injectClaudeHandler] Unexpected error:', err);
    res.status(500).json({
      success: false,
      error: 'Unexpected internal server error',
    });
  }
}

router.post(
  '/api/inject/claude',
  requireAuth,
  validateBody(ClaudeInjectionRequestSchema),
  injectClaudeHandler
);

export default router;