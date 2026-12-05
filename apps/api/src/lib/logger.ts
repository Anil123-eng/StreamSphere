import pino from 'pino';
import { config } from '../config';

// Structured JSON logger. Redact common sensitive fields so secrets/tokens never
// land in logs (Observability + Security NFRs).
export const logger = pino({
  level: config.isTest ? 'silent' : config.logLevel,
  redact: {
    paths: ['req.headers.authorization', 'req.headers.cookie', 'password', 'passwordHash', '*.password', '*.token', '*.accessToken', '*.refreshToken'],
    censor: '[redacted]',
  },
  base: { service: 'api' },
});