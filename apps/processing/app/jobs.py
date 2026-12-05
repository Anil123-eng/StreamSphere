"""Retry-safe, idempotent job orchestration (Assessments 05, 12).

Jobs are keyed by `idempotencyKey`: submitting the same key twice returns the
existing job instead of creating a duplicate (safe retry). Failed jobs are
recorded with an `error` and an `attempts` count, and can be retried up to
`max_attempts`. A controlled recovery path is exposed via `retry_job`.
"""
from __future__ import annotations

import uuid
from dataclasses import dataclass, field
from typing import Callable, Optional

from .config import settings
from .schemas import JobRequest, JobResponse, JobStatus, JobType


@dataclass
class Job:
    jobId: str
    type: JobType
    idempotencyKey: str
    status: JobStatus = JobStatus.QUEUED
    attempts: int = 0
    outputRef: Optional[str] = None
    error: Optional[str] = None
    history: list[str] = field(default_factory=list)


# In-memory store; a production system persists to PostgreSQL/Redis.
_JOBS: dict[str, Job] = {}
_BY_IDEMPOTENCY: dict[str, str] = {}


def _reset() -> None:
    _JOBS.clear()
    _BY_IDEMPOTENCY.clear()


def submit_job(req: JobRequest, handler: Callable[[Job], str]) -> JobResponse:
    """Submit (or return existing) job. Idempotent on `idempotencyKey`."""
    existing_id = _BY_IDEMPOTENCY.get(req.idempotencyKey)
    if existing_id and existing_id in _JOBS:
        j = _JOBS[existing_id]
        return _to_response(j)

    job = Job(jobId=str(uuid.uuid4()), type=req.type, idempotencyKey=req.idempotencyKey)
    _JOBS[job.jobId] = job
    _BY_IDEMPOTENCY[req.idempotencyKey] = job.jobId
    return _run(job, handler)


def retry_job(job_id: str, handler: Callable[[Job], str]) -> JobResponse:
    """Controlled recovery path for a FAILED job (respects max_attempts)."""
    job = _JOBS.get(job_id)
    if job is None:
        raise KeyError("job not found")
    if job.status == JobStatus.SUCCEEDED:
        return _to_response(job)
    return _run(job, handler)


def _run(job: Job, handler: Callable[[Job], str]) -> JobResponse:
    if job.attempts >= settings.max_job_attempts:
        job.status = JobStatus.FAILED
        job.error = job.error or "max attempts exceeded"
        return _to_response(job)

    job.attempts += 1
    job.status = JobStatus.RUNNING
    job.history.append(f"attempt {job.attempts}: running")
    try:
        job.outputRef = handler(job)
        job.status = JobStatus.SUCCEEDED
        job.error = None
        job.history.append(f"attempt {job.attempts}: succeeded")
    except Exception as exc:  # noqa: BLE001 - record failure, never leak internals
        job.status = JobStatus.FAILED
        job.error = f"{type(exc).__name__}: {exc}"
        job.history.append(f"attempt {job.attempts}: failed ({job.error})")
    return _to_response(job)


def _to_response(job: Job) -> JobResponse:
    return JobResponse(
        jobId=job.jobId,
        status=job.status,
        attempts=job.attempts,
        outputRef=job.outputRef,
        error=job.error,
    )


def get_job(job_id: str) -> Optional[Job]:
    return _JOBS.get(job_id)