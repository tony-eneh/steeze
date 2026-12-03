/**
 * Where tapping a notification (in the list or as a push) should go, from
 * the ids the API puts in its data payload. Order links use /orders/:id,
 * which sends designers on to their own order view.
 */
export function notificationTarget(
  data: Record<string, unknown> | null | undefined
): string[] | null {
  const value = (key: string) => {
    const raw = data?.[key];
    return typeof raw === 'string' && raw.length > 0 ? raw : null;
  };

  const orderId = value('orderId');
  if (orderId) {
    return ['/orders', orderId];
  }
  if (value('withdrawalId')) {
    return ['/wallet'];
  }
  if (value('designerId')) {
    return ['/designer/shop'];
  }
  return null;
}
