import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppShell } from './components/layout/AppShell';
import { DataStateCard } from './components/ui/DataStateCard';
import { analyzeIncident, transitionIncidentWorkflow } from './lib/api';
import {
  DEMO_INCIDENTS,
  DEMO_STATIONS,
  DEMO_TECHNICIANS,
  FLEET_TELEMETRY_24H,
} from './lib/demoData';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { fetchDashboardFromSupabase } from './lib/supabaseData';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { IncidentsPage } from './pages/IncidentsPage';
import { OverviewPage } from './pages/OverviewPage';
import { StationsPage } from './pages/StationsPage';
import { TechniciansPage } from './pages/TechniciansPage';
import type {
  Incident,
  IncidentStatus,
  PageId,
  Station,
  SupabaseStatus,
  Technician,
  TelemetryPoint,
  WorkflowState,
} from './types';

const DEMO_ALLOWED_TRANSITIONS: Record<WorkflowState, WorkflowState[]> = {
  DETECTED: ['INVESTIGATING'],
  INVESTIGATING: ['ESCALATED'],
  ESCALATED: ['REPAIR_IN_PROGRESS'],
  REPAIR_IN_PROGRESS: ['VERIFYING'],
  VERIFYING: ['RESOLVED', 'REPAIR_IN_PROGRESS', 'ESCALATED'],
  RESOLVED: [],
};

