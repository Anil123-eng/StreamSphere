# StreamSphere

OTT-style video content, playback entitlement, and subscription platform.

StreamSphere is a modular, multi-service reference implementation of a streaming
platform. It is organised as a monorepo with clear service boundaries:

| Service | Path | Responsibility | System of record for |
| --- | --- | --- | --- |
| **web** | `apps/web` | Next.js App Router UI (discovery, player, playlists, account, admin) | — (no authoritative data) |
| **api** | `apps/api` | Express REST business API (catalog, auth, entitlements, playback sessions, subscriptions, playlists, watch history) + BullMQ background job worker | Catalog, users, subscriptions, entitlements, playback sessions, progress, playlists |
| **processing** | `apps/processing` | FastAPI service (metadata extraction, thumbnails, validation, job orchestration, recommendations/analytics) | Processing job *results* and recommendation *cache* (derived data only) |
| **db** | `packages/db` | Prisma schema + migrations (PostgreSQL system of record) | All authoritative entities |

Redis is used for caching, rate limiting, and the BullMQ job queue. Object
storage/CDN, transcoding, payments, and email are integrated behind interfaces
with sandbox/mock implementations so the system runs end-to-end without external
accounts (see `apps/api/src/integrations`).

## Architecture at a glance

```
            +-------------------+          +-------------------+
            |   Next.js (web)   |  HTTPS   |  Express (api)    |
            |  TanStack Query   | <------> |  REST + JWT/RBAC  |
            +-------------------+          +---------+---------+
                                                       |  Prisma
                                                       v
            +-------------------+          +-------------------+
            |  FastAPI (proc)   | <------> |   PostgreSQL 16   |
            |  jobs + reco      |  HTTP    |  (system record)  |
            +-------------------+          +-------------------+
                                                    ^
                                                    | BullMQ
            +-------------------+          +-------------------+
            |   Redis 7 cache   | <------> |  processing worker|
            +-------------------+          +-------------------+
```

**Service boundary rule:** the Express API owns all authoritative business data.
The FastAPI service receives inputs, returns *derived* results (metadata,
thumbnails, recommendations) and never becomes a second source of truth for
catalog/subscription state.

## Quick start (local)

Requirements: Node.js 20+, Python 3.11+, Docker (for PostgreSQL/Redis), ffmpeg
(optional — a mock transcoder is used when absent).

```bash
cp .env.example .env
docker compose up -d db redis            # start Postgres + Redis
npm install                              # install workspace deps
npm run db:migrate                       # apply Prisma migrations
npm run db:seed                          # seed demo catalog + users
npm run dev                              # api (3000), web (3001), processing (8000)
```

Open http://localhost:3001 for the UI, http://localhost:3000/api/docs for API
docs, and http://localhost:8000/docs for the processing service.

## Assessments

This repository is structured to satisfy the 15 mandatory assessments. See
[`docs/ASSESSMENTS.md`](docs/ASSESSMENTS.md) for the mapping of each assessment
to code, tests, and evidence, and [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
for design decisions and trade-offs.

## Testing

```bash
npm run test:api     # api (Jest + Supertest) — 20 passing
npm run test:web     # web (Vitest + RTL) — 6 passing
npm run test:proc    # processing (pytest) — 15 passing, 7 skipped (CI uses Python 3.11 + pytest-asyncio)
npm run lint         # API ESLint — 0 errors
npm test             # api + web combined
```

## CI/CD

GitHub Actions runs on push/PR to `main`: lint → api (Jest+Supertest, PostgreSQL service, Prisma migrations+seed) → web (Vitest+production build) → processing (pytest, Python 3.11) → docker compose validation. See `.github/workflows/ci.yml`.

## Observability

- Structured JSON logs (pino) with request IDs and redaction of auth/token fields
- `/health` — service liveness
- `/ready` — database connectivity check
- `/metrics` — Prometheus-compatible request/error/latency counters
- Graceful shutdown on SIGTERM/SIGINT

## Deployment

Local Docker Compose (development):

```bash
cp .env.example .env
docker compose up -d
```

Production Docker Compose (requires real secrets via environment):

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

Set `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `PLAYBACK_SIGNING_SECRET`,
`PAYMENT_WEBHOOK_SECRET`, `DATABASE_URL`, `REDIS_URL`, `CORS_ORIGINS`,
`CDN_BASE_URL` before deploying. Cloud deployment (Assessment 14) is configured
but not executed — requires provider account credentials and explicit approval.

## License

MIT (reference / educational project).

