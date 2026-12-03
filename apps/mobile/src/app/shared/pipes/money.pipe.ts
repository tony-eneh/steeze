import { Pipe, PipeTransform } from '@angular/core';

const formatters = new Map<string, Intl.NumberFormat>();

/** Formats an amount as currency: 25000 becomes "₦25,000". */
export function formatMoney(
  value: number | string | null | undefined,
  currency = 'NGN'
): string {
  if (value === null || value === undefined || value === '') {
    return '';
  }

  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return '';
  }

  // Whole amounts drop the kobo; anything else shows both decimals.
  const decimals = Number.isInteger(amount) ? 0 : 2;
  const key = `${currency}:${decimals}`;
  let formatter = formatters.get(key);

  if (!formatter) {
    try {
      formatter = new Intl.NumberFormat('en-NG', {
        style: 'currency',
        currency,
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
      });
    } catch {
      // An unknown currency code: fall back to the plain number.
      formatter = new Intl.NumberFormat('en-NG', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
      });
    }
    formatters.set(key, formatter);
  }

  return formatter.format(amount);
}

@Pipe({ name: 'money', standalone: true })
export class MoneyPipe implements PipeTransform {
  transform(
    value: number | string | null | undefined,
    currency: string | null | undefined = 'NGN'
  ): string {
    return formatMoney(value, currency || 'NGN');
  }
}
