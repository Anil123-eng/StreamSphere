"""Metadata extraction (Assessment 05).

Uses ffprobe when available; otherwise returns a deterministic mock derived from
the input so the pipeline runs without external binaries. Input is validated and
failures raise a typed `MetadataError` (never leaks internals to callers).
"""
from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

from .config import settings
from .schemas import MetadataResult


class MetadataError(Exception):
    """Raised when metadata cannot be extracted from a file."""


def _mock_metadata(path: Path) -> MetadataResult:
    size = path.stat().st_size if path.exists() else 0
    return MetadataResult(
        duration_seconds=round(60 + (size % 3600), 3),
        width=1920,
        height=1080,
        bitrate_kbps=5000,
        codec="h264",
        container=path.suffix.lstrip(".") or "mp4",
        has_audio=True,
    )


def extract_metadata(file_path: str) -> MetadataResult:
    path = Path(file_path)
    if not path.exists():
        raise MetadataError("input file does not exist")
    if not path.is_file():
        raise MetadataError("input path is not a file")

    ffprobe = shutil.which("ffprobe") or (settings.ffmpeg_path + "probe" if settings.use_mock_transcoder is False else None)
    if not ffprobe:
        return _mock_metadata(path)

    try:
        out = subprocess.run(
            [ffprobe, "-v", "quiet", "-print_format", "json", "-show_format", "-show_streams", str(path)],
            capture_output=True,
            text=True,
            timeout=30,
            check=True,
        ).stdout
        data = json.loads(out)
    except (subprocess.SubprocessError, json.JSONDecodeError) as exc:
        raise MetadataError("ffprobe failed to parse input") from exc

    streams = data.get("streams", [])
    video = next((s for s in streams if s.get("codec_type") == "video"), None)
    audio = next((s for s in streams if s.get("codec_type") == "audio"), None)
    if video is None:
        raise MetadataError("no video stream found")
    fmt = data.get("format", {})
    return MetadataResult(
        duration_seconds=float(fmt.get("duration", 0) or 0),
        width=int(video.get("width", 0)),
        height=int(video.get("height", 0)),
        bitrate_kbps=int(int(fmt.get("bit_rate", 0)) // 1000),
        codec=video.get("codec_name", "unknown"),
        container=fmt.get("format_name", "mp4"),
        has_audio=audio is not None,
    )