import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { NgClass } from '@angular/common';
import { RouterLink } from '@angular/router';
import { APP_RELEASE, APP_RELEASE_DATE, APP_RELEASE_SIZE } from '../core/app-release';

/** Version, size and date of the current APK, with a link to the install guide. */
@Component({
  selector: 'app-release-meta',
  standalone: true,
  imports: [NgClass, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="text-sm" [ngClass]="onDark ? 'text-indigo-300' : 'text-ink-500'">
      Free, for Android {{ release.minAndroid }} or later. Version {{ release.version }},
      <span class="whitespace-nowrap">{{ size }}</span>, updated <span class="whitespace-nowrap">{{ date }}</span>.
      <a
        routerLink="/faq"
        fragment="install"
        class="whitespace-nowrap font-semibold underline underline-offset-4"
        [ngClass]="onDark ? '!text-marigold-400' : ''"
        >How to install</a
      >
    </p>
  `
})
export class ReleaseMetaComponent {
  /** Use on indigo backgrounds. */
  @Input() onDark = false;

  readonly release = APP_RELEASE;
  readonly size = APP_RELEASE_SIZE;
  readonly date = APP_RELEASE_DATE;
}
