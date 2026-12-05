# StreamSphere Architecture & Design Decisions

## 1. Service topology

```
Browser ──HTTPS──▶ Next.js (web, :3001)  ──REST/JWT──▶ Express (api, :3000) ──Prisma──▶ PostgreSQL 16 (:5442 local)
                                                        │  │  │
                                      BullMQ/Redis ─────┘  │  └──▶ FastAPI processing (:8000)
                                                           └──▶ Object storage / CDN (sandbox: local disk)
```

### Ownership of data (single source of truth)

| Entity group | Owner | Notes |
| --- | --- | --- |
| Users, roles, catalog, assets, renditions, processing jobs, subscriptions, entitlements, devices, playback sessions, progress, playlists, audit | **Express API + PostgreSQL** | All authoritative state |
| Metadata/thumbnail **outputs**, recommendation **cache** | **FastAPI** (derived) | Never a second source of truth for business state |
| Ephemeral cache / rate-limit / queue | **Redis** | Reconstructible |

The FastAPI service is intentionally *stateless with respect to business truth*: it
receives an asset reference, returns derived artifacts (metadata, thumbnails) or a
recommendation list, and stores nothing that the API would need to treat as
authoritative. This avoids the classic "dual write" inconsistency.

## 2. Why these choices

- **Prisma + PostgreSQL.** Type-safe query layer, declarative schema, real
  migrations, transactions, and constraints (unique indexes, FKs, cascade rules).
  A raw `pg` layer was rejected because it loses the typed contract and migration
  ergonomics; an ORM like TypeORM was rejected for weaker typing.
- **JWT access + refresh with `tokenVersion`.** Access tokens are short-lived
  (15m); refresh tokens are revocable by bumping `User.tokenVersion`, which
  invalidates every outstanding refresh token on logout/compromise. This gives
  stateless verification with a revocation path.
- **Two independent tokens for playback.** A playback session id + short-lived
  signed playback token (2m) is separate from the auth token. Critically, the
  media route **re-checks the DB on every request** (session status + live
  entitlement) rather than trusting the JWT alone.
- **FastAPI for processing/analytics.** Bounded, CPU/IO-heavy work (ffprobe/ffmpeg,
  ranking) is isolated from the request/response API so a slow transcode cannot
  block catalog traffic, and it can be scaled independently.
- **Interfaces for external services.** Storage, CDN, transcoding, payments, and
  email sit behind small interfaces with sandbox/local drivers so the whole system
  runs without external accounts, while a production driver can be dropped in.

## 3. The capstone: expired subscribers & replayed links

Playback authorization is enforced in three places, all server-side:

1. **Session creation** (`POST /api/playback/sessions`) calls
   `checkContentAccess()` which queries ACTIVE, non-expired subscriptions and
   per-content grants. Expired → `402 PAYMENT_REQUIRED`.
2. **Every media request** (`GET /api/playback/media/:sessionId`) re-verifies the
   session is `ACTIVE`, not expired, and re-runs `checkContentAccess()`. A token
   replayed after expiry/revocation is rejected even though its JWT signature is
   still valid, because DB state is re-read.
3. **Heartbeats / authorize** keep the session honest and allow eviction.

Regression tests in `apps/api/tests/playback.test.ts` reproduce the exact attack:
start a session, revoke/expire it, then replay the captured token → `401`.

## 4. Retry-safety & idempotency

- **Processing jobs** are keyed by a unique `idempotencyKey`; duplicate submits
  return the existing job (`apps/processing/app/jobs.py`,
  `ProcessingJob.idempotencyKey` unique index). Failed jobs record `error` +
  `attempts` and expose a controlled `POST /jobs/{id}/retry` up to `maxAttempts`.
- **Payment webhooks** are verified by signature and deduplicated via
  `IdempotencyRecord (scope,key)` unique constraint.
- **Watch progress** uses an upsert on `(userId, contentId, deviceId)`.

## 5. Cross-cutting

- **Errors:** single envelope `{ ok:false, error:{ code, message, details }, requestId }`;
  stack traces never leave the server.
- **Observability:** `pino` structured logs with request ids, redaction of
  auth/cookie/token fields; `/health` (liveness) and `/ready` (DB check) plus
  `/metrics` (Prometheus-compatible request/error/latency counters); graceful
  shutdown drains connections then disconnects Prisma.
- **Security:** `helmet`, CORS, server-side Zod validation on all inputs, RBAC
  (`authenticate` + `authorize`), least-privilege routes, secrets only via env
  (`.env.example` committed, `.env` ignored).
- **Performance:** pagination with clamped limits, targeted indexes
  (`status,type`, `genre`, `userId,status`, `publishedAt`, etc.), no N+1 in
  list endpoints (single include).

## 6. Local ports

PostgreSQL is published on **5442** because a host Postgres already owns 5432 in
the reference environment. Redis is not published (host Redis owns 6379); the API
uses the host Redis for local dev, and containers use `redis:6379` internally.