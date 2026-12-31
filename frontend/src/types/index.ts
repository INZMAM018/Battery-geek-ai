export type PageId =
  | 'overview'
  | 'stations'
  | 'incidents'
  | 'technicians'
  | 'analytics';

/**
 * Matches the project rule to always distinguish data provenance.
 * Only 'demo' is used until the backend simulator / real hardware is connected.
 */
export type DataSource = 'demo' | 'simulated' | 'real_hardware';

export type StationStatus = 'online' | 'warning' | 'fault' | 'maintenance';

export type IncidentSeverity = 'critical' | 'high' | 'medium' | 'low';

export type IncidentStatus = 'open' | 'investigating' | 'recovering' | 'resolved';

export type WorkflowState =
  | 'DETECTED'
  | 'INVESTIGATING'
  | 'ESCALATED'
  | 'REPAIR_IN_PROGRESS'
  | 'VERIFYING'
  | 'RESOLVED';

export type TechnicianAvailability = 'available' | 'busy' | 'off_shift';

export type SupabaseConnectionState =
  | 'checking'
  | 'connected_live'
  | 'connected_empty'
  | 'error'
  | 'not_configured';

export interface SupabaseStatus {
  state: SupabaseConnectionState;
  message?: string | null;
}

export interface TelemetryPoint {
  time: string;
  powerKw: number;
  voltageV: number;
  currentA: number;
  temperatureC: number;
  socPct: number;
}

export interface Station {
  id: string;
  name: string;
  region: string;
  address: string;
  status: StationStatus;
  dataSource: DataSource;
  voltageV: number;
  currentA: number;
  powerKw: number;
  temperatureC: number;
  socPct: number;
  uptimePct: number;
  activeFaults: number;
  lastHeartbeat: string;
  chargerCount: number;
  firmwareVersion: string;
  telemetryHistory: TelemetryPoint[];
}

export interface FaultEvidence {
  metric: string;
  observed: string;
  threshold: string;
  status: 'breached' | 'elevated' | 'normal';
}

export interface AIAnalysisPreview {
  isDemoPlaceholder: boolean;
  analysisSource?: 'gemini' | 'deterministic_fallback' | 'pending';
  summary: string;
  likelyRootCause: string;
  probableCauses?: string[];
  confidence?: number;
  confidenceLabel: string;
  recommendedSafeAction?: string;
  recoverySteps: string[];
  escalateToTechnician?: boolean;
  escalationReason?: string;
  safetyNote: string;
  analyzedAt?: string;
}

export interface Incident {
  id: string;
  stationId: string;
  stationName: string;
  title: string;
  category: 'Thermal' | 'Voltage' | 'Current' | 'Connectivity' | 'BMS';
  severity: IncidentSeverity;
  status: IncidentStatus;
  workflowState?: WorkflowState;
  dataSource: DataSource;
  detectedAt: string;
  updatedAt: string;
  assignedTechnicianId: string | null;
  summary: string;
  evidence: FaultEvidence[];
  aiPreview: AIAnalysisPreview;
  verificationEvidence?: string;
  lastTransitionActor?: string;
  lastTransitionAt?: string;
  lastTransitionNotes?: string;
}

export interface Technician {
  id: string;
  name: string;
  initials: string;
  role: string;
  region: string;
  availability: TechnicianAvailability;
  specialization: string;
  email: string;
  phone: string;
  assignedIncidents: number;
  assignedStations: string[];
  completedThisMonth: number;
  avgResolutionMins: number;
  certifications: string[];
  shiftWindow: string;
}

export interface IncidentTrendPoint {
  day: string;
  opened: number;
  resolved: number;
}

export interface UtilizationPoint {
  stationCode: string;
  utilizationPct: number;
  energyMwh: number;
}

export interface FaultBreakdownPoint {
  category: string;
  count: number;
}

export interface AnalyticsSnapshot {
  rangeLabel: string;
  mttrMinutes: number;
  mttrDelta: string;
  fleetUptimePct: number;
  uptimeDelta: string;
  incidentsResolved: number;
  resolvedDelta: string;
  firstTimeFixPct: number;
  fixRateDelta: string;
  incidentTrend: IncidentTrendPoint[];
  utilization: UtilizationPoint[];
  faultBreakdown: FaultBreakdownPoint[];
  stabilityTrend: Array<{
    day: string;
    avgTempC: number;
    avgVoltageV: number;
  }>;
}
