import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { OrdersService } from './orders.service';
import { PrismaService } from '../prisma/prisma.service';
import { OpenTailorService } from '../measurements/open-tailor.service';
import { NotificationsService } from '../notifications/notifications.service';
import { SettingsService } from '../settings/settings.service';
import { RefundsService } from '../payments/refunds.service';

const customer = { id: 'customer-1', role: 'CUSTOMER' as const };
const designerUser = { id: 'designer-user-1', role: 'DESIGNER' as const };
const admin = { id: 'admin-1', role: 'ADMIN' as const };

describe('OrdersService - lifecycle', () => {
  let service: OrdersService;

  const prismaMock: any = {
    order: { findUnique: jest.fn() },
    user: { findUnique: jest.fn() },
    $transaction: jest.fn(),
  };

  const notificationsMock = {
    notifyOrderUpdate: jest.fn(),
    notifyPaymentUpdate: jest.fn(),
  };

  const refundsMock = { refundOrder: jest.fn() };

  /** A transaction client whose order moves only if it is in `status`. */
  function txFor(status: string, payment: any) {
    const tx: any = {
      order: {
        findUnique: jest.fn().mockResolvedValue({ status }),
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          id: 'order-1',
          orderNumber: 'STZ-20260225-ABCD',
          totalPrice: 15000,
          platformCommission: 1500,
          currency: 'NGN',
          customer: { id: 'customer-1' },
          designer: { id: 'designer-1', userId: 'designer-user-1' },
          payment,
        }),
        updateMany: jest.fn(async ({ where }: any) => ({
          count: []
            .concat(where.status?.in ?? where.status)
            .includes(status as never)
            ? 1
            : 0,
        })),
      },
      orderStatusHistory: { create: jest.fn() },
      designerProfile: { update: jest.fn() },
      payment: {
        updateMany: jest.fn(async () => ({
          count: payment?.status === 'HELD_IN_ESCROW' ? 1 : 0,
        })),
      },
      walletTransaction: { createMany: jest.fn() },
    };
    return tx;
  }

  beforeEach(async () => {
    jest.clearAllMocks();

    prismaMock.order.findUnique.mockResolvedValue({
      id: 'order-1',
      orderNumber: 'STZ-20260225-ABCD',
      customerId: 'customer-1',
      customer: { id: 'customer-1' },
      designer: { userId: 'designer-user-1' },
      deliveryAddressSnapshot: null,
      deliveryAddress: null,
      status: 'DELIVERED',
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: SettingsService, useValue: { getNumber: jest.fn() } },
        {
          provide: OpenTailorService,
          useValue: { getMeasurementsByEmail: jest.fn() },
        },
        { provide: NotificationsService, useValue: notificationsMock },
        { provide: RefundsService, useValue: refundsMock },
      ],
    }).compile();

    service = module.get<OrdersService>(OrdersService);
  });

  describe('confirmOrder', () => {
    it('releases escrow net of commission and tells both parties', async () => {
      const tx = txFor('DELIVERED', {
        id: 'payment-1',
        status: 'HELD_IN_ESCROW',
      });
      prismaMock.$transaction.mockImplementation((cb: any) => cb(tx));

      await service.confirmOrder(customer, 'order-1', { note: 'Looks good' });

      const ledger = tx.walletTransaction.createMany.mock.calls[0][0].data;
      expect(ledger).toEqual([
        expect.objectContaining({ type: 'ESCROW_RELEASE', amount: 13500 }),
        expect.objectContaining({ type: 'COMMISSION_DEDUCTION' }),
      ]);
      expect(tx.designerProfile.update).toHaveBeenCalledWith({
        where: { id: 'designer-1' },
        data: { totalCompletedOrders: { increment: 1 } },
      });
      expect(notificationsMock.notifyOrderUpdate).toHaveBeenCalledTimes(2);
      expect(notificationsMock.notifyPaymentUpdate).toHaveBeenCalledWith(
        'designer-user-1',
        'order-1',
        'STZ-20260225-ABCD',
        'released',
        13500,
      );
    });

    it('does not release anything when nothing was held', async () => {
      const tx = txFor('DELIVERED', null);
      prismaMock.$transaction.mockImplementation((cb: any) => cb(tx));

      await service.confirmOrder(customer, 'order-1', {});

      expect(tx.walletTransaction.createMany).not.toHaveBeenCalled();
      expect(notificationsMock.notifyOrderUpdate).toHaveBeenCalledTimes(2);
      expect(notificationsMock.notifyPaymentUpdate).not.toHaveBeenCalled();
    });

    it('refuses a second confirmation that lost the race', async () => {
      const tx = txFor('CONFIRMED', {
        id: 'payment-1',
        status: 'RELEASED',
      });
      prismaMock.$transaction.mockImplementation((cb: any) => cb(tx));

      await expect(
        service.confirmOrder(customer, 'order-1', {}),
      ).rejects.toThrow(BadRequestException);
      expect(tx.walletTransaction.createMany).not.toHaveBeenCalled();
    });

    it('lets an admin confirm for the customer', async () => {
      const tx = txFor('DELIVERED', null);
      prismaMock.$transaction.mockImplementation((cb: any) => cb(tx));

      await service.confirmOrder(admin, 'order-1', {});

      expect(tx.orderStatusHistory.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          note: 'Confirmed by an admin',
          changedBy: 'admin-1',
        }),
      });
    });

    it('refuses another customer', async () => {
      await expect(
        service.confirmOrder(
          { id: 'someone-else', role: 'CUSTOMER' },
          'order-1',
          {},
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('rejectOrder', () => {
    beforeEach(() => {
      prismaMock.order.findUnique.mockResolvedValue({
        id: 'order-1',
        orderNumber: 'STZ-20260225-ABCD',
        customerId: 'customer-1',
        designer: { userId: 'designer-user-1' },
        status: 'PAID',
      });
    });

    it('refunds the customer when the designer declines', async () => {
      const tx = txFor('PAID', null);
      prismaMock.$transaction.mockImplementation((cb: any) => cb(tx));
      refundsMock.refundOrder.mockResolvedValue({
        refunded: true,
        amount: 15000,
      });

      const result = await service.rejectOrder(designerUser, 'order-1', {});

      expect(refundsMock.refundOrder).toHaveBeenCalledWith(
        'order-1',
        expect.stringContaining('declined'),
      );
      expect(result.refund).toEqual({ status: 'refunded', amount: 15000 });
    });

    it('reports a refund left for an admin when Paystack is unavailable', async () => {
      const tx = txFor('PAID', null);
      prismaMock.$transaction.mockImplementation((cb: any) => cb(tx));
      refundsMock.refundOrder.mockResolvedValue({
        refunded: false,
        reason: 'not-configured',
      });

      const result = await service.rejectOrder(designerUser, 'order-1', {});

      expect(result.refund).toEqual({ status: 'pending' });
    });

    it('refuses a designer who does not own the order', async () => {
      await expect(
        service.rejectOrder(
          { id: 'other-designer', role: 'DESIGNER' },
          'order-1',
          {},
        ),
      ).rejects.toThrow(ForbiddenException);
      expect(refundsMock.refundOrder).not.toHaveBeenCalled();
    });

    it('does not refund when the order already moved on', async () => {
      const tx = txFor('ACCEPTED', null);
      prismaMock.$transaction.mockImplementation((cb: any) => cb(tx));

      await expect(
        service.rejectOrder(designerUser, 'order-1', {}),
      ).rejects.toThrow('Order can only be rejected when status is PAID');
      expect(refundsMock.refundOrder).not.toHaveBeenCalled();
    });
  });
});
