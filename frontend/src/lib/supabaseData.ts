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
} from '../types';
import { supabase } from './supabase';

interface StationRow {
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

interface TelemetryRow {
  station_id: string;
  power_kw: number;
  voltage_v: number;
  current_a: number;
  temperature_c: number;
  soc_pct: number;
  recorded_at: string;
}

interface TechnicianRow {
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

interface IncidentRow {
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
  ai_recommendation: Partial<AIAnalysisPreview> | null;
  detected_at: string;
  updated_at: string;
}

export interface SupabaseDashboardResult {
  status: SupabaseStatus;
  stations: Station[];
  technicians: Technician[];
  incidents: Incident[];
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

function mapIncident(
  row: IncidentRow,
  stationNames: Map<string, string>,
): Incident {
  const ai = row.ai_recommendation;
  return {
    id: row.id,
    stationId: row.station_id,
    stationName: stationNames.get(row.station_id) ?? row.station_id,
    title: row.title,
    category: row.category,
    severity: row.severity,
    status: row.status,
    dataSource: row.data_source,
    detectedAt: formatShortTime(row.detected_at),
    updatedAt: formatShortTime(row.updated_at),
    assignedTechnicianId: row.assigned_technician_id,
    summary: row.summary,
    evidence: Array.isArray(row.evidence) ? row.evidence : [],
    aiPreview: {
      isDemoPlaceholder: true,
      summary:
        ai?.summary ??
        'No Gemini analysis saved yet. Connect the FastAPI backend to analyze this incident.',
      likelyRootCause: ai?.likelyRootCause ?? 'Pending backend diagnosis.',
      confidenceLabel: ai?.confidenceLabel ?? 'Pending',
      recoverySteps: Array.isArray(ai?.recoverySteps) ? ai.recoverySteps : [],
      safetyNote:
        ai?.safetyNote ??
        'Operator confirmation is required before performing recovery actions.',
    },
  };
}

export async function fetchDashboardFromSupabase(): Promise<SupabaseDashboardResult> {
  if (!supabase) {
    return {
      status: {
        state: 'not_configured',
        message: 'Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to frontend/.env.local.',
      },
      stations: [],
      technicians: [],
      incidents: [],
    };
  }

  const [stationsRes, telemetryRes, techniciansRes, incidentsRes] =
    await Promise.all([
      supabase.from('stations').select('*').order('id'),
      supabase
        .from('telemetry')
        .select('*')
        .order('recorded_at', { ascending: false })
        .limit(200),
      supabase.from('technicians').select('*').order('id'),
      supabase
        .from('incidents')
        .select('*')
        .order('detected_at', { ascending: false }),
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
      technicians: [],
      incidents: [],
    };
  }

  const stationRows = (stationsRes.data ?? []) as StationRow[];
  const telemetryRows = (telemetryRes.data ?? []) as TelemetryRow[];
  const technicianRows = (techniciansRes.data ?? []) as TechnicianRow[];
  const incidentRows = (incidentsRes.data ?? []) as IncidentRow[];

  if (
    stationRows.length === 0 &&
    technicianRows.length === 0 &&
    incidentRows.length === 0
  ) {
    return {
      status: {
        state: 'connected_empty',
        message: 'Tables are ready but empty — showing demo preview until backend data is added.',
      },
      stations: [],
      technicians: [],
      incidents: [],
    };
  }

  const telemetryByStation = new Map<string, TelemetryPoint[]>();
  for (const row of telemetryRows.slice().reverse()) {
    const list = telemetryByStation.get(row.station_id) ?? [];
    list.push(mapTelemetry(row));
    telemetryByStation.set(row.station_id, list);
  }

  const stationNames = new Map<string, string>();
  const stations = stationRows.map((row) => {
    stationNames.set(row.id, row.name);
    return mapStation(row, telemetryByStation.get(row.id) ?? []);
  });

  const incidents = incidentRows.map((row) => mapIncident(row, stationNames));

  const technicians = technicianRows.map((row) => {
    const activeCount = incidents.filter(
      (inc) => inc.assignedTechnicianId === row.id && inc.status !== 'resolved',
    ).length;
    return mapTechnician(row, activeCount);
  });

  return {
    status: {
      state: 'connected_live',
      message: `${stations.length} stations · ${incidents.length} incidents loaded from Supabase.`,
    },
    stations,
    technicians,
    incidents,
  };
}
