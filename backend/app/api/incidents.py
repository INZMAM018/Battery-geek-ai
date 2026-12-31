"""Incident diagnostic and controlled workflow API endpoints."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException

from app.agent import (
    DiagnosticAgent,
    GeminiClient,
    WorkflowError,
    resolve_current_workflow_state,
    transition_workflow,
    workflow_state_to_db_status,
)
from app.models import (
    DiagnosticInput,
    DiagnosticResult,
    WorkflowState,
    WorkflowTransitionRequest,
    WorkflowTransitionResponse,
)
from app.services import BackendConfig, SupabaseService, load_config

router = APIRouter(prefix="/api/incidents", tags=["incidents"])


def get_config() -> BackendConfig:
    return load_config()


def get_supabase_service(
    config: BackendConfig = Depends(get_config),
) -> SupabaseService:
    if not config.is_supabase_configured:
        raise HTTPException(
            status_code=503,
            detail="Supabase credentials are not configured in backend/.env.",
        )
    return SupabaseService(config)


def get_diagnostic_agent(
    config: BackendConfig = Depends(get_config),
) -> DiagnosticAgent:
    gemini_client = GeminiClient(config) if config.is_gemini_configured else None
    return DiagnosticAgent(gemini_client=gemini_client)


def _extract_sensor_readings(station: dict[str, Any] | None) -> dict[str, Any]:
    if not station:
        return {}
    return {
        "voltage_v": station.get("voltage_v"),
        "current_a": station.get("current_a"),
        "power_kw": station.get("power_kw"),
        "temperature_c": station.get("temperature_c"),
        "soc_pct": station.get("soc_pct"),
        "status": station.get("status"),
        "active_faults": station.get("active_faults"),
        "last_heartbeat": station.get("last_heartbeat"),
    }


@router.post("/{incident_id}/analyze", response_model=DiagnosticResult)
def analyze_incident(
    incident_id: str,
    supabase: SupabaseService = Depends(get_supabase_service),
    agent: DiagnosticAgent = Depends(get_diagnostic_agent),
) -> DiagnosticResult:
    """Run the Battery-geek AI diagnostic agent on an existing incident.

    Never invents sensor readings, never closes an incident, and falls back to
    deterministic safe guidance if Gemini is unavailable or fails safety checks.
    """
    incident = supabase.get_incident(incident_id)
    if incident is None:
        raise HTTPException(
            status_code=404,
            detail=f"Incident '{incident_id}' was not found.",
        )

    current_state = resolve_current_workflow_state(incident)
    if current_state is WorkflowState.RESOLVED:
        raise HTTPException(
            status_code=409,
            detail=f"Incident '{incident_id}' is already RESOLVED and cannot be re-opened by diagnosis.",
        )

    station_id = str(incident["station_id"])
    station = supabase.get_station(station_id)
    historical_telemetry = supabase.get_recent_telemetry(station_id, limit=20)
    previous_incidents = supabase.get_previous_incidents(
        station_id, exclude_incident_id=incident_id, limit=10
    )

    evidence = incident.get("evidence")
    detection_evidence = evidence if isinstance(evidence, list) else []

    payload_input = DiagnosticInput(
        incident_id=incident_id,
        station_id=station_id,
        fault_category=str(incident.get("category", "Unknown")),
        severity=str(incident.get("severity", "medium")),
        data_source=str(incident.get("data_source", "simulated")),
        sensor_readings=_extract_sensor_readings(station),
        historical_telemetry=historical_telemetry,
        detection_evidence=detection_evidence,
        previous_incidents=previous_incidents,
    )

    result = agent.diagnose(payload_input)

    # Enforce controlled forward transitions without regressing active repairs.
    if current_state is WorkflowState.DETECTED:
        next_state = transition_workflow(current_state, WorkflowState.INVESTIGATING)
        if result.escalate_to_technician:
            next_state = transition_workflow(next_state, WorkflowState.ESCALATED)
    elif (
        current_state is WorkflowState.INVESTIGATING
        and result.escalate_to_technician
    ):
        next_state = transition_workflow(current_state, WorkflowState.ESCALATED)
    else:
        next_state = current_state

    result = result.model_copy(update={"workflow_state": next_state})
    db_status = workflow_state_to_db_status(next_state)

    supabase.update_incident_diagnosis(
        incident_id=incident_id,
        db_status=db_status,
        ai_recommendation=result.to_ai_recommendation_json(),
    )

    return result


@router.post("/{incident_id}/transition", response_model=WorkflowTransitionResponse)
def transition_incident_workflow(
    incident_id: str,
    body: WorkflowTransitionRequest,
    supabase: SupabaseService = Depends(get_supabase_service),
) -> WorkflowTransitionResponse:
    """Advance an incident through the controlled recovery workflow."""
    incident = supabase.get_incident(incident_id)
    if incident is None:
        raise HTTPException(
            status_code=404,
            detail=f"Incident '{incident_id}' was not found.",
        )

    current_state = resolve_current_workflow_state(incident)
    try:
        new_state = transition_workflow(
            current=current_state,
            target=body.target_state,
            verification_evidence=body.verification_evidence,
            actor=body.actor,
        )
    except WorkflowError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc

    updated_at = datetime.now(timezone.utc).isoformat()
    ai_rec = incident.get("ai_recommendation")
    merged_rec = dict(ai_rec) if isinstance(ai_rec, dict) else {}
    merged_rec["workflow_state"] = new_state.value
    merged_rec["last_transition_actor"] = body.actor
    merged_rec["last_transition_at"] = updated_at
    if body.notes:
        merged_rec["last_transition_notes"] = body.notes
    if new_state is WorkflowState.RESOLVED and body.verification_evidence:
        merged_rec["verification_evidence"] = body.verification_evidence.strip()

    db_status = workflow_state_to_db_status(new_state)
    supabase.update_incident_diagnosis(
        incident_id=incident_id,
        db_status=db_status,
        ai_recommendation=merged_rec,
    )

    return WorkflowTransitionResponse(
        incident_id=incident_id,
        previous_state=current_state,
        new_state=new_state,
        db_status=db_status,
        verified=new_state is WorkflowState.RESOLVED,
        notes=body.notes,
        updated_at=updated_at,
    )
