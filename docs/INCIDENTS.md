# Incident Simulation Runbook (Assessment 15)

Five production-style incidents with detection, root-cause analysis, fix, and
regression test. The evaluator may introduce a controlled failure; reproduce,
inspect, fix, add a regression test, and explain prevention.

---

## INC-1 — Failed transcoding job

**Symptom:** a title shows "processing" forever; `GET /api/assets/:id/status`
returns a job stuck in `RUNNING`/`FAILED`.

**Inspect:** job `error` + `attempts` fields; processing service logs.

**Root cause:** non-zero ffmpeg exit (bad input) or worker crash; job retried to
`maxAttempts` then marked `FAILED`.

**Fix / recovery:** correct the source asset, then `POST /jobs/{id}/retry`
(controlled, idempotent). Job is keyed by `idempotencyKey` so retries never
duplicate work.

**Prevention / regression:** `apps/processing/tests/test_jobs.py::test_job_failure_recorded`
and `test_job_retry_after_failure` assert failures are recorded and retry-safe.

---

## INC-2 — Playback interruption

**Symptom:** stream stops mid-playback.

**Inspect:** `GET /api/playback/sessions/:id/authorize` → 401; session `status`.

**Root cause:** session expired (4h cap), was evicted by the concurrent-device
limit, or heartbeat stopped.

**Fix:** client re-authorizes (new session). Server returns a clear 401 so the UI
prompts re-auth rather than hanging.

**Prevention / regression:** device-limit boundary test in `playback.test.ts`
(`enforces the concurrent-device limit`).

---

## INC-3 — Entitlement mismatch (capstone)

**Symptom:** an expired subscriber can still start/replay a stream.

**Inspect:** subscription `status`/`expiresAt`; `checkContentAccess()` result.

**Root cause (the bug this project prevents):** trusting a client "isSubscribed"
flag or a still-valid JWT without re-checking DB entitlement.

**Fix:** all playback paths call `checkContentAccess()` server-side; media route
re-checks on every request and revokes the session on failure.

**Prevention / regression:** `playback.test.ts`:
- `rejects an expired subscriber`
- `rejects replaying an old playback token after the session is revoked`

---

## INC-4 — High CDN/API latency

**Symptom:** slow catalog/API responses.

**Inspect:** request logs (`ms` per request), DB query plans, `/ready`.

**Root cause:** missing index on a hot filter, N+1 includes, or unpaginated query.

**Fix:** add/verify indexes (`status,type`, `genre`, `publishedAt`,
`userId,status`), ensure pagination + single include, cache hot reads in Redis.

**Prevention:** pagination limits are clamped in `lib/pagination.ts`; list
endpoints use one include (no N+1).

---

## INC-5 — Media storage outage

**Symptom:** uploads fail / media 404s.

**Inspect:** storage driver errors; `/ready` still green (DB ok) but asset fetch
fails.

**Root cause:** object-storage/CDN unavailable.

**Fix:** storage is behind a `StorageDriver` interface; fail over to a backup
driver/region. Uploads surface a safe 502 `UPSTREAM_ERROR`, never a stack trace.

**Prevention:** interface abstraction + health/readiness separation; retries are
idempotent (unique keys) so safe to repeat.

---

## How to run a live demo of INC-3

1. Sign in as viewer, start a session, capture `playbackToken` + `sessionId`.
2. As support/admin: `POST /api/subscriptions/:id/expire`.
3. Replay `GET /api/playback/media/:sessionId` with the old token → **401/402**.
4. Show the regression test output (`npm run test:api`).