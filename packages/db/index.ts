// Re-export the generated Prisma client so API code imports a single module.
import { PrismaClient } from '@prisma/client';

export * from '@prisma/client';

// Ensure DATABASE_URL is defined for the Prisma engine even when the caller only
// relied on the API config fallback (Prisma reads process.env directly).
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL =
    'postgresql://streamsphere:streamsphere@localhost:5442/streamsphere?schema=public';
}

export const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});

export default prisma;