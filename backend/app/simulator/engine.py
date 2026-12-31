"""Standalone simulated IoT telemetry engine for 5 battery swapping stations."""

from __future__ import annotations

import logging
import random
import threading
from datetime import datetime, timezone
from typing import Callable

from app.models import (
    ChargingStatus,
    FaultScenario,
    PowerStatus,
    StationConfig,
    StationStatus,
    TelemetryReading,
)
from app.simulator.fault_injector import FaultInjector

logger = logging.getLogger(__name__)

# Matches the 5 stations used by the Battery-geek AI monitoring UI.
DEFAULT_STATIONS: tuple[StationConfig, ...] = (
    StationConfig(
        id="STN-001",
        name="North Corridor Hub",
        region="North Zone",
        address="142 Industrial Pkwy (Simulated)",
        charger_count=8,
    ),
    StationConfig(
        id="STN-002",
        name="Harbor Logistics Bay",
        region="East Zone",
        address="88 Dockside Ave (Simulated)",
        charger_count=6,
    ),
    StationConfig(
        id="STN-003",
        name="Metro Depot West",
        region="West Zone",
        address="19 Transit Way (Simulated)",
        charger_count=10,
    ),
    StationConfig(
        id="STN-004",
        name="Central Exchange",
        region="Central Zone",
        address="504 Market St (Simulated)",
        charger_count=6,
    ),
    StationConfig(
        id="STN-005",
        name="South Ring Terminal",
        region="South Zone",
        address="310 Ring Rd (Simulated)",
        charger_count=8,
    ),
)

ReadingSink = Callable[[list[TelemetryReading]], None]


