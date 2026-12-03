import { Injectable, NgZone } from '@angular/core';
import { Router } from '@angular/router';
import { Capacitor, PluginListenerHandle } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { Subject } from 'rxjs';

const PENDING_KEY = 'steeze.payment.pending';

export interface PendingPayment {
  reference: string;
  orderId: string;
}

/**
 * Hands the customer to Paystack and notices when they come back.
 *
 * On Android the checkout opens in a Chrome Custom Tab. Paystack returns to
 * the landing site's /payment/callback, which opens
 * steeze://payment?reference=..., and DeepLinkService passes that here. Closing
 * the tab counts as coming back too, so the payment is verified either way.
 * On the web the checkout replaces the page, as a plain redirect.
 */
@Injectable({ providedIn: 'root' })
export class PaymentFlowService {
  private readonly returnsSubject = new Subject<string>();
  private browserListener?: PluginListenerHandle;

  /** Emits a reference to verify while the payment page is open. */
  readonly returns$ = this.returnsSubject.asObservable();

  constructor(
    private readonly router: Router,
    private readonly zone: NgZone
  ) {}

  get pending(): PendingPayment | null {
    try {
      const raw = localStorage.getItem(PENDING_KEY);
      return raw ? (JSON.parse(raw) as PendingPayment) : null;
    } catch {
      return null;
    }
  }

  async openCheckout(url: string, payment: PendingPayment): Promise<void> {
    localStorage.setItem(PENDING_KEY, JSON.stringify(payment));

    if (!Capacitor.isNativePlatform()) {
      window.location.href = url;
      return;
    }

    await this.listenForClose();
    await Browser.open({ url });
  }

  /** steeze://payment?reference=... arrived: close the tab and verify. */
  async handleReturnLink(reference: string | null): Promise<void> {
    if (Capacitor.isNativePlatform()) {
      try {
        await Browser.close();
      } catch {
        // Already closed.
      }
    }

    const ref = reference || this.pending?.reference;
    if (ref) {
      this.zone.run(() => this.deliver(ref));
    }
  }

  /** Forget the payment once it has been verified as paid. */
  clear(reference: string): void {
    if (this.pending?.reference === reference) {
      localStorage.removeItem(PENDING_KEY);
    }
  }

  private async listenForClose(): Promise<void> {
    if (this.browserListener) {
      return;
    }

    this.browserListener = await Browser.addListener('browserFinished', () => {
      const ref = this.pending?.reference;
      if (ref) {
        this.zone.run(() => this.deliver(ref));
      }
    });
  }

  private deliver(reference: string): void {
    if (this.router.url.startsWith('/payment')) {
      this.returnsSubject.next(reference);
      return;
    }

    void this.router.navigate(['/payment'], { queryParams: { reference } });
  }
}
