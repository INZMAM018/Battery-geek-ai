"""Lightweight Supabase REST client for storing simulated telemetry.

Uses Supabase's official PostgREST API over HTTPS so it stays beginner-friendly
and avoids heavy compiled SDK dependencies.
"""

from __future__ import annotations

import logging
from typing import Iterable

import requests

from app.models import TelemetryReading
from app.services.config import BackendConfig

logger = logging.getLogger(__name__)


class SupabaseService:
    """Writes simulated station snapshots and telemetry rows to Supabase."""

    def __init__(
        self,
        config: BackendConfig,
        session: requests.Session | None = None,
    ) -> None:
        if not config.is_supabase_configured:
            raise ValueError(
                "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in "
                "environment variables or backend/.env."
            )

        self._base_url = config.supabase_url.rstrip("/")
        self._timeout = config.request_timeout_seconds
        self._session = session or requests.Session()
        self._headers = self._build_headers(config.supabase_key)

    @staticmethod
    def _build_headers(api_key: str) -> dict[str, str]:
        """Support both legacy JWT keys (eyJ...) and new sb_secret_ keys."""
        headers = {
            "apikey": api_key,
            "Content-Type": "application/json",
        }
        if api_key.startswith("eyJ"):
            headers["Authorization"] = f"Bearer {api_key}"
        return headers

    def upsert_stations(self, readings: Iterable[TelemetryReading]) -> int:
        """Insert or update station rows in public.stations."""
        payload = [reading.to_station_row() for reading in readings]
        if not payload:
            return 0

        url = f"{self._base_url}/rest/v1/stations?on_conflict=id"
        headers = {
            **self._headers,
            "Prefer": "resolution=merge-duplicates,return=minimal",
        }
        response = self._session.post(
            url,
            json=payload,
            headers=headers,
            timeout=self._timeout,
        )
        self._raise_for_supabase_error(response, "upsert stations")
        return len(payload)

    def insert_telemetry(self, readings: Iterable[TelemetryReading]) -> int:
        """Append timestamped readings to public.telemetry."""
        payload = [reading.to_telemetry_row() for reading in readings]
        if not payload:
            return 0

        url = f"{self._base_url}/rest/v1/telemetry"
        headers = {
            **self._headers,
            "Prefer": "return=minimal",
        }
        response = self._session.post(
            url,
            json=payload,
            headers=headers,
            timeout=self._timeout,
        )
        self._raise_for_supabase_error(response, "insert telemetry")
        return len(payload)

    def save_batch(self, readings: list[TelemetryReading]) -> None:
        """Store station state first (FK parent), then append telemetry rows."""
        self.upsert_stations(readings)
        self.insert_telemetry(readings)
        logger.info("Saved %d simulated readings to Supabase.", len(readings))

    @staticmethod
    def _raise_for_supabase_error(
        response: requests.Response,
        action: str,
    ) -> None:
        if response.ok:
            return
        raise RuntimeError(
            f"Supabase {action} failed ({response.status_code}): {response.text}"
        )
