import { Component, inject } from '@angular/core';
import { SafeUrl } from '@angular/platform-browser';
import { ActivatedRoute } from '@angular/router';
import { UUID, trustedAppLink } from '../../core/app-link';
import { SeoService } from '../../core/seo.service';
import { DownloadButtonComponent } from '../../components/download-button.component';
import { IconComponent } from '../../components/icon.component';
import { StatusCardComponent } from '../../components/status-card.component';

/**
 * Target of order emails: /orders/<id>. Orders only exist in the app, so the
 * page offers steeze://orders/<id> and the APK.
 *
 * /orders (no id) is prerendered from this same component and served by
 * vercel.json for every /orders/<id>; the browser then fills in the id.
 */
@Component({
  standalone: true,
  selector: 'app-order-page',
  imports: [DownloadButtonComponent, IconComponent, StatusCardComponent],
  template: `
    <app-status-card eyebrow="Your order" title="Open this order in the Steeze app" icon="package">
      <p>
        Orders live in the app: follow progress, confirm delivery, request a return and rate the other side, all from the
        order screen.
      </p>

      @if (link) {
        <div class="pt-1">
          <a class="btn-primary" [href]="link">
            Open in the Steeze app
            <app-icon name="arrow-right" [size]="18" />
          </a>
        </div>
      }

      <div class="border-t border-linen-200 pt-5">
        <h2 class="!font-sans !text-base !font-semibold !tracking-normal">Not got the app on this phone?</h2>
        <p class="mt-2 text-sm text-ink-600">
          Download it and sign in with the account the order belongs to. The order will be waiting for you.
        </p>
        <div class="mt-4"><app-download-button /></div>
      </div>
    </app-status-card>
  `
})
export class OrderPage {
  readonly link: SafeUrl | null;

  constructor(seo: SeoService) {
    seo.apply({
      title: 'Open this order in the Steeze app',
      description: 'Follow your Steeze order, confirm delivery or request a return in the Steeze app.',
      path: 'orders',
      noindex: true
    });

    const id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
    this.link = UUID.test(id) ? trustedAppLink(`orders/${id}`) : null;
  }
}
