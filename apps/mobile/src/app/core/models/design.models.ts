import { Decimal } from './api.models';

export interface DesignImage {
  id: string;
  url: string;
  altText?: string | null;
  sortOrder?: number;
  isPrimary: boolean;
}

/** The designer as embedded in design listings and detail. */
export interface DesignDesigner {
  id: string;
  businessName: string;
  slug: string;
  averageRating?: number;
  isVerified?: boolean;
  user?: { avatarUrl?: string | null } | null;
}

/** An item of GET /designs: `images` holds at most the primary image. */
export interface DesignSummary {
  id: string;
  title: string;
  description: string;
  basePrice: Decimal;
  currency: string;
  category: string;
  gender?: string | null;
  estimatedDays?: number | null;
  designer?: DesignDesigner;
  images: DesignImage[];
}

export interface FabricOption {
  id: string;
  name: string;
  color?: string | null;
  colorHex?: string | null;
  imageUrl?: string | null;
  priceAdjustment: Decimal;
  isAvailable: boolean;
}

export interface DesignAddOn {
  id: string;
  name: string;
  description?: string | null;
  price: Decimal;
  isAvailable: boolean;
}

export interface SizePricing {
  id: string;
  sizeLabel: string;
  priceAdjustment: Decimal;
}

/** GET /designs/:id: every image, plus the options that are available. */
export interface DesignDetail extends DesignSummary {
  fabricOptions: FabricOption[];
  addOns: DesignAddOn[];
  sizePricings: SizePricing[];
}

export interface DesignFilters {
  category?: string;
  gender?: string;
  minPrice?: number;
  maxPrice?: number;
  search?: string;
  sortBy?: 'newest' | 'price' | 'price_desc' | 'rating';
  designerId?: string;
  page?: number;
  limit?: number;
}

/** Readable values; the API matches category and gender without case. */
export const DESIGN_CATEGORIES = [
  'Agbada',
  'Kaftan',
  'Senator',
  'Suit',
  'Gown',
  'Dress',
  'Skirt and blouse',
  'Iro and buba',
  'Jumpsuit',
  'Casual',
  'Bridal',
  'Other'
];

export const DESIGN_GENDERS = [
  { value: 'male', label: 'Men' },
  { value: 'female', label: 'Women' },
  { value: 'unisex', label: 'Unisex' }
];
