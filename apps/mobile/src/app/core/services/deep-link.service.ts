import { Injectable, NgZone } from '@angular/core';
import { Router } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { PaymentFlowService } from './payment-flow.service';

export type AppLink =
  | { kind: 'payment'; reference: string | null }
  | { kind: 'order'; orderId: string };

// The site's own pages, should Android App Links be turned on later.
const SITE_HOST = /(^|\.)steeze\.joypinness\.com$/i;

/**
 * Reads the links the app handles:
 * steeze://payment?reference=REF (back from Paystack) and
 * steeze://orders/ID (from emails, via the landing site), plus the same
 * paths on https://steeze.joypinness.com.
 */
export function parseAppLink(url: string): AppLink | null {
  const match = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)([^?#]*)(?:\?([^#]*))?/i.exec(
    url.trim()
  );
  if (!match) {
    return null;
  }

  const [, scheme, host, path, query] = match;
  let segments: string[];

  if (scheme.toLowerCase() === 'steeze') {
    segments = [host, ...path.split('/')].filter(Boolean);
  } else if (/^https?$/i.test(scheme) && SITE_HOST.test(host)) {
    segments = path.split('/').filter(Boolean);
  } else {
    return null;
  }

  const params = new URLSearchParams(query ?? '');
  const section = segments[0]?.toLowerCase();
  const id = segments[1];

  if (section === 'payment') {
    return {
      kind: 'payment',
      reference: params.get('reference') || params.get('trxref') || null
    };
  }

  if (section === 'orders' && id) {
    return { kind: 'order', orderId: decodeURIComponent(id) };
  }

  return null;
}

/** Routes links that open the app (Android intents) to the right screen. */
@Injectable({ providedIn: 'root' })
export class DeepLinkService {
  private started = false;
  private lastUrl = '';
  private lastAt = 0;

  constructor(
    private readonly router: Router,
    private readonly zone: NgZone,
    private readonly payments: PaymentFlowService
  ) {}

  async start(): Promise<void> {
    if (this.started || !Capacitor.isNativePlatform()) {
      return;
    }
    this.started = true;

    await App.addListener('appUrlOpen', ({ url }) => {
      this.zone.run(() => this.open(url));
    });

    // A link that launched the app from cold.
    const launch = await App.getLaunchUrl();
    if (launch?.url) {
      this.zone.run(() => this.open(launch.url));
    }
  }

  open(url: string): boolean {
    // getLaunchUrl and appUrlOpen can both report the same launch.
    const now = Date.now();
    if (url === this.lastUrl && now - this.lastAt < 3000) {
      return true;
    }
    this.lastUrl = url;
    this.lastAt = now;

    const link = parseAppLink(url);
    if (!link) {
      return false;
    }

    if (link.kind === 'payment') {
      void this.payments.handleReturnLink(link.reference);
      return true;
    }

    // The route guards send signed-out users to log in and designers to
    // their own order view.
    void this.router.navigate(['/orders', link.orderId]);
    return true;
  }
}
