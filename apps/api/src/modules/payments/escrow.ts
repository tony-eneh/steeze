import {
  PaymentStatus,
  Prisma,
  TransactionType,
  WithdrawalStatus,
} from '@prisma/client';

/**
 * Release a confirmed order's escrow to its designer: the payment becomes
 * RELEASED, the designer is credited their earnings (the total less the
 * commission and the delivery fee, which pays the courier) and the
 * commission is recorded alongside. Also counts the order towards the
 * designer's completed orders.
 *
 * Runs inside the caller's transaction. The payment moves out of
 * HELD_IN_ESCROW with a conditional update, so two overlapping confirmations
 * cannot credit the designer twice. Returns the amount released, or null
 * when nothing was held.
 */
export async function releaseEscrow(
  tx: Prisma.TransactionClient,
  orderId: string,
): Promise<number | null> {
  const order = await tx.order.findUniqueOrThrow({
    where: { id: orderId },
    include: {
      payment: true,
      designer: { select: { id: true, userId: true } },
    },
  });

  await tx.designerProfile.update({
    where: { id: order.designer.id },
    data: { totalCompletedOrders: { increment: 1 } },
  });

  if (!order.payment) {
    return null;
  }

  const moved = await tx.payment.updateMany({
    where: { id: order.payment.id, status: PaymentStatus.HELD_IN_ESCROW },
    data: { status: PaymentStatus.RELEASED, releasedAt: new Date() },
  });

  if (moved.count === 0) {
    return null;
  }

  const designerEarnings = designerShare(order);

  await tx.walletTransaction.createMany({
    data: [
      {
        userId: order.designer.userId,
        paymentId: order.payment.id,
        type: TransactionType.ESCROW_RELEASE,
        amount: designerEarnings,
        currency: order.currency,
        description: `Earnings released for order ${order.orderNumber}`,
      },
      {
        userId: order.designer.userId,
        paymentId: order.payment.id,
        type: TransactionType.COMMISSION_DEDUCTION,
        amount: order.platformCommission,
        currency: order.currency,
        description: `Platform commission for order ${order.orderNumber}`,
      },
    ],
  });

  return designerEarnings;
}

export interface DesignerBalance {
  /** Earnings released to the designer, already net of commission */
  totalEarnings: number;
  /** Commission kept by the platform on released orders (for reference) */
  totalCommission: number;
  /** Return courier fees charged to the designer */
  totalReturnFees: number;
  /** Earnings minus return fees */
  netEarnings: number;
  /** Paid out, or on its way out */
  totalWithdrawn: number;
  /** Withdrawals waiting for an admin or for Paystack */
  pendingWithdrawals: number;
  /** What the designer can still withdraw */
  availableBalance: number;
}

/**
 * A designer's ledger position. ESCROW_RELEASE rows are already net of
 * commission, so commission is reported but not subtracted again.
 * Withdrawals count against the balance from the moment they are requested,
 * and stop counting if they are rejected or fail.
 */
export async function designerBalance(
  db: Prisma.TransactionClient,
  userId: string,
  designerId: string,
): Promise<DesignerBalance> {
  const [ledger, withdrawals] = await Promise.all([
    db.walletTransaction.groupBy({
      by: ['type'],
      where: {
        userId,
        type: {
          in: [
            TransactionType.ESCROW_RELEASE,
            TransactionType.COMMISSION_DEDUCTION,
            TransactionType.RETURN_FEE_DEDUCTION,
          ],
        },
      },
      _sum: { amount: true },
    }),
    db.withdrawal.groupBy({
      by: ['status'],
      where: {
        designerId,
        status: {
          in: [
            WithdrawalStatus.PENDING,
            WithdrawalStatus.PROCESSING,
            WithdrawalStatus.PAID,
          ],
        },
      },
      _sum: { amount: true },
    }),
  ]);

  const sumOf = (type: TransactionType) =>
    Number(ledger.find((row) => row.type === type)?._sum.amount ?? 0);
  const withdrawn = (status: WithdrawalStatus) =>
    Number(withdrawals.find((row) => row.status === status)?._sum.amount ?? 0);

  const totalEarnings = sumOf(TransactionType.ESCROW_RELEASE);
  const totalCommission = sumOf(TransactionType.COMMISSION_DEDUCTION);
  const totalReturnFees = sumOf(TransactionType.RETURN_FEE_DEDUCTION);
  const netEarnings = totalEarnings - totalReturnFees;
  const pendingWithdrawals =
    withdrawn(WithdrawalStatus.PENDING) +
    withdrawn(WithdrawalStatus.PROCESSING);
  const totalWithdrawn = pendingWithdrawals + withdrawn(WithdrawalStatus.PAID);

  return {
    totalEarnings: round(totalEarnings),
    totalCommission: round(totalCommission),
    totalReturnFees: round(totalReturnFees),
    netEarnings: round(netEarnings),
    totalWithdrawn: round(totalWithdrawn),
    pendingWithdrawals: round(pendingWithdrawals),
    availableBalance: round(netEarnings - totalWithdrawn),
  };
}

function round(amount: number): number {
  return Math.round(amount * 100) / 100;
}

/** What the designer earns from an order: the garment price less commission. */
export function designerShare(order: {
  totalPrice: unknown;
  platformCommission: unknown;
  deliveryFee?: unknown;
}): number {
  return (
    Number(order.totalPrice) -
    Number(order.platformCommission) -
    Number(order.deliveryFee ?? 0)
  );
}
