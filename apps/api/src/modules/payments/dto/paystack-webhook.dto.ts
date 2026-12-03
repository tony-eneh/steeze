/**
 * The parts of Paystack webhook payloads this API reads. Paystack sends many
 * more fields; see https://paystack.com/docs/payments/webhooks/
 */
export interface PaystackWebhookDto {
  event: string;
  data: {
    /** charge.*: transaction reference; transfer.*: transfer reference */
    reference?: string;
    /** In kobo */
    amount?: number;
    status?: string;
    reason?: string | null;
    gateway_response?: string;
    /** refund.*: the reference of the refunded transaction */
    transaction_reference?: string;
    transfer_code?: string;
    metadata?: Record<string, unknown> | null;
  };
}
