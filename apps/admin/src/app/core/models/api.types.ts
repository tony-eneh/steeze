/**
 * Shapes returned by the Steeze API (apps/api). Prisma Decimal columns arrive
 * as strings, so money fields are typed `Money`.
 */
export type Money = number | string;

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface Paged<T, M extends PaginationMeta = PaginationMeta> {
  data: T[];
  meta: M;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message: string;
  meta?: PaginationMeta;
}

// ─── Enums ──────────────────────────────────────────────

export const USER_ROLES = ['CUSTOMER', 'DESIGNER', 'ADMIN'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const ORDER_STATUSES = [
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
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = [
  'PENDING',
  'HELD_IN_ESCROW',
  'RELEASED',
  'REFUNDED',
  'PARTIALLY_REFUNDED'
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const RETURN_STATUSES = [
  'PENDING',
  'APPROVED',
  'PICKUP_DISPATCHED',
  'IN_TRANSIT',
  'RETURNED',
  'REJECTED'
] as const;
export type ReturnStatus = (typeof RETURN_STATUSES)[number];

export const WITHDRAWAL_STATUSES = ['PENDING', 'PROCESSING', 'PAID', 'FAILED', 'REJECTED'] as const;
export type WithdrawalStatus = (typeof WITHDRAWAL_STATUSES)[number];

// ─── Auth ───────────────────────────────────────────────

export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole | string;
  phone?: string | null;
  avatarUrl?: string | null;
  isActive?: boolean;
  isEmailVerified?: boolean;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface LoginResponse extends TokenPair {
  user: AuthUser;
}

// ─── Dashboard ──────────────────────────────────────────

export interface DashboardStats {
  totalUsers: number;
  totalDesigners: number;
  totalOrders: number;
  /** Commission earned on released orders. */
  totalRevenue: number;
  /** Order value of confirmed and auto-confirmed orders. */
  grossSales: number;
  pendingOrders: number;
  completedOrders: number;
  unverifiedDesigners: number;
  pendingReturns: number;
  pendingWithdrawals: number;
  refundsDue: number;
}

export type OrdersStats = Record<string, number>;

export interface PaymentsOverview {
  totalEscrow: Money;
  totalReleased: Money;
  totalRefunded: Money;
  pendingReleaseCount: number;
  refundsDueCount: number;
  refundsDueAmount: Money;
}

export interface AutoConfirmResult {
  found: number;
  confirmed: number;
  skipped: number;
  failed: number;
}

// ─── Users and designers ───────────────────────────────

export interface Address {
  id: string;
  label: string | null;
  street: string;
  city: string;
  state: string;
  country: string;
  postalCode: string | null;
  isDefault?: boolean;
}

export interface DesignerProfileSummary {
  id: string;
  businessName: string;
  isVerified: boolean;
  averageRating: number | null;
}

export interface UserSummary {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  role: UserRole | string;
  isActive: boolean;
  isEmailVerified: boolean;
  deletedAt?: string | null;
  createdAt: string;
  designerProfile?: DesignerProfileSummary | null;
}

export interface DesignerProfile {
  id: string;
  userId: string;
  businessName: string;
  slug: string;
  bio: string | null;
  shopAddress: string;
  shopCity: string;
  shopState: string;
  isVerified: boolean;
  averageRating: number;
  totalCompletedOrders: number;
  bannerUrl: string | null;
  verificationNotes: string | null;
  bankName?: string | null;
  bankCode?: string | null;
  accountName?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface UserDetail extends UserSummary {
  avatarUrl: string | null;
  openTailorEmail: string | null;
  updatedAt: string;
  addresses: Address[];
  designerProfile: DesignerProfile | null;
  ordersAsCustomer: {
    id: string;
    orderNumber: string;
    status: OrderStatus;
    totalPrice: Money;
    createdAt: string;
  }[];
}

export interface DesignerSummary extends DesignerProfile {
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    phone: string | null;
    isActive: boolean;
  };
  _count?: { designs: number; ordersAsDesigner: number };
}

export interface DesignImage {
  id: string;
  url: string;
  altText: string | null;
  sortOrder?: number;
  isPrimary?: boolean;
}

/** A design as `GET /admin/designers/:id` lists it: drafts and deactivated ones included. */
export interface AdminDesign {
  id: string;
  title: string;
  category: string;
  gender: string | null;
  basePrice: Money;
  isPublished: boolean;
  isActive: boolean;
  createdAt: string;
  images: DesignImage[];
  _count?: { orders: number };
}

/** `GET /admin/designers/:id`: the payout account comes masked. */
export interface DesignerDetail extends DesignerProfile {
  accountNumberMasked: string | null;
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    phone: string | null;
    avatarUrl: string | null;
    isActive: boolean;
    isEmailVerified: boolean;
    createdAt: string;
  };
  designs: AdminDesign[];
  _count: { ordersAsDesigner: number; withdrawals: number };
}

// ─── Orders ─────────────────────────────────────────────

export interface PersonRef {
  id: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string | null;
  avatarUrl?: string | null;
}

export interface OrderSummary {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  totalPrice: Money;
  currency: string;
  createdAt: string;
  customer: PersonRef;
  designer: { id: string; businessName: string; slug: string };
  design: { id: string; title: string; images: DesignImage[] } | null;
  payment: { status: PaymentStatus } | null;
}

export interface StatusHistoryEntry {
  id: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  note: string | null;
  changedBy: string | null;
  createdAt: string;
}

export interface Payment {
  id: string;
  orderId: string;
  externalRef: string | null;
  amount: Money;
  currency: string;
  status: PaymentStatus;
  paidAt: string | null;
  releasedAt: string | null;
  refundedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ReturnRequest {
  id: string;
  orderId: string;
  reason: string;
  status: ReturnStatus;
  courierFee: Money | null;
  adminNotes: string | null;
  requestedAt: string;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrderDetail {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  customerId: string;
  designerId: string;
  basePrice: Money;
  fabricPriceAdjustment: Money;
  sizePriceAdjustment: Money;
  addOnsTotal: Money;
  deliveryFee: Money;
  totalPrice: Money;
  platformCommission: Money;
  currency: string;
  measurementSnapshot: unknown;
  sizeLabel: string | null;
  specialInstructions: string | null;
  paidAt: string | null;
  acceptedAt: string | null;
  readyAt: string | null;
  pickedUpAt: string | null;
  deliveredAt: string | null;
  confirmedAt: string | null;
  autoConfirmDeadline: string | null;
  returnRequestedAt: string | null;
  returnedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
  customer: PersonRef;
  designer: {
    id: string;
    userId: string;
    businessName: string;
    slug: string;
    shopAddress: string;
    shopCity: string;
    shopState: string;
    user: { phone: string | null };
  };
  design: {
    id: string;
    title: string;
    description: string;
    category: string;
    images: DesignImage[];
  };
  deliveryAddress: Partial<Address> | null;
  fabricSelection: {
    fabricOption: {
      id: string;
      name: string;
      color: string | null;
      colorHex: string | null;
      priceAdjustment: Money;
    };
  } | null;
  addOnSelections: {
    price: Money;
    addOn: { id: string; name: string; description: string | null };
  }[];
  payment: Payment | null;
  returnRequest: ReturnRequest | null;
  ratings: { raterId: string; score: number; comment: string | null }[];
  statusHistory: StatusHistoryEntry[];
}

export type RefundStatus = 'refunded' | 'pending' | 'not-needed';

export interface RefundResult {
  status: RefundStatus;
  amount?: number;
}

/** What order and return transitions answer: the record plus, for reject, cancel and returned, the refund outcome. */
export interface ActionResult {
  id: string;
  status: string;
  refund?: RefundResult;
}

export type OrderAction =
  | 'accept'
  | 'reject'
  | 'in-progress'
  | 'ready'
  | 'picked-up'
  | 'in-transit'
  | 'delivered'
  | 'confirm'
  | 'cancel';

// ─── Returns ────────────────────────────────────────────

export interface ReturnRequestSummary extends ReturnRequest {
  order: {
    id: string;
    orderNumber: string;
    status: OrderStatus;
    totalPrice: Money;
    customerId: string;
    customer: PersonRef;
    designer: {
      id: string;
      userId: string;
      businessName: string;
      user?: PersonRef;
    };
    design: { id: string; title: string } | null;
    payment: Payment | null;
  };
}

export type ReturnAction = 'approve' | 'reject' | 'pickup-dispatched' | 'in-transit' | 'returned';

export interface ReturnActionBody {
  adminNotes?: string;
  waiveCourierFee?: boolean;
}

// ─── Payments and payouts ──────────────────────────────

export interface PaymentWithOrder extends Payment {
  order: {
    id: string;
    orderNumber: string;
    status: OrderStatus;
    customer: PersonRef;
    designer?: { id: string; businessName: string };
  };
}

export interface RefundSent {
  refunded: true;
  amount: number;
}

export interface Withdrawal {
  id: string;
  amount: Money;
  currency?: string;
  status: WithdrawalStatus;
  bankName: string;
  accountNumber: string;
  accountName: string;
  reference: string;
  adminNotes: string | null;
  failureReason: string | null;
  createdAt: string;
  processedAt: string | null;
  paidAt: string | null;
  designer: { id: string; businessName: string; slug: string };
  userId?: string;
}

export type WithdrawalAction = 'approve' | 'reject' | 'mark-paid';

// ─── Settings and ratings ──────────────────────────────

export interface PlatformSetting {
  /** Null for a known setting never saved on this database. */
  id: string | null;
  key: string;
  value: string;
  updatedAt: string | null;
  updatedBy?: string | null;
  /** True when the value is the API's built-in default (never saved). */
  isDefault?: boolean;
}

export interface RatingPerson {
  id: string;
  firstName: string;
  lastName: string;
  role?: UserRole | string;
  avatarUrl?: string | null;
}

export interface Rating {
  id: string;
  orderId: string;
  raterId: string;
  rateeId: string;
  score: number;
  comment: string | null;
  createdAt: string;
  rater?: RatingPerson;
  /** Present in the moderation list (`GET /ratings`), not in one person's list. */
  ratee?: RatingPerson;
  order?: { id: string; orderNumber: string; createdAt?: string };
}

export interface RatingsMeta extends PaginationMeta {
  averageRating?: number;
}
