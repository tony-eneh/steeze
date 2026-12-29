import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OrderStatus } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { SettingsService } from '../settings/settings.service';
import { releaseEscrow } from '../payments/escrow';
import { captureServerEvent } from '../../common/analytics';

export interface AutoConfirmRunResult {
  found: number;
  confirmed: number;
  skipped: number;
  failed: number;
}

/**
 * Auto-confirms delivered orders whose confirmation window has passed.
 *
 * Nothing schedules this in-process: serverless hosts do not keep timers
 * alive. It is triggered by Vercel Cron once a day (GET /tasks/auto-confirm,
 * see apps/api/vercel.json) or manually by an admin (POST /tasks/auto-confirm).
 */
@Injectable()
export class OrderTasksService {
  private readonly logger = new Logger(OrderTasksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationsService: NotificationsService,
    private readonly settings: SettingsService,
  ) {}

  async autoConfirmDeliveredOrders(): Promise<AutoConfirmRunResult> {
    this.logger.log('Running auto-confirmation task for delivered orders...');
    const result: AutoConfirmRunResult = {
      found: 0,
      confirmed: 0,
      skipped: 0,
      failed: 0,
    };

    try {
      const now = new Date();
      const autoConfirmDays =
        await this.settings.getNumber('auto_confirm_days');
      const cutoffDate = new Date(
        now.getTime() - autoConfirmDays * 24 * 60 * 60 * 1000,
      );

      // Each order's deadline was fixed when it was delivered, so changing
      // the setting later does not move it. Orders from before deadlines
      // were stored fall back to the current window.
      const ordersToConfirm = await this.prisma.order.findMany({
        where: {
          status: OrderStatus.DELIVERED,
          OR: [
            { autoConfirmDeadline: { lte: now } },
            { autoConfirmDeadline: null, deliveredAt: { lte: cutoffDate } },
          ],
        },
      });

      result.found = ordersToConfirm.length;
      this.logger.log(`Found ${ordersToConfirm.length} orders to auto-confirm`);

      // Process each order
      for (const order of ordersToConfirm) {
        try {
          const confirmed = await this.autoConfirmOrder(order.id);

          if (!confirmed) {
            // Confirmed, returned or auto-confirmed by an overlapping run
            // between the query above and this transaction.
            result.skipped += 1;
            continue;
          }

          if (confirmed.releasedAmount !== null) {
            captureServerEvent(confirmed.customerId, 'order_released', {
              order_id: confirmed.orderId,
              trigger: 'auto',
            });
          }

          await this.notificationsService.notifyOrderUpdate(
            confirmed.customerId,
            confirmed.orderId,
            confirmed.orderNumber,
            OrderStatus.AUTO_CONFIRMED,
          );

          await this.notificationsService.notifyOrderUpdate(
            confirmed.designerUserId,
            confirmed.orderId,
            confirmed.orderNumber,
            OrderStatus.AUTO_CONFIRMED,
          );

          if (confirmed.releasedAmount !== null) {
            await this.notificationsService.notifyPaymentUpdate(
              confirmed.designerUserId,
              confirmed.orderId,
              confirmed.orderNumber,
              'released',
              confirmed.releasedAmount,
            );
          }

          result.confirmed += 1;
          this.logger.log(`Auto-confirmed order ${order.orderNumber}`);
        } catch (error) {
          result.failed += 1;
          const message =
            error instanceof Error ? error.message : 'Unknown error';
          this.logger.error(
            `Failed to auto-confirm order ${order.orderNumber}:`,
            message,
          );
        }
      }

      this.logger.log('Auto-confirmation task completed');
    } catch (error) {
      this.logger.error('Error in auto-confirmation task:', error);
      throw error;
    }

    return result;
  }

  private async autoConfirmOrder(orderId: string) {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: {
          designer: { select: { userId: true } },
        },
      });

      if (!order) {
        throw new Error('Order not found');
      }

      // Only move the order if it is still DELIVERED. A manual run and the
      // scheduled run can overlap, and releasing escrow twice must not happen.
      const transitioned = await tx.order.updateMany({
        where: { id: orderId, status: OrderStatus.DELIVERED },
        data: {
          status: OrderStatus.AUTO_CONFIRMED,
          confirmedAt: new Date(),
        },
      });

      if (transitioned.count === 0) {
        return null;
      }

      const updatedOrder = { id: order.id, orderNumber: order.orderNumber };

      // Create status history
      await tx.orderStatusHistory.create({
        data: {
          orderId,
          fromStatus: order.status,
          toStatus: OrderStatus.AUTO_CONFIRMED,
          note: `Order auto-confirmed after ${
            order.autoConfirmDeadline && order.deliveredAt
              ? Math.round(
                  (new Date().getTime() - order.deliveredAt.getTime()) /
                    (1000 * 60 * 60 * 24),
                )
              : '2'
          } days`,
          changedBy: 'SYSTEM',
        },
      });

      const releasedAmount = await releaseEscrow(tx, orderId);

      return {
        orderId: updatedOrder.id,
        orderNumber: updatedOrder.orderNumber,
        customerId: order.customerId,
        designerUserId: order.designer.userId,
        releasedAmount,
      };
    });
  }
}
