import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ApiConfigService } from './api-config.service';
import { ApiResponse, ListResponse } from '../models/api.models';
import {
  Bank,
  DesignerBalance,
  PayoutAccount,
  Withdrawal
} from '../models/designer.models';
import { toParams } from '../http/params';

/** Designer payouts: bank account, balance and withdrawals. */
@Injectable({ providedIn: 'root' })
export class PayoutsService {
  constructor(
    private readonly http: HttpClient,
    private readonly apiConfig: ApiConfigService
  ) {}

  private get base(): string {
    return `${this.apiConfig.baseUrl}/payouts`;
  }

  listBanks() {
    return this.http.get<ApiResponse<Bank[]>>(`${this.base}/banks`);
  }

  /** null until the designer adds one. */
  getAccount() {
    return this.http.get<ApiResponse<PayoutAccount | null>>(`${this.base}/account`);
  }

  /** The bank confirms the account name through Paystack before it saves. */
  setAccount(bankCode: string, accountNumber: string) {
    return this.http.put<ApiResponse<PayoutAccount>>(`${this.base}/account`, {
      bankCode,
      accountNumber
    });
  }

  getBalance() {
    return this.http.get<ApiResponse<DesignerBalance>>(`${this.base}/balance`);
  }

  listWithdrawals(options: { status?: string; page?: number; limit?: number } = {}) {
    return this.http.get<ListResponse<Withdrawal>>(`${this.base}/withdrawals`, {
      params: toParams(options)
    });
  }

  /** At least NGN 100 and no more than the available balance. */
  requestWithdrawal(amount: number) {
    return this.http.post<ApiResponse<Withdrawal>>(`${this.base}/withdrawals`, {
      amount
    });
  }
}
