import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ApiConfigService } from './api-config.service';
import { ApiResponse, ListResponse } from '../models/api.models';
import {
  OrderDetail,
  OrderListFilters,
  OrderStatusEntry,
  OrderSummary,
  OrderTransitionResult
} from '../models/order.models';
import { toParams } from '../http/params';

export interface CreateOrderPayload {
  designId: string;
  deliveryAddressId: string;
  fabricOptionId?: string;
  addOnIds?: Array<{ addOnId: string }>;
  sizeLabel?: string;
  specialInstructions?: string;
}

@Injectable({ providedIn: 'root' })
export class OrdersService {
  constructor(
    private readonly http: HttpClient,
    private readonly apiConfig: ApiConfigService
  ) {}

  createOrder(payload: CreateOrderPayload) {
    return this.http.post<ApiResponse<OrderDetail>>(
      `${this.apiConfig.baseUrl}/orders`,
      payload
    );
  }

  /** The signed-in customer's orders (a flat list, newest first). */
  listOrders(filters: OrderListFilters = {}) {
    return this.http.get<ListResponse<OrderSummary>>(
      `${this.apiConfig.baseUrl}/orders`,
      { params: toParams(filters) }
    );
  }

  getOrder(id: string) {
    return this.http.get<ApiResponse<OrderDetail>>(
      `${this.apiConfig.baseUrl}/orders/${id}`
    );
  }

  confirmOrder(id: string) {
    return this.http.patch<ApiResponse<OrderTransitionResult>>(
      `${this.apiConfig.baseUrl}/orders/${id}/confirm`,
      {}
    );
  }

  /** Allowed before the designer accepts; a paid order is refunded. */
  cancelOrder(id: string, note?: string) {
    return this.http.patch<ApiResponse<OrderTransitionResult>>(
      `${this.apiConfig.baseUrl}/orders/${id}/cancel`,
      note ? { note } : {}
    );
  }

  getStatusHistory(id: string) {
    return this.http.get<ApiResponse<OrderStatusEntry[]>>(
      `${this.apiConfig.baseUrl}/orders/${id}/status-history`
    );
  }
}
