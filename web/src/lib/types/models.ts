export type AIModel = 'chatgpt' | 'claude' | 'gemini' | 'perplexity';

export interface ConnectedModel {
  id: string;
  model: AIModel;
  display_name: string;
  connection_method: 'oauth' | 'api_key';
  api_key_last4?: string;
  status: 'connected' | 'disconnected' | 'syncing' | 'error';
  last_sync_at?: string;
  elements_synced: number;
  created_at: string;
}

export const MODEL_META: Record<AIModel, { name: string; color: string; logo: string }> = {
  chatgpt: { name: 'ChatGPT', color: '#10A37F', logo: '/models/chatgpt.svg' },
  claude: { name: 'Claude', color: '#D97757', logo: '/models/claude.svg' },
  gemini: { name: 'Gemini', color: '#4285F4', logo: '/models/gemini.svg' },
  perplexity: { name: 'Perplexity', color: '#20B8CD', logo: '/models/perplexity.svg' },
};
