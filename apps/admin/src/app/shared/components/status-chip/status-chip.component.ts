import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { StatusKind, enumLabel, statusTone } from '../../utils/enum-label';

/** A status pill with a readable label, coloured by what the status means. Styles: `.status-pill` in styles.scss. */
@Component({
  selector: 'app-status-chip',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="status-pill" [attr.data-tone]="tone">{{ label }}</span>`
})
export class StatusChipComponent {
  @Input({ required: true }) status: string | null | undefined = '';
  @Input() kind: StatusKind = 'order';
  /** Overrides the text, e.g. "Verified". */
  @Input() text?: string;

  get label(): string {
    return this.text ?? enumLabel(this.status);
  }

  get tone(): string {
    return statusTone(this.status, this.kind);
  }
}
