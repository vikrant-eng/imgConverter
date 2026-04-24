import os
from dataclasses import dataclass, field
from pathlib import Path


def _csv_env(name: str, default: str) -> list[str]:
    raw_value = os.getenv(name, default)
    return [item.strip() for item in raw_value.split(",") if item.strip()]


@dataclass(slots=True)
class Settings:
    project_name: str = "Smart Image Converter & Compressor"
    project_root: Path = field(default_factory=lambda: Path(__file__).resolve().parents[2])
    api_prefix: str = field(default_factory=lambda: os.getenv("API_PREFIX", "/api/v1"))
    cleanup_max_age_hours: int = field(
        default_factory=lambda: int(os.getenv("CLEANUP_MAX_AGE_HOURS", "24"))
    )
    max_upload_size_mb: int = field(default_factory=lambda: int(os.getenv("MAX_UPLOAD_SIZE_MB", "25")))
    trust_proxy_headers: bool = field(
        default_factory=lambda: os.getenv("TRUST_PROXY_HEADERS", "false").lower() == "true"
    )
    trusted_hosts: list[str] = field(
        default_factory=lambda: _csv_env(
            "TRUSTED_HOSTS",
            "localhost,127.0.0.1,testserver",
        )
    )
    rate_limit_enabled: bool = field(
        default_factory=lambda: os.getenv("RATE_LIMIT_ENABLED", "true").lower() == "true"
    )
    rate_limit_window_seconds: int = field(
        default_factory=lambda: int(os.getenv("RATE_LIMIT_WINDOW_SECONDS", "60"))
    )
    rate_limit_max_requests: int = field(
        default_factory=lambda: int(os.getenv("RATE_LIMIT_MAX_REQUESTS", "120"))
    )
    brute_force_window_seconds: int = field(
        default_factory=lambda: int(os.getenv("BRUTE_FORCE_WINDOW_SECONDS", "300"))
    )
    brute_force_max_write_requests: int = field(
        default_factory=lambda: int(os.getenv("BRUTE_FORCE_MAX_WRITE_REQUESTS", "20"))
    )
    brute_force_block_seconds: int = field(
        default_factory=lambda: int(os.getenv("BRUTE_FORCE_BLOCK_SECONDS", "900"))
    )
    cors_origins: list[str] = field(
        default_factory=lambda: _csv_env(
            "CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173",
        )
    )
    openai_api_key: str | None = field(default_factory=lambda: os.getenv("OPENAI_API_KEY"))
    openai_model: str = field(default_factory=lambda: os.getenv("OPENAI_MODEL", "gpt-5.4-mini"))

    @property
    def uploads_dir(self) -> Path:
        return self.project_root / "uploads"

    @property
    def output_dir(self) -> Path:
        return self.project_root / "output"

    @property
    def jobs_dir(self) -> Path:
        return self.output_dir / ".jobs"


settings = Settings()

for directory in (settings.uploads_dir, settings.output_dir, settings.jobs_dir):
    directory.mkdir(parents=True, exist_ok=True)
