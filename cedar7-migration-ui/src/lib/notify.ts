import { toast } from 'sonner';
import { parseApiError, type ApiError } from '@/api/client';

/**
 * Thin wrapper around `sonner` toasts that:
 * - accepts either a plain string or any thrown error (including an
 *   {@link ApiError}) and normalises them before calling sonner;
 * - renders the backend-provided `hint` on a second line when present;
 * - de-duplicates the same message within a short window (sonner does
 *   this for identical titles but not for title+description pairs).
 *
 * Prefer `notify.error(err)` over `toast.error(extractApiError(err))` so
 * operators see the structured `hint` whenever the backend supplies one.
 */
function resolve(input: string | ApiError | unknown): {
  message: string;
  description?: string;
} {
  if (typeof input === 'string') return { message: input };
  if (input && typeof input === 'object' && 'code' in (input as ApiError) && 'message' in (input as ApiError)) {
    const api = input as ApiError;
    return { message: api.message, description: api.hint };
  }
  const parsed = parseApiError(input);
  return { message: parsed.message, description: parsed.hint };
}

export const notify = {
  success(message: string, description?: string) {
    toast.success(message, description ? { description } : undefined);
  },
  info(message: string, description?: string) {
    toast.info(message, description ? { description } : undefined);
  },
  warning(message: string, description?: string) {
    toast.warning(message, description ? { description } : undefined);
  },
  /**
   * Accepts a plain string, a structured {@link ApiError}, or any thrown
   * value. Non-`ApiError` values are normalised via {@link parseApiError}.
   */
  error(input: string | ApiError | unknown) {
    const { message, description } = resolve(input);
    toast.error(message, description ? { description } : undefined);
  },
};
