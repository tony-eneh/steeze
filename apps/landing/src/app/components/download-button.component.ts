import { ChangeDetectionStrategy, Component, ElementRef, Input, inject } from '@angular/core';
import { NgClass } from '@angular/common';
import { APP_RELEASE } from '../core/app-release';
import { AnalyticsService, placeOf } from '../core/analytics';
import { IconComponent } from './icon.component';

/**
 * Link to the Android APK. `tone` picks the colourway for light or dark
 * backgrounds; `compact` is the single-line version used in the header.
 */
@Component({
  selector: 'app-download-button',
  standalone: true,
  imports: [IconComponent, NgClass],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a
      [href]="apkUrl"
      download="steeze.apk"
      rel="noopener"
      [ngClass]="classes"
      [attr.aria-label]="'Download the Steeze app for Android (APK, version ' + version + ')'"
      (click)="onClick()"
    >
      <app-icon name="download" [size]="compact ? 18 : 22" />
      @if (compact) {
        <span>Get the app</span>
      } @else {
        <span class="flex flex-col items-start leading-tight">
          <span class="text-[0.7rem] font-medium uppercase tracking-[0.12em] opacity-80">Download for</span>
          <span class="text-base font-semibold">Android</span>
        </span>
      }
    </a>
  `
})
export class DownloadButtonComponent {
  @Input() tone: 'indigo' | 'marigold' = 'indigo';
  @Input() compact = false;

  readonly apkUrl = APP_RELEASE.url;
  readonly version = APP_RELEASE.version;

  private readonly analytics = inject(AnalyticsService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /**
   * Designers sign up in the app, so on the designers page the download is
   * also counted as a designer signup click.
   */
  onClick(): void {
    const where = placeOf(this.host.nativeElement);
    const path = location.pathname;
    this.analytics.track('apk_download_clicked', { path, where, version: this.version });
    if (path === '/for-designers') {
      this.analytics.track('designer_signup_clicked', { path, where });
    }
  }

  get classes(): string {
    const base = this.tone === 'marigold' ? 'btn-accent' : 'btn-primary';
    return this.compact ? `${base} !px-4 !py-2.5 text-sm` : `${base} !py-2.5 !pl-4 !pr-6`;
  }
}
