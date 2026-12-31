"""Simple tests for the simulated IoT telemetry engine.

Run from backend/ with:
  python -m unittest discover -s tests -v
"""

from __future__ import annotations

import random
import threading
import unittest
from datetime import datetime, timezone
from unittest.mock import MagicMock

from app.models import (
    ChargingStatus,
    FaultScenario,
    PowerStatus,
    StationStatus,
)
from app.services.config import BackendConfig
from app.services.supabase_service import SupabaseService
from app.simulator import DEFAULT_STATIONS, FaultInjector, TelemetrySimulator


class TestTelemetrySimulator(unittest.TestCase):
    def test_generates_five_simulated_station_readings(self) -> None:
        simulator = TelemetrySimulator(rng=random.Random(42))
        now = datetime(2027, 1, 1, 12, 0, 0, tzinfo=timezone.utc)

        readings = simulator.generate_batch(timestamp=now)

        self.assertEqual(len(readings), 5)
        self.assertEqual([r.station.id for r in readings], [s.id for s in DEFAULT_STATIONS])
        for reading in readings:
            self.assertEqual(reading.data_source, "simulated")
            self.assertEqual(reading.recorded_at, now)
            self.assertEqual(reading.station_status, StationStatus.ONLINE)
            self.assertEqual(reading.power_status, PowerStatus.NORMAL)
            self.assertGreater(reading.voltage_v, 700.0)
            self.assertGreaterEqual(reading.soc_pct, 0)
            self.assertLessEqual(reading.soc_pct, 100)

    def test_all_four_fault_scenarios(self) -> None:
        cases = [
            (
                FaultScenario.POWER_INTERRUPTION,
                PowerStatus.OFFLINE,
                ChargingStatus.STOPPED,
            ),
            (
                FaultScenario.CHARGER_MALFUNCTION,
                PowerStatus.DEGRADED,
                ChargingStatus.FAILED,
            ),
            (
                FaultScenario.ABNORMAL_TEMPERATURE,
                PowerStatus.DEGRADED,
                ChargingStatus.THROTTLED,
            ),
            (
                FaultScenario.CHARGING_FAILURE,
                PowerStatus.NORMAL,
                ChargingStatus.FAILED,
            ),
        ]

        for scenario, expected_power, expected_charging in cases:
            with self.subTest(scenario=scenario.value):
                injector = FaultInjector(rng=random.Random(7))
                injector.inject("STN-002", scenario, duration_cycles=1)
                simulator = TelemetrySimulator(
                    fault_injector=injector,
                    rng=random.Random(7),
                )

                readings = {r.station.id: r for r in simulator.generate_batch()}
                faulted = readings["STN-002"]

                self.assertEqual(faulted.fault_scenario, scenario)
                self.assertEqual(faulted.power_status, expected_power)
                self.assertEqual(faulted.charging_status, expected_charging)
                self.assertEqual(faulted.active_faults, 1)

                if scenario is FaultScenario.POWER_INTERRUPTION:
                    self.assertEqual(faulted.power_kw, 0.0)
                if scenario is FaultScenario.ABNORMAL_TEMPERATURE:
                    self.assertGreaterEqual(faulted.temperature_c, 53.0)

                # After 1 cycle, fault auto-clears back to normal.
                next_readings = {r.station.id: r for r in simulator.generate_batch()}
                self.assertIsNone(next_readings["STN-002"].fault_scenario)
                self.assertEqual(next_readings["STN-002"].station_status, StationStatus.ONLINE)

    def test_schema_payloads_match_existing_tables(self) -> None:
        simulator = TelemetrySimulator(rng=random.Random(1))
        reading = simulator.generate_batch()[0]

        station_row = reading.to_station_row()
        telemetry_row = reading.to_telemetry_row()

        expected_station_keys = {
            "id",
            "name",
            "region",
            "address",
            "status",
            "data_source",
            "voltage_v",
            "current_a",
            "power_kw",
            "temperature_c",
            "soc_pct",
            "uptime_pct",
            "active_faults",
            "charger_count",
            "firmware_version",
            "last_heartbeat",
            "updated_at",
        }
        expected_telemetry_keys = {
            "station_id",
            "data_source",
            "power_kw",
            "voltage_v",
            "current_a",
            "temperature_c",
            "soc_pct",
            "recorded_at",
        }

        self.assertEqual(set(station_row.keys()), expected_station_keys)
        self.assertEqual(set(telemetry_row.keys()), expected_telemetry_keys)
        self.assertEqual(station_row["data_source"], "simulated")
        self.assertEqual(telemetry_row["data_source"], "simulated")

    def test_starts_and_stops_cleanly(self) -> None:
        batches: list[int] = []
        simulator = TelemetrySimulator(
            interval_seconds=10.0,
            on_batch=lambda rows: batches.append(len(rows)),
            rng=random.Random(3),
        )

        # Stop shortly after the first cycle starts so we verify immediate exit.
        timer = threading.Timer(0.05, simulator.stop)
        timer.start()
        try:
            cycles = simulator.run_forever()
        finally:
            timer.cancel()

        self.assertEqual(cycles, 1)
        self.assertEqual(batches, [5])
        self.assertFalse(simulator.is_running)

    def test_supabase_service_posts_stations_then_telemetry(self) -> None:
        mock_session = MagicMock()
        ok_response = MagicMock(ok=True, status_code=201, text="")
        mock_session.post.return_value = ok_response

        config = BackendConfig(
            supabase_url="https://example.supabase.co",
            supabase_key="eyJ-placeholder-test-token",
        )
        service = SupabaseService(config=config, session=mock_session)
        readings = TelemetrySimulator(rng=random.Random(5)).generate_batch()

        service.save_batch(readings)

        self.assertEqual(mock_session.post.call_count, 2)
        first_url = mock_session.post.call_args_list[0].args[0]
        second_url = mock_session.post.call_args_list[1].args[0]
        self.assertTrue(first_url.endswith("/rest/v1/stations?on_conflict=id"))
        self.assertTrue(second_url.endswith("/rest/v1/telemetry"))


if __name__ == "__main__":
    unittest.main()
