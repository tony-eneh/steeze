import { HttpErrorResponse } from '@angular/common/http';

/**
 * The message to show for a failed API call. The API answers errors as
 * `{ success: false, message, statusCode }`; network failures have status 0.
 */
export function readApiError(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return 'Cannot reach the Steeze API. Check your connection and try again.';
    }

    const body = error.error as { message?: unknown } | string | null;
    if (typeof body === 'string' && body.trim()) {
      return body;
    }
    if (body && typeof body === 'object') {
      const message = body.message;
      if (Array.isArray(message) && message.length) {
        return message.join(', ');
      }
      if (typeof message === 'string' && message.trim()) {
        return message;
      }
    }
    if (error.status === 403) {
      return 'You do not have permission to do that.';
    }
  }

  return fallback;
}
