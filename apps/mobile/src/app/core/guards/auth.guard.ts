import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (auth.isAuthenticated()) {
    return true;
  }

  return router.parseUrl('/auth/login');
};

/** Keeps signed-in users off the login and register pages. */
export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  return auth.isAuthenticated() ? router.parseUrl(auth.homeUrl()) : true;
};

/** The app's entry point: home with a stored session, login without. */
export const entryGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  return router.parseUrl(
    auth.isAuthenticated() ? auth.homeUrl() : '/auth/login'
  );
};

/**
 * Designers open orders in their work view. Deep links, notifications and
 * pushes all point at /orders/:id, so the switch happens here.
 */
export const customerOrderGuard: CanActivateFn = (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (auth.isDesigner()) {
    return router.createUrlTree(['/designer/orders', route.paramMap.get('id')]);
  }
  return true;
};
