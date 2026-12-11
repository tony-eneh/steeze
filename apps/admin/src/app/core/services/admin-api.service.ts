import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import {
  ActionResult,
  ApiResponse,
  AutoConfirmResult,
  DashboardStats,
  DesignerDetail,
  DesignerProfile,
  DesignerSummary,
  OrderAction,
  OrderDetail,
  OrderStatus,
  OrderSummary,
  OrdersStats,
  Paged,
  PaymentStatus,
  PaymentWithOrder,
  PaymentsOverview,
  PlatformSetting,
  Rating,
  RatingsMeta,
  RefundSent,
  ReturnAction,
  ReturnActionBody,
  ReturnRequestSummary,
  ReturnStatus,
  UserDetail,
  UserRole,
  UserSummary,
  Withdrawal,
  WithdrawalAction,
  WithdrawalStatus
} from '../models/api.types';

export interface PageQuery {
  page?: number;
  limit?: number;
}

/**
 * Every call the admin console makes. Admin lists (`/admin/*`) are nested
 * (`body.data.data`), while `/orders`, `/returns`, `/payouts/withdrawals`,
 * `/designs` and `/ratings/users/:id` are flat (`body.data` + `body.meta`).
 */
@Injectable({
  providedIn: 'root'
})
export class AdminApiService {
  constructor(private api: ApiService) {}

  // ─── Dashboard ──────────────────────────────────────

  getDashboardStats(): Observable<DashboardStats> {
    return this.api.getData('admin/dashboard');
  }

  getOrdersStats(): Observable<OrdersStats> {
    return this.api.getData('admin/orders/stats');
  }

  getPaymentsOverview(): Observable<PaymentsOverview> {
    return this.api.getData('admin/payments/overview');
  }

  runAutoConfirm(): Observable<AutoConfirmResult> {
    return this.api.postData('tasks/auto-confirm', {});
  }

  // ─── Orders (flat lists) ────────────────────────────

  listOrders(
    query: PageQuery & { status?: OrderStatus | ''; search?: string; designerId?: string; customerId?: string } = {}
  ): Observable<Paged<OrderSummary>> {
    return this.api.getPage<OrderSummary>('orders', {
      status: query.status,
      search: query.search?.trim(),
      designerId: query.designerId,
      customerId: query.customerId,
      page: query.page ?? 1,
      limit: query.limit ?? 20
    });
  }

  getOrder(orderId: string): Observable<OrderDetail> {
    return this.api.getData(`orders/${orderId}`);
  }

  updateOrderStatus(orderId: string, action: OrderAction, note?: string): Observable<ActionResult> {
    return this.api.patchData(`orders/${orderId}/${action}`, withNote('note', note));
  }

  // ─── Returns (flat list) ────────────────────────────

  listReturns(query: PageQuery & { status?: ReturnStatus | '' } = {}): Observable<Paged<ReturnRequestSummary>> {
    return this.api.getPage<ReturnRequestSummary>('returns', {
      status: query.status,
      page: query.page ?? 1,
      limit: query.limit ?? 20
    });
  }

  updateReturnStatus(returnId: string, action: ReturnAction, body: ReturnActionBody = {}): Observable<ActionResult> {
    const payload: ReturnActionBody = { ...withNote('adminNotes', body.adminNotes) };
    if (action === 'returned' && body.waiveCourierFee) {
      payload.waiveCourierFee = true;
    }
    return this.api.patchData(`returns/${returnId}/${action}`, payload);
  }

  // ─── Payments (nested admin lists) ──────────────────

  listPayments(query: PageQuery & { status?: PaymentStatus | '' } = {}): Observable<Paged<PaymentWithOrder>> {
    return this.api.getData('admin/payments', {
      status: query.status,
      page: query.page ?? 1,
      limit: query.limit ?? 20
    });
  }

  listRefundsDue(query: PageQuery = {}): Observable<Paged<PaymentWithOrder>> {
    return this.api.getData('admin/payments/refunds-due', {
      page: query.page ?? 1,
      limit: query.limit ?? 20
    });
  }

