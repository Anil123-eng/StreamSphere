import dotenv from 'dotenv';
import path from 'path';

// Load .env from repo root (E:\StreamSphere\.env) in local dev.
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

function required(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined) throw new Error(`Missing required env var: ${name}`);
  return v;
}

export const config = {
  env: process.env.NODE_ENV ?? 'development',
  isTest: process.env.NODE_ENV === 'test',
  logLevel: process.env.LOG_LEVEL ?? 'info',
  port: Number(process.env.API_PORT ?? 3000),

  databaseUrl: required('DATABASE_URL', 'postgresql://streamsphere:streamsphere@localhost:5442/streamsphere?schema=public'),
  redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6379',

  jwt: {
    accessSecret: required('JWT_ACCESS_SECRET', 'dev-access-secret-change-me-0123456789abcdef'),
    refreshSecret: required('JWT_REFRESH_SECRET', 'dev-refresh-secret-change-me-0123456789abcdef'),
    accessTtl: process.env.JWT_ACCESS_TTL ?? '15m',
    refreshTtl: process.env.JWT_REFRESH_TTL ?? '7d',
  },

  playback: {
    signingSecret: required('PLAYBACK_SIGNING_SECRET', 'dev-playback-secret-change-me-0123456789abcdef'),
    tokenTtlSeconds: Number(process.env.PLAYBACK_TOKEN_TTL_SECONDS ?? 120),
  },

  integrations: {
    storageDriver: process.env.STORAGE_DRIVER ?? 'local',
    storageLocalDir: process.env.STORAGE_LOCAL_DIR ?? './storage',
    cdnBaseUrl: process.env.CDN_BASE_URL ?? 'http://localhost:3000/static',
    paymentDriver: process.env.PAYMENT_DRIVER ?? 'sandbox',
    emailDriver: process.env.EMAIL_DRIVER ?? 'console',
    processingBaseUrl: process.env.PROCESSING_API_BASE_URL ?? 'http://localhost:8000',
  },
};