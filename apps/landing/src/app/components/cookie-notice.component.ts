import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AnalyticsService } from '../core/analytics';

/**
 * Shows until the visitor accepts or declines analytics cookies. The privacy
 * page's Cookie settings button brings it back.
 */
@Component({
  selector: 'app-cookie-notice',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    @keyframes notice-rise {
      from {
        opacity: 0;
        transform: translateY(12px);
      }
      to {
        opacity: 1;
        transform: none;
      }
    }
    .notice-rise {
      animation: notice-rise 250ms ease-out both;
    }
  `,
  template: `
    @if (analytics.consent() === 'pending') {
      <div
        role="region"
        aria-label="Cookie notice"
        data-testid="cookie-notice"
        class="notice-rise fixed inset-x-0 bottom-0 z-50 border-t border-linen-200 bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(34,48,107,0.08)]"
      >
        <div class="container-site flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:gap-6">
          <p class="flex-1 text-[0.95rem] leading-relaxed text-ink-700">
            We use cookies to count visits and see which pages help people choose Steeze. Accept to allow an analytics
            cookie, or decline for anonymous counts only.
            <a routerLink="/privacy" fragment="cookies" class="font-semibold underline underline-offset-2">Privacy policy</a>
          </p>
          <div class="grid shrink-0 grid-cols-2 gap-2 sm:flex">
            <button type="button" class="btn-ghost min-h-11 !py-2.5" (click)="analytics.setConsent(false)">Decline</button>
            <button type="button" class="btn-primary min-h-11 !py-2.5" (click)="analytics.setConsent(true)">Accept</button>
          </div>
        </div>
      </div>
    }
  `
})
export class CookieNoticeComponent {
  readonly analytics = inject(AnalyticsService);
}
