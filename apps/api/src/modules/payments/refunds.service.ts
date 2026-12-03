import { Injectable, Logger } from '@nestjs/common';
import { OrderStatus, PaymentStatus, TransactionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PaystackService, describe } from './paystack.service';

export type RefundOutcome =
  | { refunded: true; amount: number }
  | {
      refunded: false;
      reason: 'nothing-held' | 'not-configured' | 'paystack-error';
      detail?: string;
    };

/** Order states in which money still held in escrow is owed back. */
export const REFUNDABLE_ORDER_STATUSES: OrderStatus[] = [
  OrderStatus.REJECTED,
  OrderStatus.CANCELLED,
  OrderStatus.RETURNED,
];

/**
 * Sends escrowed money back to the customer through Paystack.
 *
 * A refund that cannot be sent (Paystack not configured, or an API error)
 * leaves the payment HELD_IN_ESCROW on an order that is rejected, cancelled
 * or returned. Admins see those in the refunds queue and can retry.
 */
@Injectable()
export class RefundsService {
  private readonly logger = new Logger(RefundsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly paystack: PaystackService,
    private readonly notifications: NotificationsService,
  ) {}

  async refundOrder(orderId: string, note: string): Promise<RefundOutcome> {
    const payment = await this.prisma.payment.findUnique({
      where: { orderId },
      include: { order: true },
    });

    if (!payment || payment.status !== PaymentStatus.HELD_IN_ESCROW) {
      return { refunded: false, reason: 'nothing-held' };
    }

    if (!this.paystack.isConfigured || !payment.externalRef) {
      this.logger.warn(
        `Refund for order ${payment.order.orderNumber} left in the queue: Paystack is not configured`,
      );
      return { refunded: false, reason: 'not-configured' };
    }

    try {
      await this.paystack.refundTransaction(payment.externalRef, note);
    } catch (error) {
      const detail = describe(error);
      this.logger.error(
        `Refund for order ${payment.order.orderNumber} failed: ${detail}`,
      );
      return { refunded: false, reason: 'paystack-error', detail };
    }

    const amount = Number(payment.amount);
    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.payment.updateMany({
        where: { id: payment.id, status: PaymentStatus.HELD_IN_ESCROW },
        data: { status: PaymentStatus.REFUNDED, refundedAt: new Date() },
      });

      if (moved.count === 1) {
        await tx.walletTransaction.create({
          data: {
            userId: payment.order.customerId,
            paymentId: payment.id,
            type: TransactionType.REFUND,
            amount: payment.amount,
            currency: payment.currency,
            description: `Refund for order ${payment.order.orderNumber}: ${note}`,
          },
        });
      }
    });

    try {
      await this.notifications.notifyPaymentUpdate(
        payment.order.customerId,
        payment.orderId,
        payment.order.orderNumber,
        'refunded',
        amount,
      );
    } catch (error) {
      this.logger.warn(`Refund notification failed: ${describe(error)}`);
    }

    return { refunded: true, amount };
  }

  /**
   * Paystack could not complete a refund it had accepted. Put the payment
   * back in escrow so it shows up in the refunds queue again.
   */
  async markRefundFailed(transactionReference: string, reason: string) {
    const payment = await this.prisma.payment.findFirst({
      where: { externalRef: transactionReference },
      include: { order: true },
    });

    if (!payment || payment.status !== PaymentStatus.REFUNDED) {
      return;
    }

    await this.prisma.$transaction([
      this.prisma.payment.update({
        where: { id: payment.id },
        data: { status: PaymentStatus.HELD_IN_ESCROW, refundedAt: null },
      }),
      this.prisma.walletTransaction.deleteMany({
        where: { paymentId: payment.id, type: TransactionType.REFUND },
      }),
    ]);

    this.logger.error(
      `Paystack failed the refund for order ${payment.order.orderNumber}: ${reason}. It is back in the refunds queue.`,
    );
  }
}
