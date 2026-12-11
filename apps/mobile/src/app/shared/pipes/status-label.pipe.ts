import { Pipe, PipeTransform } from '@angular/core';
import { StatusKind, statusLabel } from '../../core/utils/status';

/** ORDER_STATUS values in words: `order.status | statusLabel`. */
@Pipe({ name: 'statusLabel', standalone: true })
export class StatusLabelPipe implements PipeTransform {
  transform(status: string | null | undefined, kind: StatusKind = 'order'): string {
    return statusLabel(status, kind);
  }
}
