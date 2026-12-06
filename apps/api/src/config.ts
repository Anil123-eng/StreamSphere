import dotenv from 'dotenv';
import path from 'path';

// Load .env from repo root in local dev.
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

function required(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined) throw new Error(`Missing required env var: ${name}`);
  return v;
}

// In production, secrets must be explicitly provided â€” no silent fallbacks.
function requiredSecret(name: string, devFallback?: string): string {
  const v = process.env[name];
  if (v) return v;
  if (process.env.NODE_ENV === 'production') {
    throw new Error(`Missing required production secret: ${name}`);
  }
  return devFallback ?? `dev-${name.toLowerCase()}-change-me`;
}

const isProduction = process.env.NODE_ENV === 'production';

export const config = {
  env: process.env.NODE_ENV ?? 'development',
  isTest: process.env.NODE_ENV === 'test',
  isProduction,
  logLevel: process.env.LOG_LEVEL ?? 'info',
  port: Number(process.env.PORT ?? process.env.API_PORT ?? 3000),

  databaseUrl: required('DATABASE_URL', 'postgresql://streamsphere:streamsphere@localhost:5442/streamsphere?schema=public'),
  redisUrl: required('REDIS_URL', 'redis://localhost:6379'),

  // Allowed CORS origins (comma-separated). In production, must be explicitly set.
  corsOrigins: required('CORS_ORIGINS', 'http://localhost:3001').split(',').map((s) => s.trim()).filter(Boolean),

  jwt: {
    accessSecret: requiredSecret('JWT_ACCESS_SECRET', 'dev-access-secret-change-me-0123456789abcdef'),
    refreshSecret: requiredSecret('JWT_REFRESH_SECRET', 'dev-refresh-secret-change-me-0123456789abcdef'),
    accessTtl: process.env.JWT_ACCESS_TTL ?? '15m',
    refreshTtl: process.env.JWT_REFRESH_TTL ?? '7d',
  },

  playback: {
    signingSecret: requiredSecret('PLAYBACK_SIGNING_SECRET', 'dev-playback-secret-change-me-0123456789abcdef'),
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

  tmdb: {
    apiKey: process.env.TMDB_API_KEY ?? '',
    baseUrl: 'https://api.themoviedb.org/3',
    imageBaseUrl: 'https://image.tmdb.org/t/p/w500',
  },
};

