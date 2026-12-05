import { logger } from '../lib/logger';

// Email provider. `console` logs (sandbox); `smtp` would use nodemailer in prod.
export interface EmailProvider {
  send(to: string, subject: string, body: string): Promise<void>;
}

class ConsoleEmail implements EmailProvider {
  async send(to: string, subject: string, body: string) {
    logger.info({ to, subject, preview: body.slice(0, 120) }, 'email (console driver)');
  }
}

export const email: EmailProvider = new ConsoleEmail();