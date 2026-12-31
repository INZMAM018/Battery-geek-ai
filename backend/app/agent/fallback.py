"""Deterministic safe diagnostic fallback when Gemini is unavailable."""

from __future__ import annotations

from app.agent.validator import validate_and_enforce_safety
from app.models import DiagnosticInput, DiagnosticResult


def build_fallback_diagnosis(
    payload_input: DiagnosticInput,
    reason: str,
) -> DiagnosticResult:
    """Produce a safe, evidence-grounded diagnosis without calling an LLM."""
    category = payload_input.fault_category.strip().lower()
    readings = payload_input.sensor_readings
    evidence_count = len(payload_input.detection_evidence)
    prior_count = len(payload_input.previous_incidents)

    observed_parts: list[str] = []
    for key in ("voltage_v", "current_a", "power_kw", "temperature_c", "soc_pct"):
        if key in readings and readings[key] is not None:
            observed_parts.append(f"{key}={readings[key]}")
    observed_summary = (
        ", ".join(observed_parts) if observed_parts else "no current sensor readings provided"
    )

    if category == "thermal":
        probable_causes = [
            "Blocked exterior ventilation or elevated ambient temperature around the station.",
            "Cooling system degradation or sustained high charging load.",
        ]
        recommended_action = (
            "Pause new battery swaps remotely, keep the station clear of obstructions, "
            "and dispatch a qualified technician to inspect cooling performance."
        )
        checks = [
            "From outside the station only, confirm exterior air vents are not blocked by debris or vehicles.",
            "Confirm ambient shelter conditions and avoid placing batteries near direct heat sources.",
            "Check the external status indicator display and dashboard temperature trend.",
        ]
        confidence = 0.62
        escalate = True
        escalation_reason = (
            "Elevated thermal conditions carry overheating risk and require a qualified technician."
        )
    elif category == "voltage":
        probable_causes = [
            "Upstream grid power dip, outage, or unstable site supply.",
            "Power conversion fault requiring qualified electrical inspection.",
        ]
        recommended_action = (
            "Keep the station paused from service until a qualified technician verifies "
            "power stability."
        )
        checks = [
            "Check from the dashboard whether other nearby site equipment reports a power outage.",
            "Observe the exterior status LEDs only without touching cables or opening enclosures.",
            "Report any visible external power-indicator warning state to the support team.",
        ]
        confidence = 0.58
        escalate = True
        escalation_reason = (
            "Voltage anomalies require qualified electrical diagnosis; do not perform internal checks."
        )
    elif category == "current":
        probable_causes = [
            "Abnormal load demand or charger regulation drift.",
            "Faulty charging bay control module requiring technician diagnostics.",
        ]
        recommended_action = (
            "Pause affected charging bays from the dashboard and escalate to a qualified technician."
        )
        checks = [
            "Verify externally that no damaged connector or stalled swap alert is displayed on screen.",
            "Check dashboard telemetry history to note whether current spikes repeat across cycles.",
            "Keep customers away from affected bays until cleared by a technician.",
        ]
        confidence = 0.55
        escalate = True
        escalation_reason = (
            "Overcurrent or irregular current draw is potentially hazardous and requires technician review."
        )
    elif category == "bms":
        probable_causes = [
            "Battery management system protection trip or sensor disagreement.",
            "Pack balancing or communication fault inside a battery slot.",
        ]
        recommended_action = (
            "Do not force-resume the station. Escalate to a qualified technician with the fault evidence."
        )
        checks = [
            "Confirm the station status screen error message from outside the enclosure.",
            "Record the exact station ID and timestamp shown on the dashboard.",
            "Wait for a qualified technician to inspect and verify safe operation.",
        ]
        confidence = 0.5
        escalate = True
        escalation_reason = (
            "BMS protection events can indicate unsafe battery states and must be escalated."
        )
    elif category == "connectivity":
        probable_causes = [
            "Temporary cellular/network dropout or local router interruption.",
            "Telemetry reporting delay between station controller and backend.",
        ]
        recommended_action = (
            "Monitor telemetry recovery and verify local site internet availability non-invasively; "
            "escalate if heartbeats remain absent."
        )
        checks = [
            "Check whether the site's external Wi-Fi or broadband indicator shows connectivity.",
            "Verify on the dashboard whether nearby stations are still reporting heartbeats.",
            "Wait 2-3 reporting cycles to confirm whether telemetry resumes before escalating.",
        ]
        confidence = 0.68
        escalate = False
        escalation_reason = (
            "Non-invasive network check may be attempted first; escalate if offline status persists."
        )
    else:
        probable_causes = [
            "Uncategorized anomaly requiring manual review of telemetry evidence.",
            "Intermittent station fault or sensor reading deviation.",
        ]
        recommended_action = (
            "Keep the incident open in escalated review and dispatch a qualified technician."
        )
        checks = [
            "Observe the station screen and exterior indicator lights from outside only.",
            "Document the incident ID, station ID, and observed time on the ticket.",
            "Keep the station paused if any warning indicator remains active.",
        ]
        confidence = 0.45
        escalate = True
        escalation_reason = (
            "Uncertain fault category requires qualified technician assessment."
        )

    reasoning = (
        f"Deterministic fallback analysis for {payload_input.station_id} "
        f"(category={payload_input.fault_category}, severity={payload_input.severity}). "
        f"Observed readings: {observed_summary}. "
        f"Evidence items reviewed: {evidence_count}. "
        f"Prior incidents reviewed: {prior_count}. "
        "Fallback mode was used because live AI output was unavailable or failed safety validation."
    )

    raw = {
        "probable_causes": probable_causes,
        "reasoning": reasoning,
        "confidence": confidence,
        "recommended_safe_action": recommended_action,
        "non_invasive_checks": checks,
        "escalate_to_technician": escalate,
        "escalation_reason": escalation_reason,
    }

    return validate_and_enforce_safety(
        raw_output=raw,
        payload_input=payload_input,
        analysis_source="deterministic_fallback",
        fallback_reason=reason,
    )
