import { Injectable } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { readApiError } from '../utils/api-error';
import { RefundResult } from '../../core/models/api.types';
import { formatNaira } from '../pipes/naira.pipe';

/** Snackbar messages with the API's own error text. */
@Injectable({ providedIn: 'root' })
export class NotifyService {
  constructor(private snackBar: MatSnackBar) {}

  success(message: string): void {
    this.snackBar.open(message, 'Close', { duration: 4000 });
  }

  error(error: unknown, fallback?: string): void {
    this.snackBar.open(readApiError(error, fallback), 'Close', { duration: 8000, panelClass: 'snack-error' });
  }

  /** "Done. Refund: ..." for reject, cancel and completed returns. */
  withRefund(message: string, refund?: RefundResult): void {
    this.snackBar.open(`${message} ${describeRefund(refund)}`.trim(), 'Close', { duration: 10000 });
  }
}

export function describeRefund(refund?: RefundResult): string {
  if (!refund) {
    return '';
  }
  switch (refund.status) {
    case 'refunded':
      return `Refund of ${formatNaira(refund.amount ?? 0)} sent to the customer.`;
    case 'pending':
      return 'The refund could not be sent yet; it is waiting in Payments, Refunds due.';
    default:
      return 'No refund was needed (nothing was held in escrow).';
  }
}
