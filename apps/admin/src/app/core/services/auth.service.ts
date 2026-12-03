import { Injectable } from '@angular/core';
import { HttpBackend, HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { BehaviorSubject, Observable, finalize, map, shareReplay, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiService } from './api.service';
import { TokenService } from './token.service';
import { ApiResponse, AuthUser, LoginResponse, TokenPair } from '../models/api.types';

export const ADMIN_ROLE = 'ADMIN';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly userSubject = new BehaviorSubject<AuthUser | null>(this.tokenService.getUser());
  readonly user$ = this.userSubject.asObservable();

  /** Set once `/auth/me` has answered in this page load. */
  private verified = false;

  /** The one refresh in flight; concurrent 401s all wait on it. */
  private refreshInFlight: Observable<string> | null = null;

  /** Bypasses the interceptors, so a refresh can never trigger another refresh. */
  private readonly rawHttp: HttpClient;

  constructor(
    private api: ApiService,
    private tokenService: TokenService,
    private router: Router,
    httpBackend: HttpBackend
  ) {
    this.rawHttp = new HttpClient(httpBackend);
  }

  get currentUser(): AuthUser | null {
    return this.userSubject.value;
  }

  /** The user was confirmed by `/auth/me` during this page load. */
  get isVerified(): boolean {
    return this.verified && !!this.userSubject.value;
  }

  login(email: string, password: string): Observable<AuthUser> {
    return this.api.postData<LoginResponse>('auth/login', { email, password }).pipe(
      tap((response) => {
        this.tokenService.setTokens(response.accessToken, response.refreshToken);
        this.setUser(response.user);
        this.verified = true;
      }),
      map((response) => response.user)
    );
  }

  /** Who is signed in, from `GET /auth/me`. The interceptor refreshes the token if needed. */
  loadCurrentUser(): Observable<AuthUser> {
    return this.api.getData<AuthUser>('auth/me').pipe(
      tap((user) => {
        this.setUser(user);
        this.verified = true;
      })
    );
  }

  /**
   * Swap the refresh token for a new pair. Every caller during one refresh
   * shares the same request; the result is the new access token.
   */
  refreshAccessToken(): Observable<string> {
    if (this.refreshInFlight) {
      return this.refreshInFlight;
    }

    const refreshToken = this.tokenService.getRefreshToken();
    if (!refreshToken) {
      return throwError(() => new Error('No refresh token'));
    }

    this.refreshInFlight = this.rawHttp
      .post<ApiResponse<TokenPair>>(`${environment.apiUrl}/auth/refresh`, { refreshToken })
      .pipe(
        map((response) => response.data),
        tap((tokens) => this.tokenService.setTokens(tokens.accessToken, tokens.refreshToken)),
        map((tokens) => tokens.accessToken),
        finalize(() => {
          this.refreshInFlight = null;
        }),
        shareReplay(1)
      );

    return this.refreshInFlight;
  }

  logout(): void {
    this.tokenService.clearTokens();
    this.verified = false;
    this.userSubject.next(null);
  }

  /**
   * Clear the session and go to the login page. By default the page being
   * shown (or being navigated to) is offered as the place to come back to.
   */
  signOut(returnUrl: string | null = this.currentUrl()): void {
    this.logout();
    const queryParams =
      returnUrl && returnUrl !== '/' && !returnUrl.startsWith('/login') ? { returnUrl } : undefined;
    this.router.navigate(['/login'], { queryParams });
  }

  isAuthenticated(): boolean {
    return this.tokenService.hasSession();
  }

  private currentUrl(): string {
    const navigation = this.router.getCurrentNavigation();
    return navigation ? this.router.serializeUrl(navigation.extractedUrl) : this.router.url;
  }

  private setUser(user: AuthUser): void {
    this.tokenService.setUser(user);
    this.userSubject.next(user);
  }
}
