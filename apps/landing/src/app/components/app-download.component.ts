import { ChangeDetectionStrategy, Component, Input, computed, inject } from '@angular/core';
import { SettingsService } from '../core/settings.service';
import { DownloadButtonComponent } from './download-button.component';
import { IconComponent } from './icon.component';
import { PhoneMockupComponent } from './phone-mockup.component';

/** "Get the app" band with the APK download. Used near the bottom of most pages. */
@Component({
  selector: 'app-app-download',
  standalone: true,
  imports: [DownloadButtonComponent, IconComponent, PhoneMockupComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section id="download" class="section relative overflow-hidden bg-indigo-900 text-white" aria-labelledby="download-title">
      <div class="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-indigo-700/40 blur-3xl" aria-hidden="true"></div>
      <div class="pointer-events-none absolute bottom-10 left-0 right-0 text-marigold-500/30 stitch-x" aria-hidden="true"></div>

      <div class="container-site relative grid items-center gap-14 lg:grid-cols-[1.15fr_1fr]">
        <div>
          <p class="eyebrow eyebrow-light">The Steeze app</p>
          <h2 id="download-title" class="!text-white">{{ title }}</h2>
          <p class="mt-5 max-w-xl text-lg text-indigo-200">{{ lede }}</p>

          <ul class="mt-8 space-y-4">
            @for (point of points ?? defaultPoints(); track point.text) {
              <li class="flex items-start gap-3">
                <span class="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-marigold-400">
                  <app-icon [name]="point.icon" [size]="18" />
                </span>
                <span class="pt-1.5 text-indigo-100">{{ point.text }}</span>
              </li>
            }
          </ul>

          <div class="mt-10 flex flex-wrap items-center gap-4">
            <app-download-button tone="marigold" />
            <p class="max-w-xs text-sm text-indigo-300">
              Free. Android 7.0 or later. If Android asks, allow installs from your browser to finish.
            </p>
          </div>
        </div>

        <div class="relative flex justify-center lg:justify-end">
          <div class="absolute bottom-6 left-1/2 top-6 w-56 -translate-x-1/2 rounded-panel bg-marigold-500 lg:left-auto lg:right-24 lg:translate-x-0" aria-hidden="true"></div>
          <div class="relative rotate-[3deg]">
            <app-phone-mockup />
          </div>
        </div>
      </div>
    </section>
  `
})
export class AppDownloadComponent {
  @Input() title = 'Everything happens in the app';
  @Input() lede =
    'Browse catalogues, place and pay for orders, follow each one from the cutting table to your door, and confirm delivery when you are happy.';

  /** Leave unset for the customer points below. */
  @Input() points: { icon: string; text: string }[] | null = null;

  private readonly settings = inject(SettingsService);

  readonly defaultPoints = computed(() => [
    { icon: 'ruler', text: 'Save your measurements once and reuse them on every order.' },
    { icon: 'truck', text: 'Get notified as your order is accepted, made, collected and delivered.' },
    {
      icon: 'shield-check',
      text: `Confirm delivery to release payment, or request a return within ${this.settings.window()}.`
    }
  ]);
}
