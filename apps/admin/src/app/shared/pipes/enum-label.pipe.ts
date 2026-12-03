import { Pipe, PipeTransform } from '@angular/core';
import { enumLabel } from '../utils/enum-label';

/** `READY_FOR_PICKUP | enumLabel` → "Ready for pickup". */
@Pipe({
  name: 'enumLabel',
  standalone: true
})
export class EnumLabelPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    return enumLabel(value);
  }
}
