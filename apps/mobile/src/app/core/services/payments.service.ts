import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ApiConfigService } from './api-config.service';
import { ApiResponse } from '../models/api.models';
import { OrderStatus } from '../models/order.models';

export interface InitializedPayment {
  paymentId: string;
  orderId: string;
  reference: string;
  authorizationUrl: string;
  accessCode: string;
}

/** GET /payments/verify/:reference. `status` is Paystack's ("success"...). */
export interface PaymentVerification {
  reference: string;
  orderId: string;
  orderNumber?: string;
  orderStatus?: OrderStatus;
  status: string;
  amount: number;
  paidAt?: string | null;
}

@Injectable({ providedIn: 'root' })
export class PaymentsService {
  constructor(
    private readonly http: HttpClient,
    private readonly apiConfig: ApiConfigService
  ) {}

  initialize(orderId: string) {
    return this.http.post<ApiResponse<InitializedPayment>>(
      `${this.apiConfig.baseUrl}/payments/initialize`,
      { orderId }
    );
  }

  /** Records the payment if the webhook has not yet. */
  verify(reference: string) {
    return this.http.get<ApiResponse<PaymentVerification>>(
      `${this.apiConfig.baseUrl}/payments/verify/${encodeURIComponent(reference)}`
    );
  }
}
