"""Pydantic schemas (typed contracts) for the processing service."""
from __future__ import annotations

from enum import Enum
from typing import Optional
from pydantic import BaseModel, Field


class JobType(str, Enum):
    TRANSCODE = "TRANSCODE"
    METADATA = "METADATA"
    THUMBNAIL = "THUMBNAIL"
    VALIDATE = "VALIDATE"


class JobStatus(str, Enum):
    QUEUED = "QUEUED"
    RUNNING = "RUNNING"
    SUCCEEDED = "SUCCEEDED"
    FAILED = "FAILED"


class JobRequest(BaseModel):
    assetId: str = Field(min_length=1)
    idempotencyKey: str = Field(min_length=1, max_length=200)
    type: JobType = JobType.TRANSCODE


class JobResponse(BaseModel):
    jobId: str
    status: JobStatus
    attempts: int = 0
    outputRef: Optional[str] = None
    error: Optional[str] = None


class MetadataResult(BaseModel):
    duration_seconds: float
    width: int
    height: int
    bitrate_kbps: int
    codec: str
    container: str
    has_audio: bool


class ThumbnailResult(BaseModel):
    thumbnail_key: str
    width: int
    height: int


class RecommendationRequest(BaseModel):
    userId: str = Field(min_length=1)
    limit: int = Field(default=10, ge=1, le=50)
    # Optional real catalog + watch history from the API. When omitted, the
    # service falls back to documented sample data (sandbox/demo behavior).
    catalog: Optional[list[dict]] = None
    history: Optional[list[dict]] = None


class RecommendationItem(BaseModel):
    contentId: str
    score: float


class RecommendationResponse(BaseModel):
    userId: str
    strategy: str  # "personalized" | "fallback_new_user" | "fallback_cold_start"
    items: list[RecommendationItem]