import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { ListOrdersDto } from './dto/list-orders.dto';
import { OrderStatus, Prisma, UserRole } from '@prisma/client';
import { OpenTailorService } from '../measurements/open-tailor.service';
import { NotificationsService } from '../notifications/notifications.service';
import { SettingsService } from '../settings/settings.service';
import { RefundsService, RefundOutcome } from '../payments/refunds.service';
import { releaseEscrow } from '../payments/escrow';
import { captureServerEvent } from '../../common/analytics';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';

/** Who is acting on an order. Admins may act for either party. */
type Actor = Pick<AuthenticatedUser, 'id' | 'role'>;

const ORDER_LIST_INCLUDE = {
  customer: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      phone: true,
      avatarUrl: true,
    },
  },
  designer: {
    select: {
      id: true,
      businessName: true,
      slug: true,
    },
  },
  design: {
    select: {
      id: true,
      title: true,
      images: {
        orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
        take: 1,
      },
    },
  },
  deliveryAddress: true,
  payment: { select: { status: true } },
} satisfies Prisma.OrderInclude;

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly openTailorService: OpenTailorService,
    private readonly notificationsService: NotificationsService,
    private readonly settings: SettingsService,
    private readonly refunds: RefundsService,
  ) {}

  async create(userId: string, createOrderDto: CreateOrderDto) {
    const design = await this.prisma.design.findUnique({
      where: { id: createOrderDto.designId },
      include: {
        designer: { include: { user: { select: { isActive: true } } } },
        fabricOptions: true,
        addOns: true,
        sizePricings: true,
      },
    });

    if (
      !design ||
      !design.isPublished ||
      !design.isActive ||
      !design.designer.isVerified ||
      !design.designer.user.isActive
    ) {
      throw new NotFoundException('Design not found or not available');
    }

    const address = await this.prisma.address.findFirst({
      where: {
        id: createOrderDto.deliveryAddressId,
        userId,
        deletedAt: null,
      },
    });

    if (!address) {
      throw new BadRequestException('Invalid delivery address');
    }

    let fabricPriceAdjustment = 0;
    if (createOrderDto.fabricOptionId) {
      const fabric = design.fabricOptions.find(
        (f) => f.id === createOrderDto.fabricOptionId,
      );
      if (!fabric || !fabric.isAvailable) {
        throw new BadRequestException('Invalid fabric option');
      }
      fabricPriceAdjustment = Number(fabric.priceAdjustment);
    }

    let addOnsTotal = 0;
    const validAddOnIds: string[] = [];
    for (const addOnSelection of createOrderDto.addOnIds ?? []) {
      if (validAddOnIds.includes(addOnSelection.addOnId)) {
        throw new BadRequestException('Each add-on can only be chosen once');
      }
      const addOn = design.addOns.find((a) => a.id === addOnSelection.addOnId);
      if (!addOn || !addOn.isAvailable) {
        throw new BadRequestException(
          `Invalid add-on: ${addOnSelection.addOnId}`,
        );
      }
      addOnsTotal += Number(addOn.price);
      validAddOnIds.push(addOn.id);
    }

    // When the designer prices by size, the customer has to pick one of
    // those sizes; otherwise the size is free text with no price effect.
    let sizePriceAdjustment = 0;
    if (design.sizePricings.length > 0) {
      const sizePricing = design.sizePricings.find(
        (s) => s.sizeLabel === createOrderDto.sizeLabel,
      );
      if (!sizePricing) {
        throw new BadRequestException(
          `Choose a size: ${design.sizePricings.map((s) => s.sizeLabel).join(', ')}`,
        );
      }
      sizePriceAdjustment = Number(sizePricing.priceAdjustment);
    }

    // The delivery fee is the platform's flat fee, never the client's figure.
    const [deliveryFee, commissionPercentage] = await Promise.all([
      this.settings.getNumber('delivery_fee'),
      this.settings.getNumber('commission_percentage'),
    ]);

    const basePrice = Number(design.basePrice);
    const totalPrice =
      basePrice +
      fabricPriceAdjustment +
      sizePriceAdjustment +
      addOnsTotal +
      deliveryFee;
    // Commission is taken on the garment. The delivery fee pays the courier,
    // so it is neither commissioned nor passed on to the designer.
    const platformCommission =
      Math.round((totalPrice - deliveryFee) * commissionPercentage) / 100;

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });
    let measurementSnapshot: Prisma.InputJsonValue | undefined;
    if (user?.openTailorEmail) {
      try {
        measurementSnapshot =
          (await this.openTailorService.getMeasurementsByEmail(
            user.openTailorEmail,
          )) as Prisma.InputJsonValue;
      } catch {
        // Keep the email so the designer knows whose measurements to look up
        measurementSnapshot = { email: user.openTailorEmail };
      }
    }

    const order = await this.prisma.$transaction(async (tx) => {
      const newOrder = await tx.order.create({
        data: {
          orderNumber: this.generateOrderNumber(),
          customerId: userId,
          designerId: design.designerId,
          designId: design.id,
          deliveryAddressId: address.id,
          deliveryAddressSnapshot: {
            label: address.label,
            street: address.street,
            city: address.city,
            state: address.state,
            country: address.country,
            postalCode: address.postalCode,
            latitude: address.latitude,
            longitude: address.longitude,
          },
          status: OrderStatus.PENDING_PAYMENT,
          basePrice,
          fabricPriceAdjustment,
          sizePriceAdjustment,
          addOnsTotal,
          deliveryFee,
          totalPrice,
          platformCommission,
          currency: design.currency,
          sizeLabel: createOrderDto.sizeLabel,
          specialInstructions: createOrderDto.specialInstructions,
          measurementSnapshot,
        },
      });

      if (createOrderDto.fabricOptionId) {
        await tx.orderFabricSelection.create({
          data: {
            orderId: newOrder.id,
            fabricOptionId: createOrderDto.fabricOptionId,
          },
        });
      }

      if (validAddOnIds.length > 0) {
        await tx.orderAddOnSelection.createMany({
          data: validAddOnIds.map((addOnId) => ({
            orderId: newOrder.id,
            addOnId,
            price: design.addOns.find((a) => a.id === addOnId)!.price,
          })),
        });
      }

      await tx.orderStatusHistory.create({
        data: {
          orderId: newOrder.id,
          toStatus: OrderStatus.PENDING_PAYMENT,
          note: 'Order created',
          changedBy: userId,
        },
      });

      return newOrder;
    });

    return this.findOne(order.id, userId);
  }

  async findAll(userId: string, userRole: string, query: ListOrdersDto) {
    const { page = 1, limit = 20, status, search } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.OrderWhereInput = {};

    if (userRole === UserRole.CUSTOMER) {
      where.customerId = userId;
    } else if (userRole === UserRole.DESIGNER) {
      const designer = await this.prisma.designerProfile.findUnique({
        where: { userId },
      });
      if (!designer) {
        throw new BadRequestException('Designer profile not found');
      }
      where.designerId = designer.id;
    }

    if (status) {
      where.status = status;
    }

    if (search) {
      where.orderNumber = { contains: search.trim(), mode: 'insensitive' };
    }

    if (userRole === UserRole.ADMIN) {
      if (query.designerId) {
        where.designerId = query.designerId;
      }
      if (query.customerId) {
        where.customerId = query.customerId;
      }
    }

    const [orders, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        skip,
        take: limit,
        include: ORDER_LIST_INCLUDE,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.order.count({ where }),
    ]);

    return {
      data: orders,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(orderId: string, userId?: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        customer: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            phone: true,
            email: true,
            avatarUrl: true,
          },
        },
        designer: {
          select: {
            id: true,
            userId: true,
            businessName: true,
            slug: true,
            shopAddress: true,
            shopCity: true,
            shopState: true,
            user: {
              select: {
                phone: true,
              },
            },
          },
        },
        design: {
          select: {
            id: true,
            title: true,
            description: true,
            category: true,
            images: { orderBy: { sortOrder: 'asc' } },
          },
        },
        deliveryAddress: true,
        fabricSelection: {
          include: {
            fabricOption: true,
          },
        },
        addOnSelections: {
          include: {
            addOn: true,
          },
        },
        payment: true,
        returnRequest: true,
        ratings: { select: { raterId: true, score: true, comment: true } },
        statusHistory: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (userId) {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { role: true },
      });

      const isCustomer = order.customerId === userId;
      const isDesigner = order.designer.userId === userId;

      if (!isCustomer && !isDesigner && user?.role !== UserRole.ADMIN) {
        throw new ForbiddenException('Not authorized to view this order');
      }
    }

    // Show the address the order was placed with, even if the customer has
    // edited or archived it since.
    const snapshot = order.deliveryAddressSnapshot as Record<
      string,
      unknown
    > | null;
    return {
      ...order,
      deliveryAddress: snapshot
        ? { ...order.deliveryAddress, ...snapshot }
        : order.deliveryAddress,
    };
  }

  async acceptOrder(actor: Actor, orderId: string, dto: UpdateOrderStatusDto) {
    const order = await this.checkDesignerAccess(actor, orderId);
    return this.transition(
      order.id,
      [OrderStatus.PAID],
      OrderStatus.ACCEPTED,
      actor.id,
      dto.note || 'Designer accepted the order',
      { acceptedAt: new Date() },
      'Order can only be accepted when status is PAID',
    );
  }

  /** The designer declines a paid order; the customer is refunded in full. */
  async rejectOrder(actor: Actor, orderId: string, dto: UpdateOrderStatusDto) {
    const order = await this.checkDesignerAccess(actor, orderId);
    const updated = await this.transition(
      order.id,
      [OrderStatus.PAID],
      OrderStatus.REJECTED,
      actor.id,
      dto.note || 'Designer rejected the order',
      {},
      'Order can only be rejected when status is PAID',
    );

    const refund = await this.refunds.refundOrder(
      order.id,
      `Order ${order.orderNumber} was declined by the designer`,
    );
    return { ...updated, refund: this.describeRefund(refund) };
  }

  async markInProgress(
    actor: Actor,
    orderId: string,
    dto: UpdateOrderStatusDto,
  ) {
    const order = await this.checkDesignerAccess(actor, orderId);
    return this.transition(
      order.id,
      [OrderStatus.ACCEPTED],
      OrderStatus.IN_PROGRESS,
      actor.id,
      dto.note || 'Work started on the garment',
      {},
      'Order must be accepted before marking as in progress',
    );
  }

  async markReady(actor: Actor, orderId: string, dto: UpdateOrderStatusDto) {
    const order = await this.checkDesignerAccess(actor, orderId);
    return this.transition(
      order.id,
      [OrderStatus.IN_PROGRESS],
      OrderStatus.READY_FOR_PICKUP,
      actor.id,
      dto.note || 'Garment ready for courier pickup',
      { readyAt: new Date() },
      'Order must be in progress before marking as ready',
    );
  }

  async markPickedUp(actor: Actor, orderId: string, dto: UpdateOrderStatusDto) {
    await this.findExisting(orderId);
    return this.transition(
      orderId,
      [OrderStatus.READY_FOR_PICKUP],
      OrderStatus.PICKED_UP,
      actor.id,
      dto.note || 'Courier picked up from designer',
      { pickedUpAt: new Date() },
      'Order must be ready for pickup',
    );
  }

  async markInTransit(
    actor: Actor,
    orderId: string,
    dto: UpdateOrderStatusDto,
  ) {
    await this.findExisting(orderId);
    return this.transition(
      orderId,
      [OrderStatus.PICKED_UP],
      OrderStatus.IN_TRANSIT,
      actor.id,
      dto.note || 'Order in transit to customer',
      {},
      'Order must be picked up first',
    );
  }

  async markDelivered(
    actor: Actor,
    orderId: string,
    dto: UpdateOrderStatusDto,
  ) {
    await this.findExisting(orderId);

    const autoConfirmDays = await this.settings.getNumber('auto_confirm_days');
    const deliveredAt = new Date();
    const autoConfirmDeadline = new Date(
      deliveredAt.getTime() + autoConfirmDays * 24 * 60 * 60 * 1000,
    );

    return this.transition(
      orderId,
      [OrderStatus.IN_TRANSIT],
      OrderStatus.DELIVERED,
      actor.id,
      dto.note || 'Order delivered to customer',
      { deliveredAt, autoConfirmDeadline },
      'Order must be in transit',
    );
  }

  /** The customer (or an admin for them) confirms; escrow goes to the designer. */
  async confirmOrder(actor: Actor, orderId: string, dto: UpdateOrderStatusDto) {
    const order = await this.checkCustomerAccess(actor, orderId);

    let releasedAmount: number | null = null;

    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.order.updateMany({
        where: { id: order.id, status: OrderStatus.DELIVERED },
        data: { status: OrderStatus.CONFIRMED, confirmedAt: new Date() },
      });

      if (moved.count === 0) {
        throw new BadRequestException('Order must be delivered to confirm');
      }

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: OrderStatus.DELIVERED,
          toStatus: OrderStatus.CONFIRMED,
          note:
            dto.note ||
            (actor.role === UserRole.ADMIN
              ? 'Confirmed by an admin'
              : 'Customer confirmed satisfaction'),
          changedBy: actor.id,
        },
      });

      releasedAmount = await releaseEscrow(tx, order.id);
    });

    const updatedOrder = await this.findOne(order.id);

    if (releasedAmount !== null) {
      captureServerEvent(order.customerId, 'order_released', {
        order_id: order.id,
        trigger: actor.role === UserRole.ADMIN ? 'admin' : 'customer',
      });
    }

    try {
      await this.notificationsService.notifyOrderUpdate(
        updatedOrder.customerId,
        updatedOrder.id,
        updatedOrder.orderNumber,
        OrderStatus.CONFIRMED,
      );
      await this.notificationsService.notifyOrderUpdate(
        updatedOrder.designer.userId,
        updatedOrder.id,
        updatedOrder.orderNumber,
        OrderStatus.CONFIRMED,
      );

      if (releasedAmount !== null) {
        await this.notificationsService.notifyPaymentUpdate(
          updatedOrder.designer.userId,
          updatedOrder.id,
          updatedOrder.orderNumber,
          'released',
          releasedAmount,
        );
      }
    } catch (error) {
      this.logger.warn(`Failed to send confirmation notifications: ${error}`);
    }

    return updatedOrder;
  }

  /**
   * Cancel before the designer accepts. A paid order is refunded in full.
   */
  async cancelOrder(actor: Actor, orderId: string, dto: UpdateOrderStatusDto) {
    const order = await this.checkCustomerAccess(actor, orderId);

    const updated = await this.transition(
      order.id,
      [OrderStatus.PENDING_PAYMENT, OrderStatus.PAID],
      OrderStatus.CANCELLED,
      actor.id,
      dto.note ||
        (actor.role === UserRole.ADMIN
          ? 'Cancelled by an admin'
          : 'Customer cancelled the order'),
      { cancelledAt: new Date() },
      'Order can only be cancelled before the designer accepts it',
    );

    const refund = await this.refunds.refundOrder(
      order.id,
      `Order ${order.orderNumber} was cancelled`,
    );
    return { ...updated, refund: this.describeRefund(refund) };
  }

  async getStatusHistory(orderId: string, userId: string) {
    await this.findOne(orderId, userId);

    return this.prisma.orderStatusHistory.findMany({
      where: { orderId },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Move an order from one of `from` to `to`. The status check and the write
   * are one conditional update, so two requests racing (a double tap, or
   * the designer and an admin at once) cannot both succeed.
   */
  private async transition(
    orderId: string,
    from: OrderStatus[],
    to: OrderStatus,
    changedBy: string,
    note: string,
    additionalData: Prisma.OrderUpdateManyMutationInput,
    invalidMessage: string,
  ) {
    const order = await this.prisma.$transaction(async (tx) => {
      const current = await tx.order.findUnique({
        where: { id: orderId },
        select: { status: true },
      });

      const moved = await tx.order.updateMany({
        where: { id: orderId, status: { in: from } },
        data: { status: to, ...additionalData },
      });

      if (!current || moved.count === 0) {
        throw new BadRequestException(invalidMessage);
      }

      await tx.orderStatusHistory.create({
        data: {
          orderId,
          fromStatus: current.status,
          toStatus: to,
          note,
          changedBy,
        },
      });

      return tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: {
          customer: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
            },
          },
          designer: {
            select: {
              id: true,
              businessName: true,
              userId: true,
            },
          },
          design: {
            select: {
              id: true,
              title: true,
            },
          },
        },
      });
    });

    try {
      await this.notificationsService.notifyOrderUpdate(
        order.customer.id,
        order.id,
        order.orderNumber,
        to,
      );

      // The designer hears about what the customer (or an admin) did, and
      // about new paid work.
      const designerHears: OrderStatus[] = [
        OrderStatus.CANCELLED,
        OrderStatus.PICKED_UP,
        OrderStatus.DELIVERED,
      ];
      if (designerHears.includes(to)) {
        await this.notificationsService.notifyOrderUpdate(
          order.designer.userId,
          order.id,
          order.orderNumber,
          to,
        );
      }
    } catch (error) {
      this.logger.warn(`Failed to send notification: ${error}`);
    }

    return order;
  }

  private async findExisting(orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
    });
    if (!order) {
      throw new NotFoundException('Order not found');
    }
    return order;
  }

  /** The designer on the order, or an admin acting for them. */
  private async checkDesignerAccess(actor: Actor, orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { designer: { select: { userId: true } } },
    });

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    if (actor.role !== UserRole.ADMIN && order.designer.userId !== actor.id) {
      throw new ForbiddenException('Not authorized to modify this order');
    }

    return order;
  }

  /** The customer on the order, or an admin acting for them. */
  private async checkCustomerAccess(actor: Actor, orderId: string) {
    const order = await this.findExisting(orderId);

    if (actor.role !== UserRole.ADMIN && order.customerId !== actor.id) {
      throw new ForbiddenException('Not authorized to modify this order');
    }

    return order;
  }

  private describeRefund(refund: RefundOutcome) {
    if (refund.refunded) {
      return { status: 'refunded', amount: refund.amount };
    }
    if (refund.reason === 'nothing-held') {
      return { status: 'not-needed' };
    }
    // Left in the admin refunds queue; the customer is not out of pocket
    // for long, but they should know it is not instant.
    return { status: 'pending' };
  }

  private generateOrderNumber(): string {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const random = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `STZ-${year}${month}${day}-${random}`;
  }
}
