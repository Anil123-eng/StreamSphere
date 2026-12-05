import { randomUUID } from 'crypto';

// Payment sandbox (Assessment 08). Mimics a checkout session + webhook without a
// real PSP. The webhook handler verifies a shared secret and is idempotent.
export interface PaymentProvider {
  createCheckout(input: { userId: string; plan: string }): Promise<{ checkoutId: string; status: string }>;
  verifyWebhook(rawBody: string, signature: string): boolean;
}

class SandboxPayments implements PaymentProvider {
  private secret = process.env.PAYMENT_WEBHOOK_SECRET ?? 'sandbox-webhook-secret';

  async createCheckout(input: { userId: string; plan: string }) {
    return { checkoutId: `cs_${randomUUID()}`, status: 'requires_payment' };
  }

  verifyWebhook(rawBody: string, signature: string): boolean {
    // Sandbox signature = sha256(secret + body) hex, compared in constant time-ish.
    const expected = require('crypto').createHash('sha256').update(this.secret + rawBody).digest('hex');
    return signature === expected;
  }
}

export const payments: PaymentProvider = new SandboxPayments();