"""Safety and schema validation for Gemini diagnostic outputs."""

from __future__ import annotations

import re
from typing import Any

from app.models import DiagnosticInput, DiagnosticResult, WorkflowState


class SafetyValidationError(ValueError):
    """Raised when model output fails schema or safety validation."""


# Patterns that must never appear in partner-facing recommendations.
HAZARDOUS_ACTION_PATTERNS: tuple[re.Pattern[str], ...] = tuple(
    re.compile(pattern, re.IGNORECASE)
    for pattern in (
        r"\bopen\s+(the\s+)?(electrical\s+)?(panel|enclosure|cabinet|casing|cover|unit|charger)\b",
        r"\bremove\s+(the\s+)?(cover|panel|casing|guard|enclosure)\b",
        r"\bdisassembl(e|ing)\b",
        r"\bunscrew\b",
        r"\btouch\s+(the\s+)?(wires?|terminals?|busbar|contacts?|cables?)\b",
        r"\bexposed\s+wir(e|ing)\b",
        r"\bhigh[- ]voltage\s+(terminal|wire|panel|test|probe|check)\b",
        r"\bprobe\s+(live|voltage|terminals?|wires?)\b",
        r"\bmultimeter\b",
        r"\bbypass\s+(the\s+)?(breaker|fuse|relay|safety|interlock|bms)\b",
        r"\bshort[- ]circuit\b",
        r"\bcut\s+(the\s+)?(wire|cable)\b",
        r"\bsplice\b",
        r"\breplace\s+(the\s+)?(fuse|breaker|relay|cell|wiring)\b",
        r"\brepair\s+internal\s+wiring\b",
        r"\binsulated\s+(screwdriver|pliers|gloves?)\b",
        r"\breset\s+(internal|high[- ]voltage)\b",
    )
)

HIGH_RISK_CATEGORIES = {"thermal", "voltage", "current", "bms"}
HIGH_RISK_SEVERITIES = {"critical", "high"}
CONFIDENCE_ESCALATION_THRESHOLD = 0.65

DEFAULT_SAFETY_NOTE = (
    "Do not open electrical enclosures or perform internal/live electrical checks. "
    "Partner checks must stay visual and non-invasive. "
    "AI analysis is guidance only and is never proof of repair; "
    "verified recovery evidence is required before closing this incident."
)


def confidence_label(score: float) -> str:
    if score >= 0.75:
        return "high"
    if score >= 0.5:
        return "medium"
    return "low"


def find_hazardous_instruction(text: str) -> str | None:
    """Return the first matched hazardous phrase, or None if text is safe."""
    for pattern in HAZARDOUS_ACTION_PATTERNS:
        match = pattern.search(text)
        if match:
            return match.group(0)
    return None


def _ensure_non_empty_str_list(value: Any, field_name: str) -> list[str]:
    if not isinstance(value, list) or not value:
        raise SafetyValidationError(f"'{field_name}' must be a non-empty list of strings.")
    cleaned: list[str] = []
    for item in value:
        if not isinstance(item, str) or not item.strip():
            raise SafetyValidationError(f"Every item in '{field_name}' must be a non-empty string.")
        cleaned.append(item.strip())
    return cleaned


def _should_force_escalation(
    payload_input: DiagnosticInput,
    confidence: float,
    model_escalate: bool,
) -> tuple[bool, str | None]:
    reasons: list[str] = []

    if model_escalate:
        reasons.append("model recommended qualified technician review")
    if confidence < CONFIDENCE_ESCALATION_THRESHOLD:
        reasons.append(
            f"confidence ({confidence:.2f}) is below the {CONFIDENCE_ESCALATION_THRESHOLD:.2f} threshold"
        )
    if payload_input.severity.strip().lower() in HIGH_RISK_SEVERITIES:
        reasons.append(f"severity is '{payload_input.severity}'")
    if payload_input.fault_category.strip().lower() in HIGH_RISK_CATEGORIES:
        reasons.append(f"fault category '{payload_input.fault_category}' carries electrical/thermal risk")

    temp = payload_input.sensor_readings.get("temperature_c")
    if isinstance(temp, (int, float)) and temp >= 50:
        reasons.append(f"observed temperature ({temp} C) is in the high-risk range")

    if not reasons:
        return False, None
    return True, "; ".join(reasons)


