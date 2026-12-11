import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ApiConfigService } from './api-config.service';
import { ApiResponse, ListResponse } from '../models/api.models';
import { ReturnRequest } from '../models/engagement.models';
import { toParams } from '../http/params';

@Injectable({ providedIn: 'root' })
export class ReturnsService {
  constructor(
    private readonly http: HttpClient,
    private readonly apiConfig: ApiConfigService
  ) {}

  /** Only valid inside the return window after delivery. */
  request(orderId: string, reason: string) {
    return this.http.post<ApiResponse<ReturnRequest>>(
      `${this.apiConfig.baseUrl}/returns/orders/${orderId}/return`,
      { reason }
    );
  }

  /** Returns on the signed-in user's orders (a flat list). */
  list(options: { status?: string; page?: number; limit?: number } = {}) {
    return this.http.get<ListResponse<ReturnRequest>>(
      `${this.apiConfig.baseUrl}/returns`,
      { params: toParams(options) }
    );
  }

  get(id: string) {
    return this.http.get<ApiResponse<ReturnRequest>>(
      `${this.apiConfig.baseUrl}/returns/${id}`
    );
  }
}
