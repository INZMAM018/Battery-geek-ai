import type { WorkflowState } from '../types';

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL?.trim() ?? 'http://localhost:8000'
).replace(/\/+$/, '');

export interface DiagnosticApiResponse {
  incident_id: string | null;
  station_id: string;
  fault_category: string;
  data_source: string;
  analysis_source: 'gemini' | 'deterministic_fallback';
  fallback_reason: string | null;
  probable_causes: string[];
  reasoning: string;
  confidence: number;
  confidence_label: string;
  recommended_safe_action: string;
  non_invasive_checks: string[];
  escalate_to_technician: boolean;
  escalation_reason: string;
  workflow_state: WorkflowState;
  requires_verification_before_closure: boolean;
  safety_note: string;
  analyzed_at: string;
}

export interface TransitionApiRequest {
  target_state: WorkflowState;
  actor: string;
  verification_evidence?: string;
  notes?: string;
}

export interface TransitionApiResponse {
  incident_id: string;
  previous_state: WorkflowState;
  new_state: WorkflowState;
  db_status: string;
  verified: boolean;
  notes: string | null;
  updated_at: string;
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: string };
    if (body?.detail) return body.detail;
  } catch {
    // Fallback to HTTP status text if body is not JSON.
  }
  return `Request failed (${response.status} ${response.statusText})`;
}

/**
 * Calls the existing FastAPI diagnostic endpoint:
 * POST /api/incidents/{incident_id}/analyze
 */
export async function analyzeIncident(
  incidentId: string,
): Promise<DiagnosticApiResponse> {
  const response = await fetch(
    `${API_BASE_URL}/api/incidents/${encodeURIComponent(incidentId)}/analyze`,
    { method: 'POST' },
  );

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response));
  }
  return (await response.json()) as DiagnosticApiResponse;
}

/**
 * Calls the existing FastAPI workflow transition endpoint:
 * POST /api/incidents/{incident_id}/transition
 */
export async function transitionIncidentWorkflow(
  incidentId: string,
  payload: TransitionApiRequest,
): Promise<TransitionApiResponse> {
  const response = await fetch(
    `${API_BASE_URL}/api/incidents/${encodeURIComponent(incidentId)}/transition`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response));
  }
  return (await response.json()) as TransitionApiResponse;
}
