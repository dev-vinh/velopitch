import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { fetchMeApi, loginApi, logoutApi, registerApi } from '../lib/services';
import type { UserSummary } from '../types/domain';

const USER_STORAGE_KEY = 'vp_user';

interface AuthContextValue {
  user: UserSummary | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<UserSummary>;
  register: (payload: {
    email: string;
    password: string;
    fullName: string;
    phone?: string;
    role: 'PLAYER' | 'OWNER';
    businessName?: string;
    address?: string;
  }) => Promise<UserSummary>;
  logout: () => void;
  updateLocalUser: (patch: Partial<UserSummary>) => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSummary | null>(() => {
    try {
      // Remove any legacy demo keys from prior dev sessions
      localStorage.removeItem('demoUser');
      const token = localStorage.getItem('accessToken');
      if (token?.startsWith('demo-')) {
        localStorage.removeItem('accessToken');
        localStorage.removeItem(USER_STORAGE_KEY);
        return null;
      }
      const saved = localStorage.getItem(USER_STORAGE_KEY);
      if (saved && token) return JSON.parse(saved) as UserSummary;
    } catch {
      // ignore storage errors
    }
    return null;
  });
  const [isLoading, setIsLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const token = localStorage.getItem('accessToken');
    if (!token) {
      setUser(null);
      return;
    }
    try {
      const me = await fetchMeApi();
      setUser(me);
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(me));
    } catch {
      localStorage.removeItem('accessToken');
      localStorage.removeItem(USER_STORAGE_KEY);
      setUser(null);
    }
  }, []);

  useEffect(() => {
    refreshUser().finally(() => setIsLoading(false));
  }, [refreshUser]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await loginApi(email, password);
    localStorage.setItem('accessToken', res.accessToken);
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(res.user));
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(
    async (payload: {
      email: string;
      password: string;
      fullName: string;
      phone?: string;
      role: 'PLAYER' | 'OWNER';
      businessName?: string;
      address?: string;
    }) => {
      const res = await registerApi(payload);
      localStorage.setItem('accessToken', res.accessToken);
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(res.user));
      setUser(res.user);
      return res.user;
    },
    [],
  );

  const logout = useCallback(() => {
    void logoutApi();
    localStorage.removeItem('accessToken');
    localStorage.removeItem(USER_STORAGE_KEY);
    setUser(null);
  }, []);

  const updateLocalUser = useCallback((patch: Partial<UserSummary>) => {
    setUser((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, ...patch };
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(updated));
      return updated;
    });
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, isLoading, login, register, logout, updateLocalUser, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
