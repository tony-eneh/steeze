import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  Prisma,
  TransactionType,
  UserRole,
  WithdrawalStatus,
} from '@prisma/client';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PaystackService, describe } from './paystack.service';
import { designerBalance } from './escrow';
import {
  ListWithdrawalsDto,
  RequestWithdrawalDto,
  SetPayoutAccountDto,
} from './dto/payouts.dto';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';

/**
 * Designer payouts. A designer saves a bank account (checked against the
 * bank through Paystack) and requests withdrawals from their available
 * balance. An admin approves each one, which sends a Paystack transfer, or
 * pays it some other way and marks it paid.
 */
@Injectable()
export class PayoutsService {
  private readonly logger = new Logger(PayoutsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly paystack: PaystackService,
    private readonly notifications: NotificationsService,
  ) {}

  async listBanks() {
    this.requirePaystack();
    return this.paystack.listBanks();
  }

  async getAccount(userId: string) {
    const designer = await this.designerFor(userId);
    return this.accountView(designer);
  }

  async setAccount(userId: string, dto: SetPayoutAccountDto) {
    this.requirePaystack();
    const designer = await this.designerFor(userId);

    const banks = await this.paystack.listBanks();
    const bank = banks.find((candidate) => candidate.code === dto.bankCode);
    if (!bank) {
      throw new BadRequestException('Unknown bank');
    }

    let accountName: string;
    try {
      const resolved = await this.paystack.resolveAccount(
        dto.accountNumber,
        dto.bankCode,
      );
      accountName = resolved.account_name;
    } catch {
      throw new BadRequestException(
        'The bank could not confirm this account number. Check it and try again.',
      );
    }

    let recipientCode: string;
    try {
      recipientCode = await this.paystack.createTransferRecipient(
        accountName,
        dto.accountNumber,
        dto.bankCode,
      );
    } catch (error) {
      throw new ServiceUnavailableException(
        `Could not register the account for payouts: ${describe(error)}`,
      );
    }

    const updated = await this.prisma.designerProfile.update({
      where: { id: designer.id },
      data: {
        bankName: bank.name,
        bankCode: bank.code,
        accountNumber: dto.accountNumber,
        accountName,
        paystackRecipientCode: recipientCode,
      },
    });

    return this.accountView(updated);
  }

  async balance(userId: string) {
    const designer = await this.designerFor(userId);
    return designerBalance(this.prisma, userId, designer.id);
  }

