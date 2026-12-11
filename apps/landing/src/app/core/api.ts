import { HttpErrorResponse } from '@angular/common/http';
import { environment } from '../../environments/environment';

/** Base URL of the Steeze API, without a trailing slash. */
export const API_URL = environment.apiUrl.replace(/\/$/, '');

/** The API wraps every response as `{ success, data, message }`; lists add `meta`. */
export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
  meta?: { page: number; limit: number; total: number; totalPages: number };
}

/** The API's own message for a 4xx, or a plain fallback for anything else. */
export function apiErrorMessage(
  error: unknown,
  fallback = 'Something went wrong on our side. Try again in a moment.'
): string {
  if (!(error instanceof HttpErrorResponse)) {
    return fallback;
  }
  if (error.status === 0) {
    return 'We could not reach Steeze. Check your connection and try again.';
  }
  if (error.status === 429) {
    return 'Too many attempts in a short time. Wait a minute, then try again.';
  }
  const message: unknown = error.error?.message;
  if (error.status < 500) {
    if (Array.isArray(message)) {
      return message.join('. ');
    }
    if (typeof message === 'string' && message) {
      return message;
    }
  }
  return fallback;
}
