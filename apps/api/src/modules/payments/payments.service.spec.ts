import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { PaymentsService } from './payments.service';
import { PaystackService } from './paystack.service';
import { RefundsService } from './refunds.service';
import { PayoutsService } from './payouts.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

const SECRET = 'sk_test_secret';
const sign = (body: string, key = SECRET) =>
  crypto.createHmac('sha512', key).update(body).digest('hex');

describe('PaymentsService', () => {
  let service: PaymentsService;
  let paystack: PaystackService;

  const payment = {
    id: 'payment-1',
    orderId: 'order-1',
    externalRef: 'STZ-ref-1',
    amount: 15000,
    currency: 'NGN',
    status: 'PENDING',
    order: {
      id: 'order-1',
      orderNumber: 'STZ-20261203-ABCD',
      customerId: 'customer-1',
      status: 'PENDING_PAYMENT',
    },
  };

  const tx = {
    payment: { updateMany: jest.fn() },
    walletTransaction: { create: jest.fn() },
    order: { updateMany: jest.fn() },
    orderStatusHistory: { create: jest.fn() },
  };

  const prismaMock: any = {
    payment: { findFirst: jest.fn() },
    order: { findUnique: jest.fn() },
    $transaction: jest.fn((cb: any) => cb(tx)),
  };

  const refundsMock = { refundOrder: jest.fn(), markRefundFailed: jest.fn() };
  const payoutsMock = { settlePaid: jest.fn(), settleFailed: jest.fn() };
  const configValues: Record<string, string | undefined> = {
    PAYSTACK_SECRET_KEY: SECRET,
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    configValues.PAYSTACK_SECRET_KEY = SECRET;
    prismaMock.payment.findFirst.mockResolvedValue(payment);
    prismaMock.order.findUnique.mockResolvedValue({
      id: 'order-1',
      orderNumber: 'STZ-20261203-ABCD',
      customerId: 'customer-1',
      totalPrice: 15000,
      designer: { userId: 'designer-user-1' },
    });
    tx.payment.updateMany.mockResolvedValue({ count: 1 });
    tx.order.updateMany.mockResolvedValue({ count: 1 });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentsService,
        PaystackService,
        { provide: HttpService, useValue: {} },
        {
          provide: ConfigService,
          useValue: { get: (key: string) => configValues[key] },
        },
        { provide: PrismaService, useValue: prismaMock },
        {
          provide: NotificationsService,
          useValue: { notifyPaymentUpdate: jest.fn() },
        },
        { provide: RefundsService, useValue: refundsMock },
        { provide: PayoutsService, useValue: payoutsMock },
      ],
    }).compile();

    service = module.get(PaymentsService);
    paystack = module.get(PaystackService);
  });

  const chargeSuccess = (amount = 1_500_000, reference = 'STZ-ref-1') =>
    JSON.stringify({
      event: 'charge.success',
      data: { reference, amount, metadata: { orderId: 'order-1' } },
    });

  describe('webhook signatures', () => {
    it('accepts a body signed with the Paystack secret key', async () => {
      const body = chargeSuccess();
      await expect(service.handleWebhook(sign(body), body)).resolves.toEqual({
        received: true,
      });
    });

    it('rejects a body signed with anything else', async () => {
      const body = chargeSuccess();
      await expect(
        service.handleWebhook(sign(body, 'guess'), body),
      ).rejects.toThrow(BadRequestException);
      expect(prismaMock.$transaction).not.toHaveBeenCalled();
    });

    it('rejects everything while no secret key is configured', async () => {
      configValues.PAYSTACK_SECRET_KEY = undefined;
      const module = await Test.createTestingModule({
        providers: [
          PaystackService,
          { provide: HttpService, useValue: {} },
          {
            provide: ConfigService,
            useValue: { get: (key: string) => configValues[key] },
          },
        ],
      }).compile();
      const unconfigured = module.get(PaystackService);

      const body = chargeSuccess();
      // An empty key is exactly what a forger would sign with
      expect(unconfigured.verifyWebhookSignature(body, sign(body, ''))).toBe(
        false,
      );
    });

    it('rejects a missing signature header', () => {
      expect(paystack.verifyWebhookSignature('{}', undefined)).toBe(false);
    });
  });

  describe('charge.success', () => {
    it('holds the money in escrow and marks the order paid', async () => {
      const body = chargeSuccess();
      await service.handleWebhook(sign(body), body);

      expect(tx.payment.updateMany).toHaveBeenCalledWith({
        where: { id: 'payment-1', status: 'PENDING' },
        data: expect.objectContaining({ status: 'HELD_IN_ESCROW' }),
      });
      expect(tx.walletTransaction.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ type: 'ESCROW_HOLD' }),
      });
      expect(tx.order.updateMany).toHaveBeenCalledWith({
        where: { id: 'order-1', status: 'PENDING_PAYMENT' },
        data: expect.objectContaining({ status: 'PAID' }),
      });
    });

    it('records a retried webhook only once', async () => {
      tx.payment.updateMany.mockResolvedValue({ count: 0 });

      const body = chargeSuccess();
      await service.handleWebhook(sign(body), body);

      expect(tx.walletTransaction.create).not.toHaveBeenCalled();
      expect(tx.order.updateMany).not.toHaveBeenCalled();
    });

    it('ignores a charge for a different amount', async () => {
      const body = chargeSuccess(100);
      await service.handleWebhook(sign(body), body);

      expect(prismaMock.$transaction).not.toHaveBeenCalled();
    });

    it('ignores a reference that matches no payment', async () => {
      prismaMock.payment.findFirst.mockResolvedValue(null);

      const body = chargeSuccess(1_500_000, 'someone-elses');
      await service.handleWebhook(sign(body), body);

      expect(prismaMock.$transaction).not.toHaveBeenCalled();
    });

    it('refunds a payment that lands after the order was cancelled', async () => {
      tx.order.updateMany.mockResolvedValue({ count: 0 });

      const body = chargeSuccess();
      await service.handleWebhook(sign(body), body);

      expect(tx.orderStatusHistory.create).not.toHaveBeenCalled();
      expect(refundsMock.refundOrder).toHaveBeenCalledWith(
        'order-1',
        'Paid after the order was cancelled',
      );
    });
  });

  describe('transfer and refund webhooks', () => {
    it('settles a successful transfer', async () => {
      const body = JSON.stringify({
        event: 'transfer.success',
        data: { reference: 'stz-wd-1' },
      });
      await service.handleWebhook(sign(body), body);
      expect(payoutsMock.settlePaid).toHaveBeenCalledWith('stz-wd-1');
    });

    it('fails a reversed transfer', async () => {
      const body = JSON.stringify({
        event: 'transfer.reversed',
        data: { reference: 'stz-wd-1', reason: 'Bank declined' },
      });
      await service.handleWebhook(sign(body), body);
      expect(payoutsMock.settleFailed).toHaveBeenCalledWith(
        'stz-wd-1',
        'Bank declined',
      );
    });

    it('puts a failed refund back in the queue', async () => {
      const body = JSON.stringify({
        event: 'refund.failed',
        data: { transaction_reference: 'STZ-ref-1', status: 'failed' },
      });
      await service.handleWebhook(sign(body), body);
      expect(refundsMock.markRefundFailed).toHaveBeenCalledWith(
        'STZ-ref-1',
        'failed',
      );
    });
  });

  describe('verifyPayment', () => {
    it('hides another customer’s payment', async () => {
      await expect(
        service.verifyPayment(
          { id: 'intruder', role: 'CUSTOMER' } as any,
          'STZ-ref-1',
        ),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
