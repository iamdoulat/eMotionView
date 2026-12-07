import 'server-only';
import { findOne } from '@/lib/mongodb';

/**
 * Checks whether a given authenticated user has at least one non-cancelled order
 * containing the specified productId.
 */
export async function hasUserPurchasedProduct(userId: string, productId: string): Promise<boolean> {
  if (!userId || !productId) return false;
  const order = await findOne('orders', {
    userId,
    'items.productId': productId,
    status: { $nin: ['Cancelled', 'cancelled'] },
  } as any);
  return Boolean(order);
}
