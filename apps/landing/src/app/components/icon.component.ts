import { ChangeDetectionStrategy, Component, Input, OnChanges, inject } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { ICONS } from './icons';

/**
 * Inline Lucide icon. Decorative by default; pass `label` when it carries meaning.
 *
 * The whole <svg> is set as innerHTML on the host's span rather than binding the
 * paths into an <svg> template: the server DOM used for prerendering (domino)
 * does not implement innerHTML on SVG elements.
 */
@Component({
  selector: 'app-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="contents" [innerHTML]="markup"></span>`,
  styles: [':host{display:inline-flex;line-height:0}']
})
export class IconComponent implements OnChanges {
  private readonly sanitizer = inject(DomSanitizer);

  @Input({ required: true }) name = '';
  @Input() size = 20;
  @Input() stroke = 2;
  @Input() label = '';

  markup: SafeHtml = '';

  ngOnChanges(): void {
    const a11y = this.label
      ? `role="img" aria-label="${this.label.replace(/"/g, '&quot;')}"`
      : 'aria-hidden="true" focusable="false"';
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${this.size}" height="${this.size}" ` +
      `fill="none" stroke="currentColor" stroke-width="${this.stroke}" stroke-linecap="round" ` +
      `stroke-linejoin="round" ${a11y}>${ICONS[this.name] ?? ''}</svg>`;
    // Icon markup is static and bundled with the app; only label is escaped above.
    this.markup = this.sanitizer.bypassSecurityTrustHtml(svg);
  }
}
