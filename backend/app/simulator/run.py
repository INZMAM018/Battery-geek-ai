"""Standalone CLI runner for the Battery-geek AI telemetry simulator.

Examples:
  python -m app.simulator.run --dry-run --cycles 2
  python -m app.simulator.run --inject STN-002:abnormal_temperature --inject-cycles 3
  python -m app.simulator.run   # writes to Supabase every 5s until Ctrl+C
"""

from __future__ import annotations

import argparse
import logging
import signal
from types import FrameType

from app.detection import AnomalyDetector, IncidentCreator
from app.models import FaultScenario
from app.services import SupabaseService, load_config
from app.simulator.engine import DEFAULT_STATIONS, TelemetrySimulator
from app.simulator.fault_injector import FaultInjector


def _parse_injection(raw: str) -> tuple[str, FaultScenario]:
    if ":" not in raw:
        raise argparse.ArgumentTypeError(
            "Expected STATION_ID:FAULT_SCENARIO (e.g. STN-002:abnormal_temperature)."
        )
    station_id, scenario_name = raw.split(":", maxsplit=1)
    try:
        scenario = FaultScenario(scenario_name.strip().lower())
    except ValueError as exc:
        valid = ", ".join(item.value for item in FaultScenario)
        raise argparse.ArgumentTypeError(
            f"Unknown fault '{scenario_name}'. Valid options: {valid}"
        ) from exc
    return station_id.strip().upper(), scenario


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Run the standalone Battery-geek AI simulated telemetry engine."
    )
    parser.add_argument(
        "--interval",
        type=float,
        default=None,
        help="Seconds between readings (defaults to SIMULATOR_INTERVAL_SECONDS or 5).",
    )
    parser.add_argument(
        "--cycles",
        type=int,
        default=None,
        help="Stop automatically after N cycles (default: run until Ctrl+C).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Generate and print telemetry locally without writing to Supabase.",
    )
    parser.add_argument(
        "--fault-probability",
        type=float,
        default=None,
        help="Probability (0.0-1.0) of a random fault per reading.",
    )
    parser.add_argument(
        "--inject",
        action="append",
        type=_parse_injection,
        default=[],
        metavar="STATION:FAULT",
        help="Inject a fault scenario, e.g. --inject STN-002:power_interruption.",
    )
    parser.add_argument(
        "--inject-cycles",
        type=int,
        default=None,
        help="Optional number of cycles before injected faults auto-clear.",
    )
    parser.add_argument(
        "--no-detect",
        action="store_true",
        help="Disable automatic anomaly detection and incident creation.",
    )
    return parser


def main() -> int:
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    args = build_parser().parse_args()

    config = load_config()
    interval = args.interval if args.interval is not None else config.interval_seconds
    fault_prob = (
        args.fault_probability
        if args.fault_probability is not None
        else config.fault_probability
    )

    injector = FaultInjector(fault_probability=fault_prob)
    valid_station_ids = {s.id for s in DEFAULT_STATIONS}
    for station_id, scenario in args.inject:
        if station_id not in valid_station_ids:
            logging.error(
                "Unknown station ID '%s'. Valid IDs: %s",
                station_id,
                ", ".join(sorted(valid_station_ids)),
            )
            return 2
        injector.inject(station_id, scenario, duration_cycles=args.inject_cycles)
        logging.info(
            "Injected fault '%s' on %s (cycles=%s).",
            scenario.value,
            station_id,
            args.inject_cycles if args.inject_cycles is not None else "until stopped",
        )

    detector = AnomalyDetector()
    on_batch = None
    if not args.dry_run:
        if not config.is_supabase_configured:
            logging.error(
                "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. "
                "Create backend/.env from backend/.env.example, or run with --dry-run."
            )
            return 1
        service = SupabaseService(config)
        if args.no_detect:
            on_batch = service.save_batch
        else:
            creator = IncidentCreator(store=service, detector=detector)

            def _save_and_detect(readings) -> None:
                service.save_batch(readings)
                creator.process_batch(readings)

            on_batch = _save_and_detect
    else:
        logging.info("Dry-run mode enabled: telemetry will NOT be sent to Supabase.")
        if not args.no_detect:
            def _dry_detect(readings) -> None:
                for anomaly in detector.detect_batch(readings):
                    logging.info(
                        "  -> DETECTED [%s/%s] %s: %s",
                        anomaly.category,
                        anomaly.severity,
                        anomaly.station_id,
                        anomaly.title,
                    )

            on_batch = _dry_detect

    simulator = TelemetrySimulator(
        interval_seconds=interval,
        fault_injector=injector,
        on_batch=on_batch,
    )

    def _handle_stop(signum: int, _frame: FrameType | None) -> None:
        logging.info("Received signal %s — stopping simulator...", signum)
        simulator.stop()

    signal.signal(signal.SIGINT, _handle_stop)
    signal.signal(signal.SIGTERM, _handle_stop)

    simulator.run_forever(max_cycles=args.cycles)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
