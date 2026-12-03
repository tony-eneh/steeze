import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateReturnRequestDto } from './dto/create-return-request.dto';
import { UpdateReturnRequestDto } from './dto/update-return-request.dto';
import { PaginationDto } from '../../common/dto/pagination.dto';
import {
  OrderStatus,
  PaymentStatus,
  Prisma,
  TransactionType,
  UserRole,
} from '@prisma/client';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { NotificationsService } from '../notifications/notifications.service';
import { SettingsService } from '../settings/settings.service';
import { RefundsService } from '../payments/refunds.service';

const RETURN_INCLUDE = {
  order: {
    include: {
      customer: {
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
        },
      },
      designer: {
        include: {
          user: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
            },
          },
        },
      },
      design: {
        select: {
          id: true,
          title: true,
        },
      },
      payment: true,
    },
  },
} satisfies Prisma.ReturnRequestInclude;

/**
 * Return flow: the customer asks within the confirmation window, an admin
 * approves (or rejects), dispatches a courier, marks the item in transit and
 * finally returned. Completing a return refunds the customer in full and,
 * unless waived, charges the designer the flat return courier fee.
 */
@Injectable()
export class ReturnsService {
  private readonly logger = new Logger(ReturnsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationsService: NotificationsService,
    private readonly settings: SettingsService,
    private readonly refunds: RefundsService,
  ) {}

  async createReturnRequest(
    userId: string,
    orderId: string,
    dto: CreateReturnRequestDto,
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        designer: { select: { userId: true } },
        returnRequest: true,
      },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (order.customerId !== userId) {
      throw new ForbiddenException(
        'You can only request returns for your own orders',
      );
    }

    if (order.status !== OrderStatus.DELIVERED) {
      throw new BadRequestException(
        'Returns can only be requested for delivered orders',
      );
    }

    if (order.returnRequest) {
      throw new BadRequestException(
        'A return request already exists for this order',
      );
    }

    if (!order.deliveredAt) {
      throw new BadRequestException('Order delivery date not recorded');
    }

