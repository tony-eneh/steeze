import { Pipe, PipeTransform } from '@angular/core';

const formatter = new Intl.NumberFormat('en-NG', {
  style: 'currency',
  currency: 'NGN',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2
});

export function formatNaira(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '') {
    return '';
  }
  const amount = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(amount) ? formatter.format(amount) : String(value);
}

/** Money from the API (numbers or Decimal strings) as "₦15,000". */
@Pipe({
  name: 'naira',
  standalone: true
})
export class NairaPipe implements PipeTransform {
  transform(value: number | string | null | undefined): string {
    return formatNaira(value);
  }
}
