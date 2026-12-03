import { inject } from '@angular/core';
import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { catchError, switchMap, throwError } from 'rxjs';
import { TokenService } from '../services/token.service';
import { AuthService } from '../services/auth.service';
import { environment } from '../../../environments/environment';

/** Auth calls whose 401 means "wrong credentials", not "token expired". */
const NO_REFRESH_PATHS = ['/auth/login', '/auth/refresh', '/auth/register', '/auth/google'];

/**
 * Adds the bearer token to API calls. On a 401 it refreshes the access token
 * once (concurrent failures share the same refresh), retries the request, and
 * signs out when the refresh itself fails.
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith(environment.apiUrl)) {
    return next(request);
  }

  const tokenService = inject(TokenService);
  const authService = inject(AuthService);

  const sentToken = tokenService.getAccessToken();
  const path = request.url.slice(environment.apiUrl.length);
  const canRefresh = !NO_REFRESH_PATHS.some((prefix) => path.startsWith(prefix));

  return next(withToken(request, sentToken)).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401 || !canRefresh) {
        return throwError(() => error);
      }

      // Another request already refreshed while this one was in flight.
      const currentToken = tokenService.getAccessToken();
      if (currentToken && currentToken !== sentToken) {
        return next(withToken(request, currentToken));
      }

      if (!tokenService.getRefreshToken()) {
        authService.signOut();
        return throwError(() => error);
      }

      return authService.refreshAccessToken().pipe(
        catchError(() => {
          authService.signOut();
          return throwError(() => error);
        }),
        switchMap((accessToken) => next(withToken(request, accessToken)))
      );
    })
  );
};

function withToken<T>(request: HttpRequest<T>, token: string | null): HttpRequest<T> {
  return token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request;
}
