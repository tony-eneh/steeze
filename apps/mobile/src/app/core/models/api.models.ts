/**
 * The API wraps raw return values as { success, data, message }. Controllers
 * that already return an object with a `success` key are sent as-is, which
 * is how the flat list endpoints put `data` and `meta` side by side.
 */
export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message: string;
}

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/**
 * A flat list: `body.data` is the array and `body.meta` the paging. Used by
 * GET /orders, /designers, /designs, /designs/mine, /returns,
 * /designers/me/orders, /designers/:slug/designs and /payouts/withdrawals.
 */
export interface ListResponse<T> {
  success: boolean;
  data: T[];
  meta: PageMeta;
  message: string;
}

/** A paged result the interceptor wrapped: `body.data` is { data, meta }. */
export interface Paginated<T> {
  data: T[];
  meta: PageMeta;
}

/** Prisma sends Decimal columns as strings. */
export type Decimal = number | string;
