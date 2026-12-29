import { Injectable, Injector, computed, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, throwError } from 'rxjs';
import { catchError, finalize, map, shareReplay, tap } from 'rxjs/operators';
import {
  AuthMe,
  AuthSession,
  AuthTokens,
  AuthUser,
  ChangePasswordPayload,
  DeleteAccountPayload,
  GoogleAuthPayload,
  GoogleAuthSession,
  LoginPayload,
  RegisterPayload
} from '../models/auth.models';
import { ApiResponse } from '../models/api.models';
import { skipAuthRefresh } from '../http/http-context';
import { ApiConfigService } from './api-config.service';
import { AuthStorageService } from './auth-storage.service';
import { PushNotificationsService } from './push-notifications.service';
import { GoogleAuthService } from './google-auth.service';
import { AnalyticsService, roleName } from './analytics.service';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly sessionSignal = signal<AuthSession | null>(null);
  private readonly meSignal = signal<AuthMe | null>(null);
  private refreshInFlight: Observable<string> | null = null;

  readonly session = computed(() => this.sessionSignal());
  readonly user = computed(() => this.sessionSignal()?.user ?? null);
  readonly role = computed(() => this.user()?.role ?? null);
  readonly isDesigner = computed(() => this.role() === 'DESIGNER');
  readonly isAuthenticated = computed(() => Boolean(this.sessionSignal()));
  /** GET /auth/me, once something has loaded it. */
  readonly me = computed(() => this.meSignal());

  constructor(
    private readonly http: HttpClient,
    private readonly apiConfig: ApiConfigService,
    private readonly storage: AuthStorageService,
    private readonly push: PushNotificationsService,
    private readonly router: Router,
    private readonly injector: Injector,
    private readonly analytics: AnalyticsService
  ) {
    const session = this.storage.loadSession();
    this.sessionSignal.set(session);

    if (session) {
      void this.push.register();
      this.analytics.identify(session.user.id, session.user.role);
    }
  }

  /** Where a signed-in user lands: designers start on their dashboard. */
  homeUrl(): string {
    return this.isDesigner() ? '/tabs/dashboard' : '/tabs/home';
  }

  login(payload: LoginPayload) {
    return this.http
      .post<ApiResponse<AuthSession>>(
        `${this.apiConfig.baseUrl}/auth/login`,
        payload,
        { context: skipAuthRefresh() }
      )
      .pipe(tap((response) => this.setSession(response.data)));
  }

  /** Signs in, or signs up when the Google account is new to Steeze. */
  loginWithGoogle(payload: GoogleAuthPayload) {
    return this.http
      .post<ApiResponse<GoogleAuthSession>>(
        `${this.apiConfig.baseUrl}/auth/google`,
        payload,
        { context: skipAuthRefresh() }
      )
      .pipe(
        tap(({ data: { isNewUser, ...session } }) => {
          this.setSession(session);
          if (isNewUser) {
            this.analytics.track('signed_up', {
              role: roleName(session.user.role),
              method: 'google'
            });
          }
        })
      );
  }

  register(payload: RegisterPayload) {
    return this.http
      .post<ApiResponse<AuthSession>>(
        `${this.apiConfig.baseUrl}/auth/register`,
        payload,
        { context: skipAuthRefresh() }
      )
      .pipe(
        tap((response) => {
          this.setSession(response.data);
          this.analytics.track('signed_up', {
            role: roleName(response.data.user.role),
            method: 'email'
          });
        })
      );
  }

  requestPasswordReset(email: string) {
    return this.http.post<ApiResponse<null>>(
      `${this.apiConfig.baseUrl}/auth/forgot-password`,
      { email },
      { context: skipAuthRefresh() }
    );
  }

  /** Loads GET /auth/me and keeps the stored name and role in step with it. */
  loadMe() {
    return this.http
      .get<ApiResponse<AuthMe>>(`${this.apiConfig.baseUrl}/auth/me`)
      .pipe(
        tap(({ data }) => {
          this.meSignal.set(data);
          this.updateUser({
            email: data.email,
            firstName: data.firstName,
            lastName: data.lastName,
            role: data.role,
            avatarUrl: data.avatarUrl ?? null
          });
        }),
        map(({ data }) => data)
      );
  }

  resendVerification() {
    return this.http.post<ApiResponse<{ message: string }>>(
      `${this.apiConfig.baseUrl}/auth/resend-verification`,
      {}
    );
  }

  /**
   * Changes the password, or sets a first one on a Google account. The API
   * signs out every other device and returns fresh tokens for this one.
   */
  changePassword(payload: ChangePasswordPayload) {
    return this.http
      .patch<ApiResponse<AuthTokens & { message: string }>>(
        `${this.apiConfig.baseUrl}/auth/password`,
        payload
      )
      .pipe(
        tap(({ data }) => {
          this.setTokens({
            accessToken: data.accessToken,
            refreshToken: data.refreshToken
          });
          const me = this.meSignal();
          if (me) {
            this.meSignal.set({ ...me, hasPassword: true });
          }
        })
      );
  }

  /** Revokes every refresh token, then signs this device out too. */
  logoutEverywhere() {
    return this.http
      .post<ApiResponse<{ message: string }>>(
        `${this.apiConfig.baseUrl}/auth/logout-all`,
        {}
      )
      .pipe(tap(() => this.logout()));
  }

  /** Erases the account. The API refuses while orders or a balance remain. */
  deleteAccount(payload: DeleteAccountPayload) {
    return this.http
      .delete<ApiResponse<unknown>>(`${this.apiConfig.baseUrl}/users/me`, {
        body: payload
      })
      .pipe(tap(() => this.logout()));
  }

  /** Merges profile edits into the stored session. */
  updateUser(changes: Partial<AuthUser>): void {
    const session = this.sessionSignal();
    if (!session) {
      return;
    }
    this.persist({ ...session, user: { ...session.user, ...changes } });

    const me = this.meSignal();
    if (me) {
      this.meSignal.set({ ...me, ...changes });
    }
  }

  /**
   * Clears the session straight away, so the caller can navigate to the
   * login page, then tidies up in the background: drops this device's push
   * token (with the token we just had) and the Google sign-in.
   */
  logout(): void {
    const accessToken = this.getAccessToken();
    this.setSession(null);

    void this.push.unregister(accessToken);
    void this.injector.get(GoogleAuthService).signOut();
  }

  /** The refresh token was refused: sign out and send the user to log in. */
  expireSession(): void {
    if (!this.sessionSignal()) {
      return;
    }
    this.logout();
    void this.router.navigate(['/auth/login'], {
      queryParams: { expired: 1 },
      replaceUrl: true
    });
  }

  getAccessToken(): string | null {
    return this.sessionSignal()?.accessToken ?? null;
  }

  canRefresh(): boolean {
    return Boolean(this.sessionSignal()?.refreshToken);
  }

  /**
   * Swaps the refresh token for a new pair. Concurrent callers share one
   * request. A refused refresh token ends the session; a network failure
   * leaves it alone so the next request can try again.
   */
  refreshAccessToken(): Observable<string> {
    if (this.refreshInFlight) {
      return this.refreshInFlight;
    }

    const refreshToken = this.sessionSignal()?.refreshToken;
    if (!refreshToken) {
      this.expireSession();
      return throwError(() => new Error('No session to refresh'));
    }

    this.refreshInFlight = this.http
      .post<ApiResponse<AuthTokens>>(
        `${this.apiConfig.baseUrl}/auth/refresh`,
        { refreshToken },
        { context: skipAuthRefresh() }
      )
      .pipe(
        map(({ data }) => {
          this.setTokens(data);
          return data.accessToken;
        }),
        catchError((error: unknown) => {
          const status = (error as HttpErrorResponse)?.status;
          if (status === 400 || status === 401 || status === 403) {
            this.expireSession();
          }
          return throwError(() => error);
        }),
        finalize(() => {
          this.refreshInFlight = null;
        }),
        shareReplay({ bufferSize: 1, refCount: false })
      );

    return this.refreshInFlight;
  }

  private setTokens(tokens: AuthTokens): void {
    const session = this.sessionSignal();
    if (!session) {
      return;
    }
    this.persist({
      ...session,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken
    });
  }

  private setSession(session: AuthSession | null): void {
    this.persist(session);

    if (session) {
      void this.push.register();
      this.analytics.identify(session.user.id, session.user.role);
    } else {
      this.analytics.reset();
      this.meSignal.set(null);
      this.refreshInFlight = null;
    }
  }

  private persist(session: AuthSession | null): void {
    this.sessionSignal.set(session);
    this.storage.saveSession(session);
  }
}
