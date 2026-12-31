import type {
  AIAnalysisPreview,
  DataSource,
  FaultEvidence,
  Incident,
  IncidentSeverity,
  IncidentStatus,
  Station,
  StationStatus,
  SupabaseStatus,
  Technician,
  TechnicianAvailability,
  TelemetryPoint,
  WorkflowState,
} from '../types';
import { supabase } from './supabase';

export interface StationRow {
  id: string;
  name: string;
  region: string;
  address: string;
  status: StationStatus;
  data_source: Exclude<DataSource, 'demo'>;
  voltage_v: number;
  current_a: number;
  power_kw: number;
  temperature_c: number;
  soc_pct: number;
  uptime_pct: number;
  active_faults: number;
  charger_count: number;
  firmware_version: string;
  last_heartbeat: string;
}

export interface TelemetryRow {
  station_id: string;
  data_source?: Exclude<DataSource, 'demo'>;
  power_kw: number;
  voltage_v: number;
  current_a: number;
  temperature_c: number;
  soc_pct: number;
  recorded_at: string;
}

export interface TechnicianRow {
  id: string;
  name: string;
  initials: string;
  role: string;
  region: string;
  availability: TechnicianAvailability;
  specialization: string;
  email: string;
  phone: string;
  assigned_stations: string[] | null;
  completed_this_month: number;
  avg_resolution_mins: number;
  certifications: string[] | null;
  shift_window: string;
}

interface IncidentRecommendationRow extends Partial<AIAnalysisPreview> {
  analysis_source?: 'gemini' | 'deterministic_fallback';
  probable_causes?: string[];
  recommended_safe_action?: string;
  escalate_to_technician?: boolean;
  escalation_reason?: string;
  workflow_state?: WorkflowState;
  verification_evidence?: string;
  last_transition_actor?: string;
  last_transition_at?: string;
  last_transition_notes?: string;
  analyzed_at?: string;
}

export interface IncidentRow {
  id: string;
  station_id: string;
  title: string;
  category: Incident['category'];
  severity: IncidentSeverity;
  status: IncidentStatus;
  data_source: Exclude<DataSource, 'demo'>;
  assigned_technician_id: string | null;
  summary: string;
  evidence: FaultEvidence[] | null;
  ai_recommendation: IncidentRecommendationRow | null;
  detected_at: string;
  updated_at: string;
}

export interface SupabaseDashboardResult {
  status: SupabaseStatus;
  stations: Station[];
  latestTelemetry: TelemetryPoint[];
  technicians: Technician[];
  incidents: Incident[];
  activeIncidents: Incident[];
}

function formatShortTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function mapTelemetry(row: TelemetryRow): TelemetryPoint {
  return {
    time: formatShortTime(row.recorded_at),
    powerKw: Number(row.power_kw),
    voltageV: Number(row.voltage_v),
    currentA: Number(row.current_a),
    temperatureC: Number(row.temperature_c),
    socPct: Number(row.soc_pct),
  };
}

function mapStation(row: StationRow, history: TelemetryPoint[]): Station {
  return {
    id: row.id,
    name: row.name,
    region: row.region,
    address: row.address,
    status: row.status,
    dataSource: row.data_source,
    voltageV: Number(row.voltage_v),
    currentA: Number(row.current_a),
    powerKw: Number(row.power_kw),
    temperatureC: Number(row.temperature_c),
    socPct: Number(row.soc_pct),
    uptimePct: Number(row.uptime_pct),
    activeFaults: Number(row.active_faults),
    lastHeartbeat: formatShortTime(row.last_heartbeat),
    chargerCount: Number(row.charger_count),
    firmwareVersion: row.firmware_version,
    telemetryHistory: history,
  };
}

function mapTechnician(row: TechnicianRow, activeCount: number): Technician {
  return {
    id: row.id,
    name: row.name,
    initials: row.initials,
    role: row.role,
    region: row.region,
    availability: row.availability,
    specialization: row.specialization,
    email: row.email,
    phone: row.phone,
    assignedIncidents: activeCount,
    assignedStations: row.assigned_stations ?? [],
    completedThisMonth: Number(row.completed_this_month),
    avgResolutionMins: Number(row.avg_resolution_mins),
    certifications: row.certifications ?? [],
    shiftWindow: row.shift_window,
  };
}

