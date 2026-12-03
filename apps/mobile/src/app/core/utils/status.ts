import { OrderStatus } from '../models/order.models';

export type StatusTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING_PAYMENT: 'Awaiting payment',
  PAID: 'Paid, waiting for designer',
  ACCEPTED: 'Accepted',
  REJECTED: 'Declined by designer',
  IN_PROGRESS: 'Being made',
  READY_FOR_PICKUP: 'Ready for pickup',
  PICKED_UP: 'Picked up by courier',
  IN_TRANSIT: 'On the way',
  DELIVERED: 'Delivered',
  CONFIRMED: 'Completed',
  AUTO_CONFIRMED: 'Completed',
  RETURN_REQUESTED: 'Return requested',
  RETURN_PICKUP: 'Return pickup',
  RETURN_IN_TRANSIT: 'Return on the way',
  RETURNED: 'Returned',
  CANCELLED: 'Cancelled',
  DISPUTED: 'Under review'
};

/** Shorter wording for designers, who see the same order from the bench. */
const DESIGNER_STATUS_LABELS: Partial<Record<OrderStatus, string>> = {
  PAID: 'New, needs your answer',
  REJECTED: 'Declined',
  IN_PROGRESS: 'In progress',
  READY_FOR_PICKUP: 'Waiting for courier'
};

const ORDER_STATUS_TONES: Record<OrderStatus, StatusTone> = {
  PENDING_PAYMENT: 'warning',
  PAID: 'info',
  ACCEPTED: 'info',
  REJECTED: 'danger',
  IN_PROGRESS: 'info',
  READY_FOR_PICKUP: 'info',
  PICKED_UP: 'info',
  IN_TRANSIT: 'info',
  DELIVERED: 'warning',
  CONFIRMED: 'success',
  AUTO_CONFIRMED: 'success',
  RETURN_REQUESTED: 'warning',
  RETURN_PICKUP: 'warning',
  RETURN_IN_TRANSIT: 'warning',
  RETURNED: 'neutral',
  CANCELLED: 'neutral',
  DISPUTED: 'danger'
};

const RETURN_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Waiting for review',
  APPROVED: 'Approved',
  PICKUP_DISPATCHED: 'Courier on the way to collect',
  IN_TRANSIT: 'On its way back',
  RETURNED: 'Returned and refunded',
  REJECTED: 'Not approved'
};

const RETURN_STATUS_TONES: Record<string, StatusTone> = {
  PENDING: 'warning',
  APPROVED: 'info',
  PICKUP_DISPATCHED: 'info',
  IN_TRANSIT: 'info',
  RETURNED: 'success',
  REJECTED: 'danger'
};

const WITHDRAWAL_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Requested',
  PROCESSING: 'Sending to bank',
  PAID: 'Paid',
  FAILED: 'Failed',
  REJECTED: 'Declined'
};

const WITHDRAWAL_STATUS_TONES: Record<string, StatusTone> = {
  PENDING: 'warning',
  PROCESSING: 'info',
  PAID: 'success',
  FAILED: 'danger',
  REJECTED: 'danger'
};

export type StatusKind = 'order' | 'designer-order' | 'return' | 'withdrawal';

export function statusLabel(
  status: string | null | undefined,
  kind: StatusKind = 'order'
): string {
  if (!status) {
    return '';
  }

  switch (kind) {
    case 'designer-order':
      return (
        DESIGNER_STATUS_LABELS[status as OrderStatus] ??
        ORDER_STATUS_LABELS[status as OrderStatus] ??
        humanize(status)
      );
    case 'return':
      return RETURN_STATUS_LABELS[status] ?? humanize(status);
    case 'withdrawal':
      return WITHDRAWAL_STATUS_LABELS[status] ?? humanize(status);
    default:
      return ORDER_STATUS_LABELS[status as OrderStatus] ?? humanize(status);
  }
}

export function statusTone(
  status: string | null | undefined,
  kind: StatusKind = 'order'
): StatusTone {
  if (!status) {
    return 'neutral';
  }

  switch (kind) {
    case 'return':
      return RETURN_STATUS_TONES[status] ?? 'neutral';
    case 'withdrawal':
      return WITHDRAWAL_STATUS_TONES[status] ?? 'neutral';
    default:
      return ORDER_STATUS_TONES[status as OrderStatus] ?? 'neutral';
  }
}

/** PICKED_UP becomes "Picked up" for anything without a written label. */
export function humanize(value: string): string {
  const words = value.toLowerCase().replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
