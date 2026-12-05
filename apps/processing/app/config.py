"""StreamSphere processing service configuration."""
import os


class Settings:
    use_mock_transcoder: bool = os.getenv("USE_MOCK_TRANSCODER", "true").lower() == "true"
    ffmpeg_path: str = os.getenv("FFMPEG_PATH", "ffmpeg")
    max_job_attempts: int = int(os.getenv("MAX_JOB_ATTEMPTS", "3"))
    storage_dir: str = os.getenv("STORAGE_LOCAL_DIR", "./storage")


settings = Settings()