function inferWorkflowState(row: IncidentRow): WorkflowState {
  const fromRec = row.ai_recommendation?.workflow_state;
  const validStates: WorkflowState[] = [
    'DETECTED',
    'INVESTIGATING',
    'ESCALATED',
    'REPAIR_IN_PROGRESS',
    'VERIFYING',
    'RESOLVED',
  ];
  if (fromRec && validStates.includes(fromRec)) {
    return fromRec;
  }
  if (row.status === 'investigating') return 'INVESTIGATING';
  if (row.status === 'recovering') return 'REPAIR_IN_PROGRESS';
  if (row.status === 'resolved') return 'RESOLVED';
  return 'DETECTED';
}

function mapIncident(
  row: IncidentRow,
  stationNames: Map<string, string>,
): Incident {
  const ai = row.ai_recommendation;
  const hasAnalysis = Boolean(ai?.analysis_source || ai?.summary);
  return {
    id: row.id,
    stationId: row.station_id,
    stationName: stationNames.get(row.station_id) ?? row.station_id,
    title: row.title,
    category: row.category,
    severity: row.severity,
    status: row.status,
    workflowState: inferWorkflowState(row),
    dataSource: row.data_source,
    detectedAt: formatShortTime(row.detected_at),
    updatedAt: formatShortTime(row.updated_at),
    assignedTechnicianId: row.assigned_technician_id,
    summary: row.summary,
    evidence: Array.isArray(row.evidence) ? row.evidence : [],
    verificationEvidence: ai?.verification_evidence,
    lastTransitionActor: ai?.last_transition_actor,
    lastTransitionAt: ai?.last_transition_at
      ? formatShortTime(ai.last_transition_at)
      : undefined,
    lastTransitionNotes: ai?.last_transition_notes,
    aiPreview: {
      isDemoPlaceholder: Boolean(ai?.isDemoPlaceholder ?? false),
      analysisSource: ai?.analysis_source ?? (hasAnalysis ? undefined : 'pending'),
      summary:
        ai?.summary ??
        'No diagnostic analysis saved yet. Click "Run AI Diagnosis" to analyze this incident.',
      likelyRootCause: ai?.likelyRootCause ?? 'Pending diagnosis.',
      probableCauses: Array.isArray(ai?.probable_causes)
        ? ai.probable_causes
        : undefined,
      confidence:
        typeof ai?.confidence === 'number' ? ai.confidence : undefined,
      confidenceLabel: ai?.confidenceLabel ?? 'Pending',
      recommendedSafeAction: ai?.recommended_safe_action,
      recoverySteps: Array.isArray(ai?.recoverySteps) ? ai.recoverySteps : [],
      escalateToTechnician:
        typeof ai?.escalate_to_technician === 'boolean'
          ? ai.escalate_to_technician
          : undefined,
      escalationReason: ai?.escalation_reason,
      safetyNote:
        ai?.safetyNote ??
        'Do not open electrical enclosures. Verified recovery evidence is required before closing.',
      analyzedAt: ai?.analyzed_at ? formatShortTime(ai.analyzed_at) : undefined,
    },
  };
}

function formatChartTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function aggregateFleetTelemetry(rows: TelemetryRow[]): TelemetryPoint[] {
  // Group by second-level timestamp (not HH:MM) so multiple 5-second simulator
  // batches in the same minute do not sum together and inflate fleet power.
  const buckets = new Map<
    string,
    {
      time: string;
      powerKw: number;
      voltageSum: number;
      currentSum: number;
      tempSum: number;
      socSum: number;
      count: number;
    }
  >();

  for (const row of rows.slice().reverse()) {
    const key = row.recorded_at.slice(0, 19);
    const label = formatChartTime(row.recorded_at);
    const existing = buckets.get(key) ?? {
      time: label,
      powerKw: 0,
      voltageSum: 0,
      currentSum: 0,
      tempSum: 0,
      socSum: 0,
      count: 0,
    };
    existing.powerKw += Number(row.power_kw);
    existing.voltageSum += Number(row.voltage_v);
    existing.currentSum += Number(row.current_a);
    existing.tempSum += Number(row.temperature_c);
    existing.socSum += Number(row.soc_pct);
    existing.count += 1;
    buckets.set(key, existing);
  }

  return Array.from(buckets.values())
    .slice(-16)
    .map((bucket) => ({
      time: bucket.time,
      powerKw: Number(bucket.powerKw.toFixed(1)),
      voltageV: Number((bucket.voltageSum / bucket.count).toFixed(1)),
      currentA: Number((bucket.currentSum / bucket.count).toFixed(1)),
      temperatureC: Number((bucket.tempSum / bucket.count).toFixed(1)),
      socPct: Math.round(bucket.socSum / bucket.count),
    }));
}

