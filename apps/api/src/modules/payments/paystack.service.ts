import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import * as crypto from 'crypto';
import { platformUrl } from '../../common/platform-url';

interface PaystackEnvelope<T> {
  status: boolean;
  message: string;
  data: T;
}

export type InitializeTransactionResponse = PaystackEnvelope<{
  authorization_url: string;
  access_code: string;
  reference: string;
}>;

export type VerifyTransactionResponse = PaystackEnvelope<{
  id: number;
  status: string;
  reference: string;
  /** In kobo */
  amount: number;
  paid_at: string;
  metadata: Record<string, unknown> | null;
}>;

export interface PaystackBank {
  name: string;
  code: string;
  slug: string;
  active: boolean;
}

export type TransferResponse = PaystackEnvelope<{
  reference: string;
  transfer_code: string;
  /** success, pending, otp, failed, reversed... */
  status: string;
}>;

/** Paystack's HTTP API: payments, refunds, bank lookups and transfers. */
@Injectable()
export class PaystackService {
  private readonly logger = new Logger(PaystackService.name);
  private readonly baseUrl = 'https://api.paystack.co';
  private readonly secretKey: string;
  private banksCache: { at: number; banks: PaystackBank[] } | null = null;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {
    this.secretKey =
      this.configService.get<string>('PAYSTACK_SECRET_KEY') || '';
  }

  get isConfigured(): boolean {
    return this.secretKey.length > 0;
  }

  /**
   * Where Paystack sends the customer once checkout finishes. Defaults to the
   * landing site's /payment/callback page, which hands the customer back to
   * the app.
   */
  private get callbackUrl(): string {
    return (
      this.configService.get<string>('PAYMENT_CALLBACK_URL') ||
      `${platformUrl(this.configService)}/payment/callback`
    );
  }

  private get headers() {
    return {
      Authorization: `Bearer ${this.secretKey}`,
      'Content-Type': 'application/json',
    };
  }

  async initializeTransaction(
    email: string,
    amount: number,
    reference: string,
    metadata: Record<string, unknown>,
  ): Promise<InitializeTransactionResponse> {
    return this.post<InitializeTransactionResponse>(
      '/transaction/initialize',
      {
        email,
        amount: toKobo(amount),
        reference,
        metadata,
        callback_url: this.callbackUrl,
      },
      'initialize transaction',
    );
  }

  async verifyTransaction(
    reference: string,
  ): Promise<VerifyTransactionResponse> {
    return this.get<VerifyTransactionResponse>(
      `/transaction/verify/${encodeURIComponent(reference)}`,
      'verify transaction',
    );
  }

  /**
   * Refund a successful transaction in full. Paystack processes refunds
   * asynchronously and reports the outcome through refund.* webhooks.
   */
  async refundTransaction(reference: string, note: string) {
    return this.post<PaystackEnvelope<{ status: string }>>(
      '/refund',
      { transaction: reference, merchant_note: note, customer_note: note },
      'refund transaction',
    );
  }

  /** Nigerian banks that can receive transfers, cached for a day. */
  async listBanks(): Promise<PaystackBank[]> {
    const day = 24 * 60 * 60 * 1000;
    if (this.banksCache && Date.now() - this.banksCache.at < day) {
      return this.banksCache.banks;
    }

    const response = await this.get<PaystackEnvelope<PaystackBank[]>>(
      '/bank?currency=NGN&perPage=200',
      'list banks',
    );
    const banks = response.data
      .filter((bank) => bank.active)
      .map(({ name, code, slug, active }) => ({ name, code, slug, active }));

    this.banksCache = { at: Date.now(), banks };
    return banks;
  }

  /** The account holder's name, as the bank reports it. */
  async resolveAccount(accountNumber: string, bankCode: string) {
    const response = await this.get<
      PaystackEnvelope<{ account_number: string; account_name: string }>
    >(
      `/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`,
      'resolve account',
    );
    return response.data;
  }

  async createTransferRecipient(
    name: string,
    accountNumber: string,
    bankCode: string,
  ): Promise<string> {
    const response = await this.post<
      PaystackEnvelope<{ recipient_code: string }>
    >(
      '/transferrecipient',
      {
        type: 'nuban',
        name,
        account_number: accountNumber,
        bank_code: bankCode,
        currency: 'NGN',
      },
      'create transfer recipient',
    );
    return response.data.recipient_code;
  }

  async initiateTransfer(
    amount: number,
    recipientCode: string,
    reference: string,
    reason: string,
  ): Promise<TransferResponse> {
    return this.post<TransferResponse>(
      '/transfer',
      {
        source: 'balance',
        amount: toKobo(amount),
        recipient: recipientCode,
        reference,
        reason,
      },
      'initiate transfer',
    );
  }

  /**
   * Paystack signs every webhook with an HMAC-SHA512 of the raw body, keyed
   * with the secret key. Without a key nothing can be verified, so nothing
   * is accepted.
   */
  verifyWebhookSignature(payload: string, signature: string | undefined) {
    if (!this.secretKey || !signature) {
      return false;
    }

    const expected = crypto
      .createHmac('sha512', this.secretKey)
      .update(payload)
      .digest('hex');

    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signature, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  generateReference(orderId: string): string {
    const timestamp = Date.now();
    return `STZ-${orderId.slice(0, 8)}-${timestamp}`;
  }

  private async get<T>(path: string, action: string): Promise<T> {
    try {
      const response = await firstValueFrom(
        this.httpService.get<T>(`${this.baseUrl}${path}`, {
          headers: this.headers,
        }),
      );
      return response.data;
    } catch (error) {
      this.logger.error(`Paystack: failed to ${action}: ${describe(error)}`);
      throw error;
    }
  }

  private async post<T>(
    path: string,
    body: Record<string, unknown>,
    action: string,
  ): Promise<T> {
    try {
      const response = await firstValueFrom(
        this.httpService.post<T>(`${this.baseUrl}${path}`, body, {
          headers: this.headers,
        }),
      );
      return response.data;
    } catch (error) {
      this.logger.error(`Paystack: failed to ${action}: ${describe(error)}`);
      throw error;
    }
  }
}

/** Naira to kobo, the unit Paystack amounts are in. */
export function toKobo(amount: number): number {
  return Math.round(amount * 100);
}

/** Paystack's own error message when it sent one, else the error's. */
export function describe(error: unknown): string {
  const data = (error as { response?: { data?: { message?: string } } })
    ?.response?.data;
  if (data?.message) {
    return data.message;
  }
  return error instanceof Error ? error.message : String(error);
}
