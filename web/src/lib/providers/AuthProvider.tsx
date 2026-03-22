'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api, ApiError } from '@/lib/api-client';
import type { AuthResponse, SafeUser } from '@/lib/types/auth';

// ---------------------------------------------------------------------------
// Context shape
// ---------------------------------------------------------------------------

interface AuthContextValue {
  user: SafeUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, displayName?: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshToken: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SafeUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // --- Bootstrap: validate existing tokens on mount ---
  useEffect(() => {
    const token = api.tokens.get();
    if (!token) {
      setIsLoading(false);
      return;
    }

    api
      .get<{ user: SafeUser }>('/api/auth/me')
      .then((data) => setUser(data.user))
      .catch(() => {
        api.tokens.clear();
      })
      .finally(() => setIsLoading(false));
  }, []);

  // --- Login ---
  const login = useCallback(async (email: string, password: string) => {
    const data = await api.post<AuthResponse>('/api/auth/login', { email, password });
    api.tokens.set(data.accessToken, data.refreshToken);
    setUser(data.user);
  }, []);

  // --- Register ---
  const register = useCallback(
    async (email: string, password: string, displayName?: string) => {
      await api.post('/api/auth/register', {
        email,
        password,
        display_name: displayName,
      });
      // Auto-login after registration
      await login(email, password);
    },
    [login],
  );

  // --- Logout ---
  const logout = useCallback(async () => {
    try {
      await api.post('/api/auth/logout');
    } catch (err) {
      // Ignore errors — we still clear local state
      if (!(err instanceof ApiError)) throw err;
    } finally {
      api.tokens.clear();
      setUser(null);
      window.location.href = '/login';
    }
  }, []);

  // --- Refresh ---
  const refreshToken = useCallback(async () => {
    const refresh = api.tokens.getRefresh();
    if (!refresh) throw new Error('No refresh token available');

    const data = await api.post<AuthResponse>('/api/auth/refresh', {
      refreshToken: refresh,
    });
    api.tokens.set(data.accessToken, data.refreshToken);
    setUser(data.user);
  }, []);

  // --- Memoised value ---
  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: user !== null,
      isLoading,
      login,
      register,
      logout,
      refreshToken,
    }),
    [user, isLoading, login, register, logout, refreshToken],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an <AuthProvider>');
  }
  return ctx;
}
