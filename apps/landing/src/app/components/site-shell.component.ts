import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { DownloadButtonComponent } from './download-button.component';
import { IconComponent } from './icon.component';
import { JoypinnessCreditComponent } from './joypinness-credit.component';
import { CookieNoticeComponent } from './cookie-notice.component';
import { AnalyticsService } from '../core/analytics';

interface NavLink {
  path: string;
  label: string;
}

@Component({
  selector: 'app-site-shell',
  standalone: true,
  imports: [
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    DownloadButtonComponent,
    IconComponent,
    JoypinnessCreditComponent,
    CookieNoticeComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a
      class="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow-card"
      href="#main"
      >Skip to content</a
    >

    <header class="sticky top-0 z-40 border-b border-linen-200/80 bg-linen-50/85 backdrop-blur-md">
      <div class="container-site flex h-[72px] items-center justify-between gap-6">
        <a routerLink="/" class="shrink-0" aria-label="Steeze home">
          <img src="assets/brand/steeze-logo.svg" alt="Steeze" width="142" height="36" class="h-9 w-auto" />
        </a>

        <nav class="hidden items-center gap-1 lg:flex" aria-label="Main">
          @for (link of nav; track link.path) {
            <a
              [routerLink]="link.path"
              routerLinkActive="!text-indigo-700 bg-indigo-50"
              class="rounded-lg px-3 py-2 text-[0.93rem] font-medium text-ink-700 no-underline transition hover:text-indigo-700"
              >{{ link.label }}</a
            >
          }
        </nav>

        <div class="flex items-center gap-2">
          <app-download-button [compact]="true" class="hidden sm:inline-flex" />
          <button
            type="button"
            class="inline-flex h-11 w-11 items-center justify-center rounded-lg text-indigo-800 hover:bg-indigo-50 lg:hidden"
            [attr.aria-expanded]="menuOpen()"
            aria-controls="mobile-menu"
            (click)="menuOpen.set(!menuOpen())"
          >
            <span class="sr-only">{{ menuOpen() ? 'Close menu' : 'Open menu' }}</span>
            <app-icon [name]="menuOpen() ? 'x' : 'menu'" [size]="24" />
          </button>
        </div>
      </div>

      @if (menuOpen()) {
        <nav id="mobile-menu" class="border-t border-linen-200 bg-linen-50 lg:hidden" aria-label="Main">
          <div class="container-site flex flex-col py-3">
            @for (link of nav; track link.path) {
              <a
                [routerLink]="link.path"
                routerLinkActive="!text-indigo-700"
                class="border-b border-linen-200 py-3.5 text-base font-medium text-ink-700 no-underline last:border-0"
                >{{ link.label }}</a
              >
            }
            <div class="py-4"><app-download-button /></div>
          </div>
        </nav>
      }
    </header>

    <main id="main">
      <router-outlet />
    </main>

    <footer class="bg-indigo-950 text-indigo-200">
      <div class="container-site grid gap-12 py-16 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <img src="assets/brand/steeze-logo-light.svg" alt="Steeze" width="142" height="36" class="h-9 w-auto" />
          <p class="mt-5 max-w-xs text-sm leading-relaxed text-indigo-300">
            Bespoke fashion, without the gamble. Made-to-measure clothing from verified designers, paid through escrow.
          </p>
          <div class="mt-6"><app-download-button tone="marigold" /></div>
        </div>

        @for (col of footer; track col.title) {
          <nav [attr.aria-label]="col.title">
            <p class="mb-4 text-xs font-semibold uppercase tracking-[0.14em] text-marigold-400">{{ col.title }}</p>
            <ul class="space-y-3 text-sm">
              @for (link of col.links; track link.path) {
                <li>
                  <a [routerLink]="link.path" class="text-indigo-200 no-underline transition hover:text-white">{{ link.label }}</a>
                </li>
              }
            </ul>
          </nav>
        }
      </div>

      <div class="border-t border-white/10">
        <div class="container-site flex flex-wrap items-center justify-between gap-4 py-6 text-xs text-indigo-300">
          <span>&copy; {{ year }} Steeze. All rights reserved.</span>
          <span class="inline-flex items-center gap-2">
            <app-icon name="shield-check" [size]="14" /> Payments processed by Paystack and held in escrow
          </span>
          <app-joypinness-credit />
        </div>
      </div>
    </footer>

    <app-cookie-notice />
  `
})
export class SiteShellComponent {
  readonly year = new Date().getFullYear();
  readonly menuOpen = signal(false);

  readonly nav: NavLink[] = [
    { path: '/how-it-works', label: 'How it works' },
    { path: '/for-designers', label: 'For designers' },
    { path: '/pricing', label: 'Pricing' },
    { path: '/about', label: 'About' },
    { path: '/faq', label: 'FAQ' },
    { path: '/contact', label: 'Contact' }
  ];

  readonly footer: { title: string; links: NavLink[] }[] = [
    {
      title: 'Ordering',
      links: [
        { path: '/how-it-works', label: 'How it works' },
        { path: '/pricing', label: 'Pricing' },
        { path: '/faq', label: 'FAQ' }
      ]
    },
    {
      title: 'Designers',
      links: [
        { path: '/for-designers', label: 'Sell on Steeze' },
        { path: '/pricing', label: 'Fees' },
        { path: '/contact', label: 'Talk to us' }
      ]
    },
    {
      title: 'Company',
      links: [
        { path: '/about', label: 'About' },
        { path: '/contact', label: 'Contact' },
        { path: '/terms', label: 'Terms' },
        { path: '/privacy', label: 'Privacy' },
        { path: '/delete-account', label: 'Delete your account' }
      ]
    }
  ];

  constructor() {
    inject(Router)
      .events.pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed()
      )
      .subscribe(() => this.menuOpen.set(false));

    inject(AnalyticsService).start();
  }
}
