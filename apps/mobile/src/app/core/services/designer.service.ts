import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ApiConfigService } from './api-config.service';
import { ApiResponse, ListResponse } from '../models/api.models';
import {
  AddOnPayload,
  DesignerEarnings,
  DesignerProfilePayload,
  DesignerSelf,
  DesignPayload,
  EditableDesign,
  FabricPayload,
  ManagedDesign,
  PublicDesigner,
  SizePricingPayload,
  UploadedAsset
} from '../models/designer.models';
import {
  DesignAddOn,
  DesignImage,
  DesignSummary,
  FabricOption,
  SizePricing
} from '../models/design.models';
import {
  OrderDetail,
  OrderListFilters,
  OrderSummary,
  OrderTransitionResult
} from '../models/order.models';
import { toParams } from '../http/params';

@Injectable({ providedIn: 'root' })
export class DesignerService {
  constructor(
    private readonly http: HttpClient,
    private readonly apiConfig: ApiConfigService
  ) {}

  private get base(): string {
    return this.apiConfig.baseUrl;
  }

  // ===== Public profiles =====

  /** Verified designers, best rated first (a flat list). */
  searchDesigners(options: { search?: string; page?: number; limit?: number }) {
    return this.http.get<ListResponse<PublicDesigner>>(`${this.base}/designers`, {
      params: toParams(options)
    });
  }

  getPublicProfile(slug: string) {
    return this.http.get<ApiResponse<PublicDesigner>>(
      `${this.base}/designers/${encodeURIComponent(slug)}`
    );
  }

  getPublicDesigns(slug: string, options: { page?: number; limit?: number } = {}) {
    return this.http.get<ListResponse<DesignSummary>>(
      `${this.base}/designers/${encodeURIComponent(slug)}/designs`,
      { params: toParams(options) }
    );
  }

  // ===== Own shop =====

  getMyProfile() {
    return this.http.get<ApiResponse<DesignerSelf>>(`${this.base}/designers/me`);
  }

  updateProfile(payload: DesignerProfilePayload) {
    return this.http.patch<ApiResponse<DesignerSelf>>(
      `${this.base}/designers/me`,
      payload
    );
  }

  /**
   * Orders placed with this designer (a flat list, newest first). GET /orders
   * is scoped to the designer for designer accounts and, unlike
   * /designers/me/orders, honours the order number search as well as status.
   */
  listOrders(filters: OrderListFilters = {}) {
    return this.http.get<ListResponse<OrderSummary>>(`${this.base}/orders`, {
      params: toParams(filters)
    });
  }

  getOrder(id: string) {
    return this.http.get<ApiResponse<OrderDetail>>(`${this.base}/orders/${id}`);
  }

  getEarnings() {
    return this.http.get<ApiResponse<DesignerEarnings>>(
      `${this.base}/designers/me/earnings`
    );
  }

  // ===== Designs =====

  /** Includes drafts and deleted designs, unlike the public listings. */
  listMyDesigns(options: { page?: number; limit?: number } = {}) {
    return this.http.get<ListResponse<ManagedDesign>>(`${this.base}/designs/mine`, {
      params: toParams(options)
    });
  }

  /** One own design, published or not, with every option. */
  getDesign(id: string) {
    return this.http.get<ApiResponse<EditableDesign>>(
      `${this.base}/designs/mine/${id}`
    );
  }

  createDesign(payload: DesignPayload) {
    return this.http.post<ApiResponse<ManagedDesign>>(`${this.base}/designs`, payload);
  }

  updateDesign(id: string, payload: Partial<DesignPayload>) {
    return this.http.patch<ApiResponse<ManagedDesign>>(
      `${this.base}/designs/${id}`,
      payload
    );
  }

  deleteDesign(id: string) {
    return this.http.delete<ApiResponse<null>>(`${this.base}/designs/${id}`);
  }

  // ===== Images =====

  uploadImage(file: File, folder = 'designs') {
    const body = new FormData();
    body.append('file', file);
    body.append('folder', folder);

    return this.http.post<ApiResponse<UploadedAsset>>(
      `${this.base}/media/upload`,
      body
    );
  }

  attachImage(designId: string, url: string, altText?: string) {
    return this.http.post<ApiResponse<DesignImage>>(
      `${this.base}/designs/${designId}/images`,
      altText ? { url, altText } : { url }
    );
  }

  setPrimaryImage(designId: string, imageId: string) {
    return this.http.patch<ApiResponse<null>>(
      `${this.base}/designs/${designId}/images/${imageId}/primary`,
      {}
    );
  }

  removeImage(designId: string, imageId: string) {
    return this.http.delete<ApiResponse<null>>(
      `${this.base}/designs/${designId}/images/${imageId}`
    );
  }

  // ===== Fabrics, add-ons and sizes =====

  addFabric(designId: string, payload: FabricPayload) {
    return this.http.post<ApiResponse<FabricOption>>(
      `${this.base}/designs/${designId}/fabrics`,
      payload
    );
  }

  updateFabric(designId: string, fabricId: string, payload: Partial<FabricPayload>) {
    return this.http.patch<ApiResponse<FabricOption>>(
      `${this.base}/designs/${designId}/fabrics/${fabricId}`,
      payload
    );
  }

  /** An ordered fabric is turned off instead; the message says which. */
  removeFabric(designId: string, fabricId: string) {
    return this.http.delete<ApiResponse<null>>(
      `${this.base}/designs/${designId}/fabrics/${fabricId}`
    );
  }

  addAddOn(designId: string, payload: AddOnPayload) {
    return this.http.post<ApiResponse<DesignAddOn>>(
      `${this.base}/designs/${designId}/addons`,
      payload
    );
  }

  updateAddOn(designId: string, addOnId: string, payload: Partial<AddOnPayload>) {
    return this.http.patch<ApiResponse<DesignAddOn>>(
      `${this.base}/designs/${designId}/addons/${addOnId}`,
      payload
    );
  }

  removeAddOn(designId: string, addOnId: string) {
    return this.http.delete<ApiResponse<null>>(
      `${this.base}/designs/${designId}/addons/${addOnId}`
    );
  }

  addSizePricing(designId: string, payload: SizePricingPayload) {
    return this.http.post<ApiResponse<SizePricing>>(
      `${this.base}/designs/${designId}/size-pricing`,
      payload
    );
  }

  updateSizePricing(
    designId: string,
    pricingId: string,
    payload: Partial<SizePricingPayload>
  ) {
    return this.http.patch<ApiResponse<SizePricing>>(
      `${this.base}/designs/${designId}/size-pricing/${pricingId}`,
      payload
    );
  }

  removeSizePricing(designId: string, pricingId: string) {
    return this.http.delete<ApiResponse<null>>(
      `${this.base}/designs/${designId}/size-pricing/${pricingId}`
    );
  }

  // ===== Order transitions the designer owns =====

  acceptOrder(id: string, note?: string) {
    return this.transition(id, 'accept', note);
  }

  /** Refunds the customer; the response says how the refund went. */
  rejectOrder(id: string, note?: string) {
    return this.transition(id, 'reject', note);
  }

  startOrder(id: string, note?: string) {
    return this.transition(id, 'in-progress', note);
  }

  markReady(id: string, note?: string) {
    return this.transition(id, 'ready', note);
  }

  private transition(id: string, action: string, note?: string) {
    return this.http.patch<ApiResponse<OrderTransitionResult>>(
      `${this.base}/orders/${id}/${action}`,
      note ? { note } : {}
    );
  }
}
