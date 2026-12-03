import { HttpContext, HttpContextToken } from '@angular/common/http';

/**
 * Marks a request whose 401 must not trigger a token refresh: the auth
 * endpoints themselves, and clean-up calls made while signing out.
 */
export const SKIP_AUTH_REFRESH = new HttpContextToken<boolean>(() => false);

export function skipAuthRefresh(): HttpContext {
  return new HttpContext().set(SKIP_AUTH_REFRESH, true);
}
