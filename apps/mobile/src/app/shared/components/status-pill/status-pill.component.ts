import { Component, Input } from '@angular/core';
import {
  StatusKind,
  StatusTone,
  statusLabel,
  statusTone
} from '../../../core/utils/status';

/**
 * A coloured status badge. Give it a raw `status` (and its `kind`) to get the
 * readable label and tone, or a `label` and `tone` directly.
 */
@Component({
  selector: 'app-status-pill',
  standalone: true,
  templateUrl: './status-pill.component.html',
  styleUrl: './status-pill.component.scss'
})
export class StatusPillComponent {
  @Input() status: string | null | undefined = null;
  @Input() kind: StatusKind = 'order';
  @Input() label = '';
  @Input() tone: StatusTone | null = null;

  get resolvedLabel(): string {
    return this.label || statusLabel(this.status, this.kind);
  }

  get resolvedTone(): StatusTone {
    return this.tone ?? statusTone(this.status, this.kind);
  }
}
