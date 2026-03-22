import { db } from '../lib/db';
import { PropagationResult } from '../types/contextEdit';
import { LMEFProfile } from '../types/lmef';

interface ConnectedModel {
  id: string;
  userId: string;
  provider: 'claude' | 'gemini' | string;
  credentials: string;
  isActive: boolean;
}

type AdapterFn = (
  model: ConnectedModel,
  profile: LMEFProfile
) => Promise<PropagationResult>;

function resolveAdapter(provider: string): AdapterFn | null {
  if (provider === 'claude') {
    return async (model: ConnectedModel, profile: LMEFProfile): Promise<PropagationResult> => {
      const { propagateToModel } = await import('../adapters/claude');
      return propagateToModel(model, profile);
    };
  }

  if (provider === 'gemini') {
    return async (model: ConnectedModel, profile: LMEFProfile): Promise<PropagationResult> => {
      const { propagateToModel } = await import('../adapters/gemini');
      return propagateToModel(model, profile);
    };
  }

  return null;
}

export async function propagateToAllModels(
  userId: string,
  updatedProfile: LMEFProfile
): Promise<PropagationResult[]> {
  let activeModels: ConnectedModel[] = [];

  try {
    const result = await db.query(
      `SELECT id, user_id AS "userId", provider, credentials, is_active AS "isActive"
       FROM connected_models
       WHERE user_id = $1 AND is_active = true`,
      [userId]
    );
    activeModels = result.rows as ConnectedModel[];
  } catch (err) {
    console.error('[propagationService] Failed to query connected_models:', err);
    return [];
  }

  if (activeModels.length === 0) {
    return [];
  }

  const tasks: Array<{
    model: ConnectedModel;
    adapterFn: AdapterFn | null;
  }> = activeModels.map((model) => ({
    model,
    adapterFn: resolveAdapter(model.provider),
  }));

  const settled = await Promise.allSettled(
    tasks.map(({ model, adapterFn }) => {
      if (!adapterFn) {
        console.warn(
          `[propagationService] Unsupported provider "${model.provider}" for connectedModelId=${model.id}`
        );
        const unsupportedResult: PropagationResult = {
          connectedModelId: model.id,
          provider: model.provider,
          success: false,
          error: 'unsupported_provider',
        };
        return Promise.resolve(unsupportedResult);
      }

      return adapterFn(model, updatedProfile).catch((err: unknown) => {
        const message =
          err instanceof Error ? err.message : String(err);
        console.error(
          `[propagationService] Adapter error for provider="${model.provider}" connectedModelId=${model.id}:`,
          message
        );
        const failedResult: PropagationResult = {
          connectedModelId: model.id,
          provider: model.provider,
          success: false,
          error: message,
        };
        return failedResult;
      });
    })
  );

  const results: PropagationResult[] = settled.map((outcome, index) => {
    const model = tasks[index].model;

    if (outcome.status === 'fulfilled') {
      return outcome.value;
    }

    // Promise.allSettled should not reject here because we catch inside,
    // but handle defensively just in case.
    const reason =
      outcome.reason instanceof Error
        ? outcome.reason.message
        : String(outcome.reason);

    console.error(
      `[propagationService] Unexpected rejection for connectedModelId=${model.id}:`,
      reason
    );

    return {
      connectedModelId: model.id,
      provider: model.provider,
      success: false,
      error: reason,
    };
  });

  return results;
}