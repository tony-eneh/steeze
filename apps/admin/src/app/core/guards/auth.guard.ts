import { inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { Observable, catchError, map, of } from 'rxjs';
import { TokenService } from '../services/token.service';
import { ADMIN_ROLE, AuthService } from '../services/auth.service';

/**
 * Lets ADMIN users through. On the first navigation of a page load it asks
 * `/auth/me` who is signed in (refreshing the token if needed); after that
 * it trusts the loaded user.
 */
export const authGuard: CanActivateFn = (_route, state): boolean | UrlTree | Observable<boolean | UrlTree> => {
  const tokenService = inject(TokenService);
  const authService = inject(AuthService);
  const router = inject(Router);

  const toLogin = (): UrlTree => {
    authService.logout();
    const returnUrl = state.url && state.url !== '/' ? state.url : undefined;
    return router.createUrlTree(['/login'], { queryParams: returnUrl ? { returnUrl } : {} });
  };

  if (!tokenService.hasSession()) {
    return toLogin();
  }

  if (authService.isVerified) {
    return authService.currentUser?.role === ADMIN_ROLE ? true : toLogin();
  }

  return authService.loadCurrentUser().pipe(
    map((user) => (user.role === ADMIN_ROLE ? true : toLogin())),
    catchError((error: unknown) => {
      // API unreachable or failing: keep a stored admin session usable, the
      // pages will show their own errors. A 401 or 403 always ends it.
      const status = error instanceof HttpErrorResponse ? error.status : 0;
      const stored = tokenService.getUser();
      if (status !== 401 && status !== 403 && stored?.role === ADMIN_ROLE && tokenService.hasSession()) {
        return of(true);
      }
      return of(toLogin());
    })
  );
};
