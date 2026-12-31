"""Minimal Gemini REST API client reading GEMINI_API_KEY from environment."""

from __future__ import annotations

import json
import re
from typing import Any

import requests

from app.services.config import BackendConfig

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"


class GeminiClientError(RuntimeError):
    """Raised when the Gemini API cannot be reached or returns invalid JSON."""


class GeminiClient:
    """Calls Gemini generateContent over HTTPS without heavy SDK dependencies."""

    def __init__(
        self,
        config: BackendConfig,
        session: requests.Session | None = None,
    ) -> None:
        self._api_key = config.gemini_api_key
        self._model = config.gemini_model
        self._timeout = config.request_timeout_seconds
        self._session = session or requests.Session()

    @property
    def is_configured(self) -> bool:
        return bool(self._api_key)

    def generate_json(self, system_prompt: str, user_prompt: str) -> dict[str, Any]:
        """Request a strict JSON object response from Gemini."""
        if not self.is_configured:
            raise GeminiClientError("GEMINI_API_KEY is not configured.")

        url = f"{GEMINI_API_BASE}/{self._model}:generateContent"
        headers = {
            "Content-Type": "application/json",
            "x-goog-api-key": self._api_key,
        }
        body = {
            "system_instruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": {
                "temperature": 0.2,
                "responseMimeType": "application/json",
            },
        }

        try:
            response = self._session.post(
                url,
                headers=headers,
                json=body,
                timeout=self._timeout,
            )
        except requests.RequestException as exc:
            raise GeminiClientError(f"Gemini request failed: {exc}") from exc

        if not response.ok:
            raise GeminiClientError(
                f"Gemini API returned HTTP {response.status_code}: {response.text[:300]}"
            )

        try:
            payload = response.json()
            text = payload["candidates"][0]["content"]["parts"][0]["text"]
        except (KeyError, IndexError, TypeError, ValueError) as exc:
            raise GeminiClientError(
                "Gemini API response did not contain candidate text."
            ) from exc

        return _extract_json_object(text)


def _extract_json_object(text: str) -> dict[str, Any]:
    """Parse JSON safely, stripping markdown fences if a model adds them."""
    cleaned = text.strip()
    fence_match = re.search(r"```(?:json)?\s*(.*?)\s*```", cleaned, re.DOTALL)
    if fence_match:
        cleaned = fence_match.group(1).strip()

    try:
        parsed = json.loads(cleaned)
    except json.JSONDecodeError as exc:
        raise GeminiClientError(f"Gemini returned invalid JSON: {exc}") from exc

    if not isinstance(parsed, dict):
        raise GeminiClientError("Gemini JSON output must be an object.")
    return parsed