export async function fetchStations() {
  if (!supabase) throw new Error('Supabase client is not configured.');
  return supabase.from('stations').select('*').order('id');
}

export async function fetchLatestTelemetry(limit = 200) {
  if (!supabase) throw new Error('Supabase client is not configured.');
  return supabase
    .from('telemetry')
    .select('*')
    .order('recorded_at', { ascending: false })
    .limit(limit);
}

export async function fetchActiveIncidents() {
  if (!supabase) throw new Error('Supabase client is not configured.');
  return supabase
    .from('incidents')
    .select('*')
    .neq('status', 'resolved')
    .order('detected_at', { ascending: false });
}

export async function fetchIncidents() {
  if (!supabase) throw new Error('Supabase client is not configured.');
  return supabase
    .from('incidents')
    .select('*')
    .order('detected_at', { ascending: false });
}

export async function fetchTechnicians() {
  if (!supabase) throw new Error('Supabase client is not configured.');
  return supabase.from('technicians').select('*').order('id');
}

export async function fetchDashboardFromSupabase(): Promise<SupabaseDashboardResult> {
  if (!supabase) {
    return {
      status: {
        state: 'not_configured',
        message:
          'Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to frontend/.env.local.',
      },
      stations: [],
      latestTelemetry: [],
      technicians: [],
      incidents: [],
      activeIncidents: [],
    };
  }

  try {
    const [stationsRes, telemetryRes, techniciansRes, incidentsRes] =
      await Promise.all([
        fetchStations(),
        fetchLatestTelemetry(200),
        fetchTechnicians(),
        fetchIncidents(),
      ]);

    const firstError =
      stationsRes.error ??
      telemetryRes.error ??
      techniciansRes.error ??
      incidentsRes.error;

    if (firstError) {
      return {
        status: { state: 'error', message: firstError.message },
        stations: [],
        latestTelemetry: [],
        technicians: [],
        incidents: [],
        activeIncidents: [],
      };
    }

    const stationRows = (stationsRes.data ?? []) as StationRow[];
    const telemetryRows = (telemetryRes.data ?? []) as TelemetryRow[];
    const technicianRows = (techniciansRes.data ?? []) as TechnicianRow[];
    const incidentRows = (incidentsRes.data ?? []) as IncidentRow[];

    if (
      stationRows.length === 0 &&
      telemetryRows.length === 0 &&
      technicianRows.length === 0 &&
      incidentRows.length === 0
    ) {
      return {
        status: {
          state: 'connected_empty',
          message:
            'Connected to Supabase. Tables are currently empty — start the simulator to stream live readings.',
        },
        stations: [],
        latestTelemetry: [],
        technicians: [],
        incidents: [],
        activeIncidents: [],
      };
    }

    const telemetryByStation = new Map<string, TelemetryPoint[]>();
    for (const row of telemetryRows.slice().reverse()) {
      const list = telemetryByStation.get(row.station_id) ?? [];
      list.push(mapTelemetry(row));
      telemetryByStation.set(row.station_id, list.slice(-20));
    }

    const stationNames = new Map<string, string>();
    const stations = stationRows.map((row) => {
      stationNames.set(row.id, row.name);
      return mapStation(row, telemetryByStation.get(row.id) ?? []);
    });

    const incidents = incidentRows.map((row) => mapIncident(row, stationNames));
    const activeIncidents = incidents.filter((inc) => inc.status !== 'resolved');

    const technicians = technicianRows.map((row) => {
      const activeCount = activeIncidents.filter(
        (inc) => inc.assignedTechnicianId === row.id,
      ).length;
      return mapTechnician(row, activeCount);
    });

    return {
      status: {
        state: 'connected_live',
        message: `${stations.length} stations · ${activeIncidents.length} active incidents · ${technicians.length} techs`,
      },
      stations,
      latestTelemetry: aggregateFleetTelemetry(telemetryRows),
      technicians,
      incidents,
      activeIncidents,
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unexpected error connecting to Supabase.';
    return {
      status: { state: 'error', message },
      stations: [],
      latestTelemetry: [],
      technicians: [],
      incidents: [],
      activeIncidents: [],
    };
  }
}
