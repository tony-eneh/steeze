/** Readable names for the API's enum values (order, payment, return, withdrawal statuses and roles). */
const LABELS: Record<string, string> = {
  // Orders
  PENDING_PAYMENT: 'Awaiting payment',
  PAID: 'Paid',
  ACCEPTED: 'Accepted',
  REJECTED: 'Rejected',
  IN_PROGRESS: 'In progress',
  READY_FOR_PICKUP: 'Ready for pickup',
  PICKED_UP: 'Picked up',
  IN_TRANSIT: 'In transit',
  DELIVERED: 'Delivered',
  CONFIRMED: 'Confirmed',
  AUTO_CONFIRMED: 'Auto-confirmed',
  RETURN_REQUESTED: 'Return requested',
  RETURN_PICKUP: 'Return pickup',
  RETURN_IN_TRANSIT: 'Return in transit',
  RETURNED: 'Returned',
  CANCELLED: 'Cancelled',
  DISPUTED: 'Disputed',
  // Payments
  PENDING: 'Pending',
  HELD_IN_ESCROW: 'Held in escrow',
  RELEASED: 'Released',
  REFUNDED: 'Refunded',
  PARTIALLY_REFUNDED: 'Partly refunded',
  // Returns
  APPROVED: 'Approved',
  PICKUP_DISPATCHED: 'Courier dispatched',
  // Withdrawals
  PROCESSING: 'Processing',
  FAILED: 'Failed',
  // Accounts and designers
  VERIFIED: 'Verified',
  UNVERIFIED: 'Not verified',
  ACTIVE: 'Active',
  INACTIVE: 'Deactivated',
  DELETED: 'Deleted',
  // Designs
  PUBLISHED: 'Published',
  DRAFT: 'Draft',
  DESIGN_INACTIVE: 'Inactive',
  // Roles
  CUSTOMER: 'Customer',
  DESIGNER: 'Designer',
  ADMIN: 'Admin'
};

export function enumLabel(value: string | null | undefined): string {
  if (!value) {
    return '';
  }

  const known = LABELS[value];
  if (known) {
    return known;
  }

  const words = value.toLowerCase().replace(/[_-]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export type StatusTone = 'neutral' | 'info' | 'progress' | 'warning' | 'success' | 'danger';
export type StatusKind = 'order' | 'payment' | 'return' | 'withdrawal' | 'generic';

const ORDER_TONES: Record<string, StatusTone> = {
  PENDING_PAYMENT: 'neutral',
  PAID: 'info',
  ACCEPTED: 'progress',
  IN_PROGRESS: 'progress',
  READY_FOR_PICKUP: 'warning',
  PICKED_UP: 'progress',
  IN_TRANSIT: 'progress',
  DELIVERED: 'info',
  CONFIRMED: 'success',
  AUTO_CONFIRMED: 'success',
  RETURN_REQUESTED: 'warning',
  RETURN_PICKUP: 'warning',
  RETURN_IN_TRANSIT: 'warning',
  RETURNED: 'neutral',
  REJECTED: 'danger',
  CANCELLED: 'neutral',
  DISPUTED: 'danger'
};

const KIND_TONES: Record<StatusKind, Record<string, StatusTone>> = {
  order: ORDER_TONES,
  payment: {
    PENDING: 'neutral',
    HELD_IN_ESCROW: 'info',
    RELEASED: 'success',
    REFUNDED: 'neutral',
    PARTIALLY_REFUNDED: 'warning'
  },
  return: {
    PENDING: 'warning',
    APPROVED: 'info',
    PICKUP_DISPATCHED: 'progress',
    IN_TRANSIT: 'progress',
    RETURNED: 'success',
    REJECTED: 'neutral'
  },
  withdrawal: {
    PENDING: 'warning',
    PROCESSING: 'progress',
    PAID: 'success',
    FAILED: 'danger',
    REJECTED: 'neutral'
  },
  generic: {
    VERIFIED: 'success',
    UNVERIFIED: 'warning',
    ACTIVE: 'success',
    INACTIVE: 'danger',
    DELETED: 'neutral',
    PUBLISHED: 'success',
    DRAFT: 'warning',
    DESIGN_INACTIVE: 'neutral',
    ADMIN: 'progress',
    DESIGNER: 'info',
    CUSTOMER: 'neutral'
  }
};

export function statusTone(value: string | null | undefined, kind: StatusKind = 'order'): StatusTone {
  if (!value) {
    return 'neutral';
  }
  return KIND_TONES[kind][value] ?? ORDER_TONES[value] ?? 'neutral';
}
