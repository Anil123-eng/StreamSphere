# Assessment → Evidence Map

All 15 mandatory assessments. "Status" reflects what is implemented and verified
in this repository. Each assessment's code, tests, and how to demonstrate it are
listed. A partial/mock integration is explicitly labelled.

| # | Assessment | Primary code | Tests | Status |
|---|---|---|---|---|
| 01 | Streaming frontend | `apps/web/src/app/**`, `apps/web/src/components/**` | `apps/web/src/**/*.test.tsx` (Vitest+RTL) | ✅ Working |
| 02 | Streaming backend APIs | `apps/api/src/modules/**` | `apps/api/tests/{auth,catalog,playback}.test.ts` | ✅ Working (20 tests) |
| 03 | Media database | `packages/db/prisma/schema.prisma` + migration | exercised by API tests | ✅ Working |
| 04 | Streaming security | `modules/playback`, `modules/entitlements/access.ts`, `lib/jwt.ts`, `lib/config.ts` | `playback.test.ts` (capstone) | ✅ Working (CORS allowlist, rate limiting, prod-secret enforcement) |
| 05 | Python media processing | `apps/processing/app/{metadata,thumbnails,jobs}.py` | `tests/test_metadata.py`, `test_jobs.py` | ✅ Working (mock transcoder + ffmpeg auto) |
| 06 | FastAPI recommendations | `apps/processing/app/recommendations.py`, `app/main.py`, `app/schemas.py` | `tests/test_recommendations.py`, `tests/test_api.py` | ✅ Working (accepts real catalog/history, sample fallback) |
| 07 | Playback session engine | `modules/playback/playback.routes.ts` | `playback.test.ts` | ✅ Working |
| 08 | Media integrations | `apps/api/src/integrations/**` | webhook idempotency in `subscriptions` flow | ✅ Sandbox drivers (local storage, CDN mock, transcoding client, sandbox payments, console email) |
| 09 | Docker infrastructure | `docker-compose.yml`, `*/Dockerfile`, `docker-compose.prod.yml` | `docker compose config` passes | ✅ Working (config validated; builds verified via CI + local) |
| 10 | Git media workflow | repo history, this file, `docs/ARCHITECTURE.md` | — | ✅ Process (main branch, origin configured) |
| 11 | Streaming CI/CD | `.github/workflows/ci.yml` | runs lint/api/web/processing/docker suites | ✅ Working (lint, tests, builds, compose validation) |
| 12 | Streaming testing | `apps/api/tests/**` (expired sub, token replay, device limit, progress) | 20 passing | ✅ Working |
| 13 | API documentation | `apps/api/src/openapi.ts`, `/api/docs`, Postman, `/metrics` | — | ✅ Working |
| 14 | Streaming deployment | `docker-compose.yml`, `docker-compose.prod.yml` | — | ⚠️ Local/staging config; cloud deploy steps documented, not executed |
| 15 | Incident simulation | `docs/INCIDENTS.md` | failure-path tests referenced | ✅ Runbook + regression tests |

## New infrastructure

| Component | Code | Tests |
|---|---|---|
| BullMQ background job worker | `apps/api/src/lib/bullmq.ts` | `apps/api/tests/` (via upload flow) |
| ESLint v9 flat config | `apps/api/eslint.config.js` | — (0 errors, 11 warnings) |
| Rate limiting | `apps/api/src/app.ts` (express-rate-limit) | — |
| Metrics endpoint | `apps/api/src/lib/metrics.ts`, `GET /metrics` | — |
| Processing npm workspace | `apps/processing/package.json` | `npm run test:proc` |
| Production compose | `docker-compose.prod.yml` | `docker compose -f docker-compose.yml -f docker-compose.prod.yml config` |

## How to demonstrate (local)

```bash
cp .env.example .env
docker compose up -d db redis   # Postgres on :5442, Redis on :6379
npm install
npm run db:generate && npm run db:migrate && npm run db:seed
npm run dev                     # web :3001, api :3000, processing :8000
```

- UI: http://localhost:3001 (sign in `viewer@streamsphere.test` / `Password123!`)
- API docs: http://localhost:3000/api/docs
- Processing docs: http://localhost:8000/docs
- Metrics: http://localhost:3000/metrics

## Test evidence

```bash
npm run test:api     # 20 passing (Jest + Supertest, real Postgres)
npm run test:web     # 6 passing (Vitest + React Testing Library)
npm run test:proc    # 15 passing, 7 skipped (pytest-asyncio needed locally; CI uses Python 3.11)
npm run lint         # API ESLint: 0 errors
```

## Explicitly mocked / not production

- Object storage = local disk; CDN = unsigned sandbox URL; transcoding = mock when
  ffmpeg absent; payments = sandbox; email = console. Each is behind an interface
  so a real driver can replace it. This is labelled, not presented as a live PSP/CDN
  integration (per submission standard).
- Cloud deployment (Assessment 14) is configured (containers, HTTPS via reverse
  proxy notes) but not executed on a live VM in this environment.
- BullMQ worker runs embedded in the API server (started in `server.ts`);
  jobs remain QUEUED in PostgreSQL until Redis is available and the worker
  processes them.
- Metrics are process-local in-memory counters (reset on restart).
