import { DestroyRef, Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { NavigationEnd, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import type { PostHog } from 'posthog-js';
import { environment } from '../../environments/environment';

/**
 * Product analytics (PostHog), in the shared Joypinness project.
 *
 * Starts only in the browser, with the production key, on the production
 * host (environment.posthogHosts), so dev servers, tests, prerendering and
 * Vercel previews send nothing.
 *
 * Consent: nothing is stored on the device until the visitor answers the
 * cookie notice. Accept turns on normal tracking (an analytics cookie);
 * Decline keeps anonymous, cookieless counts only.
 *
 * Never send what people type: ids, counts, choices and names of things only.
 */

export const SITE = 'steeze.joypinness.com';

export type Consent = 'granted' | 'denied' | 'pending';
export type Props = Record<string, string | number | boolean | undefined>;

/** Whether this page may send analytics: a key is set and the host is a production host. */
export function analyticsAllowed(key: string, hosts: readonly string[], hostname: string): boolean {
  return !!key && hosts.includes(hostname);
}

/** Where on the page a click came from, for the `where` property. */
export function placeOf(el: Element | null): string {
  if (!el) return 'page';
  if (el.closest('#mobile-menu')) return 'menu';
  if (el.closest('header')) return 'header';
  if (el.closest('footer')) return 'footer';
  return 'page';
}

// Events captured while the notice is unanswered wait here; PostHog would drop them.
const MAX_QUEUED = 20;

@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /** True when analytics runs on this page. False on the server and off the production host. */
  readonly enabled =
    isPlatformBrowser(inject(PLATFORM_ID)) &&
    analyticsAllowed(environment.posthogKey, environment.posthogHosts, location.hostname);

  /** The visitor's answer. Null until PostHog has loaded, so the notice never flashes. */
  readonly consent = signal<Consent | null>(null);

  private posthog: PostHog | null = null;
  private started = false;
  private unsentPageview: string | undefined;
  private queued: Array<[string, Props | undefined]> = [];

  /** Called once by the site shell. Loads PostHog on demand so it never weighs on first paint. */
  start(): void {
    if (!this.enabled || this.started) return;
    this.started = true;

    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => {
        if (this.posthog) this.pageview(location.href);
      });

    void import('posthog-js').then(({ default: posthog }) => {
      posthog.init(environment.posthogKey, {
        // Same-origin proxy (vercel.json routes) so blockers drop fewer events.
        api_host: '/ingest',
        ui_host: 'https://us.posthog.com',
        defaults: '2025-05-24',
        person_profiles: 'identified_only',
        cookieless_mode: 'on_reject',
        // Angular routes: pageviews are sent on each NavigationEnd.
        capture_pageview: false,
        capture_pageleave: true,
        session_recording: { maskAllInputs: true }
      });
      // One PostHog project holds every Joypinness site and product; tag this one.
      posthog.register({ site: SITE, surface: 'landing' });
      this.posthog = posthog;
      this.consent.set(posthog.get_explicit_consent_status());
      this.pageview(location.href);
      // A returning visitor who already answered: send clicks made while PostHog loaded.
      if (this.consent() !== 'pending') this.flushQueued();
    });
  }

  setConsent(granted: boolean): void {
    const posthog = this.posthog;
    if (!posthog) return;
    if (granted) posthog.opt_in_capturing();
    else posthog.opt_out_capturing();
    this.consent.set(granted ? 'granted' : 'denied');

    // The page the visitor answered on, and anything they clicked before answering.
    if (this.unsentPageview) {
      posthog.capture('$pageview', { $current_url: this.unsentPageview });
      this.unsentPageview = undefined;
    }
    this.flushQueued();
  }

  /** Show the cookie notice again so the visitor can change their answer. */
  openCookieSettings(): void {
    if (!this.posthog) return;
    this.posthog.clear_opt_in_out_capturing();
    this.consent.set('pending');
  }

  track(event: string, props?: Props): void {
    if (!this.enabled) return;
    if (!this.posthog || this.consent() === 'pending') {
      if (this.queued.length < MAX_QUEUED) this.queued.push([event, props]);
      return;
    }
    this.posthog.capture(event, props);
  }

  private flushQueued(): void {
    const posthog = this.posthog;
    if (!posthog) return;
    for (const [event, props] of this.queued) posthog.capture(event, props);
    this.queued = [];
  }

  private pageview(url: string): void {
    if (!this.posthog) return;
    if (this.consent() === 'pending') this.unsentPageview = url;
    else this.posthog.capture('$pageview', { $current_url: url });
  }
}
