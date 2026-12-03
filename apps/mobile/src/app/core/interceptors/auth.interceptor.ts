import {
  HttpErrorResponse,
  HttpInterceptorFn,
  HttpRequest
} from '@angular/common/http';
import { inject } from '@angular/core';
import { throwError } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';
import { AuthService } from '../services/auth.service';
import { SKIP_AUTH_REFRESH } from '../http/http-context';

/**
 * Attaches the access token. Access tokens last 15 minutes, so a 401 on an
 * authenticated request refreshes the session once (concurrent requests
 * share that refresh) and retries with the new token. When the refresh token
 * is refused, AuthService signs out and opens the login page.
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  const token = auth.getAccessToken();

  // A caller that set its own header (signing out with the old token) keeps it.
  const sendsOwnToken = request.headers.has('Authorization');
  const outgoing =
    token && !sendsOwnToken ? withToken(request, token) : request;

  return next(outgoing).pipe(
    catchError((error: unknown) => {
      const canRetry =
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        !!token &&
        !sendsOwnToken &&
        !request.context.get(SKIP_AUTH_REFRESH) &&
        auth.canRefresh();

      if (!canRetry) {
        return throwError(() => error);
      }

      // Another request refreshed the session while this one was in flight.
      const current = auth.getAccessToken();
      if (current && current !== token) {
        return next(withToken(request, current));
      }

      return auth.refreshAccessToken().pipe(
        // The original 401 is what the caller understands, not the refresh's.
        catchError(() => throwError(() => error)),
        switchMap((freshToken) => next(withToken(request, freshToken)))
      );
    })
  );
};

function withToken<T>(request: HttpRequest<T>, token: string): HttpRequest<T> {
  return request.clone({
    setHeaders: { Authorization: `Bearer ${token}` }
  });
}