    // The return window is the confirmation window: once the order could be
    // auto-confirmed, it can no longer be returned.
    const windowDays = await this.settings.getNumber('auto_confirm_days');
    const deadline =
      order.autoConfirmDeadline ??
      new Date(order.deliveredAt.getTime() + windowDays * 24 * 60 * 60 * 1000);
    if (new Date() > deadline) {
      throw new BadRequestException(
        `Return window has expired. Returns must be requested within ${windowDays} days of delivery`,
      );
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const moved = await tx.order.updateMany({
        where: { id: orderId, status: OrderStatus.DELIVERED },
        data: {
          status: OrderStatus.RETURN_REQUESTED,
          returnRequestedAt: new Date(),
        },
      });
      if (moved.count === 0) {
        throw new BadRequestException(
          'Returns can only be requested for delivered orders',
        );
      }

      const returnRequest = await tx.returnRequest.create({
        data: {
          orderId,
          reason: dto.reason,
          status: 'PENDING',
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId,
          fromStatus: OrderStatus.DELIVERED,
          toStatus: OrderStatus.RETURN_REQUESTED,
          note: `Return requested: ${dto.reason}`,
          changedBy: userId,
        },
      });

      return returnRequest;
    });

    await this.tell(
      order.customerId,
      order,
      'PENDING',
      'Your return request has been submitted and is under review.',
    );
    await this.tell(
      order.designer.userId,
      order,
      'PENDING',
      `A return has been requested for order ${order.orderNumber}.`,
    );

    return result;
  }

  /**
   * Admins see every return request; customers and designers see the ones on
   * their own orders.
   */
  async findAll(
    user: AuthenticatedUser,
    paginationDto: PaginationDto,
    status?: string,
  ) {
    const { page = 1, limit = 20 } = paginationDto;
    const skip = (page - 1) * limit;

    const where: Prisma.ReturnRequestWhereInput = {};
    if (status) {
      where.status = status;
    }
    if (user.role === UserRole.CUSTOMER) {
      where.order = { customerId: user.id };
    } else if (user.role === UserRole.DESIGNER) {
      where.order = { designer: { userId: user.id } };
    }

    const [returnRequests, total] = await Promise.all([
      this.prisma.returnRequest.findMany({
        where,
        skip,
        take: limit,
        include: RETURN_INCLUDE,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.returnRequest.count({ where }),
    ]);

    return {
      data: returnRequests,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * A return request, visible to admins and to the customer and designer on
   * the order.
   */
  async findOneFor(user: AuthenticatedUser, id: string) {
    const returnRequest = await this.findOne(id);

    const isParty =
      returnRequest.order.customerId === user.id ||
      returnRequest.order.designer.userId === user.id;

    if (user.role !== UserRole.ADMIN && !isParty) {
      throw new NotFoundException('Return request not found');
    }

    return returnRequest;
  }

  async findOne(id: string) {
    const returnRequest = await this.prisma.returnRequest.findUnique({
      where: { id },
      include: RETURN_INCLUDE,
    });

    if (!returnRequest) {
      throw new NotFoundException('Return request not found');
    }

    return returnRequest;
  }

  async approve(id: string, dto: UpdateReturnRequestDto) {
    const returnRequest = await this.findOne(id);
    const updated = await this.move(id, ['PENDING'], 'APPROVED', {
      adminNotes: dto.adminNotes,
    });

    await this.tell(
      returnRequest.order.customerId,
      returnRequest.order,
      'APPROVED',
      'Your return request has been approved. A courier will be dispatched to pick up the item.',
    );
    await this.tell(
      returnRequest.order.designer.userId,
      returnRequest.order,
      'APPROVED',
      `Return request for order ${returnRequest.order.orderNumber} has been approved.`,
    );

    return updated;
  }

  async reject(id: string, adminId: string, dto: UpdateReturnRequestDto) {
    const returnRequest = await this.findOne(id);

    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await this.move(
        id,
        ['PENDING'],
        'REJECTED',
        { adminNotes: dto.adminNotes, resolvedAt: new Date() },
        tx,
      );

      await this.moveOrder(
        tx,
        returnRequest.orderId,
        OrderStatus.RETURN_REQUESTED,
        OrderStatus.DELIVERED,
        `Return rejected: ${dto.adminNotes || 'No reason provided'}`,
        adminId,
      );

      return result;
    });

    await this.tell(
      returnRequest.order.customerId,
      returnRequest.order,
      'REJECTED',
      `Your return request has been rejected. ${dto.adminNotes || ''}`.trim(),
    );

    return updated;
  }

  async markPickupDispatched(
    id: string,
    adminId: string,
    dto: UpdateReturnRequestDto,
  ) {
    const returnRequest = await this.findOne(id);

    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await this.move(
        id,
        ['APPROVED'],
        'PICKUP_DISPATCHED',
        { adminNotes: dto.adminNotes ?? returnRequest.adminNotes },
        tx,
      );

      await this.moveOrder(
        tx,
        returnRequest.orderId,
        OrderStatus.RETURN_REQUESTED,
        OrderStatus.RETURN_PICKUP,
        'Courier dispatched for return pickup',
        adminId,
      );

      return result;
    });

    await this.tell(
      returnRequest.order.customerId,
      returnRequest.order,
      'PICKUP_DISPATCHED',
      'A courier is on the way to collect your return.',
    );

    return updated;
  }

  /** The courier has collected the item and is taking it to the designer. */
  async markInTransit(
    id: string,
    adminId: string,
    dto: UpdateReturnRequestDto,
  ) {
    const returnRequest = await this.findOne(id);

    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await this.move(
        id,
        ['PICKUP_DISPATCHED'],
        'IN_TRANSIT',
        { adminNotes: dto.adminNotes ?? returnRequest.adminNotes },
        tx,
      );

      await this.moveOrder(
        tx,
        returnRequest.orderId,
        OrderStatus.RETURN_PICKUP,
        OrderStatus.RETURN_IN_TRANSIT,
        'Return collected and on its way to the designer',
        adminId,
      );

      return result;
    });

    await this.tell(
      returnRequest.order.designer.userId,
      returnRequest.order,
      'IN_TRANSIT',
      `The return for order ${returnRequest.order.orderNumber} is on its way back to you.`,
    );

    return updated;
  }

  /**
   * The item is back with the designer: refund the customer and, unless the
   * admin waives it, charge the designer the return courier fee.
   */
  async markReturned(id: string, adminId: string, dto: UpdateReturnRequestDto) {
    const returnRequest = await this.findOne(id);
    const order = returnRequest.order;

    const returnCourierFee = dto.waiveCourierFee
      ? 0
      : await this.settings.getNumber('return_courier_fee');

    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await this.move(
        id,
        ['PICKUP_DISPATCHED', 'IN_TRANSIT'],
        'RETURNED',
        {
          courierFee: returnCourierFee,
          adminNotes: dto.adminNotes ?? returnRequest.adminNotes,
          resolvedAt: new Date(),
        },
        tx,
      );

      const fromStatus =
        returnRequest.status === 'IN_TRANSIT'
          ? OrderStatus.RETURN_IN_TRANSIT
          : OrderStatus.RETURN_PICKUP;
      await this.moveOrder(
        tx,
        order.id,
        fromStatus,
        OrderStatus.RETURNED,
        dto.waiveCourierFee
          ? 'Return completed; courier fee waived'
          : 'Return completed',
        adminId,
        { returnedAt: new Date() },
      );

      if (
        returnCourierFee > 0 &&
        order.payment &&
        order.payment.status === PaymentStatus.HELD_IN_ESCROW
      ) {
        await tx.walletTransaction.create({
          data: {
            userId: order.designer.userId,
            paymentId: order.payment.id,
            type: TransactionType.RETURN_FEE_DEDUCTION,
            amount: returnCourierFee,
            currency: order.currency,
            description: `Return courier fee for order ${order.orderNumber}`,
          },
        });
      }

      return result;
    });

    const refund = await this.refunds.refundOrder(
      order.id,
      `Order ${order.orderNumber} was returned`,
    );

    await this.tell(
      order.customerId,
      order,
      'RETURNED',
      refund.refunded
        ? 'Your return is complete and your refund has been sent.'
        : 'Your return is complete. Your refund is being processed.',
    );
    if (returnCourierFee > 0) {
      await this.tell(
        order.designer.userId,
        order,
        'RETURNED',
        `The return for order ${order.orderNumber} is complete. A return courier fee of ₦${returnCourierFee.toLocaleString()} was charged to your balance.`,
      );
    }

    return {
      ...updated,
      refund: refund.refunded
        ? { status: 'refunded', amount: refund.amount }
        : {
            status: refund.reason === 'nothing-held' ? 'not-needed' : 'pending',
          },
    };
  }

  /**
   * Move a return request between statuses with one conditional update, so
   * two admins acting at once cannot both succeed.
   */
  private async move(
    id: string,
    from: string[],
    to: string,
    data: Prisma.ReturnRequestUpdateManyMutationInput,
    tx: Prisma.TransactionClient = this.prisma,
  ) {
    const moved = await tx.returnRequest.updateMany({
      where: { id, status: { in: from } },
      data: { ...data, status: to },
    });

    if (moved.count === 0) {
      throw new BadRequestException(
        `Only ${humanise(from.join(' or '))} return requests can become ${humanise(to)}`,
      );
    }

    return tx.returnRequest.findUniqueOrThrow({ where: { id } });
  }

  private async moveOrder(
    tx: Prisma.TransactionClient,
    orderId: string,
    from: OrderStatus,
    to: OrderStatus,
    note: string,
    changedBy: string,
    data: Prisma.OrderUpdateManyMutationInput = {},
  ) {
    const moved = await tx.order.updateMany({
      where: { id: orderId, status: from },
      data: { ...data, status: to },
    });

    if (moved.count === 0) {
      throw new BadRequestException(`The order is no longer ${humanise(from)}`);
    }

    await tx.orderStatusHistory.create({
      data: { orderId, fromStatus: from, toStatus: to, note, changedBy },
    });
  }

  private async tell(
    userId: string,
    order: { id: string; orderNumber: string },
    status: string,
    message: string,
  ) {
    try {
      await this.notificationsService.notifyReturnUpdate(
        userId,
        order.id,
        order.orderNumber,
        status,
        message,
      );
    } catch (error) {
      this.logger.warn(
        `Return notification failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}

function humanise(status: string): string {
  return status.toLowerCase().replace(/_/g, ' ');
}
