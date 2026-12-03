import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { NgClass } from '@angular/common';
import { IconComponent } from './icon.component';

export type StatusTone = 'loading' | 'info' | 'success' | 'warning';

/**
 * A single centred card for the short pages people reach from an email or
 * a payment: reset password, verify email, payment return, order links.
 * The body goes in the default slot.
 */
@Component({
  selector: 'app-status-card',
  standalone: true,
  imports: [IconComponent, NgClass],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="relative overflow-hidden">
      <div class="pointer-events-none absolute inset-y-0 left-[8%] hidden text-linen-300 stitch-y lg:block" aria-hidden="true"></div>
      <div class="container-site relative py-12 sm:py-20">
        <div class="mx-auto max-w-xl">
          @if (eyebrow) {
            <p class="eyebrow">{{ eyebrow }}</p>
          }
          <div class="card !p-7 sm:!p-10" aria-live="polite" [attr.aria-busy]="tone === 'loading'">
            @if (tone === 'loading') {
              <span class="icon-tile h-12 w-12">
                <span class="h-6 w-6 animate-spin rounded-full border-[3px] border-indigo-200 border-t-indigo-700"></span>
              </span>
            } @else {
              <span class="h-12 w-12" [ngClass]="tone === 'warning' ? 'icon-tile-warm' : 'icon-tile'">
                <app-icon [name]="icon" [size]="24" />
              </span>
            }
            <h1 class="mt-6 !text-3xl sm:!text-4xl">{{ title }}</h1>
            <div class="mt-4 space-y-4 text-ink-700">
              <ng-content />
            </div>
          </div>
        </div>
      </div>
    </section>
  `
})
export class StatusCardComponent {
  @Input({ required: true }) title = '';
  @Input() eyebrow = '';
  @Input() icon = 'check';
  @Input() tone: StatusTone = 'info';
}
