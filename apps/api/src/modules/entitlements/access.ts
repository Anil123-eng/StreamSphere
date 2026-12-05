import { prisma, Plan, SubscriptionStatus } from '@streamsphere/db';

/**
 * Central authorization logic for content access.
 *
 * A user may play a piece of content when ANY of the following holds:
 *   1. They have an ACTIVE subscription whose expiresAt is in the future
 *      (global entitlement), OR
 *   2. They have an explicit per-content entitlement (GRANT/PROMOTION) that has
 *      not expired.
 *
 * This is the single server-side source of truth used by the playback session
 * engine. It is deliberately DB-driven (never trusts a client-provided role or a
 * cached "isSubscribed" boolean) so replaying an old link after expiry fails.
 */
export interface AccessResult {
  allowed: boolean;
  reason: 'active_subscription' | 'content_grant' | 'no_entitlement' | 'expired';
}

export async function checkContentAccess(userId: string, contentId: string): Promise<AccessResult> {
  const now = new Date();

  // 1. Active subscription (global entitlement).
  const sub = await prisma.subscription.findFirst({
    where: {
      userId,
      status: SubscriptionStatus.ACTIVE,
      expiresAt: { gt: now },
    },
    orderBy: { expiresAt: 'desc' },
  });
  if (sub) return { allowed: true, reason: 'active_subscription' };

  // 2. Explicit per-content entitlement.
  const grant = await prisma.entitlement.findFirst({
    where: {
      userId,
      contentId,
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
  });
  if (grant) return { allowed: true, reason: 'content_grant' };

  // Distinguish "had a subscription but expired" for clearer messaging.
  const anySub = await prisma.subscription.findFirst({ where: { userId } });
  return { allowed: false, reason: anySub ? 'expired' : 'no_entitlement' };
}

export const PLAN_LABEL: Record<Plan, string> = {
  [Plan.FREE]: 'Free',
  [Plan.PREMIUM]: 'Premium',
  [Plan.ANNUAL]: 'Annual',
};