class TelemetrySimulator:
    """Generates timestamped simulated telemetry every N seconds (default: 5s).

    Runs completely independently from FastAPI and stops cleanly via stop()
    or Ctrl+C when executed via app.simulator.run.
    """

    def __init__(
        self,
        stations: tuple[StationConfig, ...] | list[StationConfig] = DEFAULT_STATIONS,
        interval_seconds: float = 5.0,
        fault_injector: FaultInjector | None = None,
        on_batch: ReadingSink | None = None,
        rng: random.Random | None = None,
    ) -> None:
        if interval_seconds <= 0:
            raise ValueError("interval_seconds must be greater than 0.")

        self.stations = list(stations)
        self.interval_seconds = interval_seconds
        self.fault_injector = fault_injector or FaultInjector()
        self._on_batch = on_batch
        self._rng = rng or random.Random()
        self._stop_event = threading.Event()

        # Simple starting SoC per station so values drift realistically.
        self._soc_state: dict[str, int] = {
            station.id: self._rng.randint(55, 88) for station in self.stations
        }

    @property
    def is_running(self) -> bool:
        return not self._stop_event.is_set()

    def stop(self) -> None:
        """Signal the simulator loop to exit immediately."""
        self._stop_event.set()

    def reset(self) -> None:
        """Clear the stop signal so the simulator can be started again."""
        self._stop_event.clear()

    def generate_station_reading(
        self,
        station: StationConfig,
        timestamp: datetime | None = None,
    ) -> TelemetryReading:
        """Generate one timestamped reading for a single station."""
        recorded_at = timestamp or datetime.now(timezone.utc)
        fault = self.fault_injector.next_fault(station.id)
        soc = self._soc_state.get(station.id, 70)

        if fault is None:
            voltage = round(self._rng.uniform(732.0, 748.0), 1)
            charging = self._rng.random() > 0.15
            if charging:
                current = round(self._rng.uniform(160.0, 235.0), 1)
                power_kw = round((voltage * current) / 1000.0, 1)
                soc = min(100, soc + self._rng.randint(0, 2))
                charging_status = ChargingStatus.CHARGING
            else:
                current = round(self._rng.uniform(2.0, 12.0), 1)
                power_kw = round((voltage * current) / 1000.0, 1)
                soc = max(20, soc - self._rng.randint(0, 1))
                charging_status = ChargingStatus.IDLE

            temperature = round(self._rng.uniform(29.0, 39.5), 1)
            power_status = PowerStatus.NORMAL
            station_status = StationStatus.ONLINE
            active_faults = 0

        elif fault is FaultScenario.POWER_INTERRUPTION:
            voltage = round(self._rng.uniform(0.0, 12.0), 1)
            current = 0.0
            power_kw = 0.0
            temperature = round(self._rng.uniform(26.0, 33.0), 1)
            soc = max(10, soc - self._rng.randint(0, 1))
            power_status = PowerStatus.OFFLINE
            charging_status = ChargingStatus.STOPPED
            station_status = StationStatus.FAULT
            active_faults = 1

        elif fault is FaultScenario.CHARGER_MALFUNCTION:
            voltage = round(self._rng.uniform(625.0, 685.0), 1)
            current = round(self._rng.uniform(265.0, 315.0), 1)
            power_kw = round((voltage * current) / 1000.0 * 0.55, 1)
            temperature = round(self._rng.uniform(43.0, 50.0), 1)
            power_status = PowerStatus.DEGRADED
            charging_status = ChargingStatus.FAILED
            station_status = StationStatus.FAULT
            active_faults = 1

        elif fault is FaultScenario.ABNORMAL_TEMPERATURE:
            voltage = round(self._rng.uniform(705.0, 728.0), 1)
            current = round(self._rng.uniform(120.0, 185.0), 1)
            power_kw = round((voltage * current) / 1000.0, 1)
            temperature = round(self._rng.uniform(53.0, 68.0), 1)
            power_status = PowerStatus.DEGRADED
            charging_status = ChargingStatus.THROTTLED
            station_status = (
                StationStatus.FAULT if temperature >= 60.0 else StationStatus.WARNING
            )
            active_faults = 1

        elif fault is FaultScenario.CHARGING_FAILURE:
            voltage = round(self._rng.uniform(732.0, 748.0), 1)
            current = round(self._rng.uniform(0.0, 2.5), 1)
            power_kw = round((voltage * current) / 1000.0, 1)
            temperature = round(self._rng.uniform(28.0, 36.0), 1)
            soc = max(15, soc - self._rng.randint(0, 1))
            power_status = PowerStatus.NORMAL
            charging_status = ChargingStatus.FAILED
            station_status = StationStatus.FAULT
            active_faults = 1

        else:
            raise ValueError(f"Unsupported fault scenario: {fault}")

        self._soc_state[station.id] = soc

        return TelemetryReading(
            station=station,
            recorded_at=recorded_at,
            voltage_v=voltage,
            current_a=current,
            power_kw=power_kw,
            temperature_c=temperature,
            soc_pct=soc,
            power_status=power_status,
            charging_status=charging_status,
            station_status=station_status,
            active_faults=active_faults,
            fault_scenario=fault,
            data_source="simulated",
        )

    def generate_batch(
        self,
        timestamp: datetime | None = None,
    ) -> list[TelemetryReading]:
        """Generate one reading for every configured station."""
        recorded_at = timestamp or datetime.now(timezone.utc)
        return [
            self.generate_station_reading(station, timestamp=recorded_at)
            for station in self.stations
        ]

    def tick(self) -> list[TelemetryReading]:
        """Generate one batch and forward it to the configured sink (if any)."""
        readings = self.generate_batch()
        if self._on_batch is not None:
            self._on_batch(readings)
        return readings

    def run_forever(self, max_cycles: int | None = None) -> int:
        """Run the simulation loop until stop() is called or max_cycles completes.

        Uses threading.Event.wait() so stop() interrupts sleep immediately.
        Returns the number of completed cycles.
        """
        self.reset()
        cycles = 0

        logger.info(
            "Starting simulated telemetry engine for %d stations (interval=%.1fs).",
            len(self.stations),
            self.interval_seconds,
        )

        try:
            while not self._stop_event.is_set():
                readings = self.tick()
                cycles += 1

                for reading in readings:
                    logger.info("%s", reading.format_summary())

                if max_cycles is not None and cycles >= max_cycles:
                    break

                self._stop_event.wait(self.interval_seconds)
        finally:
            logger.info("Simulator stopped cleanly after %d cycle(s).", cycles)

        return cycles
