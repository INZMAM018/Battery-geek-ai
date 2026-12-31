"""Lightweight Supabase REST client for storing simulated telemetry.

Uses Supabase's official PostgREST API over HTTPS so it stays beginner-friendly
and avoids heavy compiled SDK dependencies.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Iterable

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

    def get_incident(self, incident_id: str) -> dict[str, Any] | None:
        """Fetch a single incident row by ID."""
        url = f"{self._base_url}/rest/v1/incidents"
        response = self._session.get(
            url,
            params={"id": f"eq.{incident_id}", "select": "*", "limit": "1"},
            headers=self._headers,
            timeout=self._timeout,
        )
        self._raise_for_supabase_error(response, f"get incident {incident_id}")
        rows = response.json()
        return rows[0] if rows else None

    def get_station(self, station_id: str) -> dict[str, Any] | None:
        """Fetch the latest station snapshot by ID."""
        url = f"{self._base_url}/rest/v1/stations"
        response = self._session.get(
            url,
            params={"id": f"eq.{station_id}", "select": "*", "limit": "1"},
            headers=self._headers,
            timeout=self._timeout,
        )
        self._raise_for_supabase_error(response, f"get station {station_id}")
        rows = response.json()
        return rows[0] if rows else None

    def get_recent_telemetry(
        self,
        station_id: str,
        limit: int = 20,
    ) -> list[dict[str, Any]]:
        """Fetch recent historical telemetry rows for one station."""
        url = f"{self._base_url}/rest/v1/telemetry"
        response = self._session.get(
            url,
            params={
                "station_id": f"eq.{station_id}",
                "select": "*",
                "order": "recorded_at.desc",
                "limit": str(limit),
            },
            headers=self._headers,
            timeout=self._timeout,
        )
        self._raise_for_supabase_error(response, f"get telemetry for {station_id}")
        return list(response.json())

    def get_previous_incidents(
        self,
        station_id: str,
        exclude_incident_id: str | None = None,
        limit: int = 10,
    ) -> list[dict[str, Any]]:
        """Fetch prior incidents for the same station to provide context."""
        params: dict[str, str] = {
            "station_id": f"eq.{station_id}",
            "select": "id,title,category,severity,status,detected_at,updated_at,summary",
            "order": "detected_at.desc",
            "limit": str(limit),
        }
        if exclude_incident_id:
            params["id"] = f"neq.{exclude_incident_id}"

        url = f"{self._base_url}/rest/v1/incidents"
        response = self._session.get(
            url,
            params=params,
            headers=self._headers,
            timeout=self._timeout,
        )
        self._raise_for_supabase_error(
            response, f"get previous incidents for {station_id}"
        )
        return list(response.json())

    def get_open_incidents(self) -> list[dict[str, Any]]:
        """Fetch unresolved incidents for duplicate-incident prevention."""
        url = f"{self._base_url}/rest/v1/incidents"
        response = self._session.get(
            url,
            params={
                "status": "neq.resolved",
                "select": "id,station_id,category,status",
            },
            headers=self._headers,
            timeout=self._timeout,
        )
        self._raise_for_supabase_error(response, "get open incidents")
        return list(response.json())

    def create_incident(self, incident_row: dict[str, Any]) -> dict[str, Any]:
        """Insert a newly detected incident row into public.incidents."""
        url = f"{self._base_url}/rest/v1/incidents"
        headers = {**self._headers, "Prefer": "return=representation"}
        response = self._session.post(
            url,
            json=incident_row,
            headers=headers,
            timeout=self._timeout,
        )
        self._raise_for_supabase_error(
            response, f"create incident {incident_row.get('id', '')}"
        )
        rows = response.json()
        return rows[0] if rows else incident_row

    def update_incident_diagnosis(
        self,
        incident_id: str,
        db_status: str,
        ai_recommendation: dict[str, Any],
    ) -> dict[str, Any]:
        """Persist validated diagnostic JSON and safe status update."""
        url = f"{self._base_url}/rest/v1/incidents"
        headers = {**self._headers, "Prefer": "return=representation"}
        payload = {
            "status": db_status,
            "ai_recommendation": ai_recommendation,
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }
        response = self._session.patch(
            url,
            params={"id": f"eq.{incident_id}"},
            json=payload,
            headers=headers,
            timeout=self._timeout,
        )
        self._raise_for_supabase_error(response, f"update incident {incident_id}")
        rows = response.json()
        return rows[0] if rows else payload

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
