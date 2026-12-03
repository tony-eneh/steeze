import { Inject, Injectable, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { AuthUser } from '../models/api.types';

/** Tokens and the signed-in user, kept in localStorage. */
@Injectable({
  providedIn: 'root'
})
export class TokenService {
  private readonly accessKey = 'steeze_admin_access_token';
  private readonly refreshKey = 'steeze_admin_refresh_token';
  private readonly userKey = 'steeze_admin_user';

  constructor(@Inject(PLATFORM_ID) private platformId: object) {}

  getAccessToken(): string | null {
    return this.read(this.accessKey);
  }

  setAccessToken(token: string): void {
    this.write(this.accessKey, token);
  }

  getRefreshToken(): string | null {
    return this.read(this.refreshKey);
  }

  setRefreshToken(token: string): void {
    this.write(this.refreshKey, token);
  }

  setTokens(accessToken: string, refreshToken: string): void {
    this.setAccessToken(accessToken);
    this.setRefreshToken(refreshToken);
  }

  getUser(): AuthUser | null {
    const raw = this.read(this.userKey);
    if (!raw) {
      return null;
    }

    try {
      return JSON.parse(raw) as AuthUser;
    } catch {
      return null;
    }
  }

  setUser(user: AuthUser | null): void {
    if (user) {
      this.write(this.userKey, JSON.stringify(user));
    } else {
      this.remove(this.userKey);
    }
  }

  clearTokens(): void {
    this.remove(this.accessKey);
    this.remove(this.refreshKey);
    this.remove(this.userKey);
  }

  hasToken(): boolean {
    return !!this.getAccessToken();
  }

  /** True when there is any token to try: a refresh token can mint a new access token. */
  hasSession(): boolean {
    return !!this.getAccessToken() || !!this.getRefreshToken();
  }

  private read(key: string): string | null {
    if (!isPlatformBrowser(this.platformId)) {
      return null;
    }

    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private write(key: string, value: string): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    try {
      localStorage.setItem(key, value);
    } catch {
      // Storage full or blocked: the session lasts until reload.
    }
  }

  private remove(key: string): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    try {
      localStorage.removeItem(key);
    } catch {
      // Nothing to clear.
    }
  }
}
