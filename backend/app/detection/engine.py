"""Anomaly detection engine with duplicate-incident prevention."""

from __future__ import annotations

import logging
from typing import Protocol

from app.detection.rules import DetectedAnomaly, DetectionThresholds
from app.models import ChargingStatus, PowerStatus, TelemetryReading

logger = logging.getLogger(__name__)


class IncidentStore(Protocol):
    """Minimal persistence contract needed by IncidentCreator."""

    def get_open_incidents(self) -> list[dict]: ...

    def create_incident(self, incident_row: dict) -> dict: ...


def build_incident_id(anomaly: DetectedAnomaly) -> str:
    """Build a readable, unique incident ID matching public.incidents.id."""
    stamp = anomaly.detected_at.strftime("%Y%m%d%H%M%S")
    station_code = anomaly.station_id.replace("-", "")
    cat_code = anomaly.category[:3].upper()
    return f"INC-{stamp}-{station_code}-{cat_code}"


class AnomalyDetector:
    """Evaluates telemetry readings against straightforward safety thresholds."""

    def __init__(self, thresholds: DetectionThresholds | None = None) -> None:
        self.thresholds = thresholds or DetectionThresholds()

    def detect(self, reading: TelemetryReading) -> list[DetectedAnomaly]:
        """Inspect one reading and return all detected anomalies (0 if normal)."""
        th = self.thresholds
        anomalies: list[DetectedAnomaly] = []

        # 1. Thermal checks
        if reading.temperature_c >= th.temp_critical_c:
            anomalies.append(
                DetectedAnomaly(
                    station_id=reading.station.id,
                    category="Thermal",
                    severity="critical",
                    title=f"Critical pack overheating ({reading.temperature_c:.1f} C)",
                    summary=(
                        f"{reading.station.id} reported {reading.temperature_c:.1f} C, "
                        f"exceeding the {th.temp_critical_c:.1f} C critical limit."
                    ),
                    evidence=[
                        {
                            "metric": "temperature_c",
                            "observed": f"{reading.temperature_c:.1f} C",
                            "threshold": f"{th.temp_critical_c:.1f} C",
                            "status": "breached",
                        }
                    ],
                    detected_at=reading.recorded_at,
                    data_source=reading.data_source,
                )
            )
        elif reading.temperature_c >= th.temp_high_c:
            anomalies.append(
                DetectedAnomaly(
                    station_id=reading.station.id,
                    category="Thermal",
                    severity="high",
                    title=f"High pack temperature ({reading.temperature_c:.1f} C)",
                    summary=(
                        f"{reading.station.id} reported {reading.temperature_c:.1f} C, "
                        f"exceeding the {th.temp_high_c:.1f} C high threshold."
                    ),
                    evidence=[
                        {
                            "metric": "temperature_c",
                            "observed": f"{reading.temperature_c:.1f} C",
                            "threshold": f"{th.temp_high_c:.1f} C",
                            "status": "breached",
                        }
                    ],
                    detected_at=reading.recorded_at,
                    data_source=reading.data_source,
                )
            )
        elif reading.temperature_c >= th.temp_warning_c:
            anomalies.append(
                DetectedAnomaly(
                    station_id=reading.station.id,
                    category="Thermal",
                    severity="medium",
                    title=f"Elevated pack temperature ({reading.temperature_c:.1f} C)",
                    summary=(
                        f"{reading.station.id} reported {reading.temperature_c:.1f} C, "
                        f"above the {th.temp_warning_c:.1f} C warning threshold."
                    ),
                    evidence=[
                        {
                            "metric": "temperature_c",
                            "observed": f"{reading.temperature_c:.1f} C",
                            "threshold": f"{th.temp_warning_c:.1f} C",
                            "status": "elevated",
                        }
                    ],
                    detected_at=reading.recorded_at,
                    data_source=reading.data_source,
                )
            )

        # 2. Voltage / power supply checks
        if (
            reading.power_status is PowerStatus.OFFLINE
            or reading.voltage_v < th.voltage_offline_v
        ):
            anomalies.append(
                DetectedAnomaly(
                    station_id=reading.station.id,
                    category="Voltage",
                    severity="critical",
                    title=f"Power interruption ({reading.voltage_v:.1f} V)",
                    summary=(
                        f"{reading.station.id} lost supply voltage "
                        f"({reading.voltage_v:.1f} V, power={reading.power_status.value})."
                    ),
                    evidence=[
                        {
                            "metric": "voltage_v",
                            "observed": f"{reading.voltage_v:.1f} V",
                            "threshold": f">= {th.voltage_offline_v:.1f} V",
                            "status": "breached",
                        },
                        {
                            "metric": "power_kw",
                            "observed": f"{reading.power_kw:.1f} kW",
                            "threshold": "> 0.0 kW",
                            "status": "breached",
                        },
                    ],
                    detected_at=reading.recorded_at,
                    data_source=reading.data_source,
                )
            )
        elif (
            reading.voltage_v < th.voltage_low_high_v
            or reading.voltage_v > th.voltage_high_critical_v
        ):
            anomalies.append(
                DetectedAnomaly(
                    station_id=reading.station.id,
                    category="Voltage",
                    severity="high",
                    title=f"Voltage out of range ({reading.voltage_v:.1f} V)",
                    summary=(
                        f"{reading.station.id} bus voltage {reading.voltage_v:.1f} V is outside "
                        f"the {th.voltage_low_high_v:.0f}-{th.voltage_high_critical_v:.0f} V safe band."
                    ),
                    evidence=[
                        {
                            "metric": "voltage_v",
                            "observed": f"{reading.voltage_v:.1f} V",
                            "threshold": f"{th.voltage_low_high_v:.0f}-{th.voltage_high_critical_v:.0f} V",
                            "status": "breached",
                        }
                    ],
                    detected_at=reading.recorded_at,
                    data_source=reading.data_source,
                )
            )
        elif (
            reading.voltage_v < th.voltage_low_warning_v
            or reading.voltage_v > th.voltage_high_warning_v
        ):
            anomalies.append(
                DetectedAnomaly(
                    station_id=reading.station.id,
                    category="Voltage",
                    severity="medium",
                    title=f"Voltage drift detected ({reading.voltage_v:.1f} V)",
                    summary=(
                        f"{reading.station.id} bus voltage {reading.voltage_v:.1f} V drifted outside "
                        f"the {th.voltage_low_warning_v:.0f}-{th.voltage_high_warning_v:.0f} V nominal band."
                    ),
                    evidence=[
                        {
                            "metric": "voltage_v",
                            "observed": f"{reading.voltage_v:.1f} V",
                            "threshold": f"{th.voltage_low_warning_v:.0f}-{th.voltage_high_warning_v:.0f} V",
                            "status": "elevated",
                        }
                    ],
                    detected_at=reading.recorded_at,
                    data_source=reading.data_source,
                )
            )

        # 3. Current draw checks
        if reading.current_a >= th.current_high_a:
            anomalies.append(
                DetectedAnomaly(
                    station_id=reading.station.id,
                    category="Current",
                    severity="high",
                    title=f"Abnormal current spike ({reading.current_a:.1f} A)",
                    summary=(
                        f"{reading.station.id} drew {reading.current_a:.1f} A, "
                        f"exceeding the {th.current_high_a:.1f} A limit."
                    ),
                    evidence=[
                        {
                            "metric": "current_a",
                            "observed": f"{reading.current_a:.1f} A",
                            "threshold": f"{th.current_high_a:.1f} A",
                            "status": "breached",
                        }
                    ],
                    detected_at=reading.recorded_at,
                    data_source=reading.data_source,
                )
            )
        elif reading.current_a >= th.current_warning_a:
            anomalies.append(
                DetectedAnomaly(
                    station_id=reading.station.id,
                    category="Current",
                    severity="medium",
                    title=f"Elevated current draw ({reading.current_a:.1f} A)",
                    summary=(
                        f"{reading.station.id} drew {reading.current_a:.1f} A, "
                        f"above the {th.current_warning_a:.1f} A warning threshold."
                    ),
                    evidence=[
                        {
                            "metric": "current_a",
                            "observed": f"{reading.current_a:.1f} A",
                            "threshold": f"{th.current_warning_a:.1f} A",
                            "status": "elevated",
                        }
                    ],
                    detected_at=reading.recorded_at,
                    data_source=reading.data_source,
                )
            )

        # 4. Charging failure / BMS fault (skip when voltage is already offline)
        if (
            reading.charging_status is ChargingStatus.FAILED
            and reading.power_status is PowerStatus.NORMAL
            and reading.current_a <= th.charging_failure_max_current_a
            and reading.soc_pct <= th.charging_failure_soc_ceiling_pct
        ):
            anomalies.append(
                DetectedAnomaly(
                    station_id=reading.station.id,
                    category="BMS",
                    severity="high",
                    title="Charging failure despite normal supply voltage",
                    summary=(
                        f"{reading.station.id} reported charging_status=failed at "
                        f"{reading.voltage_v:.1f} V with only {reading.current_a:.1f} A draw "
                        f"(SoC={reading.soc_pct}%)."
                    ),
                    evidence=[
                        {
                            "metric": "current_a",
                            "observed": f"{reading.current_a:.1f} A",
                            "threshold": f"> {th.charging_failure_max_current_a:.1f} A",
                            "status": "breached",
                        },
                        {
                            "metric": "voltage_v",
                            "observed": f"{reading.voltage_v:.1f} V",
                            "threshold": f"{th.voltage_low_warning_v:.0f}-{th.voltage_high_warning_v:.0f} V",
                            "status": "normal",
                        },
                    ],
                    detected_at=reading.recorded_at,
                    data_source=reading.data_source,
                )
            )

        return anomalies

    def detect_batch(self, readings: list[TelemetryReading]) -> list[DetectedAnomaly]:
        """Run anomaly detection across every reading in a telemetry batch."""
        found: list[DetectedAnomaly] = []
        for reading in readings:
            found.extend(self.detect(reading))
        return found


