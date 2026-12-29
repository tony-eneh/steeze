import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  OrderStatus,
  PaymentStatus,
  TransactionType,
  UserRole,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PaystackService, describe, toKobo } from './paystack.service';
import { InitializePaymentDto } from './dto/initialize-payment.dto';
import { PaystackWebhookDto } from './dto/paystack-webhook.dto';
import { NotificationsService } from '../notifications/notifications.service';
import { RefundsService } from './refunds.service';
import { PayoutsService } from './payouts.service';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { captureServerEvent } from '../../common/analytics';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly paystackService: PaystackService,
    private readonly notificationsService: NotificationsService,
    private readonly refunds: RefundsService,
    private readonly payouts: PayoutsService,
  ) {}

  async initializePayment(
    userId: string,
    initializePaymentDto: InitializePaymentDto,
  ) {
    const { orderId } = initializePaymentDto;

    if (!this.paystackService.isConfigured) {
      throw new ServiceUnavailableException(
        'Payments are not available yet. Please try again later.',
      );
    }

    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        customer: true,
        payment: true,
      },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (order.customerId !== userId) {
      throw new ForbiddenException(
        'You do not have permission to pay for this order',
      );
    }

    if (order.status !== OrderStatus.PENDING_PAYMENT) {
      throw new BadRequestException(
        `Order cannot be paid. Current status: ${order.status}`,
      );
    }

    if (order.payment) {
      if (order.payment.status !== PaymentStatus.PENDING) {
        throw new BadRequestException('Payment already exists for this order');
      }

      // The customer may have paid and closed the browser before returning.
      // Check before starting a second charge.
      if (order.payment.externalRef) {
        const alreadyPaid = await this.settleIfPaid(order.payment.externalRef);
        if (alreadyPaid) {
          throw new BadRequestException('This order has already been paid for');
        }
      }
    }

    const reference = this.paystackService.generateReference(order.id);

    const paystackResponse = await this.paystackService.initializeTransaction(
      order.customer.email,
      Number(order.totalPrice),
      reference,
      {
        orderId: order.id,
        orderNumber: order.orderNumber,
        customerId: order.customerId,
      },
    );

    const payment = await this.prisma.payment.upsert({
      where: { orderId: order.id },
      create: {
        orderId: order.id,
        externalRef: reference,
        amount: order.totalPrice,
        currency: order.currency,
        status: PaymentStatus.PENDING,
      },
      update: {
        externalRef: reference,
        amount: order.totalPrice,
        status: PaymentStatus.PENDING,
      },
    });

    return {
      paymentId: payment.id,
      orderId: order.id,
      reference,
      authorizationUrl: paystackResponse.data.authorization_url,
      accessCode: paystackResponse.data.access_code,
    };
  }

  async handleWebhook(signature: string | undefined, payload: string) {
    if (!this.paystackService.verifyWebhookSignature(payload, signature)) {
      this.logger.warn('Invalid webhook signature');
      throw new BadRequestException('Invalid signature');
    }

    const webhook: PaystackWebhookDto = JSON.parse(payload);
    const { event, data } = webhook;
    this.logger.log(`Received webhook event: ${event}`);

    switch (event) {
      case 'charge.success':
        if (data.reference && typeof data.amount === 'number') {
          await this.handleSuccessfulPayment(data.reference, data.amount);
        }
        break;
      case 'refund.failed':
        if (data.transaction_reference) {
          await this.refunds.markRefundFailed(
            data.transaction_reference,
            data.reason ?? data.status ?? 'refund failed',
          );
        }
        break;
      case 'transfer.success':
        if (data.reference) {
          await this.payouts.settlePaid(data.reference);
        }
        break;
      case 'transfer.failed':
      case 'transfer.reversed':
        if (data.reference) {
          await this.payouts.settleFailed(
            data.reference,
            data.reason ?? event.replace('transfer.', 'transfer '),
          );
        }
        break;
      default:
        // charge.failed needs no action: the order stays PENDING_PAYMENT and
        // the customer can pay again. refund.processed and refund.pending
        // confirm what refundOrder already recorded.
        this.logger.log(`No action for webhook event: ${event}`);
    }

    return { received: true };
  }

  async verifyPayment(user: AuthenticatedUser, reference: string) {
    const payment = await this.prisma.payment.findFirst({
      where: { externalRef: reference },
      include: { order: true },
    });

    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    if (user.role !== UserRole.ADMIN && payment.order.customerId !== user.id) {
      throw new NotFoundException('Payment not found');
    }

    const verification =
      await this.paystackService.verifyTransaction(reference);

    if (
      verification.data.status === 'success' &&
      payment.status === PaymentStatus.PENDING
    ) {
      await this.handleSuccessfulPayment(reference, verification.data.amount);
    }

    const order = await this.prisma.order.findUnique({
      where: { id: payment.orderId },
      select: { id: true, status: true, orderNumber: true },
    });

    return {
      reference,
      orderId: payment.orderId,
      orderNumber: order?.orderNumber,
      orderStatus: order?.status,
      status: verification.data.status,
      amount: verification.data.amount / 100,
      paidAt: verification.data.paid_at,
    };
  }

  /** True when Paystack says the transaction succeeded (and it is now recorded). */
  private async settleIfPaid(reference: string): Promise<boolean> {
    try {
      const verification =
        await this.paystackService.verifyTransaction(reference);
      if (verification.data.status !== 'success') {
        return false;
      }
      await this.handleSuccessfulPayment(reference, verification.data.amount);
      return true;
    } catch (error) {
      // An abandoned or expired checkout: start a new one.
      this.logger.log(
        `Previous checkout ${reference} not usable (${describe(error)}); starting a new one`,
      );
      return false;
    }
  }

  /**
   * Record a successful charge. Safe to call more than once for the same
   * reference: Paystack retries webhooks, and the customer's verify call can
   * race the webhook. Only the first call moves the payment out of PENDING.
   */
  private async handleSuccessfulPayment(
    reference: string,
    paidAmountKobo: number,
  ) {
    const payment = await this.prisma.payment.findFirst({
      where: { externalRef: reference },
      include: { order: true },
    });

    if (!payment) {
      this.logger.warn(`Charge ${reference} matches no payment`);
      return null;
    }

    if (paidAmountKobo !== toKobo(Number(payment.amount))) {
      this.logger.error(
        `Charge ${reference} paid ${paidAmountKobo} kobo but order ${payment.order.orderNumber} costs ${toKobo(Number(payment.amount))}; not marking it paid`,
      );
      return null;
    }

    const now = new Date();
    const outcome = await this.prisma.$transaction(async (tx) => {
      const moved = await tx.payment.updateMany({
        where: { id: payment.id, status: PaymentStatus.PENDING },
        data: { status: PaymentStatus.HELD_IN_ESCROW, paidAt: now },
      });

      if (moved.count === 0) {
        return 'already-recorded' as const;
      }

      await tx.walletTransaction.create({
        data: {
          userId: payment.order.customerId,
          paymentId: payment.id,
          type: TransactionType.ESCROW_HOLD,
          amount: payment.amount,
          currency: payment.currency,
          description: `Payment held in escrow for order ${payment.order.orderNumber}`,
        },
      });

      const orderMoved = await tx.order.updateMany({
        where: { id: payment.orderId, status: OrderStatus.PENDING_PAYMENT },
        data: { status: OrderStatus.PAID, paidAt: now },
      });

      if (orderMoved.count === 0) {
        // Paid after the customer cancelled. The money is held; refund it.
        return 'order-not-awaiting-payment' as const;
      }

      await tx.orderStatusHistory.create({
        data: {
          orderId: payment.orderId,
          fromStatus: OrderStatus.PENDING_PAYMENT,
          toStatus: OrderStatus.PAID,
          note: `Payment successful. Reference: ${reference}`,
          changedBy: 'SYSTEM',
        },
      });

      return 'paid' as const;
    });

    if (outcome === 'order-not-awaiting-payment') {
      this.logger.warn(
        `Order ${payment.order.orderNumber} was paid while ${payment.order.status}; refunding`,
      );
      await this.refunds.refundOrder(
        payment.orderId,
        'Paid after the order was cancelled',
      );
      return null;
    }

    if (outcome !== 'paid') {
      return null;
    }

    this.logger.log(
      `Payment successful for order ${payment.order.orderNumber}`,
    );
    captureServerEvent(payment.order.customerId, 'escrow_paid', {
      order_id: payment.orderId,
      designer_id: payment.order.designerId,
    });

    try {
      const order = await this.prisma.order.findUnique({
        where: { id: payment.orderId },
        include: { designer: true },
      });

      if (order) {
        await this.notificationsService.notifyPaymentUpdate(
          order.customerId,
          order.id,
          order.orderNumber,
          'success',
          Number(order.totalPrice),
        );
        await this.notificationsService.notifyPaymentUpdate(
          order.designer.userId,
          order.id,
          order.orderNumber,
          'success',
          Number(order.totalPrice),
        );
      }
    } catch (error) {
      this.logger.error(
        `Failed to send payment notification: ${describe(error)}`,
      );
    }

    return payment;
  }
}
