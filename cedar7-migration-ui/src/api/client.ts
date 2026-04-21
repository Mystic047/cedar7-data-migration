import axios, { AxiosError } from 'axios';
import { keycloak } from '@/auth/keycloak';

const baseURL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:3000/api/v1';

export const apiClient = axios.create({ baseURL, timeout: 30000 });

apiClient.interceptors.request.use(async (config) => {
  try {
    if (keycloak?.token) {
      // Refresh if near expiry
      await keycloak.updateToken(30).catch(() => undefined);
      config.headers = config.headers ?? {};
      (config.headers as Record<string, string>).Authorization = `Bearer ${keycloak.token}`;
    }
  } catch {
    // swallow — request will fail normally
  }
  return config;
});

// Response interceptor: on 401 try a refresh first, else redirect to Keycloak login.
let redirecting = false;
apiClient.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    const status = error.response?.status;
    if (status === 401 && !redirecting) {
      try {
        const refreshed = await keycloak?.updateToken(60);
        if (refreshed && error.config) {
          (error.config.headers as Record<string, string>).Authorization = `Bearer ${keycloak.token}`;
          return apiClient.request(error.config);
        }
      } catch {
        // fall through to login
      }
      redirecting = true;
      try {
        await keycloak?.login();
      } catch {
        window.location.reload();
      }
    }
    return Promise.reject(error);
  },
);

export function extractApiError(err: unknown): string {
  if (err instanceof AxiosError) {
    const data = err.response?.data as { message?: string | string[] } | undefined;
    if (Array.isArray(data?.message)) return data!.message.join(', ');
    if (typeof data?.message === 'string') return data.message;
    return err.message;
  }
  return err instanceof Error ? err.message : String(err);
}

/**
 * Structured error type surfaced to UI components. Includes HTTP status code,
 * an optional machine-readable `code`, a human `message`, and an optional
 * `hint` that the backend can return to suggest remediation.
 */
export interface ApiError {
  status: number;
  code: string;
  message: string;
  hint?: string;
  /** Raw payload the backend returned (for debugging). */
  raw?: unknown;
}

/**
 * Parse any thrown value into a structured {@link ApiError}. Prefer this over
 * {@link extractApiError} when you need to branch on status or show hints.
 * Falls back to a synthetic error for non-axios exceptions so the caller
 * never needs a null check.
 */
export function parseApiError(err: unknown): ApiError {
  if (err instanceof AxiosError) {
    const status = err.response?.status ?? 0;
    const data = err.response?.data as
      | {
          message?: string | string[];
          code?: string;
          hint?: string;
          statusCode?: number;
        }
      | undefined;
    const rawMessage = data?.message;
    const message = Array.isArray(rawMessage)
      ? rawMessage.join(', ')
      : typeof rawMessage === 'string'
        ? rawMessage
        : err.message || 'Request failed';

    const code =
      data?.code ??
      (status === 401
        ? 'UNAUTHENTICATED'
        : status === 403
          ? 'FORBIDDEN'
          : status === 404
            ? 'NOT_FOUND'
            : status === 409
              ? 'CONFLICT'
              : status === 422
                ? 'VALIDATION_ERROR'
                : status >= 500
                  ? 'SERVER_ERROR'
                  : status === 0
                    ? 'NETWORK_ERROR'
                    : 'REQUEST_FAILED');

    return { status, code, message, hint: data?.hint, raw: data };
  }
  const message = err instanceof Error ? err.message : String(err);
  return { status: 0, code: 'CLIENT_ERROR', message };
}
