import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SeoService } from '../../core/seo.service';
import { IconComponent } from '../../components/icon.component';
import { StatusCardComponent } from '../../components/status-card.component';

/**
 * Shown for unknown URLs. Prerendered at /404 so vercel.json can serve it
 * with a real 404 status for every path that is not a file.
 */
@Component({
  standalone: true,
  selector: 'app-not-found-page',
  imports: [RouterLink, IconComponent, StatusCardComponent],
  template: `
    <app-status-card eyebrow="Error 404" title="We could not find that page" icon="compass" tone="warning">
      <p>The link may be mistyped, or the page may have moved. These are the pages people usually look for:</p>
      <ul class="grid gap-2 sm:grid-cols-2">
        @for (link of links; track link.path) {
          <li>
            <a
              [routerLink]="link.path"
              class="flex items-center gap-2 rounded-lg border border-linen-200 px-3 py-2.5 font-medium no-underline hover:border-indigo-300 hover:bg-indigo-50"
            >
              <app-icon [name]="link.icon" [size]="18" />
              {{ link.label }}
            </a>
          </li>
        }
      </ul>
      <p class="text-sm text-ink-600">
        Followed a link from a Steeze email? Orders, payments and your account live in the Steeze app.
      </p>
    </app-status-card>
  `
})
export class NotFoundPage {
  readonly links = [
    { path: '/', label: 'Home', icon: 'house' },
    { path: '/how-it-works', label: 'How it works', icon: 'shirt' },
    { path: '/faq', label: 'FAQ', icon: 'circle-help' },
    { path: '/contact', label: 'Contact us', icon: 'mail' }
  ];

  constructor(seo: SeoService) {
    seo.apply({
      title: 'Page not found',
      description: 'The page you were looking for is not on the Steeze website.',
      path: '404',
      noindex: true
    });
  }
}
