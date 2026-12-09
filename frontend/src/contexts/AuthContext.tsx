import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { DEMO_USERS } from '../lib/mockStore';
import { fetchMeApi, loginApi, logoutApi, registerApi } from '../lib/services';
import type { UserRole, UserSummary } from '../types/domain';

interface AuthContextValue {
  user: UserSummary | null;
  isLoading: boolean;
  isDemoMode: boolean;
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
  loginAsDemo: (role: UserRole) => UserSummary;
  logout: () => void;
  updateLocalUser: (patch: Partial<UserSummary>) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSummary | null>(() => {
    try {
      const saved = localStorage.getItem('demoUser');
      if (saved) return JSON.parse(saved) as UserSummary;
    } catch {
      // ignore storage errors
    }
    return null;
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => {
    const token = localStorage.getItem('accessToken');
    return Boolean(token?.startsWith('demo-'));
  });

  useEffect(() => {
    const token = localStorage.getItem('accessToken');
    if (!token) {
      setIsLoading(false);
      return;
    }
    if (token.startsWith('demo-')) {
      setIsDemoMode(true);
      setIsLoading(false);
      return;
    }
    fetchMeApi()
      .then((me) => {
        setUser(me);
        localStorage.setItem('demoUser', JSON.stringify(me));
      })
      .catch(() => {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('demoUser');
        setUser(null);
      })
      .finally(() => setIsLoading(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await loginApi(email, password);
    localStorage.setItem('accessToken', res.accessToken);
    localStorage.setItem('demoUser', JSON.stringify(res.user));
    setIsDemoMode(res.accessToken.startsWith('demo-'));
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
      localStorage.setItem('demoUser', JSON.stringify(res.user));
      setIsDemoMode(res.accessToken.startsWith('demo-'));
      setUser(res.user);
      return res.user;
    },
    [],
  );

  const loginAsDemo = useCallback((role: UserRole) => {
    const demoUser = { ...DEMO_USERS[role] };
    localStorage.setItem('accessToken', `demo-${role.toLowerCase()}`);
    localStorage.setItem('demoUser', JSON.stringify(demoUser));
    setIsDemoMode(true);
    setUser(demoUser);
    return demoUser;
  }, []);

  const logout = useCallback(() => {
    void logoutApi();
    localStorage.removeItem('accessToken');
    localStorage.removeItem('demoUser');
    setIsDemoMode(false);
    setUser(null);
  }, []);

  const updateLocalUser = useCallback((patch: Partial<UserSummary>) => {
    setUser((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, ...patch };
      localStorage.setItem('demoUser', JSON.stringify(updated));
      return updated;
    });
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, isLoading, isDemoMode, login, register, loginAsDemo, logout, updateLocalUser }}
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
