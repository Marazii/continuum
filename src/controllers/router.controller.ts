import { Request, Response, NextFunction } from 'express';
import { ModelRouterService } from '../services/router/model-router.service';
import { RouterSuggestRequest, RouterSuggestResponse } from '../services/router/model-router.types';

export class RouterController {
  constructor(private modelRouterService: ModelRouterService) {}

  suggestModels = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = (req as any).user?.id || (req as any).user?.userId;

      if (!userId) {
        res.status(401).json({
          error: 'Unauthorized',
          message: 'Authentication required',
        });
        return;
      }

      const body = req.body as Partial<RouterSuggestRequest>;

      // Validate required fields
      if (!body.task_description) {
        res.status(400).json({
          error: 'Validation Error',
          message: 'task_description is required',
        });
        return;
      }

      if (typeof body.task_description !== 'string') {
        res.status(400).json({
          error: 'Validation Error',
          message: 'task_description must be a string',
        });
        return;
      }

      const trimmedDescription = body.task_description.trim();

      if (trimmedDescription.length < 1) {
        res.status(400).json({
          error: 'Validation Error',
          message: 'task_description must not be empty',
        });
        return;
      }

      if (trimmedDescription.length > 2000) {
        res.status(400).json({
          error: 'Validation Error',
          message: 'task_description must not exceed 2000 characters',
        });
        return;
      }

      // Validate optional persona_id
      if (body.persona_id !== undefined && body.persona_id !== null) {
        if (typeof body.persona_id !== 'string' || body.persona_id.trim().length === 0) {
          res.status(400).json({
            error: 'Validation Error',
            message: 'persona_id must be a non-empty string if provided',
          });
          return;
        }
      }

      // Validate optional top_k
      let topK: number | undefined;
      if (body.top_k !== undefined && body.top_k !== null) {
        if (typeof body.top_k !== 'number' || !Number.isInteger(body.top_k)) {
          res.status(400).json({
            error: 'Validation Error',
            message: 'top_k must be an integer if provided',
          });
          return;
        }

        if (body.top_k < 1) {
          res.status(400).json({
            error: 'Validation Error',
            message: 'top_k must be at least 1',
          });
          return;
        }

        if (body.top_k > 10) {
          res.status(400).json({
            error: 'Validation Error',
            message: 'top_k must not exceed 10',
          });
          return;
        }

        topK = body.top_k;
      }

      const request: RouterSuggestRequest = {
        task_description: trimmedDescription,
        ...(body.persona_id !== undefined && body.persona_id !== null
          ? { persona_id: body.persona_id.trim() }
          : {}),
        ...(topK !== undefined ? { top_k: topK } : {}),
      };

      const response: RouterSuggestResponse = await this.modelRouterService.suggestModels(
        userId,
        request
      );

      res.status(200).json(response);
    } catch (error: any) {
      if (error.message === 'Persona not found or does not belong to user') {
        res.status(404).json({
          error: 'Not Found',
          message: error.message,
        });
        return;
      }

      if (error.message === 'No active connected models found') {
        res.status(200).json({
          detected_task_type: 'unknown',
          task_description_summary: (req.body?.task_description || '').slice(0, 120).trim(),
          ranked_models: [],
          total_connected_models: 0,
          persona_id: req.body?.persona_id || null,
          evaluated_at: new Date().toISOString(),
        } as RouterSuggestResponse);
        return;
      }

      next(error);
    }
  };
}

export function createRouterController(modelRouterService: ModelRouterService): RouterController {
  return new RouterController(modelRouterService);
}