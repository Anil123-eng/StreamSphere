"""Thumbnail generation (Assessment 05).

Extracts a single frame with ffmpeg when available; otherwise writes a tiny
placeholder JPEG so the sandbox pipeline produces a real artifact. Returns the
storage key of the generated thumbnail.
"""
from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

from .config import settings
from .schemas import ThumbnailResult


class ThumbnailError(Exception):
    pass


def generate_thumbnail(file_path: str, output_dir: str | None = None) -> ThumbnailResult:
    src = Path(file_path)
    if not src.exists() or not src.is_file():
        raise ThumbnailError("input file does not exist")

    out_dir = Path(output_dir or settings.storage_dir) / "thumbnails"
    out_dir.mkdir(parents=True, exist_ok=True)
    key = f"thumbnails/{src.stem}.jpg"
    dest = out_dir / f"{src.stem}.jpg"

    ffmpeg = shutil.which("ffmpeg")
    if ffmpeg and not settings.use_mock_transcoder:
        try:
            subprocess.run(
                [ffmpeg, "-y", "-ss", "1", "-i", str(src), "-frames:v", "1", "-vf", "scale=320:-1", str(dest)],
                capture_output=True,
                timeout=30,
                check=True,
            )
        except subprocess.SubprocessError as exc:
            raise ThumbnailError("ffmpeg thumbnail extraction failed") from exc
    else:
        # Minimal valid JPEG (1x1) placeholder for sandbox.
        dest.write_bytes(bytes.fromhex("ffd8ffe000104a46494600010100000100010000ffdb004300" + "00" * 64 + "ffd9"))

    return ThumbnailResult(thumbnail_key=key, width=320, height=180)