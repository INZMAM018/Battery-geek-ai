"""Domain models for Battery-geek AI telemetry simulation."""

from .diagnostic import (
    DiagnosticInput,
    DiagnosticResult,
    WorkflowState,
    WorkflowTransitionRequest,
    WorkflowTransitionResponse,
)
from .telemetry import (
    ChargingStatus,
    FaultScenario,
    PowerStatus,
    StationConfig,
    StationStatus,
    TelemetryReading,
)

__all__ = [
    "ChargingStatus",
    "DiagnosticInput",
    "DiagnosticResult",
    "FaultScenario",
    "PowerStatus",
    "StationConfig",
    "StationStatus",
    "TelemetryReading",
    "WorkflowState",
    "WorkflowTransitionRequest",
    "WorkflowTransitionResponse",
]
