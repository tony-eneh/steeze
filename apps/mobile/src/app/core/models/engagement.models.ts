import { Decimal, PageMeta } from './api.models';

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  data?: Record<string, unknown> | null;
  isRead: boolean;
  createdAt: string;
}

/** A paged result wrapped by the API interceptor (notifications). */
export interface PaginatedResult<T> {
  data: T[];
  meta: PageMeta;
}

export interface Rating {
  id: string;
  orderId: string;
  raterId: string;
  rateeId: string;
  score: number;
  comment?: string | null;
  createdAt: string;
  rater?: { id: string; firstName: string; lastName: string } | null;
  order?: { id: string; orderNumber: string } | null;
}

export interface RatingPayload {
  score: number;
  comment?: string;
}

export type ReturnStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'PICKUP_DISPATCHED'
  | 'IN_TRANSIT'
  | 'RETURNED'
  | 'REJECTED';

/** An item of GET /returns. */
export interface ReturnRequest {
  id: string;
  orderId: string;
  reason: string;
  status: ReturnStatus | string;
  courierFee?: Decimal | null;
  adminNotes?: string | null;
  requestedAt?: string;
  resolvedAt?: string | null;
  createdAt: string;
  order?: {
    id: string;
    orderNumber: string;
    status?: string;
    totalPrice?: Decimal;
    currency?: string;
    design?: { id: string; title: string } | null;
    designer?: { businessName?: string } | null;
  };
}

/** GET /settings/public. */
export interface PublicSettings {
  commissionPercentage: number;
  returnCourierFee: number;
  autoConfirmDays: number;
  returnWindowDays: number;
  deliveryFee: number;
  currency: string;
}
