import { Component, PLATFORM_ID, afterNextRender, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { SafeUrl } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { SAFE_REFERENCE, appLink, trustedAppLink } from '../../core/app-link';
import { SeoService } from '../../core/seo.service';
import { DownloadButtonComponent } from '../../components/download-button.component';
import { IconComponent } from '../../components/icon.component';
import { StatusCardComponent } from '../../components/status-card.component';

/**
 * Where Paystack sends the customer after checkout:
 * /payment/callback?trxref=<ref>&reference=<ref>
 *
 * The page does not verify the payment (that needs the customer's token).
 * It hands the reference back to the app through steeze://payment, and the
 * app verifies it.
 */
@Component({
  standalone: true,
  selector: 'app-payment-callback-page',
  imports: [RouterLink, DownloadButtonComponent, IconComponent, StatusCardComponent],
  template: `
    <app-status-card eyebrow="Payment" title="Payment received" icon="circle-check" tone="success">
      <p>
        Return to the Steeze app to see your order. The app checks the payment with Paystack and updates the order straight
        away.
      </p>

      <div class="flex flex-wrap items-center gap-3 pt-1">
        <a class="btn-primary" [href]="link()">
          Return to the Steeze app
          <app-icon name="arrow-right" [size]="18" />
        </a>
      </div>

      @if (reference()) {
        <p class="text-sm text-ink-500">
          Payment reference: <span class="break-all font-mono text-ink-700">{{ reference() }}</span>
        </p>
      }

      <p class="text-sm text-ink-600">
        Left the payment page without paying? Nothing was charged, and the order stays unpaid until you pay for it.
      </p>

      <div class="border-t border-linen-200 pt-5">
        <h2 class="!font-sans !text-base !font-semibold !tracking-normal">The app did not open?</h2>
        <p class="mt-2 text-sm text-ink-600">
          If you paid on another device, open the Steeze app on your phone: the order is saved to your account. If the app
          is not on this phone, download it and sign in.
        </p>
        <div class="mt-4 flex flex-wrap items-center gap-3">
          <app-download-button />
          <a class="btn-ghost" routerLink="/">Go to the Steeze website</a>
        </div>
      </div>
    </app-status-card>
  `
})
export class PaymentCallbackPage {
  readonly reference = signal('');
  readonly link = signal<SafeUrl>(trustedAppLink('payment'));

  constructor(seo: SeoService) {
    seo.apply({
      title: 'Payment received',
      description: 'Return to the Steeze app to see your order.',
      path: 'payment/callback',
      noindex: true
    });

    if (!isPlatformBrowser(inject(PLATFORM_ID))) {
      return;
    }

    const query = inject(ActivatedRoute).snapshot.queryParamMap;
    const candidate = (query.get('reference') || query.get('trxref') || '').trim();
    const reference = SAFE_REFERENCE.test(candidate) ? candidate : '';
    const params: Record<string, string> = reference ? { reference } : {};

    this.reference.set(reference);
    this.link.set(trustedAppLink('payment', params));

    // Inside the app's in-app browser this closes the tab and returns to the
    // order. Only tried on Android: desktop browsers can replace the page with
    // an "unknown address" error, and there the button and fallback are enough.
    afterNextRender(() => {
      if (/android/i.test(navigator.userAgent)) {
        window.location.href = appLink('payment', params);
      }
    });
  }
}
