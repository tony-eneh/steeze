import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AnalyticsService, analyticsAllowed, roleName } from './analytics.service';

describe('analytics', () => {
  it('runs only in a production build with a key, inside the native app', () => {
    expect(analyticsAllowed(true, 'phc_key', true)).toBeTrue();
    expect(analyticsAllowed(false, 'phc_key', true)).toBeFalse();
    expect(analyticsAllowed(true, '', true)).toBeFalse();
    expect(analyticsAllowed(true, 'phc_key', false)).toBeFalse();
  });

  it('sends roles in lower case', () => {
    expect(roleName('CUSTOMER')).toBe('customer');
    expect(roleName('DESIGNER')).toBe('designer');
  });

  it('is off in tests, and every call is a no-op', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const analytics = TestBed.inject(AnalyticsService);
    expect(analytics.enabled).toBeFalse();
    expect(() => {
      analytics.start();
      analytics.identify('user-1', 'CUSTOMER');
      analytics.track('order_placed', { order_id: 'o-1' });
      analytics.reset();
    }).not.toThrow();
  });
});
