import { OrderAction, OrderStatus } from '../../../core/models/api.types';

export interface OrderActionDef {
  action: OrderAction;
  label: string;
  icon: string;
  /** Statuses the API accepts this action from (apps/api/src/modules/orders/orders.service.ts). */
  from: OrderStatus[];
  /** Courier steps are the admin's own job; overrides act for the designer or customer. */
  group: 'courier' | 'override';
  color: 'primary' | 'accent' | 'warn';
  title: string;
  message: string;
  confirmText: string;
  /** Reject and cancel answer with a refund outcome. */
  refunds?: boolean;
}

export const ORDER_ACTIONS: OrderActionDef[] = [
  {
    action: 'picked-up',
    label: 'Mark picked up',
    icon: 'inventory_2',
    from: ['READY_FOR_PICKUP'],
    group: 'courier',
    color: 'primary',
    title: 'Courier picked up the garment?',
    message: 'Record that the courier collected the garment from the designer. The customer and designer are notified.',
    confirmText: 'Mark picked up'
  },
  {
    action: 'in-transit',
    label: 'Mark in transit',
    icon: 'local_shipping',
    from: ['PICKED_UP'],
    group: 'courier',
    color: 'primary',
    title: 'Garment on its way?',
    message: 'Record that the courier is taking the garment to the customer.',
    confirmText: 'Mark in transit'
  },
  {
    action: 'delivered',
    label: 'Mark delivered',
    icon: 'where_to_vote',
    from: ['IN_TRANSIT'],
    group: 'courier',
    color: 'primary',
    title: 'Delivered to the customer?',
    message:
      'This starts the customer\'s confirmation window. When it ends without a return request the order auto-confirms and the escrow is released to the designer.',
    confirmText: 'Mark delivered'
  },
  {
    action: 'accept',
    label: 'Accept for designer',
    icon: 'thumb_up',
    from: ['PAID'],
    group: 'override',
    color: 'primary',
    title: 'Accept this order for the designer?',
    message: 'Use this when the designer has agreed to make the order but cannot update it themselves.',
    confirmText: 'Accept order'
  },
  {
    action: 'reject',
    label: 'Reject and refund',
    icon: 'block',
    from: ['PAID'],
    group: 'override',
    color: 'warn',
    title: 'Reject this order?',
    message: 'The order is rejected and the customer is refunded in full through Paystack.',
    confirmText: 'Reject and refund',
    refunds: true
  },
  {
    action: 'in-progress',
    label: 'Mark in progress',
    icon: 'content_cut',
    from: ['ACCEPTED'],
    group: 'override',
    color: 'primary',
    title: 'Mark this order in progress?',
    message: 'Record that the designer has started making the garment.',
    confirmText: 'Mark in progress'
  },
  {
    action: 'ready',
    label: 'Mark ready for pickup',
    icon: 'checkroom',
    from: ['IN_PROGRESS'],
    group: 'override',
    color: 'primary',
    title: 'Garment ready for pickup?',
    message: 'Record that the garment is finished and waiting at the designer\'s shop for the courier.',
    confirmText: 'Mark ready'
  },
  {
    action: 'confirm',
    label: 'Confirm for customer',
    icon: 'task_alt',
    from: ['DELIVERED'],
    group: 'override',
    color: 'warn',
    title: 'Confirm delivery for the customer?',
    message:
      'This releases the escrow to the designer (the garment price less commission) and cannot be undone. Only do this when the customer has confirmed they are happy, or asked you to.',
    confirmText: 'Confirm and release escrow'
  },
  {
    action: 'cancel',
    label: 'Cancel order',
    icon: 'cancel',
    from: ['PENDING_PAYMENT', 'PAID'],
    group: 'override',
    color: 'warn',
    title: 'Cancel this order?',
    message: 'The order is cancelled. If the customer has paid, they are refunded in full through Paystack.',
    confirmText: 'Cancel order',
    refunds: true
  }
];

export function actionsFor(status: OrderStatus): OrderActionDef[] {
  return ORDER_ACTIONS.filter((definition) => definition.from.includes(status));
}
