"""Controlled incident recovery workflow state machine.

Enforces:
DETECTED -> INVESTIGATING -> ESCALATED -> REPAIR_IN_PROGRESS -> VERIFYING -> RESOLVED

Rules:
- Incidents may remain open in any non-terminal state.
- Jumping directly to RESOLVED is blocked.
- Closing (VERIFYING -> RESOLVED) requires non-empty verification evidence.
- An LLM response alone is never accepted as proof of repair.
"""

from __future__ import annotations

from app.models import WorkflowState


class WorkflowError(ValueError):
    """Raised when an incident state transition violates safety rules."""


ALLOWED_TRANSITIONS: dict[WorkflowState, tuple[WorkflowState, ...]] = {
    WorkflowState.DETECTED: (WorkflowState.INVESTIGATING,),
    WorkflowState.INVESTIGATING: (WorkflowState.ESCALATED,),
    WorkflowState.ESCALATED: (WorkflowState.REPAIR_IN_PROGRESS,),
    WorkflowState.REPAIR_IN_PROGRESS: (WorkflowState.VERIFYING,),
    WorkflowState.VERIFYING: (
        WorkflowState.RESOLVED,
        WorkflowState.REPAIR_IN_PROGRESS,  # verification failed, keep open & rework
        WorkflowState.ESCALATED,  # escalate again if issue persists
    ),
    WorkflowState.RESOLVED: (),
}

DB_STATUS_BY_WORKFLOW: dict[WorkflowState, str] = {
    WorkflowState.DETECTED: "open",
    WorkflowState.INVESTIGATING: "investigating",
    WorkflowState.ESCALATED: "investigating",
    WorkflowState.REPAIR_IN_PROGRESS: "recovering",
    WorkflowState.VERIFYING: "recovering",
    WorkflowState.RESOLVED: "resolved",
}


def workflow_state_to_db_status(state: WorkflowState) -> str:
    """Map controlled workflow state to the existing Supabase status column."""
    return DB_STATUS_BY_WORKFLOW[state]


def resolve_current_workflow_state(incident_row: dict) -> WorkflowState:
    """Read workflow state from ai_recommendation or infer from DB status."""
    ai_rec = incident_row.get("ai_recommendation")
    if isinstance(ai_rec, dict):
        raw_state = ai_rec.get("workflow_state")
        if isinstance(raw_state, str):
            try:
                return WorkflowState(raw_state)
            except ValueError:
                pass

    db_status = str(incident_row.get("status", "open")).lower()
    if db_status == "open":
        return WorkflowState.DETECTED
    if db_status == "investigating":
        return WorkflowState.INVESTIGATING
    if db_status == "recovering":
        return WorkflowState.REPAIR_IN_PROGRESS
    if db_status == "resolved":
        return WorkflowState.RESOLVED
    return WorkflowState.DETECTED


def transition_workflow(
    current: WorkflowState,
    target: WorkflowState,
    verification_evidence: str | None = None,
    actor: str = "operator",
) -> WorkflowState:
    """Validate and return the next workflow state."""
    if current == target:
        return current

    allowed = ALLOWED_TRANSITIONS.get(current, ())
    if target not in allowed:
        allowed_text = ", ".join(s.value for s in allowed) or "none (terminal state)"
        raise WorkflowError(
            f"Invalid transition {current.value} -> {target.value}. "
            f"Allowed next state(s): {allowed_text}."
        )

    if target is WorkflowState.RESOLVED:
        evidence_text = (verification_evidence or "").strip()
        if not evidence_text:
            raise WorkflowError(
                "Closing an incident (VERIFYING -> RESOLVED) requires "
                "non-empty verification_evidence proving the station recovered."
            )
        if actor.strip().lower() in {"llm", "gemini", "agent", "ai"}:
            raise WorkflowError(
                "An LLM response cannot close an incident. "
                "Qualified human or verified sensor evidence is required."
            )

    return target
