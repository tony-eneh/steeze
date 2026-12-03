import { designerBalance } from './escrow';

describe('designerBalance', () => {
  const db = (
    ledger: Record<string, number>,
    withdrawals: Record<string, number>,
  ) =>
    ({
      walletTransaction: {
        groupBy: jest.fn().mockResolvedValue(
          Object.entries(ledger).map(([type, amount]) => ({
            type,
            _sum: { amount },
          })),
        ),
      },
      withdrawal: {
        groupBy: jest.fn().mockResolvedValue(
          Object.entries(withdrawals).map(([status, amount]) => ({
            status,
            _sum: { amount },
          })),
        ),
      },
    }) as any;

  it('does not subtract commission twice: releases are already net', async () => {
    // A 15,000 order at 10%: 13,500 released, 1,500 commission recorded
    const balance = await designerBalance(
      db({ ESCROW_RELEASE: 13500, COMMISSION_DEDUCTION: 1500 }, {}),
      'user-1',
      'designer-1',
    );

    expect(balance.totalEarnings).toBe(13500);
    expect(balance.totalCommission).toBe(1500);
    expect(balance.netEarnings).toBe(13500);
    expect(balance.availableBalance).toBe(13500);
  });

  it('takes return fees and withdrawals off the available balance', async () => {
    const balance = await designerBalance(
      db(
        { ESCROW_RELEASE: 50000, RETURN_FEE_DEDUCTION: 2500 },
        { PENDING: 10000, PAID: 20000 },
      ),
      'user-1',
      'designer-1',
    );

    expect(balance.netEarnings).toBe(47500);
    expect(balance.pendingWithdrawals).toBe(10000);
    expect(balance.totalWithdrawn).toBe(30000);
    expect(balance.availableBalance).toBe(17500);
  });
});
