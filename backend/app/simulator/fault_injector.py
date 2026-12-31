"""Configurable fault injection for simulated battery swapping stations."""

from __future__ import annotations

import random
from dataclasses import dataclass

from app.models import FaultScenario


@dataclass
class ActiveFault:
    """Tracks a fault injected on a single station."""

    scenario: FaultScenario
    remaining_cycles: int | None = None  # None means active until cleared


class FaultInjector:
    """Manages manual and optional random fault scenarios per station."""

    def __init__(
        self,
        fault_probability: float = 0.0,
        enabled_scenarios: list[FaultScenario] | None = None,
        rng: random.Random | None = None,
    ) -> None:
        if not 0.0 <= fault_probability <= 1.0:
            raise ValueError("fault_probability must be between 0.0 and 1.0.")

        self._fault_probability = fault_probability
        self._scenarios = enabled_scenarios or list(FaultScenario)
        self._rng = rng or random.Random()
        self._active_faults: dict[str, ActiveFault] = {}

    def inject(
        self,
        station_id: str,
        scenario: FaultScenario,
        duration_cycles: int | None = None,
    ) -> None:
        """Inject a fault scenario on a station.

        duration_cycles:
          - positive integer: automatically clears after that many readings.
          - None: stays active until clear(station_id) is called.
        """
        if duration_cycles is not None and duration_cycles <= 0:
            raise ValueError("duration_cycles must be a positive integer or None.")

        self._active_faults[station_id] = ActiveFault(
            scenario=scenario,
            remaining_cycles=duration_cycles,
        )

    def clear(self, station_id: str) -> None:
        """Remove any active fault from the given station."""
        self._active_faults.pop(station_id, None)

    def clear_all(self) -> None:
        """Clear all active faults across all stations."""
        self._active_faults.clear()

    def get_active(self, station_id: str) -> FaultScenario | None:
        """Inspect a station's active fault without consuming a cycle."""
        fault = self._active_faults.get(station_id)
        return fault.scenario if fault else None

    def next_fault(self, station_id: str) -> FaultScenario | None:
        """Return the fault to apply on the current cycle for one station."""
        active = self._active_faults.get(station_id)
        if active is not None:
            scenario = active.scenario
            if active.remaining_cycles is not None:
                active.remaining_cycles -= 1
                if active.remaining_cycles <= 0:
                    self._active_faults.pop(station_id, None)
            return scenario

        if (
            self._fault_probability > 0
            and self._scenarios
            and self._rng.random() < self._fault_probability
        ):
            return self._rng.choice(self._scenarios)

        return None
