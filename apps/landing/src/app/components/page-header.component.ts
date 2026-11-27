import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { NgClass } from '@angular/common';

/**
 * Top-of-page header for inner pages. Put action buttons in the default slot.
 * With `image`, the header splits into copy and a framed photo.
 */
@Component({
  selector: 'app-page-header',
  standalone: true,
  imports: [NgClass],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="relative overflow-hidden border-b border-linen-200">
      <div class="pointer-events-none absolute inset-y-0 left-[8%] hidden text-linen-300 stitch-y lg:block" aria-hidden="true"></div>
      <div
        class="container-site relative grid items-center gap-12 py-14 sm:py-20"
        [ngClass]="image ? 'lg:grid-cols-[1.2fr_1fr]' : ''"
      >
        <div>
          @if (eyebrow) {
            <p class="eyebrow">{{ eyebrow }}</p>
          }
          <h1>{{ title }}</h1>
          @if (lede) {
            <p class="lede mt-6">{{ lede }}</p>
          }
          <div class="mt-8 flex flex-wrap items-center gap-3 empty:hidden"><ng-content /></div>
        </div>

        @if (image) {
          <div class="relative mx-auto w-full max-w-md lg:max-w-none">
            <div class="absolute -bottom-4 -right-4 h-full w-full rounded-panel bg-marigold-500" aria-hidden="true"></div>
            <img
              [src]="'assets/img/' + image + '.webp'"
              [attr.srcset]="'assets/img/' + image + '-480.webp 480w, assets/img/' + image + '.webp 960w'"
              sizes="(min-width: 1024px) 440px, 90vw"
              [alt]="imageAlt"
              width="960"
              height="640"
              class="photo relative aspect-[4/3] shadow-float"
              [style.object-position]="imagePosition"
            />
          </div>
        }
      </div>
    </section>
  `
})
export class PageHeaderComponent {
  @Input() eyebrow = '';
  @Input({ required: true }) title = '';
  @Input() lede = '';
  /** Basename of a photo in assets/img (both the full and -480 versions must exist). */
  @Input() image = '';
  @Input() imageAlt = '';
  @Input() imagePosition = '50% 50%';
}