  async listWithdrawals(user: AuthenticatedUser, query: ListWithdrawalsDto) {
    const { page = 1, limit = 20 } = query;
    const where: Prisma.WithdrawalWhereInput = {};

    if (query.status) {
      where.status = query.status;
    }

    if (user.role !== UserRole.ADMIN) {
      const designer = await this.designerFor(user.id);
      where.designerId = designer.id;
    }

    const [data, total] = await Promise.all([
      this.prisma.withdrawal.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          designer: {
            select: { id: true, businessName: true, slug: true },
          },
        },
      }),
      this.prisma.withdrawal.count({ where }),
    ]);

    return {
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async requestWithdrawal(userId: string, dto: RequestWithdrawalDto) {
    const designer = await this.designerFor(userId);

    if (
      !designer.bankCode ||
      !designer.accountNumber ||
      !designer.accountName ||
      !designer.bankName
    ) {
      throw new BadRequestException('Add a payout bank account first');
    }

    // Serializable so two requests at once cannot both spend the balance.
    const withdrawal = await this.prisma.$transaction(
      async (tx) => {
        const balance = await designerBalance(tx, userId, designer.id);
        if (dto.amount > balance.availableBalance) {
          throw new BadRequestException(
            `You can withdraw up to ₦${balance.availableBalance.toLocaleString()}`,
          );
        }

        return tx.withdrawal.create({
          data: {
            designerId: designer.id,
            userId,
            amount: dto.amount,
            bankName: designer.bankName!,
            bankCode: designer.bankCode!,
            accountNumber: designer.accountNumber!,
            accountName: designer.accountName!,
            recipientCode: designer.paystackRecipientCode,
            // Paystack transfer references: lowercase, digits, - and _
            reference: `stz-wd-${crypto.randomBytes(12).toString('hex')}`,
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    return withdrawal;
  }

  /** Send the money through a Paystack transfer. */
  async approve(id: string, adminId: string, notes?: string) {
    this.requirePaystack();
    const withdrawal = await this.findOrThrow(id);

    if (!withdrawal.recipientCode) {
      throw new BadRequestException(
        'This withdrawal has no Paystack recipient. Pay it another way and mark it paid.',
      );
    }

    // Claim it first so a double click cannot send two transfers.
    const claimed = await this.prisma.withdrawal.updateMany({
      where: { id, status: WithdrawalStatus.PENDING },
      data: {
        status: WithdrawalStatus.PROCESSING,
        processedBy: adminId,
        processedAt: new Date(),
        adminNotes: notes,
        failureReason: null,
      },
    });
    if (claimed.count === 0) {
      throw new BadRequestException('Only pending withdrawals can be approved');
    }

    let transfer;
    try {
      transfer = await this.paystack.initiateTransfer(
        Number(withdrawal.amount),
        withdrawal.recipientCode,
        withdrawal.reference,
        `Steeze payout to ${withdrawal.accountName}`,
      );
    } catch (error) {
      const reason = describe(error);
      await this.prisma.withdrawal.update({
        where: { id },
        data: { status: WithdrawalStatus.PENDING, failureReason: reason },
      });
      throw new ServiceUnavailableException(
        `Paystack did not accept the transfer: ${reason}`,
      );
    }

    const status = transfer.data.status;
    await this.prisma.withdrawal.update({
      where: { id },
      data: { transferCode: transfer.data.transfer_code },
    });

    if (status === 'success') {
      return this.settlePaid(withdrawal.reference);
    }

    if (status === 'otp') {
      await this.prisma.withdrawal.update({
        where: { id },
        data: {
          status: WithdrawalStatus.PENDING,
          failureReason:
            'Paystack asked for an OTP. Turn off OTP for transfers in the Paystack dashboard, then approve again.',
        },
      });
      throw new BadRequestException(
        'Paystack requires an OTP for transfers. Turn it off in the Paystack dashboard and approve again.',
      );
    }

    if (status === 'failed' || status === 'reversed') {
      return this.settleFailed(withdrawal.reference, 'Transfer failed');
    }

    // pending, received, queued: the transfer.* webhook settles it.
    return this.findOrThrow(id);
  }

  async reject(id: string, adminId: string, notes?: string) {
    const moved = await this.prisma.withdrawal.updateMany({
      where: { id, status: WithdrawalStatus.PENDING },
      data: {
        status: WithdrawalStatus.REJECTED,
        processedBy: adminId,
        processedAt: new Date(),
        adminNotes: notes,
      },
    });
    if (moved.count === 0) {
      throw new BadRequestException('Only pending withdrawals can be rejected');
    }

    const withdrawal = await this.findOrThrow(id);
    await this.tell(
      withdrawal.userId,
      'Withdrawal declined',
      `Your withdrawal of ₦${Number(withdrawal.amount).toLocaleString()} was declined.${notes ? ` ${notes}` : ''} The amount is back in your balance.`,
      withdrawal.id,
    );
    return withdrawal;
  }

  /** For money sent outside Paystack, e.g. a manual bank transfer. */
  async markPaid(id: string, adminId: string, notes?: string) {
    const withdrawal = await this.findOrThrow(id);
    if (
      withdrawal.status !== WithdrawalStatus.PENDING &&
      withdrawal.status !== WithdrawalStatus.PROCESSING
    ) {
      throw new BadRequestException(
        'Only pending or processing withdrawals can be marked paid',
      );
    }

    await this.prisma.withdrawal.update({
      where: { id },
      data: {
        processedBy: adminId,
        processedAt: withdrawal.processedAt ?? new Date(),
        adminNotes: notes ?? withdrawal.adminNotes,
      },
    });

    return this.settlePaid(withdrawal.reference);
  }

  /** transfer.success webhook, or an immediate success from Paystack. */
  async settlePaid(reference: string) {
    const withdrawal = await this.prisma.withdrawal.findUnique({
      where: { reference },
    });
    if (!withdrawal) {
      this.logger.warn(`Transfer ${reference} matches no withdrawal`);
      return null;
    }

    const settled = await this.prisma.$transaction(async (tx) => {
      const moved = await tx.withdrawal.updateMany({
        where: {
          id: withdrawal.id,
          status: {
            in: [WithdrawalStatus.PENDING, WithdrawalStatus.PROCESSING],
          },
        },
        data: {
          status: WithdrawalStatus.PAID,
          paidAt: new Date(),
          failureReason: null,
        },
      });

      if (moved.count === 1) {
        await tx.walletTransaction.create({
          data: {
            userId: withdrawal.userId,
            type: TransactionType.WITHDRAWAL,
            amount: withdrawal.amount,
            currency: withdrawal.currency,
            description: `Payout to ${withdrawal.bankName} ${maskAccount(withdrawal.accountNumber)} (${withdrawal.reference})`,
          },
        });
      }

      return moved.count === 1;
    });

    if (settled) {
      await this.tell(
        withdrawal.userId,
        'Payout sent',
        `₦${Number(withdrawal.amount).toLocaleString()} has been sent to your ${withdrawal.bankName} account ${maskAccount(withdrawal.accountNumber)}.`,
        withdrawal.id,
      );
    }

    return this.findOrThrow(withdrawal.id);
  }

  /** transfer.failed or transfer.reversed webhook. */
  async settleFailed(reference: string, reason: string) {
    const withdrawal = await this.prisma.withdrawal.findUnique({
      where: { reference },
    });
    if (!withdrawal) {
      this.logger.warn(`Transfer ${reference} matches no withdrawal`);
      return null;
    }

    const wasPaid = withdrawal.status === WithdrawalStatus.PAID;
    await this.prisma.$transaction(async (tx) => {
      await tx.withdrawal.update({
        where: { id: withdrawal.id },
        data: { status: WithdrawalStatus.FAILED, failureReason: reason },
      });
      // A reversal after success: take back the ledger row as well.
      if (wasPaid) {
        await tx.walletTransaction.deleteMany({
          where: {
            userId: withdrawal.userId,
            type: TransactionType.WITHDRAWAL,
            description: { contains: withdrawal.reference },
          },
        });
      }
    });

    await this.tell(
      withdrawal.userId,
      'Payout failed',
      `Your withdrawal of ₦${Number(withdrawal.amount).toLocaleString()} could not be sent (${reason}). The amount is back in your balance.`,
      withdrawal.id,
    );

    return this.findOrThrow(withdrawal.id);
  }

  private async findOrThrow(id: string) {
    const withdrawal = await this.prisma.withdrawal.findUnique({
      where: { id },
      include: {
        designer: { select: { id: true, businessName: true, slug: true } },
      },
    });
    if (!withdrawal) {
      throw new NotFoundException('Withdrawal not found');
    }
    return withdrawal;
  }

  private async designerFor(userId: string) {
    const designer = await this.prisma.designerProfile.findUnique({
      where: { userId },
    });
    if (!designer) {
      throw new ForbiddenException('Not a designer');
    }
    return designer;
  }

  private accountView(designer: {
    bankName: string | null;
    bankCode: string | null;
    accountNumber: string | null;
    accountName: string | null;
    paystackRecipientCode: string | null;
  }) {
    if (!designer.accountNumber) {
      return null;
    }
    return {
      bankName: designer.bankName,
      bankCode: designer.bankCode,
      accountNumber: designer.accountNumber,
      accountNumberMasked: maskAccount(designer.accountNumber),
      accountName: designer.accountName,
      verified: !!designer.paystackRecipientCode,
    };
  }

  private requirePaystack() {
    if (!this.paystack.isConfigured) {
      throw new ServiceUnavailableException('Payouts are not set up yet');
    }
  }

  private async tell(
    userId: string,
    title: string,
    body: string,
    withdrawalId: string,
  ) {
    try {
      await this.notifications.notifySystem(userId, title, body, {
        withdrawalId,
      });
    } catch (error) {
      this.logger.warn(`Payout notification failed: ${describe(error)}`);
    }
  }
}

function maskAccount(accountNumber: string): string {
  return `••••${accountNumber.slice(-4)}`;
}
