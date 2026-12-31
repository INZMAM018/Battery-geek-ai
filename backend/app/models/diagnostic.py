"""Models for the Battery-geek AI diagnostic agent and controlled workflow."""

from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum
from typing import Any

from pydantic import BaseModel, Field


class WorkflowState(str, Enum):
    """Controlled incident recovery workflow states.

    Required path:
    DETECTED -> INVESTIGATING -> ESCALATED -> REPAIR_IN_PROGRESS -> VERIFYING -> RESOLVED
    Unresolved incidents may remain open at any non-terminal state.
    """

    DETECTED = "DETECTED"
    INVESTIGATING = "INVESTIGATING"
    ESCALATED = "ESCALATED"
    REPAIR_IN_PROGRESS = "REPAIR_IN_PROGRESS"
    VERIFYING = "VERIFYING"
    RESOLVED = "RESOLVED"


class DiagnosticInput(BaseModel):
    """Structured evidence passed into the diagnostic and recovery agent."""

    incident_id: str | None = None
    station_id: str
    fault_category: str
    severity: str = "medium"
    data_source: str = "simulated"
    sensor_readings: dict[str, Any] = Field(default_factory=dict)
    historical_telemetry: list[dict[str, Any]] = Field(default_factory=list)
    detection_evidence: list[dict[str, Any]] = Field(default_factory=list)
    previous_incidents: list[dict[str, Any]] = Field(default_factory=list)


class DiagnosticResult(BaseModel):
    """Validated structured JSON output produced by the diagnostic agent."""

    incident_id: str | None = None
    station_id: str
    fault_category: str
    data_source: str = "simulated"
    analysis_source: str  # "gemini" or "deterministic_fallback"
    fallback_reason: str | None = None
    probable_causes: list[str]
    reasoning: str
    confidence: float = Field(ge=0.0, le=1.0)
    confidence_label: str  # "low" | "medium" | "high"
    recommended_safe_action: str
    non_invasive_checks: list[str]
    escalate_to_technician: bool
    escalation_reason: str
    workflow_state: WorkflowState
    requires_verification_before_closure: bool = True
    safety_note: str
    analyzed_at: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )

    def to_ai_recommendation_json(self) -> dict[str, Any]:
        """Serialize in a shape compatible with public.incidents.ai_recommendation."""
        return {
            "isDemoPlaceholder": False,
            "analysis_source": self.analysis_source,
            "fallback_reason": self.fallback_reason,
            "summary": self.reasoning,
            "likelyRootCause": self.probable_causes[0]
            if self.probable_causes
            else "Unknown fault cause",
            "probable_causes": self.probable_causes,
            "confidence": self.confidence,
            "confidenceLabel": self.confidence_label,
            "recommended_safe_action": self.recommended_safe_action,
            "recoverySteps": self.non_invasive_checks,
            "escalate_to_technician": self.escalate_to_technician,
            "escalation_reason": self.escalation_reason,
            "workflow_state": self.workflow_state.value,
            "requires_verification_before_closure": True,
            "safetyNote": self.safety_note,
            "analyzed_at": self.analyzed_at,
        }


class WorkflowTransitionRequest(BaseModel):
    """Request body for moving an incident through the controlled workflow."""

    target_state: WorkflowState
    actor: str = "operator"
    verification_evidence: str | None = None
    notes: str | None = None


class WorkflowTransitionResponse(BaseModel):
    """Response returned after a validated workflow state transition."""

    incident_id: str
    previous_state: WorkflowState
    new_state: WorkflowState
    db_status: str
    verified: bool
    notes: str | None = None
    updated_at: str