class IncidentCreator:
    """Creates Supabase incidents for detected anomalies without duplicating open ones."""

    def __init__(
        self,
        store: IncidentStore,
        detector: AnomalyDetector | None = None,
    ) -> None:
        self._store = store
        self._detector = detector or AnomalyDetector()

    def process_batch(self, readings: list[TelemetryReading]) -> list[dict]:
        """Detect anomalies and create one incident per unresolved (station_id, category)."""
        anomalies = self._detector.detect_batch(readings)
        if not anomalies:
            return []

        open_rows = self._store.get_open_incidents()
        open_keys: set[tuple[str, str]] = {
            (str(row.get("station_id", "")), str(row.get("category", "")))
            for row in open_rows
        }

        created: list[dict] = []
        for anomaly in anomalies:
            dedup_key = (anomaly.station_id, anomaly.category)
            if dedup_key in open_keys:
                logger.info(
                    "Skipped duplicate incident for %s (%s) — an unresolved incident already exists.",
                    anomaly.station_id,
                    anomaly.category,
                )
                continue

            incident_id = build_incident_id(anomaly)
            row = anomaly.to_incident_row(incident_id)
            saved = self._store.create_incident(row)
            created.append(saved)
            open_keys.add(dedup_key)
            logger.info(
                "Created incident %s for %s [%s / %s]: %s",
                incident_id,
                anomaly.station_id,
                anomaly.category,
                anomaly.severity,
                anomaly.title,
            )

        return created
