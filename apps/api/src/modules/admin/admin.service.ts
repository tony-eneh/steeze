import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PaginationDto } from '../../common/dto/pagination.dto';
import {
  ListAdminDesignersDto,
  ListUsersDto,
  UpdatePlatformSettingDto,
  UpdateUserStatusDto,
  UpdateDesignerVerificationDto,
} from './dto';
import {
  OrderStatus,
  PaymentStatus,
  Prisma,
  TransactionType,
} from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { SETTING_DEFAULTS } from '../settings/settings.service';
import {
  REFUNDABLE_ORDER_STATUSES,
  RefundsService,
} from '../payments/refunds.service';

/** Never send these to a browser, not even an admin's. */
const PRIVATE_USER_FIELDS = { passwordHash: true, googleId: true } as const;
/** Admins see the bank and the last digits, not the full account. */
const PRIVATE_PAYOUT_FIELDS = {
  accountNumber: true,
  paystackRecipientCode: true,
} as const;

function maskAccount(accountNumber: string | null): string | null {
  return accountNumber ? `••••${accountNumber.slice(-4)}` : null;
}

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly refunds: RefundsService,
  ) {}

  /**
   * Get dashboard statistics
   */
  async getDashboardStats() {
    const [
      totalUsers,
      totalDesigners,
      totalOrders,
      commission,
      grossSales,
      pendingOrders,
      completedOrders,
      unverifiedDesigners,
      pendingReturns,
      pendingWithdrawals,
      refundsDue,
    ] = await Promise.all([
      this.prisma.user.count({ where: { deletedAt: null } }),
      this.prisma.designerProfile.count(),
      this.prisma.order.count(),
      // Platform revenue is the commission kept on released orders.
      this.prisma.walletTransaction.aggregate({
        _sum: { amount: true },
        where: { type: TransactionType.COMMISSION_DEDUCTION },
      }),
      this.prisma.order.aggregate({
        _sum: { totalPrice: true },
        where: {
          status: { in: ['CONFIRMED', 'AUTO_CONFIRMED'] },
        },
      }),
      this.prisma.order.count({
        where: {
          status: {
            in: ['PAID', 'ACCEPTED', 'IN_PROGRESS', 'READY_FOR_PICKUP'],
          },
        },
      }),
      this.prisma.order.count({
        where: {
          status: { in: ['CONFIRMED', 'AUTO_CONFIRMED'] },
        },
      }),
      this.prisma.designerProfile.count({ where: { isVerified: false } }),
      this.prisma.returnRequest.count({
        where: { status: { in: ['PENDING', 'APPROVED'] } },
      }),
      this.prisma.withdrawal.count({ where: { status: 'PENDING' } }),
      this.prisma.payment.count({ where: this.refundsDueWhere }),
    ]);

    return {
      totalUsers,
      totalDesigners,
      totalOrders,
      totalRevenue: Number(commission._sum.amount ?? 0),
      grossSales: Number(grossSales._sum.totalPrice ?? 0),
      pendingOrders,
      completedOrders,
      // Things waiting on an admin
      unverifiedDesigners,
      pendingReturns,
      pendingWithdrawals,
      refundsDue,
    };
  }

  /**
   * List all users with filters
   */
  async listUsers(query: ListUsersDto) {
    const { page = 1, limit = 20, role, search } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.UserWhereInput = {};
    if (role) {
      where.role = role;
    }
    if (search) {
      where.OR = [
        { email: { contains: search, mode: 'insensitive' } },
        { firstName: { contains: search, mode: 'insensitive' } },
        { lastName: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          phone: true,
          role: true,
          isActive: true,
          isEmailVerified: true,
          deletedAt: true,
          createdAt: true,
          designerProfile: {
            select: {
              id: true,
              businessName: true,
              isVerified: true,
              averageRating: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      data: users,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get a single user by ID
   */
  async getUser(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      omit: PRIVATE_USER_FIELDS,
      include: {
        addresses: { where: { deletedAt: null } },
        designerProfile: { omit: PRIVATE_PAYOUT_FIELDS },
        ordersAsCustomer: {
          select: {
            id: true,
            orderNumber: true,
            status: true,
            totalPrice: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  /**
   * Update user active status
   */
  async updateUserStatus(id: string, dto: UpdateUserStatusDto) {
    const user = await this.prisma.user.findUnique({
      where: { id },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return this.prisma.user.update({
      where: { id },
      omit: PRIVATE_USER_FIELDS,
      data: {
        isActive: dto.isActive,
        // Deactivating signs the user out everywhere; the JWT strategy
        // already refuses their access tokens.
        ...(dto.isActive === false && { tokenVersion: { increment: 1 } }),
      },
    });
  }

  /**
   * List all designers with verification status
   */
  async listDesigners(query: ListAdminDesignersDto) {
    const { page = 1, limit = 20, verified, search } = query;
    const skip = (page - 1) * limit;

    const where: Prisma.DesignerProfileWhereInput = {};
    if (verified !== undefined) {
      where.isVerified = verified;
    }
    if (search) {
      where.OR = [
        { businessName: { contains: search, mode: 'insensitive' } },
        { user: { email: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const [designers, total] = await Promise.all([
      this.prisma.designerProfile.findMany({
        where,
        omit: PRIVATE_PAYOUT_FIELDS,
        include: {
          user: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
              phone: true,
              isActive: true,
            },
          },
          _count: { select: { designs: true, ordersAsDesigner: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.designerProfile.count({ where }),
    ]);

    return {
      data: designers,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * One designer for the admin app: profile, account, payout bank (masked),
   * order counts and every design, including drafts and deactivated ones.
   */
  async getDesigner(id: string) {
    const designer = await this.prisma.designerProfile.findUnique({
      where: { id },
      omit: PRIVATE_PAYOUT_FIELDS,
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            phone: true,
            avatarUrl: true,
            isActive: true,
            isEmailVerified: true,
            createdAt: true,
          },
        },
        designs: {
          orderBy: { createdAt: 'desc' },
          include: {
            images: {
              orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
              take: 1,
            },
            _count: { select: { orders: true } },
          },
        },
        _count: { select: { ordersAsDesigner: true, withdrawals: true } },
      },
    });

    if (!designer) {
      throw new NotFoundException('Designer not found');
    }

    const { accountNumber } =
      (await this.prisma.designerProfile.findUnique({
        where: { id },
        select: { accountNumber: true },
      })) ?? {};

    return {
      ...designer,
      accountNumberMasked: maskAccount(accountNumber ?? null),
    };
  }

  /**
   * Update designer verification status
   */
  async updateDesignerVerification(
    id: string,
    dto: UpdateDesignerVerificationDto,
  ) {
    const designer = await this.prisma.designerProfile.findUnique({
      where: { id },
    });

    if (!designer) {
      throw new NotFoundException('Designer not found');
    }

    const updated = await this.prisma.designerProfile.update({
      where: { id },
      data: {
        ...(dto.isVerified !== undefined && { isVerified: dto.isVerified }),
        verificationNotes: dto.notes ?? null,
      },
    });

    // Tell the designer when the decision changes, and whenever an admin
    // explains why they are not verified (e.g. what to fix).
    const changed =
      dto.isVerified !== undefined && dto.isVerified !== designer.isVerified;
    const explainedDecline = updated.isVerified === false && !!dto.notes;
    if (changed || explainedDecline) {
      try {
        await this.notifications.notifySystem(
          designer.userId,
          updated.isVerified ? 'Your shop is verified' : 'Verification update',
          updated.isVerified
            ? 'Customers can now find and order your published designs.'
            : `Your shop is not verified yet.${dto.notes ? ` ${dto.notes}` : ''}`,
          { designerId: designer.id },
        );
      } catch (error) {
        this.logger.warn(`Verification notification failed: ${error}`);
      }
    }

    return updated;
  }

  /**
   * Get all platform settings
   */
  /**
   * Every setting, including known ones never saved (shown with their
   * default value and `isDefault: true`).
   */
  async getAllSettings() {
    const rows = await this.prisma.platformSetting.findMany({
      orderBy: { key: 'asc' },
    });
    const missing = Object.entries(SETTING_DEFAULTS)
      .filter(([key]) => !rows.some((row) => row.key === key))
      .map(([key, value]) => ({
        id: null,
        key,
        value: String(value),
        updatedBy: null,
        updatedAt: null,
        createdAt: null,
        isDefault: true,
      }));

    return [
      ...rows.map((row) => ({ ...row, isDefault: false })),
      ...missing,
    ].sort((a, b) => a.key.localeCompare(b.key));
  }

  /**
   * Get a single platform setting by key
   */
  async getSetting(key: string) {
    const setting = await this.prisma.platformSetting.findUnique({
      where: { key },
    });

    if (!setting) {
      throw new NotFoundException(`Setting '${key}' not found`);
    }

    return setting;
  }

  /**
   * Update a platform setting
   */
  async updateSetting(
    key: string,
    dto: UpdatePlatformSettingDto,
    adminId: string,
  ) {
    const setting = await this.prisma.platformSetting.findUnique({
      where: { key },
    });

    // Known settings may never have been saved on this database; create them.
    if (!setting && !(key in SETTING_DEFAULTS)) {
      throw new NotFoundException(`Setting '${key}' not found`);
    }

    // Validate value based on key
    if (key === 'commission_percentage') {
      const value = parseFloat(dto.value);
      if (isNaN(value) || value < 0 || value > 100) {
        throw new BadRequestException(
          'Commission percentage must be between 0 and 100',
        );
      }
    }

    if (
      key === 'return_courier_fee' ||
      key === 'auto_confirm_days' ||
      key === 'delivery_fee'
    ) {
      const value = parseFloat(dto.value);
      if (isNaN(value) || value < 0) {
        throw new BadRequestException(`${key} must be a positive number`);
      }
    }

    return this.prisma.platformSetting.upsert({
      where: { key },
      update: { value: dto.value, updatedBy: adminId },
      create: { key, value: dto.value, updatedBy: adminId },
    });
  }

  /**
   * Get orders statistics for admin dashboard
   */
  async getOrdersStats() {
    const grouped = await this.prisma.order.groupBy({
      by: ['status'],
      _count: { _all: true },
    });

    const stats: Record<string, number> = {};
    for (const status of Object.values(OrderStatus)) {
      stats[status] = 0;
    }
    for (const row of grouped) {
      stats[row.status] = row._count._all;
    }

    return stats;
  }

  /**
   * Get payments overview
   */
  async getPaymentsOverview() {
    const [totalEscrow, totalReleased, totalRefunded, pendingRelease] =
      await Promise.all([
        this.prisma.payment.aggregate({
          _sum: { amount: true },
          where: { status: 'HELD_IN_ESCROW' },
        }),
        this.prisma.payment.aggregate({
          _sum: { amount: true },
          where: { status: 'RELEASED' },
        }),
        this.prisma.payment.aggregate({
          _sum: { amount: true },
          where: { status: 'REFUNDED' },
        }),
        this.prisma.payment.count({
          where: { status: 'HELD_IN_ESCROW' },
        }),
      ]);

    const refundsDue = await this.prisma.payment.aggregate({
      _sum: { amount: true },
      _count: { _all: true },
      where: this.refundsDueWhere,
    });

    return {
      totalEscrow: totalEscrow._sum.amount || 0,
      totalReleased: totalReleased._sum.amount || 0,
      totalRefunded: totalRefunded._sum.amount || 0,
      pendingReleaseCount: pendingRelease,
      refundsDueCount: refundsDue._count._all,
      refundsDueAmount: refundsDue._sum.amount || 0,
    };
  }

  /**
   * Payments still held in escrow on orders that ended without the designer
   * being paid: the customer is owed their money back.
   */
  private readonly refundsDueWhere: Prisma.PaymentWhereInput = {
    status: PaymentStatus.HELD_IN_ESCROW,
    order: { status: { in: REFUNDABLE_ORDER_STATUSES } },
  };

  async listPayments(query: PaginationDto & { status?: PaymentStatus }) {
    const { page = 1, limit = 20, status } = query;
    const where: Prisma.PaymentWhereInput = status ? { status } : {};

    const [data, total] = await Promise.all([
      this.prisma.payment.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          order: {
            select: {
              id: true,
              orderNumber: true,
              status: true,
              customer: {
                select: {
                  id: true,
                  firstName: true,
                  lastName: true,
                  email: true,
                },
              },
              designer: { select: { id: true, businessName: true } },
            },
          },
        },
      }),
      this.prisma.payment.count({ where }),
    ]);

    return {
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async listRefundsDue(query: PaginationDto) {
    return this.listPaymentsWhere(this.refundsDueWhere, query);
  }

  /** Try a refund again, e.g. after Paystack was configured or recovered. */
  async retryRefund(paymentId: string) {
    const payment = await this.prisma.payment.findFirst({
      where: { id: paymentId, ...this.refundsDueWhere },
      include: { order: { select: { orderNumber: true } } },
    });

    if (!payment) {
      throw new NotFoundException('No refund is owed on this payment');
    }

    const outcome = await this.refunds.refundOrder(
      payment.orderId,
      `Refund for order ${payment.order.orderNumber}`,
    );

    if (!outcome.refunded) {
      throw new BadRequestException(
        outcome.reason === 'not-configured'
          ? 'Paystack is not configured, so the refund cannot be sent'
          : `Paystack did not accept the refund: ${outcome.detail ?? outcome.reason}`,
      );
    }

    return outcome;
  }

  private async listPaymentsWhere(
    where: Prisma.PaymentWhereInput,
    query: PaginationDto,
  ) {
    const { page = 1, limit = 20 } = query;
    const [data, total] = await Promise.all([
      this.prisma.payment.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { updatedAt: 'asc' },
        include: {
          order: {
            select: {
              id: true,
              orderNumber: true,
              status: true,
              customer: {
                select: {
                  id: true,
                  firstName: true,
                  lastName: true,
                  email: true,
                },
              },
            },
          },
        },
      }),
      this.prisma.payment.count({ where }),
    ]);

    return {
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }
}
