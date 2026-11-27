import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IconComponent } from './icon.component';

/** Illustration of the Steeze app's design screen, drawn in HTML so it stays sharp and light. */
@Component({
  selector: 'app-phone-mockup',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="relative mx-auto w-[260px] rounded-[2.6rem] bg-indigo-950 p-2.5 shadow-float ring-1 ring-white/10 sm:w-[280px]"
      role="img"
      aria-label="The Steeze app showing a design with fabric choices, a price, and an order button that pays into escrow"
    >
      <div class="overflow-hidden rounded-[2.1rem] bg-linen-50" aria-hidden="true">
        <div class="flex items-center justify-between px-5 pb-2 pt-4">
          <img src="assets/brand/steeze-mark.svg" alt="" class="h-7 w-7" width="28" height="28" />
          <span class="text-[0.7rem] font-semibold text-ink-600">Explore</span>
          <span class="text-indigo-700"><app-icon name="bell" [size]="18" /></span>
        </div>

        <div class="px-3">
          <img
            src="assets/img/hero-print-duo-480.webp"
            alt=""
            width="480"
            height="315"
            class="h-40 w-full rounded-2xl object-cover object-[50%_35%]"
          />
        </div>

        <div class="space-y-3 px-4 pb-5 pt-3">
          <div>
            <p class="font-display text-[1.05rem] font-semibold leading-tight text-indigo-900">Adire two-piece</p>
            <p class="mt-0.5 flex items-center gap-1 text-[0.7rem] text-ink-600">
              by Ada Studio
              <span class="text-indigo-600"><app-icon name="badge-check" [size]="13" /></span>
              <span class="ml-1 inline-flex items-center gap-0.5 text-marigold-700">
                <app-icon name="star" [size]="11" /> 4.9
              </span>
            </p>
          </div>

          <div>
            <p class="mb-1.5 text-[0.62rem] font-semibold uppercase tracking-wider text-ink-500">Fabric</p>
            <div class="flex gap-2">
              <span class="h-7 w-7 rounded-full bg-indigo-700 ring-2 ring-marigold-500 ring-offset-2 ring-offset-linen-50"></span>
              <span class="h-7 w-7 rounded-full bg-[#2f8f83]"></span>
              <span class="h-7 w-7 rounded-full bg-clay-500"></span>
              <span class="h-7 w-7 rounded-full bg-marigold-400"></span>
            </div>
          </div>

          <div class="flex items-center justify-between rounded-xl bg-white px-3 py-2 ring-1 ring-linen-200">
            <span class="flex items-center gap-1.5 text-[0.68rem] text-ink-600">
              <span class="text-indigo-700"><app-icon name="ruler" [size]="14" /></span>
              Measurements linked
            </span>
            <span class="text-[#2f7d5b]"><app-icon name="check" [size]="14" /></span>
          </div>

          <div class="flex items-center justify-between pt-1">
            <div>
              <p class="text-[0.6rem] uppercase tracking-wider text-ink-500">Total</p>
              <p class="font-display text-lg font-semibold text-indigo-900">₦52,500</p>
            </div>
            <span class="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-3.5 py-2 text-[0.72rem] font-semibold text-white">
              <app-icon name="shield-check" [size]="14" /> Pay into escrow
            </span>
          </div>
        </div>
      </div>
    </div>
  `
})
export class PhoneMockupComponent {}
