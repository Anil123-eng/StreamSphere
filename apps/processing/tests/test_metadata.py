import os
import tempfile

import pytest

from app.metadata import MetadataError, extract_metadata
from app.thumbnails import ThumbnailError, generate_thumbnail


@pytest.fixture
def sample_file():
    fd, path = tempfile.mkstemp(suffix=".mp4")
    with os.fdopen(fd, "wb") as f:
        f.write(b"\x00" * 2048)
    yield path
    os.unlink(path)


def test_metadata_success(sample_file):
    result = extract_metadata(sample_file)
    assert result.width > 0
    assert result.height > 0
    assert result.container == "mp4"


def test_metadata_missing_file():
    with pytest.raises(MetadataError):
        extract_metadata("/nonexistent/file.mp4")


def test_metadata_directory_rejected(tmp_path):
    with pytest.raises(MetadataError):
        extract_metadata(str(tmp_path))


def test_thumbnail_success(sample_file, tmp_path):
    result = generate_thumbnail(sample_file, output_dir=str(tmp_path))
    assert result.thumbnail_key.endswith(".jpg")
    assert (tmp_path / "thumbnails" / (os.path.splitext(os.path.basename(sample_file))[0] + ".jpg")).exists()


def test_thumbnail_missing_file(tmp_path):
    with pytest.raises(ThumbnailError):
        generate_thumbnail("/nonexistent/file.mp4", output_dir=str(tmp_path))