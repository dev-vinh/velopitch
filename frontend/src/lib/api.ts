import axios, { InternalAxiosRequestConfig } from 'axios';

export const API_BASE_URL =
  ((import.meta.env?.VITE_API_BASE_URL as string | undefined) || '/api/v1').replace(/\/$/, '');

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('accessToken') : null;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let refreshPromise: Promise<string | null> | null = null;

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error?.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    const status = error?.response?.status;
    const token = typeof localStorage !== 'undefined' ? localStorage.getItem('accessToken') : null;

    // Auto-rotate access token using httpOnly vp_refresh_token cookie on 401
    if (
      status === 401 &&
      original &&
      !original._retry &&
      token &&
      !original.url?.includes('/auth/login') &&
      !original.url?.includes('/auth/refresh') &&
      !original.url?.includes('/auth/logout')
    ) {
      original._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = axios
            .post<{ accessToken: string }>(`${API_BASE_URL}/auth/refresh`, {}, { withCredentials: true })
            .then((res) => {
              const newToken = res.data.accessToken;
              localStorage.setItem('accessToken', newToken);
              return newToken;
            })
            .catch(() => {
              localStorage.removeItem('accessToken');
              localStorage.removeItem('vp_user');
              return null;
            })
            .finally(() => {
              refreshPromise = null;
            });
        }
        const nextToken = await refreshPromise;
        if (nextToken) {
          original.headers.Authorization = `Bearer ${nextToken}`;
          return api(original);
        }
      } catch {
        // fall through to reject original error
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
