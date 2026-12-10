import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Footer credit: "Built by" plus a link with the Joypinness weave mark. */
@Component({
  selector: 'app-joypinness-credit',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex items-center gap-1.5' },
  template: `
    <span>Built by</span>
    <a
      [href]="href"
      target="_blank"
      rel="noopener"
      class="inline-flex min-h-11 items-center gap-1.5 text-indigo-200 no-underline transition hover:text-white sm:min-h-0"
    >
      <svg viewBox="0 0 100 100" width="16" height="16" fill="currentColor" aria-hidden="true" focusable="false" class="shrink-0">
        <rect x="26" y="10" width="16" height="80" />
        <rect x="58" y="10" width="16" height="80" />
        <rect x="10" y="26" width="13.44" height="16" />
        <rect x="44.56" y="26" width="45.44" height="16" />
        <rect x="10" y="58" width="45.44" height="16" />
        <rect x="76.56" y="58" width="13.44" height="16" />
      </svg>
      Joypinness
    </a>
  `
})
export class JoypinnessCreditComponent {
  readonly href = 'https://joypinness.com/?utm_source=steeze&utm_medium=referral&utm_campaign=product-footer';
}
