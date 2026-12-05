import { Router } from 'express';
import { z } from 'zod';
import { prisma, Plan, SubscriptionStatus } from '@streamsphere/db';
import { asyncHandler, errors } from '../../lib/errors';
import { authenticate, authorize, AuthedRequest } from '../../middleware/auth';
import { payments } from '../../integrations/payments';
import { email } from '../../integrations/email';

export const subscriptionsRouter = Router();

// Create a subscription (sandbox checkout).
subscriptionsRouter.post(
  '/',
  authenticate,
  asyncHandler(async (req: AuthedRequest, res) => {
    const schema = z.object({ plan: z.enum(['PREMIUM', 'ANNUAL']) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) throw errors.validation('Invalid plan');
    const checkout = await payments.createCheckout({ userId: req.user!.id, plan: parsed.data.plan });

    // In sandbox we immediately activate; a real flow waits for webhook.
    const plan = parsed.data.plan as Plan;
    const months = plan === Plan.ANNUAL ? 12 : 1;
    const expiresAt = new Date();
    expiresAt.setMonth(expiresAt.getMonth() + months);

    const sub = await prisma.subscription.create({
      data: { userId: req.user!.id, plan, status: SubscriptionStatus.ACTIVE, expiresAt, externalRef: checkout.checkoutId },
    });
    await email.send(req.user!.email, 'Welcome to StreamSphere', `Your ${plan} subscription is active until ${expiresAt.toDateString()}.`);
    res.status(201).json({ ok: true, data: { subscription: sub, checkoutId: checkout.checkoutId } });
  }),
);

// Sandbox payment webhook — verifies signature + idempotent.
subscriptionsRouter.post(
  '/webhook',
  asyncHandler(async (req, res) => {
    const signature = String(req.header('x-sandbox-signature') ?? '');
    const raw = JSON.stringify(req.body);
    if (!payments.verifyWebhook(raw, signature)) throw errors.unauthorized('Invalid webhook signature');

    const event = z.object({ type: z.string(), subscriptionId: z.string().uuid().optional() }).parse(req.body);
    // Idempotency: skip if we've already recorded this event key.
    const key = `${event.type}:${event.subscriptionId ?? 'n/a'}`;
    const existing = await prisma.idempotencyRecord.findUnique({ where: { scope_key: { scope: 'payment', key } } });
    if (existing) return res.json({ ok: true, data: { duplicate: true } });

    if (event.subscriptionId) {
      await prisma.subscription.update({
        where: { id: event.subscriptionId },
        data: { status: event.type === 'subscription.canceled' ? SubscriptionStatus.CANCELED : SubscriptionStatus.ACTIVE },
      });
    }
    await prisma.idempotencyRecord.create({ data: { scope: 'payment', key, requestHash: 'h', responseStatus: 200 } });
    res.json({ ok: true, data: { received: true } });
  }),
);

subscriptionsRouter.get(
  '/me',
  authenticate,
  asyncHandler(async (req: AuthedRequest, res) => {
    const subs = await prisma.subscription.findMany({ where: { userId: req.user!.id }, orderBy: { createdAt: 'desc' } });
    res.json({ ok: true, data: subs });
  }),
);

// Support/Admin: mark expired (used by incident simulation).
subscriptionsRouter.post(
  '/:id/expire',
  authenticate,
  authorize('SUBSCRIPTION_SUPPORT', 'ADMIN'),
  asyncHandler(async (req: AuthedRequest, res) => {
    const sub = await prisma.subscription.update({
      where: { id: req.params.id },
      data: { status: SubscriptionStatus.EXPIRED, expiresAt: new Date(Date.now() - 1000) },
    });
    res.json({ ok: true, data: sub });
  }),
);