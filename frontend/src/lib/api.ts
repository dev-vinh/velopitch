import axios, { InternalAxiosRequestConfig } from 'axios';

export const api = axios.create({
  baseURL: '/api/v1',
  withCredentials: true,
  timeout: 4500,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('accessToken');
  if (token && !token.startsWith('demo-')) {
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

    // Auto-rotate access token using httpOnly refresh_token cookie on 401
    if (
      status === 401 &&
      original &&
      !original._retry &&
      token &&
      !token.startsWith('demo-') &&
      !original.url?.includes('/auth/login') &&
      !original.url?.includes('/auth/refresh')
    ) {
      original._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = axios
            .post<{ accessToken: string }>('/api/v1/auth/refresh', {}, { withCredentials: true })
            .then((res) => {
              const newToken = res.data.accessToken;
              localStorage.setItem('accessToken', newToken);
              return newToken;
            })
            .catch(() => null)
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
        // fall through
      }
    }
    return Promise.reject(error);
  },
);

function isRealBackendApiError(data: unknown): boolean {
  return (
    typeof data === 'object' &&
    data !== null &&
    'code' in data &&
    typeof (data as { code?: unknown }).code === 'string' &&
    'message' in data
  );
}

/**
 * Determine whether a failed API call should fall back to local mock store.
 * Never swallows real backend business/validation errors (ApiError JSON with 400/403/409/422).
 * Properly handles Vite dev proxy 500 (empty body when backend port 8080 is offline).
 */
export function shouldFallbackToMock(err: unknown): boolean {
  const token = typeof localStorage !== 'undefined' ? localStorage.getItem('accessToken') : null;
  if (token && token.startsWith('demo-')) {
    return true;
  }
  if (!axios.isAxiosError(err)) {
    return false;
  }
  if (!err.response) {
    return true;
  }
  const { status, data } = err.response;
  if (status === 404 || status === 405 || status === 501 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  if (status === 500 && !isRealBackendApiError(data)) {
    return true;
  }
  return false;
}