const WORKFLOW_TO_DB_STATUS: Record<WorkflowState, IncidentStatus> = {
  DETECTED: 'open',
  INVESTIGATING: 'investigating',
  ESCALATED: 'investigating',
  REPAIR_IN_PROGRESS: 'recovering',
  VERIFYING: 'recovering',
  RESOLVED: 'resolved',
};

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('overview');
  const [searchQuery, setSearchQuery] = useState('');

  // When Supabase is configured, start empty and load exclusively from the database.
  // Demo arrays are only used when Supabase env vars are not configured at all.
  const [stations, setStations] = useState<Station[]>(
    isSupabaseConfigured ? [] : DEMO_STATIONS,
  );
  const [latestTelemetry, setLatestTelemetry] = useState<TelemetryPoint[]>(
    isSupabaseConfigured ? [] : FLEET_TELEMETRY_24H,
  );
  const [technicians, setTechnicians] = useState<Technician[]>(
    isSupabaseConfigured ? [] : DEMO_TECHNICIANS,
  );
  const [incidents, setIncidents] = useState<Incident[]>(
    isSupabaseConfigured ? [] : DEMO_INCIDENTS,
  );
  const [supabaseStatus, setSupabaseStatus] = useState<SupabaseStatus>({
    state: isSupabaseConfigured ? 'checking' : 'not_configured',
  });

  const [selectedStationId, setSelectedStationId] = useState<string | null>(
    isSupabaseConfigured ? null : DEMO_STATIONS[0]?.id ?? null,
  );
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(
    isSupabaseConfigured ? null : DEMO_INCIDENTS[0]?.id ?? null,
  );

  const refreshTimerRef = useRef<number | null>(null);

  const loadSupabaseData = useCallback(async () => {
    if (!isSupabaseConfigured) return;

    const result = await fetchDashboardFromSupabase();
    setSupabaseStatus(result.status);

    if (
      result.status.state === 'connected_live' ||
      result.status.state === 'connected_empty'
    ) {
      setStations(result.stations);
      setLatestTelemetry(result.latestTelemetry);
      setTechnicians(result.technicians);
      setIncidents(result.incidents);
      setSelectedStationId((prev) =>
        result.stations.some((s) => s.id === prev)
          ? prev
          : result.stations[0]?.id ?? null,
      );
      setSelectedIncidentId((prev) =>
        result.incidents.some((i) => i.id === prev)
          ? prev
          : result.incidents[0]?.id ?? null,
      );
    }
  }, []);

  const scheduleRefresh = useCallback(() => {
    if (refreshTimerRef.current !== null) {
      window.clearTimeout(refreshTimerRef.current);
    }
    refreshTimerRef.current = window.setTimeout(() => {
      refreshTimerRef.current = null;
      void loadSupabaseData();
    }, 300);
  }, [loadSupabaseData]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;

    void loadSupabaseData();

    const channel = supabase
      .channel('battery-geek-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'stations' },
        scheduleRefresh,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'telemetry' },
        scheduleRefresh,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'incidents' },
        scheduleRefresh,
      )
      .subscribe();

    return () => {
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
      }
      void supabase?.removeChannel(channel);
    };
  }, [loadSupabaseData, scheduleRefresh]);

  const activeIncidents = useMemo(
    () => incidents.filter((incident) => incident.status !== 'resolved'),
    [incidents],
  );

  const handleRetry = () => {
    setSupabaseStatus({ state: 'checking' });
    void loadSupabaseData();
  };

  const handleOpenStation = (stationId: string) => {
    setSelectedStationId(stationId);
    setActivePage('stations');
  };

  const handleOpenIncident = (incidentId: string) => {
    setSelectedIncidentId(incidentId);
    setActivePage('incidents');
  };

  const handleAnalyzeIncident = async (incidentId: string) => {
    if (!isSupabaseConfigured) {
      throw new Error('Connect Supabase and the FastAPI backend to run live AI diagnosis.');
    }
    await analyzeIncident(incidentId);
    await loadSupabaseData();
  };

  const handleTransitionWorkflow = async (
    incidentId: string,
    targetState: WorkflowState,
    options: {
      actor: string;
      verificationEvidence?: string;
      notes?: string;
    },
  ) => {
    if (isSupabaseConfigured) {
      await transitionIncidentWorkflow(incidentId, {
        target_state: targetState,
        actor: options.actor,
        verification_evidence: options.verificationEvidence,
        notes: options.notes,
      });
      await loadSupabaseData();
      return;
    }

    // Demo-only fallback enforces the exact same controlled workflow rules.
    const current = incidents.find((i) => i.id === incidentId);
    if (!current) {
      throw new Error(`Incident '${incidentId}' was not found.`);
    }
    const currentState: WorkflowState =
      current.workflowState ??
      (current.status === 'investigating'
        ? 'INVESTIGATING'
        : current.status === 'recovering'
          ? 'REPAIR_IN_PROGRESS'
          : current.status === 'resolved'
            ? 'RESOLVED'
            : 'DETECTED');

    const allowed = DEMO_ALLOWED_TRANSITIONS[currentState] ?? [];
    if (!allowed.includes(targetState)) {
      throw new Error(
        `Invalid transition ${currentState} -> ${targetState}. Follow the controlled recovery workflow.`,
      );
    }
    if (targetState === 'RESOLVED' && !options.verificationEvidence?.trim()) {
      throw new Error('Verification evidence is required before closing an incident.');
    }

    setIncidents((prev) =>
      prev.map((incident) =>
        incident.id === incidentId
          ? {
              ...incident,
              status: WORKFLOW_TO_DB_STATUS[targetState],
              workflowState: targetState,
              verificationEvidence:
                targetState === 'RESOLVED'
                  ? options.verificationEvidence?.trim()
                  : incident.verificationEvidence,
              lastTransitionActor: options.actor,
              lastTransitionAt: 'Demo · Just now',
              lastTransitionNotes: options.notes,
              updatedAt: 'Demo · Just now',
            }
          : incident,
      ),
    );
  };

  const handleAssignTechnician = (
    incidentId: string,
    technicianId: string | null,
  ) => {
    const label = isSupabaseConfigured ? 'Local only · Just now' : 'Demo · Just now';
    setIncidents((prev) =>
      prev.map((incident) =>
        incident.id === incidentId
          ? {
              ...incident,
              assignedTechnicianId: technicianId,
              updatedAt: label,
            }
          : incident,
      ),
    );
  };

  const showLoadingState =
    activePage !== 'analytics' && supabaseStatus.state === 'checking';
  const showErrorState =
    activePage !== 'analytics' && supabaseStatus.state === 'error';

  return (
    <AppShell
      activePage={activePage}
      onNavigate={setActivePage}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      activeIncidents={activeIncidents}
      onSelectIncident={handleOpenIncident}
      supabaseStatus={supabaseStatus}
    >
      {showLoadingState ? (
        <DataStateCard
          variant="loading"
          title="Loading live data from Supabase..."
          description="Fetching stations, latest telemetry, incidents, and technicians."
        />
      ) : null}

      {showErrorState ? (
        <DataStateCard
          variant="error"
          title="Could not load data from Supabase"
          description={
            supabaseStatus.message ??
            'Check your VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, and table read grants.'
          }
          onRetry={handleRetry}
        />
      ) : null}

      {!showLoadingState && !showErrorState && activePage === 'overview' ? (
        <OverviewPage
          stations={stations}
          latestTelemetry={latestTelemetry}
          incidents={incidents}
          isSupabaseMode={isSupabaseConfigured}
          onNavigate={setActivePage}
          onSelectStation={handleOpenStation}
          onSelectIncident={handleOpenIncident}
        />
      ) : null}

      {!showLoadingState && !showErrorState && activePage === 'stations' ? (
        <StationsPage
          stations={stations}
          searchQuery={searchQuery}
          selectedStationId={selectedStationId}
          isSupabaseMode={isSupabaseConfigured}
          onSelectStation={setSelectedStationId}
        />
      ) : null}

      {!showLoadingState && !showErrorState && activePage === 'incidents' ? (
        <IncidentsPage
          incidents={incidents}
          technicians={technicians}
          searchQuery={searchQuery}
          selectedIncidentId={selectedIncidentId}
          isSupabaseMode={isSupabaseConfigured}
          onSelectIncident={setSelectedIncidentId}
          onAnalyzeIncident={handleAnalyzeIncident}
          onTransitionWorkflow={handleTransitionWorkflow}
          onAssignTechnician={handleAssignTechnician}
        />
      ) : null}

      {!showLoadingState && !showErrorState && activePage === 'technicians' ? (
        <TechniciansPage
          technicians={technicians}
          incidents={incidents}
          searchQuery={searchQuery}
          isSupabaseMode={isSupabaseConfigured}
          onSelectIncident={handleOpenIncident}
        />
      ) : null}

      {activePage === 'analytics' ? <AnalyticsPage /> : null}
    </AppShell>
  );
}
