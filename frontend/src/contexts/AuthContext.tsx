import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getAccessToken, refreshSession, setAccessToken } from '../lib/api';
import { fetchMeApi, loginApi, logoutApi, registerApi } from '../lib/services';
import type { UserRole, UserSummary } from '../types/domain';

interface AuthContextValue {
  user: UserSummary | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<UserSummary>;
  register: (payload: {
    email: string;
    password: string;
    fullName: string;
    phone?: string;
    role: UserRole.PLAYER | UserRole.OWNER;
    businessName?: string;
    address?: string;
  }) => Promise<UserSummary>;
  logout: () => void;
  updateLocalUser: (patch: Partial<UserSummary>) => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: Readonly<{ children: React.ReactNode }>) {
  // User profile and access token stay strictly in memory (no browser storage writes).
  // Page reloads restore the session via the httpOnly vp_refresh_token cookie.
  const [user, setUser] = useState<UserSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    if (getAccessToken()) {
      try {
        const me = await fetchMeApi();
        setUser(me);
        return;
      } catch {
        setAccessToken(null);
      }
    }
    const refreshed = await refreshSession();
    setUser(refreshed?.user ?? null);
  }, []);

  useEffect(() => {
    let active = true;
    refreshUser().finally(() => {
      if (active) setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, [refreshUser]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await loginApi(email, password);
    setAccessToken(res.accessToken);
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(
    async (payload: {
      email: string;
      password: string;
      fullName: string;
      phone?: string;
      role: UserRole.PLAYER | UserRole.OWNER;
      businessName?: string;
      address?: string;
    }) => {
      const res = await registerApi(payload);
      setAccessToken(res.accessToken);
      setUser(res.user);
      return res.user;
    },
    [],
  );

  const logout = useCallback(() => {
    void logoutApi();
    setAccessToken(null);
    setUser(null);
  }, []);

  const updateLocalUser = useCallback((patch: Partial<UserSummary>) => {
    setUser((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const contextValue = useMemo<AuthContextValue>(
    () => ({ user, isLoading, login, register, logout, updateLocalUser, refreshUser }),
    [user, isLoading, login, register, logout, updateLocalUser, refreshUser],
  );

  return <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
