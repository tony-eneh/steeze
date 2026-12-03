import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { authInterceptor } from './auth.interceptor';
import { environment } from '../../../environments/environment';

const api = environment.apiUrl;

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([])
      ]
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
  });

  afterEach(() => {
    backend.verify();
    localStorage.clear();
  });

  function signIn(access = 'old-access', refresh = 'refresh-1'): void {
    localStorage.setItem('steeze_admin_access_token', access);
    localStorage.setItem('steeze_admin_refresh_token', refresh);
  }

  it('adds the bearer token to API calls only', () => {
    signIn();
    http.get(`${api}/admin/dashboard`).subscribe();
    http.get('https://example.com/other').subscribe();

    const apiCall = backend.expectOne(`${api}/admin/dashboard`);
    expect(apiCall.request.headers.get('Authorization')).toBe('Bearer old-access');
    apiCall.flush({ success: true, data: {} });

    const other = backend.expectOne('https://example.com/other');
    expect(other.request.headers.has('Authorization')).toBeFalse();
    other.flush({});
  });

  it('refreshes once for concurrent 401s and retries each request with the new token', () => {
    signIn();
    const results: unknown[] = [];
    http.get(`${api}/orders`).subscribe((body) => results.push(body));
    http.get(`${api}/returns`).subscribe((body) => results.push(body));

    backend.expectOne(`${api}/orders`).flush({ message: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });
    backend.expectOne(`${api}/returns`).flush({ message: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });

    const refresh = backend.expectOne(`${api}/auth/refresh`);
    expect(refresh.request.method).toBe('POST');
    expect(refresh.request.body).toEqual({ refreshToken: 'refresh-1' });
    refresh.flush({ success: true, data: { accessToken: 'new-access', refreshToken: 'refresh-2' } });

    const retriedOrders = backend.expectOne(`${api}/orders`);
    const retriedReturns = backend.expectOne(`${api}/returns`);
    expect(retriedOrders.request.headers.get('Authorization')).toBe('Bearer new-access');
    expect(retriedReturns.request.headers.get('Authorization')).toBe('Bearer new-access');
    retriedOrders.flush({ success: true, data: ['order'] });
    retriedReturns.flush({ success: true, data: ['return'] });

    expect(results.length).toBe(2);
    expect(localStorage.getItem('steeze_admin_access_token')).toBe('new-access');
    expect(localStorage.getItem('steeze_admin_refresh_token')).toBe('refresh-2');
    backend.expectNone(`${api}/auth/refresh`);
  });

  it('signs out and goes to login when the refresh fails', () => {
    signIn();
    let failed = false;
    http.get(`${api}/admin/users`).subscribe({ error: () => (failed = true) });

    backend.expectOne(`${api}/admin/users`).flush({}, { status: 401, statusText: 'Unauthorized' });
    backend
      .expectOne(`${api}/auth/refresh`)
      .flush({ message: 'Invalid refresh token' }, { status: 401, statusText: 'Unauthorized' });

    expect(failed).toBeTrue();
    expect(localStorage.getItem('steeze_admin_access_token')).toBeNull();
    expect(localStorage.getItem('steeze_admin_refresh_token')).toBeNull();
    expect(router.navigate).toHaveBeenCalledWith(['/login'], jasmine.anything());
  });

  it('does not try to refresh when signing in fails', () => {
    let status = 0;
    http.post(`${api}/auth/login`, {}).subscribe({ error: (error) => (status = error.status) });

    backend.expectOne(`${api}/auth/login`).flush({ message: 'Invalid credentials' }, { status: 401, statusText: 'Unauthorized' });

    expect(status).toBe(401);
    backend.expectNone(`${api}/auth/refresh`);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('passes other errors straight through', () => {
    signIn();
    let status = 0;
    http.get(`${api}/admin/settings`).subscribe({ error: (error) => (status = error.status) });

    backend.expectOne(`${api}/admin/settings`).flush({ message: 'Boom' }, { status: 500, statusText: 'Server Error' });

    expect(status).toBe(500);
    backend.expectNone(`${api}/auth/refresh`);
  });
});
