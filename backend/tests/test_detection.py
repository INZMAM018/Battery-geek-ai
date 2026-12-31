"""Unit tests for anomaly detection and duplicate-incident prevention.

Run from backend/ with:
  python -m unittest discover -s tests -v
"""

from __future__ import annotations

import random
import unittest
from datetime import datetime, timezone

from app.detection import AnomalyDetector, IncidentCreator
from app.models import (
    ChargingStatus,
    FaultScenario,
    PowerStatus,
    StationStatus,
    TelemetryReading,
)
from app.simulator import DEFAULT_STATIONS, FaultInjector, TelemetrySimulator


class FakeIncidentStore:
    """In-memory stub matching IncidentStore for deterministic tests."""

    def __init__(self, initial: list[dict] | None = None) -> None:
        self.rows: list[dict] = list(initial or [])

    def get_open_incidents(self) -> list[dict]:
        return [row for row in self.rows if row.get("status") != "resolved"]

    def create_incident(self, incident_row: dict) -> dict:
        self.rows.append(incident_row)
        return incident_row


class TestAnomalyDetection(unittest.TestCase):
    def test_normal_readings_produce_no_anomalies(self) -> None:
        simulator = TelemetrySimulator(rng=random.Random(10))
        detector = AnomalyDetector()

        readings = simulator.generate_batch()
        self.assertEqual(detector.detect_batch(readings), [])

    def test_detects_all_four_simulator_fault_scenarios(self) -> None:
        detector = AnomalyDetector()
        expected_categories = {
            FaultScenario.POWER_INTERRUPTION: "Voltage",
            FaultScenario.CHARGER_MALFUNCTION: "Current",
            FaultScenario.ABNORMAL_TEMPERATURE: "Thermal",
            FaultScenario.CHARGING_FAILURE: "BMS",
        }

        for scenario, expected_category in expected_categories.items():
            with self.subTest(scenario=scenario.value):
                injector = FaultInjector(rng=random.Random(7))
                injector.inject("STN-002", scenario, duration_cycles=1)
                simulator = TelemetrySimulator(
                    fault_injector=injector,
                    rng=random.Random(7),
                )
                faulted = [
                    r for r in simulator.generate_batch() if r.station.id == "STN-002"
                ]
                anomalies = detector.detect_batch(faulted)

                categories = {a.category for a in anomalies}
                self.assertIn(expected_category, categories)
                for anomaly in anomalies:
                    self.assertEqual(anomaly.data_source, "simulated")
                    self.assertTrue(len(anomaly.evidence) >= 1)

    def test_incident_row_matches_supabase_schema(self) -> None:
        reading = TelemetryReading(
            station=DEFAULT_STATIONS[1],
            recorded_at=datetime(2027, 1, 1, 12, 0, 0, tzinfo=timezone.utc),
            voltage_v=712.0,
            current_a=150.0,
            power_kw=106.8,
            temperature_c=61.5,
            soc_pct=55,
            power_status=PowerStatus.DEGRADED,
            charging_status=ChargingStatus.THROTTLED,
            station_status=StationStatus.FAULT,
            active_faults=1,
            fault_scenario=FaultScenario.ABNORMAL_TEMPERATURE,
        )
        anomaly = AnomalyDetector().detect(reading)[0]
        row = anomaly.to_incident_row("INC-TEST-001")

        expected_keys = {
            "id",
            "station_id",
            "title",
            "category",
            "severity",
            "status",
            "data_source",
            "summary",
            "evidence",
            "ai_recommendation",
            "detected_at",
            "updated_at",
        }
        self.assertEqual(set(row.keys()), expected_keys)
        self.assertEqual(row["status"], "open")
        self.assertEqual(row["severity"], "critical")
        self.assertEqual(row["ai_recommendation"]["workflow_state"], "DETECTED")

    def test_prevents_duplicate_open_incidents(self) -> None:
        store = FakeIncidentStore()
        creator = IncidentCreator(store=store)

        injector = FaultInjector(rng=random.Random(9))
        injector.inject("STN-002", FaultScenario.ABNORMAL_TEMPERATURE, duration_cycles=2)
        simulator = TelemetrySimulator(fault_injector=injector, rng=random.Random(9))

        first_created = creator.process_batch(simulator.generate_batch())
        second_created = creator.process_batch(simulator.generate_batch())

        self.assertEqual(len(first_created), 1)
        self.assertEqual(len(second_created), 0)
        self.assertEqual(len(store.rows), 1)

    def test_creates_new_incident_after_previous_is_resolved(self) -> None:
        store = FakeIncidentStore(
            initial=[
                {
                    "id": "INC-OLD",
                    "station_id": "STN-002",
                    "category": "Thermal",
                    "status": "resolved",
                }
            ]
        )
        creator = IncidentCreator(store=store)

        injector = FaultInjector(rng=random.Random(9))
        injector.inject("STN-002", FaultScenario.ABNORMAL_TEMPERATURE, duration_cycles=1)
        simulator = TelemetrySimulator(fault_injector=injector, rng=random.Random(9))

        created = creator.process_batch(simulator.generate_batch())

        self.assertEqual(len(created), 1)
        self.assertEqual(created[0]["station_id"], "STN-002")
        self.assertEqual(created[0]["category"], "Thermal")


if __name__ == "__main__":
    unittest.main()
