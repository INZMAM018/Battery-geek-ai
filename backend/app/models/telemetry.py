"""Data models matching the existing Supabase schema for simulated telemetry."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from enum import Enum
from typing import Any


class StationStatus(str, Enum):
    """Allowed values for public.stations.status."""

    ONLINE = "online"
    WARNING = "warning"
    FAULT = "fault"
    MAINTENANCE = "maintenance"


class PowerStatus(str, Enum):
    """Power supply health emitted with each simulated reading."""

    NORMAL = "normal"
    DEGRADED = "degraded"
    OFFLINE = "offline"


class ChargingStatus(str, Enum):
    """Charging bay state emitted with each simulated reading."""

    CHARGING = "charging"
    IDLE = "idle"
    THROTTLED = "throttled"
    FAILED = "failed"
    STOPPED = "stopped"


class FaultScenario(str, Enum):
    """Supported fault injection scenarios."""

    POWER_INTERRUPTION = "power_interruption"
    CHARGER_MALFUNCTION = "charger_malfunction"
    ABNORMAL_TEMPERATURE = "abnormal_temperature"
    CHARGING_FAILURE = "charging_failure"


@dataclass(frozen=True)
class StationConfig:
    """Static metadata for one simulated battery swapping station."""

    id: str
    name: str
    region: str
    address: str
    charger_count: int = 6
    firmware_version: str = "v2.4.1-sim"


@dataclass(frozen=True)
class TelemetryReading:
    """One timestamped reading generated for a simulated station.

    data_source is always set to 'simulated' so downstream consumers and UI
    can distinguish simulator output from real hardware telemetry.
    """

    station: StationConfig
    recorded_at: datetime
    voltage_v: float
    current_a: float
    power_kw: float
    temperature_c: float
    soc_pct: int
    power_status: PowerStatus
    charging_status: ChargingStatus
    station_status: StationStatus
    active_faults: int = 0
    fault_scenario: FaultScenario | None = None
    data_source: str = "simulated"

    def to_station_row(self) -> dict[str, Any]:
        """Convert to a payload matching public.stations columns."""
        timestamp = self.recorded_at.isoformat()
        return {
            "id": self.station.id,
            "name": self.station.name,
            "region": self.station.region,
            "address": self.station.address,
            "status": self.station_status.value,
            "data_source": self.data_source,
            "voltage_v": self.voltage_v,
            "current_a": self.current_a,
            "power_kw": self.power_kw,
            "temperature_c": self.temperature_c,
            "soc_pct": self.soc_pct,
            "uptime_pct": 99.5 if self.active_faults == 0 else 94.0,
            "active_faults": self.active_faults,
            "charger_count": self.station.charger_count,
            "firmware_version": self.station.firmware_version,
            "last_heartbeat": timestamp,
            "updated_at": timestamp,
        }

    def to_telemetry_row(self) -> dict[str, Any]:
        """Convert to a payload matching public.telemetry columns."""
        return {
            "station_id": self.station.id,
            "data_source": self.data_source,
            "power_kw": self.power_kw,
            "voltage_v": self.voltage_v,
            "current_a": self.current_a,
            "temperature_c": self.temperature_c,
            "soc_pct": self.soc_pct,
            "recorded_at": self.recorded_at.isoformat(),
        }

    def format_summary(self) -> str:
        """Return a readable single-line summary for console logging."""
        fault_label = (
            f"FAULT={self.fault_scenario.value}" if self.fault_scenario else "normal"
        )
        return (
            f"[{self.recorded_at.strftime('%H:%M:%S')}] "
            f"{self.station.id} ({self.data_source}) | "
            f"{self.voltage_v:5.1f}V | {self.current_a:5.1f}A | "
            f"{self.power_kw:5.1f}kW | {self.temperature_c:4.1f}C | "
            f"SoC={self.soc_pct:3d}% | "
            f"power={self.power_status.value} | "
            f"charge={self.charging_status.value} | "
            f"status={self.station_status.value} | {fault_label}"
        )
