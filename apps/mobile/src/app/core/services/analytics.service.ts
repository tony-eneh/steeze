import { DestroyRef, Injectable, Injector, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Capacitor } from '@capacitor/core';
import { filter } from 'rxjs';
import type { PostHog } from 'posthog-js';
import { environment } from '../../../environments/environment';
import { UserRole } from '../models/auth.models';

/**
 * Product analytics (PostHog), in the shared Joypinness project.
 *
 * Starts only in a production build running inside the native app, so dev
 * servers, tests and the web build in a browser send nothing.
 *
 * Signed-in users are identified by their user id only, never their name or
 * email. Never send what people type, amounts, measurements or messages:
 * ids, counts, choices and names of things only. Session replay masks every
 * input and every piece of text on screen (addresses, measurements, prices),
 * and autocapture never reads text off the page.
 */

export const SITE = 'steeze.joypinness.com';

export type Props = Record<string, string | number | boolean | undefined>;

/** The product events the app sends, so a typo cannot start a new event name. */
export type AppEvent =
  | 'signed_up'
  | 'designer_viewed'
  | 'order_started'
  | 'order_placed'
  | 'escrow_paid'
  | 'order_released'
  | 'dispute_opened';

/** Whether analytics may run: a production build with a key, inside the native app. */
export function analyticsAllowed(production: boolean, key: string, native: boolean): boolean {
  return production && !!key && native;
}

/** CUSTOMER -> customer, for event properties. */
export const roleName = (role: UserRole): string => role.toLowerCase();

@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  readonly enabled = analyticsAllowed(
    environment.production,
    environment.posthogKey,
    Capacitor.isNativePlatform()
  );

  private posthog: PostHog | null = null;
  private loading = false;
  // Calls made before PostHog has loaded run once it has.
  private waiting: Array<(posthog: PostHog) => void> = [];

  /** Called once by the app component: loads PostHog and sends a pageview per screen. */
  start(): void {
    if (!this.enabled || this.loading) return;
    this.loading = true;

    this.injector
      .get(Router)
      .events.pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => this.run((posthog) => posthog.capture('$pageview', { $current_url: location.href })));

    void import('posthog-js').then(({ default: posthog }) => {
      posthog.init(environment.posthogKey, {
        // The app's web view has no same-origin host to proxy through.
        api_host: 'https://us.i.posthog.com',
        ui_host: 'https://us.posthog.com',
        defaults: '2025-05-24',
        person_profiles: 'identified_only',
        capture_pageview: false,
        capture_pageleave: true,
        session_recording: { maskAllInputs: true, maskTextSelector: '*' },
        mask_all_text: true,
        mask_all_element_attributes: true
      });
      posthog.register({ site: SITE, surface: 'mobile' });
      this.posthog = posthog;
      const waiting = this.waiting;
      this.waiting = [];
      waiting.forEach((call) => call(posthog));
    });
  }

  /** On sign-in, sign-up and app start with a stored session. */
  identify(userId: string, role: UserRole): void {
    this.run((posthog) => {
      if (posthog.get_distinct_id() !== userId) posthog.identify(userId, { role: roleName(role) });
    });
  }

  /** On sign-out: the next person on this phone starts anonymous. */
  reset(): void {
    this.run((posthog) => posthog.reset());
  }

  track(event: AppEvent, props?: Props): void {
    this.run((posthog) => posthog.capture(event, props));
  }

  private run(call: (posthog: PostHog) => void): void {
    if (!this.enabled) return;
    if (this.posthog) call(this.posthog);
    else this.waiting.push(call);
  }
}
