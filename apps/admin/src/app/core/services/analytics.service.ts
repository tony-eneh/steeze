import { DestroyRef, Injectable, Injector, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { NavigationEnd, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import type { PostHog } from 'posthog-js';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

/**
 * Product analytics (PostHog), in the shared Joypinness project: pageviews
 * and who is signed in, nothing else.
 *
 * Starts only in the browser, with the production key, on the production
 * host (environment.posthogHosts), so dev servers, tests and Vercel previews
 * send nothing.
 *
 * The admin app is for Steeze staff only, so it shows no cookie notice. Its
 * screens are full of customers' names, addresses and amounts, so session
 * replay is off and autocapture never reads text off the page.
 */

export const SITE = 'steeze.joypinness.com';

/** Whether this page may send analytics: a key is set and the host is a production host. */
export function analyticsAllowed(key: string, hosts: readonly string[], hostname: string): boolean {
  return !!key && hosts.includes(hostname);
}

@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private readonly router = inject(Router);
  // Read only once analytics starts, so tests without HttpClient can create the app.
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  readonly enabled =
    isPlatformBrowser(inject(PLATFORM_ID)) &&
    analyticsAllowed(environment.posthogKey, environment.posthogHosts, location.hostname);

  private posthog: PostHog | null = null;
  private started = false;
  private identifiedAs: string | null = null;

  /** Called once by the app component. */
  start(): void {
    if (!this.enabled || this.started) return;
    this.started = true;

    void import('posthog-js').then(({ default: posthog }) => {
      posthog.init(environment.posthogKey, {
        // Same-origin proxy (vercel.json rewrites) so blockers drop fewer events.
        api_host: '/ingest',
        ui_host: 'https://us.posthog.com',
        defaults: '2025-05-24',
        person_profiles: 'identified_only',
        capture_pageview: false,
        capture_pageleave: true,
        disable_session_recording: true,
        mask_all_text: true,
        mask_all_element_attributes: true
      });
      posthog.register({ site: SITE, surface: 'admin' });
      this.posthog = posthog;
      // Signed in as someone on an earlier visit: sign-out resets on the first user$ value.
      if (posthog.get_property('$user_state') === 'identified') this.identifiedAs = posthog.get_distinct_id();

      this.injector
        .get(AuthService)
        .user$.pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((user) => this.syncUser(user?.id ?? null));
      this.pageview();
      this.router.events
        .pipe(
          filter((e) => e instanceof NavigationEnd),
          takeUntilDestroyed(this.destroyRef)
        )
        .subscribe(() => this.pageview());
    });
  }

  /** identify on sign-in (the user id only), reset on sign-out. */
  private syncUser(id: string | null): void {
    const posthog = this.posthog;
    if (!posthog || id === this.identifiedAs) return;
    if (id) posthog.identify(id, { role: 'admin' });
    else posthog.reset();
    this.identifiedAs = id;
  }

  private pageview(): void {
    this.posthog?.capture('$pageview', { $current_url: location.href });
  }
}
