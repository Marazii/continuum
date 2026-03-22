import { InventoryResponse, ConsentTimelineResponse, EditElementPayload, EditElementResponse, ContextElement } from './types';

const BASE = '/api';

function authHeaders(): HeadersInit {
  const token =
    typeof document !== 'undefined'
      ? document.cookie.match(/auth_token=([^;]+)/)?.[1] ??
        localStorage.getItem('auth_token') ?? ''
      : '';
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

async function handleResponse<T>(response: Response): Promise<T> {
  if (response.ok) {
    if (response.status === 204) {
      return undefined as unknown as T;
    }
    return response.json() as Promise<T>;
  }

  let message = `Request failed with status ${response.status}`;
  try {
    const body = await response.json();
    if (body && typeof body.message === 'string') {
      message = body.message;
    }
  } catch {
    // ignore JSON parse errors; use default message
  }
  throw new Error(message);
}

export async function fetchInventory(): Promise<InventoryResponse> {
  const response = await fetch(`${BASE}/context/inventory`, {
    method: 'GET',
    headers: authHeaders(),
  });
  return handleResponse<InventoryResponse>(response);
}

export async function editElement(
  elementId: string,
  payload: EditElementPayload
): Promise<EditElementResponse> {
  const response = await fetch(`${BASE}/context/${encodeURIComponent(elementId)}`, {
    method: 'PUT',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  return handleResponse<EditElementResponse>(response);
}

export async function deleteElement(elementId: string): Promise<void> {
  const response = await fetch(`${BASE}/context/${encodeURIComponent(elementId)}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  return handleResponse<void>(response);
}

export async function redactElement(elementId: string): Promise<ContextElement> {
  const response = await fetch(`${BASE}/context/${encodeURIComponent(elementId)}/redact`, {
    method: 'POST',
    headers: authHeaders(),
  });
  return handleResponse<ContextElement>(response);
}

export async function fetchConsentTimeline(): Promise<ConsentTimelineResponse> {
  const response = await fetch(`${BASE}/consent/timeline`, {
    method: 'GET',
    headers: authHeaders(),
  });
  return handleResponse<ConsentTimelineResponse>(response);
}

export async function fetchSensitivity(): Promise<{ flags: import('./types').SensitivityFlag[] }> {
  const response = await fetch(`${BASE}/context/sensitivity`, {
    method: 'GET',
    headers: authHeaders(),
  });
  return handleResponse<{ flags: import('./types').SensitivityFlag[] }>(response);
}