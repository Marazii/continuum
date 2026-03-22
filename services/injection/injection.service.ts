import { ClaudeAdapter } from './adapters/claude.adapter';
import { ClaudeInjectionRequest, ClaudeInjectionResult } from './types';

export class NotImplementedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NotImplementedError';
  }
}

export class InjectionService {
  private claudeAdapter: ClaudeAdapter;

  constructor() {
    this.claudeAdapter = new ClaudeAdapter();
  }

  /**
   * Routes injection requests to the correct adapter.
   * Currently only 'claude' is implemented; throws NotImplementedError for others.
   */
  async injectToModel(
    targetModel: 'claude' | string,
    request: ClaudeInjectionRequest,
    userId: string
  ): Promise<ClaudeInjectionResult> {
    switch (targetModel.toLowerCase()) {
      case 'claude':
        return this.claudeAdapter.inject(request, userId);
      default:
        throw new NotImplementedError(
          `Injection adapter for model "${targetModel}" is not implemented. Currently supported adapters: claude.`
        );
    }
  }
}