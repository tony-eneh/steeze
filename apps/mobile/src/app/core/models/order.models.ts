import { Decimal } from './api.models';
import { DesignAddOn, DesignImage, FabricOption } from './design.models';

export type OrderStatus =
  | 'PENDING_PAYMENT'
  | 'PAID'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'IN_PROGRESS'
  | 'READY_FOR_PICKUP'
  | 'PICKED_UP'
  | 'IN_TRANSIT'
  | 'DELIVERED'
  | 'CONFIRMED'
  | 'AUTO_CONFIRMED'
  | 'RETURN_REQUESTED'
  | 'RETURN_PICKUP'
  | 'RETURN_IN_TRANSIT'
  | 'RETURNED'
  | 'CANCELLED'
  | 'DISPUTED';

export const ORDER_STATUSES: OrderStatus[] = [
  'PENDING_PAYMENT',
  'PAID',
  'ACCEPTED',
  'REJECTED',
  'IN_PROGRESS',
  'READY_FOR_PICKUP',
  'PICKED_UP',
  'IN_TRANSIT',
  'DELIVERED',
  'CONFIRMED',
  'AUTO_CONFIRMED',
  'RETURN_REQUESTED',
  'RETURN_PICKUP',
  'RETURN_IN_TRANSIT',
  'RETURNED',
  'CANCELLED',
  'DISPUTED'
];

/** The delivery address snapshot taken when the order was placed. */
export interface OrderAddress {
  label?: string | null;
  street: string;
  city: string;
  state: string;
  country?: string | null;
  postalCode?: string | null;
}

export interface OrderPerson {
  id: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
  email?: string | null;
  avatarUrl?: string | null;
}

/** An item of GET /orders or GET /designers/me/orders. */
export interface OrderSummary {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  totalPrice: Decimal;
  currency: string;
  createdAt: string;
  sizeLabel?: string | null;
  customer?: OrderPerson;
  designer?: { id: string; businessName: string; slug: string };
  design?: { id: string; title: string; images?: DesignImage[] };
  deliveryAddress?: OrderAddress | null;
  payment?: { status: string } | null;
}

export interface OrderStatusEntry {
  id?: string;
  fromStatus?: OrderStatus | null;
  toStatus: OrderStatus;
  note?: string | null;
  changedBy?: string | null;
  createdAt: string;
}

export interface OrderReturnRequest {
  id: string;
  reason: string;
  status: string;
  courierFee?: Decimal | null;
  adminNotes?: string | null;
  createdAt: string;
}

/** GET /orders/:id. */
export interface OrderDetail extends OrderSummary {
  customerId: string;
  designerId: string;
  customer: OrderPerson;
  designer: {
    id: string;
    userId: string;
    businessName: string;
    slug: string;
    shopAddress?: string | null;
    shopCity?: string | null;
    shopState?: string | null;
    user?: { phone?: string | null } | null;
  };
  design: {
    id: string;
    title: string;
    description?: string | null;
    category?: string | null;
    images: DesignImage[];
  };
  deliveryAddress: OrderAddress | null;
  fabricSelection?: { fabricOption: FabricOption } | null;
  addOnSelections: Array<{ id?: string; price: Decimal; addOn: DesignAddOn }>;
  payment?: {
    id: string;
    status: string;
    amount: Decimal;
    externalRef?: string | null;
    paidAt?: string | null;
  } | null;
  returnRequest?: OrderReturnRequest | null;
  ratings: Array<{ raterId: string; score: number; comment?: string | null }>;
  statusHistory: OrderStatusEntry[];

  basePrice: Decimal;
  fabricPriceAdjustment: Decimal;
  sizePriceAdjustment: Decimal;
  addOnsTotal: Decimal;
  deliveryFee: Decimal;
  platformCommission: Decimal;

  measurementSnapshot?: unknown;
  specialInstructions?: string | null;

  paidAt?: string | null;
  acceptedAt?: string | null;
  readyAt?: string | null;
  pickedUpAt?: string | null;
  deliveredAt?: string | null;
  confirmedAt?: string | null;
  autoConfirmDeadline?: string | null;
  returnRequestedAt?: string | null;
  returnedAt?: string | null;
  cancelledAt?: string | null;
}

/** What reject and cancel say happened to the customer's money. */
export interface RefundOutcome {
  status: 'refunded' | 'pending' | 'not-needed';
  amount?: number;
}

export interface OrderTransitionResult {
  id: string;
  status: OrderStatus;
  refund?: RefundOutcome;
}

export interface OrderListFilters {
  status?: string;
  search?: string;
  page?: number;
  limit?: number;
}
