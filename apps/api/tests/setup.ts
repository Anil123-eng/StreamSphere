// Test environment bootstrap.
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.DATABASE_URL =
  process.env.DATABASE_URL ??
  'postgresql://streamsphere:streamsphere@localhost:5442/streamsphere?schema=public';
process.env.JWT_ACCESS_SECRET = 'test-access-secret';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
process.env.PLAYBACK_SIGNING_SECRET = 'test-playback-secret';
process.env.PLAYBACK_TOKEN_TTL_SECONDS = '120';

// Silence expected console noise during tests (disable with DEBUG_TESTS=1).
if (process.env.DEBUG_TESTS !== '1') {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'log').mockImplementation(() => {});
}