  sendRefund(paymentId: string): Observable<RefundSent> {
    return this.api.postData(`admin/payments/${paymentId}/refund`, {});
  }

  // ─── Payouts (flat list) ────────────────────────────

  listWithdrawals(query: PageQuery & { status?: WithdrawalStatus | '' } = {}): Observable<Paged<Withdrawal>> {
    return this.api.getPage<Withdrawal>('payouts/withdrawals', {
      status: query.status,
      page: query.page ?? 1,
      limit: query.limit ?? 20
    });
  }

  updateWithdrawal(withdrawalId: string, action: WithdrawalAction, notes?: string): Observable<Withdrawal | null> {
    return this.api.patchData(`payouts/withdrawals/${withdrawalId}/${action}`, withNote('notes', notes));
  }

  // ─── Users (nested admin lists) ─────────────────────

  listUsers(query: PageQuery & { role?: UserRole | ''; search?: string } = {}): Observable<Paged<UserSummary>> {
    return this.api.getData('admin/users', {
      role: query.role,
      search: query.search?.trim(),
      page: query.page ?? 1,
      limit: query.limit ?? 20
    });
  }

  getUser(userId: string): Observable<UserDetail> {
    return this.api.getData(`admin/users/${userId}`);
  }

  updateUserStatus(userId: string, isActive: boolean): Observable<UserSummary> {
    return this.api.patchData(`admin/users/${userId}/status`, { isActive });
  }

  // ─── Designers (nested admin list) ──────────────────

  listDesigners(query: PageQuery & { verified?: boolean; search?: string } = {}): Observable<Paged<DesignerSummary>> {
    return this.api.getData('admin/designers', {
      verified: query.verified,
      search: query.search?.trim(),
      page: query.page ?? 1,
      limit: query.limit ?? 20
    });
  }

  updateDesignerVerification(designerId: string, isVerified: boolean, notes?: string): Observable<DesignerProfile> {
    return this.api.patchData(`admin/designers/${designerId}/verify`, {
      isVerified,
      ...withNote('notes', notes)
    });
  }

  /** One designer with every design (drafts included) and a masked payout account. */
  getDesigner(designerProfileId: string): Observable<DesignerDetail> {
    return this.api.getData(`admin/designers/${designerProfileId}`);
  }

  // ─── Settings ───────────────────────────────────────

  getSettings(): Observable<PlatformSetting[]> {
    return this.api.getData('admin/settings');
  }

  updateSetting(key: string, value: string): Observable<PlatformSetting> {
    return this.api.patchData(`admin/settings/${key}`, { value });
  }

  // ─── Ratings (flat list) ────────────────────────────

  /** Every rating, newest first (admin moderation list, flat). */
  listRatings(query: PageQuery & { maxScore?: number | null; search?: string } = {}): Observable<Paged<Rating>> {
    return this.api.getPage<Rating>('ratings', {
      maxScore: query.maxScore,
      search: query.search?.trim(),
      page: query.page ?? 1,
      limit: query.limit ?? 20
    });
  }

  /** Delete a rating; the API recalculates the designer's average and tells the author. */
  removeRating(ratingId: string, reason?: string): Observable<ApiResponse<null>> {
    return this.api.delete<null>(`ratings/${ratingId}`, withNote('reason', reason));
  }

  getRatingsForUser(userId: string, query: PageQuery = {}): Observable<Paged<Rating, RatingsMeta>> {
    return this.api.getPage<Rating, RatingsMeta>(`ratings/users/${userId}`, {
      page: query.page ?? 1,
      limit: query.limit ?? 20
    });
  }
}

/** `{ [key]: text }` when there is text, `{}` otherwise, so blank notes are not sent. */
function withNote<K extends string>(key: K, text?: string | null): Partial<Record<K, string>> {
  const trimmed = text?.trim();
  return trimmed ? ({ [key]: trimmed } as Record<K, string>) : {};
}
