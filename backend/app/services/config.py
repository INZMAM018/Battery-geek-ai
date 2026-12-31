"""Environment-based configuration for the Battery-geek AI backend."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

BACKEND_ROOT = Path(__file__).resolve().parents[2]


@dataclass(frozen=True)
class BackendConfig:
    """Settings loaded strictly from environment variables."""

    supabase_url: str
    supabase_key: str
    interval_seconds: float = 5.0
    fault_probability: float = 0.0
    request_timeout_seconds: float = 10.0
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    cors_origins: tuple[str, ...] = ("http://localhost:5173",)

    @property
    def is_supabase_configured(self) -> bool:
        return bool(self.supabase_url and self.supabase_key)

    @property
    def is_gemini_configured(self) -> bool:
        return bool(self.gemini_api_key)


def load_config(env_path: Path | None = None) -> BackendConfig:
    """Load settings from backend/.env (if present) and process env vars.

    Never hardcode credentials in source code. For writes to Supabase tables,
    provide SUPABASE_SERVICE_ROLE_KEY in your local backend/.env file.
    """
    target_env = env_path or (BACKEND_ROOT / ".env")
    if target_env.exists():
        load_dotenv(dotenv_path=target_env)

    raw_url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    raw_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()

    interval = float(os.getenv("SIMULATOR_INTERVAL_SECONDS", "5"))
    if interval <= 0:
        raise ValueError("SIMULATOR_INTERVAL_SECONDS must be greater than 0.")

    fault_prob = float(os.getenv("SIMULATOR_FAULT_PROBABILITY", "0.0"))
    if not 0.0 <= fault_prob <= 1.0:
        raise ValueError("SIMULATOR_FAULT_PROBABILITY must be between 0.0 and 1.0.")

    timeout = float(os.getenv("SUPABASE_TIMEOUT_SECONDS", "10"))
    gemini_api_key = os.getenv("GEMINI_API_KEY", "").strip()
    gemini_model = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite"
    raw_origins = os.getenv("CORS_ORIGINS", "http://localhost:5173")
    cors_origins = tuple(
        origin.strip() for origin in raw_origins.split(",") if origin.strip()
    ) or ("http://localhost:5173",)

    return BackendConfig(
        supabase_url=raw_url,
        supabase_key=raw_key,
        interval_seconds=interval,
        fault_probability=fault_prob,
        request_timeout_seconds=timeout,
        gemini_api_key=gemini_api_key,
        gemini_model=gemini_model,
        cors_origins=cors_origins,
    )
