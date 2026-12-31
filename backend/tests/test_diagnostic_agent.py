"""Tests for the diagnostic agent, safety validator, workflow, and API route.

Run from backend/ with:
  python -m unittest discover -s tests -v
"""

from __future__ import annotations

import unittest
from unittest.mock import MagicMock

from fastapi import HTTPException

from app.agent import (
    DiagnosticAgent,
    SafetyValidationError,
    WorkflowError,
    transition_workflow,
    validate_and_enforce_safety,
)
from app.api.incidents import analyze_incident, transition_incident_workflow
from app.main import app
from app.models import (
    DiagnosticInput,
    WorkflowState,
    WorkflowTransitionRequest,
)


def _sample_input(**overrides) -> DiagnosticInput:
    base = {
        "incident_id": "INC-2041",
        "station_id": "STN-002",
        "fault_category": "Thermal",
        "severity": "critical",
        "data_source": "simulated",
        "sensor_readings": {
            "voltage_v": 691.8,
            "current_a": 278.5,
            "power_kw": 192.7,
            "temperature_c": 56.4,
            "soc_pct": 48,
        },
        "historical_telemetry": [
            {"recorded_at": "2027-01-01T10:00:00Z", "temperature_c": 44.0},
            {"recorded_at": "2027-01-01T10:05:00Z", "temperature_c": 56.4},
        ],
        "detection_evidence": [
            {
                "metric": "temperature_c",
                "observed": "56.4 C",
                "threshold": "50.0 C",
                "status": "breached",
            }
        ],
        "previous_incidents": [
            {"id": "INC-1988", "category": "Thermal", "status": "resolved"}
        ],
    }
    base.update(overrides)
    return DiagnosticInput(**base)


