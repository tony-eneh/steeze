import { TestBed } from '@angular/core/testing';
import {
  HttpClient,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors
} from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting
} from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from '../services/auth.service';
import { AuthStorageService } from '../services/auth-storage.service';
import { ApiConfigService } from '../services/api-config.service';
import { PushNotificationsService } from '../services/push-notifications.service';
import { GoogleAuthService } from '../services/google-auth.service';
import { AuthSession } from '../models/auth.models';

const SESSION: AuthSession = {
  accessToken: 'old-access',
  refreshToken: 'old-refresh',
  user: {
    id: 'user-1',
    email: 'ada@example.com',
    firstName: 'Ada',
    lastName: 'Obi',
    role: 'CUSTOMER'
  }
};

class MemoryStorage {
  session: AuthSession | null = { ...SESSION };

  loadSession(): AuthSession | null {
    return this.session;
  }

  saveSession(session: AuthSession | null): void {
    this.session = session;
  }
}

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let auth: AuthService;
  let storage: MemoryStorage;
  let router: Router;
  let base: string;

  beforeEach(() => {
    storage = new MemoryStorage();

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AuthStorageService, useValue: storage },
        {
          provide: PushNotificationsService,
          useValue: {
            register: () => Promise.resolve(),
            unregister: () => Promise.resolve()
          }
        },
        { provide: GoogleAuthService, useValue: { signOut: () => Promise.resolve() } }
      ]
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
    base = TestBed.inject(ApiConfigService).baseUrl;
    spyOn(router, 'navigate').and.resolveTo(true);
  });

  afterEach(() => httpMock.verify());

  it('sends the access token', () => {
    http.get(`${base}/orders`).subscribe();

    const request = httpMock.expectOne(`${base}/orders`);
    expect(request.request.headers.get('Authorization')).toBe('Bearer old-access');
    request.flush({ success: true, data: [] });
  });

  it('refreshes once on a 401 and retries with the new token', () => {
    let body: unknown;
    http.get(`${base}/orders`).subscribe((response) => (body = response));

    httpMock
      .expectOne(`${base}/orders`)
      .flush({ message: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });

    const refresh = httpMock.expectOne(`${base}/auth/refresh`);
    expect(refresh.request.body).toEqual({ refreshToken: 'old-refresh' });
    expect(refresh.request.headers.has('Authorization')).toBeTrue();
    refresh.flush({
      success: true,
      data: { accessToken: 'new-access', refreshToken: 'new-refresh' }
    });

    const retry = httpMock.expectOne(`${base}/orders`);
    expect(retry.request.headers.get('Authorization')).toBe('Bearer new-access');
    retry.flush({ success: true, data: ['order'] });

    expect(body).toEqual({ success: true, data: ['order'] });
    expect(auth.getAccessToken()).toBe('new-access');
    expect(storage.session?.refreshToken).toBe('new-refresh');
  });

  it('shares one refresh between requests that fail together', () => {
    http.get(`${base}/orders`).subscribe();
    http.get(`${base}/notifications`).subscribe();

    httpMock
      .expectOne(`${base}/orders`)
      .flush(null, { status: 401, statusText: 'Unauthorized' });
    httpMock
      .expectOne(`${base}/notifications`)
      .flush(null, { status: 401, statusText: 'Unauthorized' });

    // Only one refresh goes out.
    httpMock.expectOne(`${base}/auth/refresh`).flush({
      success: true,
      data: { accessToken: 'new-access', refreshToken: 'new-refresh' }
    });

    const retries = httpMock.match(
      (request) => request.url === `${base}/orders` || request.url === `${base}/notifications`
    );
    expect(retries.length).toBe(2);
    retries.forEach((request) => {
      expect(request.request.headers.get('Authorization')).toBe('Bearer new-access');
      request.flush({ success: true, data: [] });
    });
  });

  it('signs out and opens login when the refresh token is refused', () => {
    let error: HttpErrorResponse | undefined;
    http.get(`${base}/orders`).subscribe({ error: (e) => (error = e) });

    httpMock
      .expectOne(`${base}/orders`)
      .flush(null, { status: 401, statusText: 'Unauthorized' });
    httpMock
      .expectOne(`${base}/auth/refresh`)
      .flush({ message: 'Invalid refresh token' }, { status: 401, statusText: 'Unauthorized' });

    expect(error?.status).toBe(401);
    expect(auth.isAuthenticated()).toBeFalse();
    expect(storage.session).toBeNull();
    expect(router.navigate).toHaveBeenCalledWith(
      ['/auth/login'],
      jasmine.objectContaining({ queryParams: { expired: 1 } })
    );
  });

  it('keeps the session when the refresh fails for lack of a network', () => {
    let error: HttpErrorResponse | undefined;
    http.get(`${base}/orders`).subscribe({ error: (e) => (error = e) });

    httpMock
      .expectOne(`${base}/orders`)
      .flush(null, { status: 401, statusText: 'Unauthorized' });
    httpMock
      .expectOne(`${base}/auth/refresh`)
      .error(new ProgressEvent('error'), { status: 0 });

    expect(error?.status).toBe(401);
    expect(auth.isAuthenticated()).toBeTrue();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('does not refresh when a sign-in attempt is refused', () => {
    auth.logout();
    let error: HttpErrorResponse | undefined;
    auth
      .login({ email: 'ada@example.com', password: 'wrong-password' })
      .subscribe({ error: (e) => (error = e) });

    const login = httpMock.expectOne(`${base}/auth/login`);
    expect(login.request.headers.has('Authorization')).toBeFalse();
    login.flush({ message: 'Invalid credentials' }, { status: 401, statusText: 'Unauthorized' });

    httpMock.expectNone(`${base}/auth/refresh`);
    expect(error?.status).toBe(401);
  });

  it('passes other errors straight through', () => {
    let error: HttpErrorResponse | undefined;
    http.get(`${base}/orders`).subscribe({ error: (e) => (error = e) });

    httpMock
      .expectOne(`${base}/orders`)
      .flush({ message: 'Nope' }, { status: 403, statusText: 'Forbidden' });

    httpMock.expectNone(`${base}/auth/refresh`);
    expect(error?.status).toBe(403);
  });
});
