"""StreamSphere FastAPI processing service (Assessments 05, 06).

Endpoints:
  GET  /health
  POST /metadata            -> extract metadata from an uploaded file
  POST /thumbnails          -> generate a thumbnail
  POST /jobs                -> submit an idempotent, retry-safe job
  POST /jobs/{id}/retry     -> controlled recovery for a failed job
  GET  /jobs/{id}           -> job status
  POST /recommendations     -> personalized ranking with safe fallback
  POST /analytics           -> viewing analytics from watch history
"""
from __future__ import annotations

import os
import tempfile

from fastapi import FastAPI, File, HTTPException, UploadFile

from . import jobs as job_store
from .config import settings
from .metadata import MetadataError, extract_metadata
from .recommendations import CatalogEntry, recommend, viewing_analytics
from .schemas import (
    JobRequest,
    JobResponse,
    MetadataResult,
    RecommendationRequest,
    RecommendationResponse,
    ThumbnailResult,
)
from .thumbnails import ThumbnailError, generate_thumbnail

app = FastAPI(title="StreamSphere Processing Service", version="1.0.0")


@app.get("/health")
def health() -> dict:
    return {"ok": True, "data": {"status": "ok", "mock_transcoder": settings.use_mock_transcoder}}


def _save_upload(upload: UploadFile) -> str:
    suffix = os.path.splitext(upload.filename or "input.mp4")[1] or ".mp4"
    fd, path = tempfile.mkstemp(suffix=suffix)
    with os.fdopen(fd, "wb") as f:
        f.write(upload.file.read())
    return path


@app.post("/metadata", response_model=MetadataResult)
async def metadata(file: UploadFile = File(...)) -> MetadataResult:
    path = _save_upload(file)
    try:
        return extract_metadata(path)
    except MetadataError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    finally:
        os.unlink(path)


@app.post("/thumbnails", response_model=ThumbnailResult)
async def thumbnails(file: UploadFile = File(...)) -> ThumbnailResult:
    path = _save_upload(file)
    try:
        return generate_thumbnail(path)
    except ThumbnailError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    finally:
        os.unlink(path)


def _transcode_handler(job) -> str:
    # Mock transcode: real impl shells out to ffmpeg and writes renditions.
    return f"renditions/{job.idempotencyKey}.mp4"


@app.post("/jobs", response_model=JobResponse)
def submit_job(req: JobRequest) -> JobResponse:
    return job_store.submit_job(req, _transcode_handler)


@app.post("/jobs/{job_id}/retry", response_model=JobResponse)
def retry_job(job_id: str) -> JobResponse:
    try:
        return job_store.retry_job(job_id, _transcode_handler)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="job not found") from exc


@app.get("/jobs/{job_id}", response_model=JobResponse)
def get_job(job_id: str) -> JobResponse:
    job = job_store.get_job(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="job not found")
    return job_store._to_response(job)


@app.post("/recommendations", response_model=RecommendationResponse)
def recommendations(req: RecommendationRequest) -> RecommendationResponse:
    # Use catalog + history provided by the API when available; fall back to
    # documented sample data for sandbox/demo mode. Never hardcodes production
    # data in the request path.
    if req.catalog is not None:
        catalog = [CatalogEntry(c["contentId"], c["genre"], c.get("popularity", 0.5)) for c in req.catalog]
    else:
        catalog = [
            CatalogEntry("c1", "Sci-Fi", 0.9),
            CatalogEntry("c2", "Drama", 0.6),
            CatalogEntry("c3", "Documentary", 0.4),
        ]
    history = req.history if req.history is not None else []
    return recommend(req.userId, catalog, history, req.limit)


@app.post("/analytics")
def analytics(history: list[dict]) -> dict:
    return viewing_analytics(history)