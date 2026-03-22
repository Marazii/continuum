import { MigrationDiff, MigrationProgressEvent, MigrationRecord } from '@/types/migrate';

export class MigrateApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'MigrateApiError';
    this.status = status;
    this.code = code;
  }
}

function getToken(): string | null {
  if (typeof window === 'undefined') return null;

  // Try localStorage first
  const localToken = localStorage.getItem('token') || localStorage.getItem('authToken') || localStorage.getItem('jwt');
  if (localToken) return localToken;

  // Try cookies
  const cookies = document.cookie.split(';');
  for (const cookie of cookies) {
    const [name, value] = cookie.trim().split('=');
    if (name === 'token' || name === 'authToken' || name === 'jwt') {
      return decodeURIComponent(value);
    }
  }

  return null;
}

function buildHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  const token = getToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  return headers;
}

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let code = 'UNKNOWN_ERROR';
    let message = `HTTP error ${response.status}`;

    try {
      const errorBody = await response.json();
      message = errorBody.message || errorBody.error || message;
      code = errorBody.code || `HTTP_${response.status}`;
    } catch {
      // Could not parse error body; use defaults
    }

    throw new MigrateApiError(message, response.status, code);
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new MigrateApiError('Failed to parse response JSON', response.status, 'PARSE_ERROR');
  }
}

export async function fetchMigrationDiff(
  sourceProfileId: string,
  targetModel: string
): Promise<MigrationDiff> {
  const params = new URLSearchParams({
    sourceProfileId,
    targetModel,
  });

  const response = await fetch(`/api/migrations/diff?${params.toString()}`, {
    method: 'GET',
    headers: buildHeaders(),
  });

  return handleResponse<MigrationDiff>(response);
}

export async function executeMigration(
  sourceProfileId: string,
  targetModel: string
): Promise<{ migrationId: string }> {
  const response = await fetch('/api/migrations/execute', {
    method: 'POST',
    headers: buildHeaders(),
    body: JSON.stringify({ sourceProfileId, targetModel }),
  });

  return handleResponse<{ migrationId: string }>(response);
}

export async function fetchMigrationHistory(): Promise<MigrationRecord[]> {
  const response = await fetch('/api/migrations/history', {
    method: 'GET',
    headers: buildHeaders(),
  });

  return handleResponse<MigrationRecord[]>(response);
}

export async function fetchMigrationStatus(migrationId: string): Promise<MigrationProgressEvent> {
  const response = await fetch(`/api/migrations/${encodeURIComponent(migrationId)}/status`, {
    method: 'GET',
    headers: buildHeaders(),
  });

  return handleResponse<MigrationProgressEvent>(response);
}

export function createMigrationStatusSSE(
  migrationId: string,
  onEvent: (event: MigrationProgressEvent) => void,
  onError: (err: Event) => void
): () => void {
  const token = getToken();
  const url = new URL(
    `/api/migrations/${encodeURIComponent(migrationId)}/status/stream`,
    window.location.origin
  );

  if (token) {
    url.searchParams.set('token', token);
  }

  const eventSource = new EventSource(url.toString());

  eventSource.onmessage = (event: MessageEvent) => {
    try {
      const parsed = JSON.parse(event.data as string) as MigrationProgressEvent;
      onEvent(parsed);

      // Auto-close SSE once migration reaches a terminal state
      if (parsed.status === 'completed' || parsed.status === 'failed') {
        eventSource.close();
      }
    } catch {
      // Ignore unparseable messages
    }
  };

  eventSource.addEventListener('migration_progress', (event: Event) => {
    const messageEvent = event as MessageEvent;
    try {
      const parsed = JSON.parse(messageEvent.data as string) as MigrationProgressEvent;
      onEvent(parsed);

      if (parsed.status === 'completed' || parsed.status === 'failed') {
        eventSource.close();
      }
    } catch {
      // Ignore unparseable messages
    }
  });

  eventSource.onerror = (err: Event) => {
    onError(err);
    // Close the EventSource on error to prevent reconnect loops
    // The caller is responsible for implementing fallback polling
    eventSource.close();
  };

  // Return cleanup function
  return () => {
    eventSource.close();
  };
}