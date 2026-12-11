import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { OrderStatus, WithdrawalStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { designerBalance } from '../payments/escrow';
import { publicIdFromUrl } from '../media/media.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { DeleteAccountDto } from './dto/delete-account.dto';
import { CreateAddressDto } from './dto/create-address.dto';
import { UpdateAddressDto } from './dto/update-address.dto';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        avatarUrl: true,
        role: true,
        isEmailVerified: true,
        isActive: true,
        openTailorEmail: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  async findPublicProfile(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        avatarUrl: true,
        role: true,
        designerProfile: {
          select: {
            businessName: true,
            slug: true,
            averageRating: true,
            totalCompletedOrders: true,
            isVerified: true,
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  async updateProfile(userId: string, updateUserDto: UpdateUserDto) {
    try {
      // openTailorEmail is only set through the verified linking flow.
      const data = { ...updateUserDto };
      delete data.openTailorEmail;
      const user = await this.prisma.user.update({
        where: { id: userId },
        data: {
          ...data,
          // An empty string clears the phone number.
          ...(data.phone !== undefined && { phone: data.phone.trim() || null }),
        },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          phone: true,
          avatarUrl: true,
          role: true,
          openTailorEmail: true,
          updatedAt: true,
        },
      });

      return user;
    } catch {
      throw new BadRequestException('Failed to update user profile');
    }
  }

  /**
   * Set (or clear, with null) the profile photo. Only images uploaded
   * through POST /media/upload are accepted.
   */
  async updateAvatar(userId: string, avatarUrl: string | null) {
    if (avatarUrl !== null && !publicIdFromUrl(avatarUrl)) {
      throw new BadRequestException(
        'Upload the photo with /media/upload first',
      );
    }

    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { avatarUrl },
      select: {
        id: true,
        avatarUrl: true,
      },
    });

    return user;
  }

  // Address Management
  async getAddresses(userId: string) {
    return this.prisma.address.findMany({
      where: { userId, deletedAt: null },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async createAddress(userId: string, createAddressDto: CreateAddressDto) {
    // If this is marked as default, unset other defaults
    if (createAddressDto.isDefault) {
      await this.prisma.address.updateMany({
        where: { userId, isDefault: true },
        data: { isDefault: false },
      });
    }

    // If this is the first address, make it default
    const existingCount = await this.prisma.address.count({
      where: { userId, deletedAt: null },
    });

    const isDefault = createAddressDto.isDefault ?? existingCount === 0;

    return this.prisma.address.create({
      data: {
        ...createAddressDto,
        userId,
        isDefault,
      },
    });
  }

  async updateAddress(
    userId: string,
    addressId: string,
    updateAddressDto: UpdateAddressDto,
  ) {
    // Check if address exists and belongs to user
    const address = await this.prisma.address.findFirst({
      where: { id: addressId, userId, deletedAt: null },
    });

    if (!address) {
      throw new NotFoundException('Address not found');
    }

    // Orders keep a snapshot of the address they were placed with, so
    // editing it here does not change where past orders went.

    // If setting as default, unset other defaults
    if (updateAddressDto.isDefault) {
      await this.prisma.address.updateMany({
        where: { userId, isDefault: true, id: { not: addressId } },
        data: { isDefault: false },
      });
    }

    return this.prisma.address.update({
      where: { id: addressId },
      data: updateAddressDto,
    });
  }

  async deleteAddress(userId: string, addressId: string) {
    // Check if address exists and belongs to user
    const address = await this.prisma.address.findFirst({
      where: { id: addressId, userId, deletedAt: null },
    });

    if (!address) {
      throw new NotFoundException('Address not found');
    }

    // An address an order was sent to is still referenced by that order, so
    // it is archived instead of deleted.
    const used = await this.prisma.order.count({
      where: { deliveryAddressId: addressId },
    });
    if (used > 0) {
      await this.prisma.address.update({
        where: { id: addressId },
        data: { deletedAt: new Date(), isDefault: false },
      });
    } else {
      await this.prisma.address.delete({
        where: { id: addressId },
      });
    }

    // Keep a default if any address is left
    if (address.isDefault) {
      const next = await this.prisma.address.findFirst({
        where: { userId, deletedAt: null },
        orderBy: { createdAt: 'desc' },
      });
      if (next) {
        await this.prisma.address.update({
          where: { id: next.id },
          data: { isDefault: true },
        });
      }
    }

    return { success: true, message: 'Address deleted successfully' };
  }

  /**
   * Delete the account. Personal details are erased and the user can no
   * longer sign in; orders and payments stay, without the personal details,
   * because the other party and the books still need them.
   *
   * Refused while an order is in flight, or while a designer still has money
   * to withdraw, so nobody is left without goods or earnings.
   */
  async deleteAccount(userId: string, dto: DeleteAccountDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { designerProfile: true },
    });

    if (!user || user.deletedAt) {
      throw new NotFoundException('User not found');
    }

    if (user.passwordHash) {
      const matches =
        !!dto.password &&
        (await bcrypt.compare(dto.password, user.passwordHash));
      if (!matches) {
        throw new BadRequestException('Password is incorrect');
      }
    }

    const inFlight: OrderStatus[] = [
      OrderStatus.PAID,
      OrderStatus.ACCEPTED,
      OrderStatus.IN_PROGRESS,
      OrderStatus.READY_FOR_PICKUP,
      OrderStatus.PICKED_UP,
      OrderStatus.IN_TRANSIT,
      OrderStatus.DELIVERED,
      OrderStatus.RETURN_REQUESTED,
      OrderStatus.RETURN_PICKUP,
      OrderStatus.RETURN_IN_TRANSIT,
      OrderStatus.DISPUTED,
    ];
    const activeOrders = await this.prisma.order.count({
      where: {
        status: { in: inFlight },
        OR: [
          { customerId: userId },
          ...(user.designerProfile
            ? [{ designerId: user.designerProfile.id }]
            : []),
        ],
      },
    });
    if (activeOrders > 0) {
      throw new BadRequestException(
        'You have orders in progress. Delete your account once they are complete.',
      );
    }

    if (user.designerProfile) {
      const balance = await designerBalance(
        this.prisma,
        userId,
        user.designerProfile.id,
      );
      if (balance.availableBalance > 0 || balance.pendingWithdrawals > 0) {
        throw new BadRequestException(
          'Withdraw your remaining balance before deleting your account.',
        );
      }
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      // Unpaid orders can simply be cancelled.
      const unpaid = await tx.order.findMany({
        where: { customerId: userId, status: OrderStatus.PENDING_PAYMENT },
        select: { id: true },
      });
      for (const order of unpaid) {
        await tx.order.update({
          where: { id: order.id },
          data: { status: OrderStatus.CANCELLED, cancelledAt: now },
        });
        await tx.orderStatusHistory.create({
          data: {
            orderId: order.id,
            fromStatus: OrderStatus.PENDING_PAYMENT,
            toStatus: OrderStatus.CANCELLED,
            note: 'Account deleted',
            changedBy: userId,
          },
        });
      }

      const usedAddresses = await tx.order.findMany({
        where: { customerId: userId },
        select: { deliveryAddressId: true },
        distinct: ['deliveryAddressId'],
      });
      const keep = usedAddresses.map((row) => row.deliveryAddressId);
      await tx.address.deleteMany({ where: { userId, id: { notIn: keep } } });
      await tx.address.updateMany({
        where: { userId, id: { in: keep } },
        data: { deletedAt: now, isDefault: false },
      });

      await tx.deviceToken.deleteMany({ where: { userId } });
      await tx.notification.deleteMany({ where: { userId } });
      await tx.passwordResetToken.deleteMany({ where: { userId } });
      await tx.emailVerificationToken.deleteMany({ where: { userId } });
      await tx.measurementLinkCode.deleteMany({ where: { userId } });

      if (user.designerProfile) {
        await tx.design.updateMany({
          where: { designerId: user.designerProfile.id },
          data: { isPublished: false, isActive: false },
        });
        await tx.designerProfile.update({
          where: { id: user.designerProfile.id },
          data: {
            isVerified: false,
            bio: null,
            bannerUrl: null,
            shopLatitude: null,
            shopLongitude: null,
            bankName: null,
            bankCode: null,
            accountNumber: null,
            accountName: null,
            paystackRecipientCode: null,
          },
        });
        await tx.withdrawal.updateMany({
          where: {
            designerId: user.designerProfile.id,
            status: WithdrawalStatus.PENDING,
          },
          data: {
            status: WithdrawalStatus.REJECTED,
            adminNotes: 'Account deleted',
          },
        });
      }

      await tx.user.update({
        where: { id: userId },
        data: {
          email: `deleted-${userId}@deleted.invalid`,
          firstName: 'Deleted',
          lastName: 'user',
          phone: null,
          avatarUrl: null,
          passwordHash: null,
          googleId: null,
          openTailorEmail: null,
          isActive: false,
          isEmailVerified: false,
          deletedAt: now,
          tokenVersion: { increment: 1 },
        },
      });
    });

    return { success: true, message: 'Your account has been deleted' };
  }
}
