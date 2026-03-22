lib/onboarding/api.ts
import { ExtractionJob, ConnectedModel, ConnectModelFormValues } from './types';

const BASE = '/api';

export interface ApiError {
  message: string;
  status: number;
}

async function request<T>(
  path: string,
  options: RequestInit,
  token?: string
): Promise<T> {
  const headers: HeadersInit = {
    ...(options.headers as Record<string, string>),
  };

  // Don't set Content-Type for FormData — browser sets it with boundary
  const isFormData = options.body instanceof FormData;
  if (!isFormData) {
    (headers as Record<string, string>)['Content-Type'] = 'application/json';
  }

  if (token) {
    (headers as Record<string, string>)['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${BASE}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let message = `Request failed with status ${response.status}`;
    try {
      const errorBody = await response.json();
      if (errorBody?.message) {
        message = errorBody.message;
      } else if (errorBody?.error) {
        message = errorBody.error;
      }
    } catch {
      // Could not parse error JSON; use default message
    }
    const error: ApiError = { message, status: response.status };
    throw error;
  }

  // Handle empty responses (e.g. 204 No Content)
  const contentType = response.headers.get('content-type');
  if (
    response.status === 204 ||
    !contentType ||
    !contentType.includes('application/json')
  ) {
    return undefined as unknown as T;
  }

  return response.json() as Promise<T>;
}

export async function registerUser(params: {
  name: string;
  email: string;
  password: string;
}): Promise<{ userId: string; token: string }> {
  const data = await request<{ user: { id: string; userId?: string }; token: string }>(
    '/auth/register',
    {
      method: 'POST',
      body: JSON.stringify(params),
    }
  );

  return {
    userId: data.user?.userId ?? data.user?.id,
    token: data.token,
  };
}

export async function loginUser(params: {
  email: string;
  password: string;
}): Promise<{ userId: string; token: string }> {
  const data = await request<{ user: { id: string; userId?: string }; token: string }>(
    '/auth/login',
    {
      method: 'POST',
      body: JSON.stringify(params),
    }
  );

  return {
    userId: data.user?.userId ?? data.user?.id,
    token: data.token,
  };
}

export async function connectModel(
  params: ConnectModelFormValues & { userId: string },
  token: string
): Promise<ConnectedModel> {
  const { userId, modelType, displayName } = params;

  const data = await request<ConnectedModel>(
    '/connected_models',
    {
      method: 'POST',
      body: JSON.stringify({
        userId,
        modelType,
        config: {
          displayName,
        },
      }),
    },
    token
  );

  return data;
}

export async function uploadExport(
  file: File,
  userId: string,
  token: string
): Promise<{ jobId: string }> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('userId', userId);

  const data = await request<{ jobId: string }>(
    '/extract',
    {
      method: 'POST',
      body: formData,
    },
    token
  );

  return data;
}

export async function getExtractionStatus(
  jobId: string,
  token: string
): Promise<ExtractionJob> {
  const data = await request<ExtractionJob>(
    `/extract/${encodeURIComponent(jobId)}/status`,
    {
      method: 'GET',
    },
    token
  );

  return data;
}

export async function getProfile(
  userId: string,
  token: string
): Promise<{ profile: Record<string, unknown>; profileId: string }> {
  const data = await request<{ profile: Record<string, unknown>; profileId: string }>(
    `/profiles/${encodeURIComponent(userId)}`,
    {
      method: 'GET',
    },
    token
  );

  return data;
}