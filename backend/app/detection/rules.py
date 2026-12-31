"""Configurable anomaly detection thresholds and fault evidence model."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Any


@dataclass(frozen=True)
class DetectionThresholds:
    """Operating thresholds used to flag abnormal station telemetry."""

    temp_warning_c: float = 45.0
    temp_high_c: float = 50.0
    temp_critical_c: float = 60.0

    voltage_offline_v: float = 100.0
    voltage_low_warning_v: float = 705.0
    voltage_low_high_v: float = 690.0
    voltage_high_warning_v: float = 765.0
    voltage_high_critical_v: float = 780.0

    current_warning_a: float = 250.0
    current_high_a: float = 270.0

    charging_failure_max_current_a: float = 3.0
    charging_failure_soc_ceiling_pct: int = 90


@dataclass(frozen=True)
class DetectedAnomaly:
    """Structured anomaly detected from a single station telemetry reading."""

    station_id: str
    category: str  # 'Thermal' | 'Voltage' | 'Current' | 'Connectivity' | 'BMS'
    severity: str  # 'critical' | 'high' | 'medium' | 'low'
    title: str
    summary: str
    evidence: list[dict[str, str]]
    detected_at: datetime
    data_source: str = "simulated"

    def to_incident_row(self, incident_id: str) -> dict[str, Any]:
        """Convert to a payload matching public.incidents columns."""
        timestamp = self.detected_at.isoformat()
        return {
            "id": incident_id,
            "station_id": self.station_id,
            "title": self.title,
            "category": self.category,
            "severity": self.severity,
            "status": "open",
            "data_source": self.data_source,
            "summary": self.summary,
            "evidence": self.evidence,
            "ai_recommendation": {
                "workflow_state": "DETECTED",
            },
            "detected_at": timestamp,
            "updated_at": timestamp,
        }