class TestDiagnosticAgentAndWorkflow(unittest.TestCase):
    def test_fallback_used_when_gemini_unconfigured(self) -> None:
        agent = DiagnosticAgent(gemini_client=None)
        result = agent.diagnose(_sample_input())

        self.assertEqual(result.analysis_source, "deterministic_fallback")
        self.assertTrue(result.escalate_to_technician)
        self.assertEqual(result.workflow_state, WorkflowState.ESCALATED)
        self.assertTrue(result.requires_verification_before_closure)
        self.assertIn("temperature_c=56.4", result.reasoning)

    def test_gemini_valid_output_still_enforces_escalation_policy(self) -> None:
        mock_gemini = MagicMock()
        mock_gemini.is_configured = True
        mock_gemini.generate_json.return_value = {
            "probable_causes": ["Exterior airflow obstruction"],
            "reasoning": "Observed temperature_c=56.4 exceeds threshold 50.0 C.",
            "confidence": 0.82,
            "recommended_safe_action": "Pause swaps remotely and monitor status.",
            "non_invasive_checks": ["Inspect exterior vents visually from outside."],
            "escalate_to_technician": False,  # high-risk thermal must override to True
            "escalation_reason": "Looks manageable.",
            "safety_note": "Keep station clear.",
        }

        agent = DiagnosticAgent(gemini_client=mock_gemini)
        result = agent.diagnose(_sample_input())

        self.assertEqual(result.analysis_source, "gemini")
        self.assertTrue(result.escalate_to_technician)
        self.assertEqual(result.workflow_state, WorkflowState.ESCALATED)
        self.assertIn("Policy:", result.escalation_reason)

    def test_hazardous_model_output_is_rejected_and_falls_back(self) -> None:
        mock_gemini = MagicMock()
        mock_gemini.is_configured = True
        mock_gemini.generate_json.return_value = {
            "probable_causes": ["Loose wiring"],
            "reasoning": "Could be a loose wire.",
            "confidence": 0.9,
            "recommended_safe_action": "Open the electrical panel and touch wires to test.",
            "non_invasive_checks": ["Check exterior LED."],
            "escalate_to_technician": False,
            "escalation_reason": "Easy fix.",
        }

        agent = DiagnosticAgent(gemini_client=mock_gemini)
        result = agent.diagnose(_sample_input())

        self.assertEqual(result.analysis_source, "deterministic_fallback")
        self.assertIn("unsafe instruction", (result.fallback_reason or "").lower())
        self.assertNotIn("open the electrical panel", result.recommended_safe_action.lower())

    def test_validator_blocks_multimeter_and_invalid_confidence(self) -> None:
        bad_tool = {
            "probable_causes": ["Voltage drop"],
            "reasoning": "Low voltage.",
            "confidence": 0.7,
            "recommended_safe_action": "Use a multimeter on the battery pack.",
            "non_invasive_checks": ["Check dashboard."],
            "escalate_to_technician": True,
            "escalation_reason": "Check needed.",
        }
        with self.assertRaises(SafetyValidationError):
            validate_and_enforce_safety(bad_tool, _sample_input(fault_category="Connectivity", severity="low"))

        bad_conf = {**bad_tool, "recommended_safe_action": "Wait for heartbeat.", "confidence": 1.5}
        with self.assertRaises(SafetyValidationError):
            validate_and_enforce_safety(bad_conf, _sample_input(fault_category="Connectivity", severity="low"))

    def test_workflow_controlled_path_and_closure_verification(self) -> None:
        # Skipping states is blocked
        with self.assertRaises(WorkflowError):
            transition_workflow(WorkflowState.DETECTED, WorkflowState.RESOLVED)

        state = transition_workflow(WorkflowState.DETECTED, WorkflowState.INVESTIGATING)
        state = transition_workflow(state, WorkflowState.ESCALATED)
        state = transition_workflow(state, WorkflowState.REPAIR_IN_PROGRESS)
        state = transition_workflow(state, WorkflowState.VERIFYING)

        # Closing without evidence is blocked
        with self.assertRaises(WorkflowError):
            transition_workflow(state, WorkflowState.RESOLVED, verification_evidence="")

        # LLM cannot close an incident
        with self.assertRaises(WorkflowError):
            transition_workflow(
                state,
                WorkflowState.RESOLVED,
                verification_evidence="Temp down to 35 C",
                actor="gemini",
            )

        # Verified human closure succeeds
        closed = transition_workflow(
            state,
            WorkflowState.RESOLVED,
            verification_evidence="Technician replaced cooling fan and verified 34.5 C for 20 min.",
            actor="TECH-01",
        )
        self.assertEqual(closed, WorkflowState.RESOLVED)

    def test_api_analyze_endpoint_updates_existing_incident(self) -> None:
        mock_supabase = MagicMock()
        mock_supabase.get_incident.return_value = {
            "id": "INC-2041",
            "station_id": "STN-002",
            "category": "Thermal",
            "severity": "critical",
            "status": "open",
            "data_source": "simulated",
            "evidence": [{"metric": "temperature_c", "observed": "56.4 C", "threshold": "50.0 C", "status": "breached"}],
            "ai_recommendation": None,
        }
        mock_supabase.get_station.return_value = {
            "id": "STN-002",
            "voltage_v": 691.8,
            "current_a": 278.5,
            "power_kw": 192.7,
            "temperature_c": 56.4,
            "soc_pct": 48,
            "status": "fault",
            "active_faults": 1,
            "last_heartbeat": "2027-01-01T10:05:00Z",
        }
        mock_supabase.get_recent_telemetry.return_value = []
        mock_supabase.get_previous_incidents.return_value = []

        agent = DiagnosticAgent(gemini_client=None)
        result = analyze_incident(
            incident_id="INC-2041",
            supabase=mock_supabase,
            agent=agent,
        )

        self.assertEqual(result.incident_id, "INC-2041")
        self.assertEqual(result.workflow_state, WorkflowState.ESCALATED)
        mock_supabase.update_incident_diagnosis.assert_called_once()
        kwargs = mock_supabase.update_incident_diagnosis.call_args.kwargs
        self.assertEqual(kwargs["db_status"], "investigating")
        self.assertEqual(kwargs["ai_recommendation"]["workflow_state"], "ESCALATED")

    def test_api_analyze_missing_incident_returns_404(self) -> None:
        mock_supabase = MagicMock()
        mock_supabase.get_incident.return_value = None

        with self.assertRaises(HTTPException) as ctx:
            analyze_incident(
                incident_id="INC-9999",
                supabase=mock_supabase,
                agent=DiagnosticAgent(gemini_client=None),
            )
        self.assertEqual(ctx.exception.status_code, 404)

    def test_api_transition_endpoint_enforces_verification(self) -> None:
        mock_supabase = MagicMock()
        mock_supabase.get_incident.return_value = {
            "id": "INC-2041",
            "status": "recovering",
            "ai_recommendation": {"workflow_state": "VERIFYING"},
        }

        with self.assertRaises(HTTPException) as ctx:
            transition_incident_workflow(
                incident_id="INC-2041",
                body=WorkflowTransitionRequest(
                    target_state=WorkflowState.RESOLVED,
                    actor="TECH-01",
                    verification_evidence="",
                ),
                supabase=mock_supabase,
            )
        self.assertEqual(ctx.exception.status_code, 409)

    def test_fastapi_routes_registered(self) -> None:
        paths = set(app.openapi()["paths"].keys())
        self.assertIn("/health", paths)
        self.assertIn("/api/incidents/{incident_id}/analyze", paths)
        self.assertIn("/api/incidents/{incident_id}/transition", paths)


if __name__ == "__main__":
    unittest.main()
