import { getSession } from "next-auth/react";

export function getAuthHeaders(): Record<string, string> {
  if (typeof window === "undefined") {
    return {};
  }

  const token =
    localStorage.getItem("auth_token") ||
    localStorage.getItem("access_token") ||
    localStorage.getItem("token");

  if (token) {
    return { Authorization: `Bearer ${token}` };
  }

  const cookieToken = getCookieToken();
  if (cookieToken) {
    return { Authorization: `Bearer ${cookieToken}` };
  }

  return {};
}

function getCookieToken(): string | null {
  if (typeof document === "undefined") {
    return null;
  }

  const cookies = document.cookie.split(";").map((c) => c.trim());

  const tokenCookieNames = [
    "auth_token",
    "access_token",
    "token",
    "next-auth.session-token",
    "__Secure-next-auth.session-token",
  ];

  for (const name of tokenCookieNames) {
    const cookie = cookies.find((c) => c.startsWith(`${name}=`));
    if (cookie) {
      return cookie.split("=").slice(1).join("=") || null;
    }
  }

  return null;
}

interface FetchOptions extends RequestInit {
  skipAuth?: boolean;
}

export async function apiFetch<T = unknown>(
  path: string,
  options: FetchOptions = {}
): Promise<T> {
  const { skipAuth = false, headers: customHeaders = {}, ...rest } = options;

  const authHeaders = skipAuth ? {} : getAuthHeaders();

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...authHeaders,
    ...(customHeaders as Record<string, string>),
  };

  const url = path.startsWith("http") ? path : path;

  const response = await fetch(url, {
    ...rest,
    headers,
  });

  if (!response.ok) {
    let errorMessage = `HTTP error ${response.status}: ${response.statusText}`;
    try {
      const errorBody = await response.json();
      if (errorBody.message) {
        errorMessage = errorBody.message;
      } else if (errorBody.error) {
        errorMessage = errorBody.error;
      }
    } catch {
      // ignore JSON parse errors for error body
    }
    throw new Error(errorMessage);
  }

  const contentType = response.headers.get("Content-Type") ?? "";
  if (contentType.includes("application/json")) {
    return response.json() as Promise<T>;
  }

  return response as unknown as T;
}

export async function apiGet<T = unknown>(
  path: string,
  options: FetchOptions = {}
): Promise<T> {
  return apiFetch<T>(path, { ...options, method: "GET" });
}

export async function apiPost<T = unknown>(
  path: string,
  body: unknown,
  options: FetchOptions = {}
): Promise<T> {
  return apiFetch<T>(path, {
    ...options,
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function apiPut<T = unknown>(
  path: string,
  body: unknown,
  options: FetchOptions = {}
): Promise<T> {
  return apiFetch<T>(path, {
    ...options,
    method: "PUT",
    body: JSON.stringify(body),
  });
}

export async function apiPatch<T = unknown>(
  path: string,
  body: unknown,
  options: FetchOptions = {}
): Promise<T> {
  return apiFetch<T>(path, {
    ...options,
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export async function apiDelete<T = unknown>(
  path: string,
  options: FetchOptions = {}
): Promise<T> {
  return apiFetch<T>(path, { ...options, method: "DELETE" });
}

export async function apiFetchBlob(
  path: string,
  options: FetchOptions = {}
): Promise<Blob> {
  const { skipAuth = false, headers: customHeaders = {}, ...rest } = options;

  const authHeaders = skipAuth ? {} : getAuthHeaders();

  const headers: Record<string, string> = {
    ...authHeaders,
    ...(customHeaders as Record<string, string>),
  };

  const response = await fetch(path, {
    ...rest,
    headers,
  });

  if (!response.ok) {
    let errorMessage = `HTTP error ${response.status}: ${response.statusText}`;
    try {
      const errorBody = await response.json();
      if (errorBody.message) {
        errorMessage = errorBody.message;
      } else if (errorBody.error) {
        errorMessage = errorBody.error;
      }
    } catch {
      // ignore JSON parse errors for error body
    }
    throw new Error(errorMessage);
  }

  return response.blob();
}

export default apiFetch;