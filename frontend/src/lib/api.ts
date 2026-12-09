import axios, { InternalAxiosRequestConfig } from 'axios';
import type { AuthResponse } from '../types/domain';

export const API_BASE_URL =
  ((import.meta.env?.VITE_API_BASE_URL as string | undefined) || '/api/v1').replace(/\/$/, '');

// Keep access token strictly in memory (never in localStorage/sessionStorage)
// to prevent Browser Storage Poisoning & XSS token exfiltration.
// Persistent sessions are restored safely via the httpOnly vp_refresh_token cookie.
let inMemoryAccessToken: string | null = null;

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  if (inMemoryAccessToken) {
    config.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }
  return config;
});

let refreshPromise: Promise<AuthResponse | null> | null = null;

/**
 * Deduplicated session refresh using the httpOnly vp_refresh_token cookie.
 * Prevents duplicate concurrent refresh calls (e.g. React StrictMode or parallel 401s)
 * from triggering backend refresh-token reuse revocation.
 */
export function refreshSession(): Promise<AuthResponse | null> {
  if (!refreshPromise) {
    refreshPromise = axios
      .post<AuthResponse>(`${API_BASE_URL}/auth/refresh`, {}, { withCredentials: true })
      .then((res) => {
        setAccessToken(res.data.accessToken);
        return res.data;
      })
      .catch(() => {
        setAccessToken(null);
        return null;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error?.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    const status = error?.response?.status;

    // Auto-rotate access token using httpOnly vp_refresh_token cookie on 401
    if (
      status === 401 &&
      original &&
      !original._retry &&
      inMemoryAccessToken &&
      !original.url?.includes('/auth/login') &&
      !original.url?.includes('/auth/refresh') &&
      !original.url?.includes('/auth/logout')
    ) {
      original._retry = true;
      const refreshed = await refreshSession();
      if (refreshed?.accessToken) {
        original.headers.Authorization = `Bearer ${refreshed.accessToken}`;
        return api(original);
      }
    }
    return Promise.reject(error);
  },
);

export function extractApiErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { message?: string; details?: Record<string, string> } | undefined;
    if (data?.message && typeof data.message === 'string') {
      return data.message;
    }
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}
