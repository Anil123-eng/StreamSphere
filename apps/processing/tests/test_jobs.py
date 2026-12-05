import pytest

from app import jobs as job_store
from app.schemas import JobRequest, JobStatus, JobType


def handler_ok(job) -> str:
    return f"out/{job.idempotencyKey}"


def handler_fail(job) -> str:
    raise RuntimeError("transcode crashed")


@pytest.fixture(autouse=True)
def _reset():
    job_store._reset()
    yield
    job_store._reset()


def test_job_success():
    res = job_store.submit_job(JobRequest(assetId="a1", idempotencyKey="k1", type=JobType.TRANSCODE), handler_ok)
    assert res.status == JobStatus.SUCCEEDED
    assert res.outputRef == "out/k1"


def test_job_idempotent_duplicate():
    r1 = job_store.submit_job(JobRequest(assetId="a1", idempotencyKey="dup"), handler_ok)
    r2 = job_store.submit_job(JobRequest(assetId="a1", idempotencyKey="dup"), handler_ok)
    assert r1.jobId == r2.jobId  # no duplicate job created


def test_job_failure_recorded():
    res = job_store.submit_job(JobRequest(assetId="a1", idempotencyKey="k2"), handler_fail)
    assert res.status == JobStatus.FAILED
    assert res.attempts == 1
    assert "RuntimeError" in res.error


def test_job_retry_after_failure():
    res = job_store.submit_job(JobRequest(assetId="a1", idempotencyKey="k3"), handler_fail)
    assert res.status == JobStatus.FAILED
    retried = job_store.retry_job(res.jobId, handler_ok)
    assert retried.status == JobStatus.SUCCEEDED
    assert retried.attempts == 2


def test_job_max_attempts_exceeded():
    res = job_store.submit_job(JobRequest(assetId="a1", idempotencyKey="k4"), handler_fail)
    job_store.retry_job(res.jobId, handler_fail)
    final = job_store.retry_job(res.jobId, handler_fail)
    assert final.status == JobStatus.FAILED
    assert final.attempts == 3  # max_attempts


def test_retry_unknown_job():
    with pytest.raises(KeyError):
        job_store.retry_job("missing", handler_ok)