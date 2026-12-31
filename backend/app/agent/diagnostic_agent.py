"""Battery-geek AI diagnostic and safe recovery agent orchestrator."""

from __future__ import annotations

import json
import logging

from app.agent.fallback import build_fallback_diagnosis
from app.agent.gemini_client import GeminiClient, GeminiClientError
from app.agent.validator import SafetyValidationError, validate_and_enforce_safety
from app.models import DiagnosticInput, DiagnosticResult

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are the Battery-geek AI diagnostic and recovery assistant for battery swapping stations.

Strict safety and honesty rules:
1. Analyze ONLY the structured evidence provided. NEVER invent, guess, or fabricate sensor readings, timestamps, or metrics that are not present in the input.
2. NEVER treat your own analysis as proof of repair. Incidents require human or verified sensor evidence before closure.
3. NEVER recommend opening electrical equipment, removing covers/panels, touching wires/terminals, bypassing safety interlocks/breakers, probing live voltage, using a multimeter, or performing hazardous electrical checks.
4. Any partner checks you recommend MUST be strictly visual and non-invasive (for example: viewing exterior status LEDs, confirming vents are clear from outside, or checking dashboard/app alerts).
5. Always escalate uncertain, thermal, high-voltage, current, BMS, high, or critical faults to a qualified technician.
6. Return ONLY a valid JSON object matching this exact schema:
{
  "probable_causes": ["string", "..."],
  "reasoning": "clear evidence-based explanation referencing only provided inputs",
  "confidence": 0.0,
  "recommended_safe_action": "single concise next safe step",
  "non_invasive_checks": ["string", "..."],
  "escalate_to_technician": true,
  "escalation_reason": "why escalation is or is not needed",
  "safety_note": "brief safety reminder"
}
"""


class DiagnosticAgent:
    """Runs Gemini-assisted diagnosis with strict validation and safe fallback."""

    def __init__(self, gemini_client: GeminiClient | None = None) -> None:
        self._gemini = gemini_client

    def diagnose(self, payload_input: DiagnosticInput) -> DiagnosticResult:
        """Analyze structured incident evidence and return validated JSON."""
        if self._gemini is None or not self._gemini.is_configured:
            return build_fallback_diagnosis(
                payload_input,
                reason="GEMINI_API_KEY is not configured",
            )

        user_prompt = json.dumps(payload_input.model_dump(), indent=2)

        try:
            raw_output = self._gemini.generate_json(SYSTEM_PROMPT, user_prompt)
            return validate_and_enforce_safety(
                raw_output=raw_output,
                payload_input=payload_input,
                analysis_source="gemini",
            )
        except (GeminiClientError, SafetyValidationError) as exc:
            logger.warning(
                "Falling back to deterministic diagnosis for %s: %s",
                payload_input.incident_id or payload_input.station_id,
                exc,
            )
            return build_fallback_diagnosis(payload_input, reason=str(exc))
