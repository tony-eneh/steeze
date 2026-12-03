import { Decimal } from './api.models';
import {
  DesignAddOn,
  DesignImage,
  FabricOption,
  SizePricing
} from './design.models';

/** The balance fields shared by earnings and GET /payouts/balance. */
export interface DesignerBalance {
  totalEarnings: number;
  totalCommission: number;
  totalReturnFees: number;
  netEarnings: number;
  totalWithdrawn: number;
  pendingWithdrawals: number;
  availableBalance: number;
}

/** GET /designers/me/earnings. totalEarnings is already net of commission. */
export interface DesignerEarnings extends DesignerBalance {
  pendingEarnings: number;
  totalCompletedOrders: number;
  averageRating: number;
  awaitingResponse: number;
  inProgressOrders: number;
}

/** GET /designers/me. */
export interface DesignerSelf {
  id: string;
  userId: string;
  businessName: string;
  slug: string;
  bio?: string | null;
  shopAddress: string;
  shopCity: string;
  shopState: string;
  bannerUrl?: string | null;
  isVerified: boolean;
  verificationNotes?: string | null;
  averageRating: number;
  totalCompletedOrders: number;
  hasPayoutAccount: boolean;
  user?: {
    firstName: string;
    lastName: string;
    email: string;
    avatarUrl?: string | null;
  };
  _count?: { designs: number };
}

export interface DesignerProfilePayload {
  businessName?: string;
  bio?: string;
  shopAddress?: string;
  shopCity?: string;
  shopState?: string;
  bannerUrl?: string;
}

/** An item of GET /designs/mine (unpublished and deleted work included). */
export interface ManagedDesign {
  id: string;
  title: string;
  description: string;
  basePrice: Decimal;
  currency: string;
  category: string;
  gender?: string | null;
  estimatedDays?: number | null;
  isPublished: boolean;
  isActive: boolean;
  images?: DesignImage[];
  _count?: { orders: number };
}

/** GET /designs/mine/:id: every option, including ones turned off. */
export interface EditableDesign extends ManagedDesign {
  images: DesignImage[];
  fabricOptions: FabricOption[];
  addOns: DesignAddOn[];
  sizePricings: SizePricing[];
}

export interface DesignPayload {
  title: string;
  description: string;
  basePrice: number;
  category: string;
  currency?: string;
  gender?: string;
  estimatedDays?: number;
  isPublished?: boolean;
}

export interface FabricPayload {
  name: string;
  color?: string;
  colorHex?: string;
  priceAdjustment?: number;
  isAvailable?: boolean;
}

/** The API's add-on DTO has no availability flag; DELETE turns one off. */
export interface AddOnPayload {
  name: string;
  description?: string;
  price: number;
}

export interface SizePricingPayload {
  sizeLabel: string;
  priceAdjustment: number;
}

export interface UploadedAsset {
  url: string;
  publicId: string;
  width?: number;
  height?: number;
  format?: string;
  bytes?: number;
}

/** GET /designers and GET /designers/:slug. */
export interface PublicDesigner {
  id: string;
  businessName: string;
  slug: string;
  bio?: string | null;
  shopCity?: string | null;
  shopState?: string | null;
  bannerUrl?: string | null;
  averageRating: number;
  totalCompletedOrders: number;
  isVerified: boolean;
  user?: {
    id: string;
    firstName: string;
    lastName: string;
    avatarUrl?: string | null;
  };
  _count?: { designs: number };
}

// ===== Payouts =====

export interface Bank {
  name: string;
  code: string;
  slug: string;
  active: boolean;
}

export interface PayoutAccount {
  bankName: string;
  bankCode: string;
  accountNumber: string;
  accountNumberMasked: string;
  accountName: string;
  verified: boolean;
}

export type WithdrawalStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'PAID'
  | 'FAILED'
  | 'REJECTED';

export interface Withdrawal {
  id: string;
  amount: Decimal;
  currency?: string;
  status: WithdrawalStatus;
  bankName: string;
  accountNumber: string;
  accountName: string;
  reference: string;
  adminNotes?: string | null;
  failureReason?: string | null;
  createdAt: string;
  processedAt?: string | null;
  paidAt?: string | null;
}