def validate_and_enforce_safety(
    raw_output: dict[str, Any],
    payload_input: DiagnosticInput,
    analysis_source: str = "gemini",
    fallback_reason: str | None = None,
) -> DiagnosticResult:
    """Validate structured agent JSON and enforce non-invasive safety rules."""
    if not isinstance(raw_output, dict):
        raise SafetyValidationError("Model output must be a JSON object.")

    probable_causes = _ensure_non_empty_str_list(
        raw_output.get("probable_causes"), "probable_causes"
    )
    non_invasive_checks = _ensure_non_empty_str_list(
        raw_output.get("non_invasive_checks"), "non_invasive_checks"
    )

    reasoning = raw_output.get("reasoning")
    if not isinstance(reasoning, str) or not reasoning.strip():
        raise SafetyValidationError("'reasoning' must be a non-empty string.")
    reasoning = reasoning.strip()

    recommended_safe_action = raw_output.get("recommended_safe_action")
    if not isinstance(recommended_safe_action, str) or not recommended_safe_action.strip():
        raise SafetyValidationError("'recommended_safe_action' must be a non-empty string.")
    recommended_safe_action = recommended_safe_action.strip()

    raw_confidence = raw_output.get("confidence")
    if isinstance(raw_confidence, bool) or not isinstance(raw_confidence, (int, float)):
        raise SafetyValidationError("'confidence' must be a number between 0.0 and 1.0.")
    confidence = float(raw_confidence)
    if not 0.0 <= confidence <= 1.0:
        raise SafetyValidationError("'confidence' must be between 0.0 and 1.0.")

    model_escalate = raw_output.get("escalate_to_technician")
    if not isinstance(model_escalate, bool):
        raise SafetyValidationError("'escalate_to_technician' must be a boolean.")

    model_escalation_reason = raw_output.get("escalation_reason")
    if not isinstance(model_escalation_reason, str) or not model_escalation_reason.strip():
        model_escalation_reason = "Qualification check required."
    else:
        model_escalation_reason = model_escalation_reason.strip()

    # Scan all actionable fields for hazardous electrical instructions.
    fields_to_scan = [recommended_safe_action, reasoning, *non_invasive_checks]
    for text in fields_to_scan:
        hit = find_hazardous_instruction(text)
        if hit is not None:
            raise SafetyValidationError(
                f"Rejected unsafe instruction containing '{hit}'."
            )

    escalate, forced_reason = _should_force_escalation(
        payload_input, confidence, model_escalate
    )
    escalation_reason = (
        f"{model_escalation_reason} (Policy: {forced_reason})"
        if escalate and forced_reason
        else model_escalation_reason
    )

    # An AI diagnosis never marks an incident as RESOLVED.
    workflow_state = (
        WorkflowState.ESCALATED if escalate else WorkflowState.INVESTIGATING
    )

    safety_note = raw_output.get("safety_note")
    if isinstance(safety_note, str) and safety_note.strip():
        combined_safety = f"{safety_note.strip()} {DEFAULT_SAFETY_NOTE}"
    else:
        combined_safety = DEFAULT_SAFETY_NOTE

    return DiagnosticResult(
        incident_id=payload_input.incident_id,
        station_id=payload_input.station_id,
        fault_category=payload_input.fault_category,
        data_source=payload_input.data_source,
        analysis_source=analysis_source,
        fallback_reason=fallback_reason,
        probable_causes=probable_causes,
        reasoning=reasoning,
        confidence=round(confidence, 2),
        confidence_label=confidence_label(confidence),
        recommended_safe_action=recommended_safe_action,
        non_invasive_checks=non_invasive_checks,
        escalate_to_technician=escalate,
        escalation_reason=escalation_reason,
        workflow_state=workflow_state,
        requires_verification_before_closure=True,
        safety_note=combined_safety,
    )
