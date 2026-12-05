import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { config } from './config';
import { logger } from './lib/logger';
import { metrics } from './lib/metrics';
import { errorHandler } from './lib/errors';
import { requestId } from './middleware/requestId';
import { authRouter } from './modules/auth/auth.routes';
import { catalogRouter } from './modules/catalog/catalog.routes';
import { assetsRouter } from './modules/assets/assets.routes';
import { playbackRouter } from './modules/playback/playback.routes';
import { subscriptionsRouter } from './modules/subscriptions/subscriptions.routes';
import { playlistsRouter } from './modules/playlists/playlists.routes';
import { watchRouter } from './modules/watch/watch.routes';
import { openApiSpec } from './openapi';

// BigInt (e.g. asset sizes) is not JSON-serializable by default; emit as string.
(BigInt.prototype as any).toJSON = function () {
  return this.toString();
};

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: config.corsOrigins, credentials: true }));

  // Rate limiting: 100 requests per 15 minutes per IP (stricter for auth routes
  // via route-level middleware if needed).
  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 100,
      standardHeaders: true,
      legacyHeaders: false,
      message: { ok: false, error: { code: 'RATE_LIMITED', message: 'Too many requests, please try again later.' } },
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(requestId);

  // Lightweight request log with correlation id (skipped in tests).
  if (!config.isTest) {
    app.use((req, res, next) => {
      const started = Date.now();
      res.on('finish', () => {
        const ms = Date.now() - started;
        logger.info(
          { method: req.method, path: req.path, status: res.statusCode, ms, requestId: (req as any).requestId },
          'request',
        );
        metrics.recordRequest(req.method, req.path, res.statusCode, ms / 1000);
      });
      next();
    });
  }

  // Prometheus-compatible metrics endpoint.
  app.get('/metrics', (_req, res) => {
    res.type('text/plain').send(metrics.toPrometheusText());
  });

  // Health / readiness.
  app.get('/health', (_req, res) => res.json({ ok: true, data: { status: 'ok' } }));
  app.get('/ready', async (_req, res) => {
    try {
      const { prisma } = await import('@streamsphere/db');
      await prisma.$queryRaw`SELECT 1`;
      res.json({ ok: true, data: { status: 'ready' } });
    } catch {
      res.status(503).json({ ok: false, error: { code: 'INTERNAL', message: 'Not ready' } });
    }
  });

  const api = express.Router();
  api.use('/auth', authRouter);
  api.use('/catalog', catalogRouter);
  api.use('/assets', assetsRouter);
  api.use('/playback', playbackRouter);
  api.use('/subscriptions', subscriptionsRouter);
  api.use('/playlists', playlistsRouter);
  api.use('/watch', watchRouter);

  // API documentation (Assessment 13): spec + Swagger UI (loaded from CDN).
  api.get('/openapi.json', (_req, res) => res.json(openApiSpec));
  api.get('/docs', (_req, res) => {
    res
      .status(200)
      .type('html')
      .send(`<!doctype html><html><head><title>StreamSphere API Docs</title>
<link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css"></head>
<body><div id="swagger-ui"></div>
<script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
<script>SwaggerUIBundle({url:'/api/openapi.json',dom_id:'#swagger-ui'});</script>
</body></html>`);
  });
  app.use('/api', api);

  app.use(errorHandler);
  return app;
}