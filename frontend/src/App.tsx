import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppShell } from './components/layout/AppShell';
import {
  DEMO_INCIDENTS,
  DEMO_STATIONS,
  DEMO_TECHNICIANS,
} from './lib/demoData';
import { supabase } from './lib/supabase';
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
} from './types';

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [stations, setStations] = useState<Station[]>(DEMO_STATIONS);
  const [technicians, setTechnicians] = useState<Technician[]>(DEMO_TECHNICIANS);
  const [incidents, setIncidents] = useState<Incident[]>(DEMO_INCIDENTS);
  const [supabaseStatus, setSupabaseStatus] = useState<SupabaseStatus>({
    state: supabase ? 'checking' : 'not_configured',
  });

  const [selectedStationId, setSelectedStationId] = useState<string | null>(
    DEMO_STATIONS[0]?.id ?? null,
  );
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(
    DEMO_INCIDENTS[0]?.id ?? null,
  );

  const loadSupabaseData = useCallback(async () => {
    const result = await fetchDashboardFromSupabase();
    setSupabaseStatus(result.status);

    if (result.status.state === 'connected_live') {
      setStations(result.stations);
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

  useEffect(() => {
    void loadSupabaseData();

    if (!supabase) return;

    const channel = supabase
      .channel('battery-geek-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'stations' },
        () => void loadSupabaseData(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'telemetry' },
        () => void loadSupabaseData(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'incidents' },
        () => void loadSupabaseData(),
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [loadSupabaseData]);

  const activeIncidents = useMemo(
    () => incidents.filter((incident) => incident.status !== 'resolved'),
    [incidents],
  );

  const handleOpenStation = (stationId: string) => {
    setSelectedStationId(stationId);
    setActivePage('stations');
  };

  const handleOpenIncident = (incidentId: string) => {
    setSelectedIncidentId(incidentId);
    setActivePage('incidents');
  };

  // Updates local React state immediately; persisting changes to Supabase
  // happens via FastAPI backend (PATCH /api/incidents/:id) once wired up.
  const handleUpdateIncidentStatus = (
    incidentId: string,
    status: IncidentStatus,
  ) => {
    const label =
      supabaseStatus.state === 'connected_live'
        ? 'Local only · Just now'
        : 'Demo · Just now';
    setIncidents((prev) =>
      prev.map((incident) =>
        incident.id === incidentId
          ? { ...incident, status, updatedAt: label }
          : incident,
      ),
    );
  };

  const handleAssignTechnician = (
    incidentId: string,
    technicianId: string | null,
  ) => {
    const label =
      supabaseStatus.state === 'connected_live'
        ? 'Local only · Just now'
        : 'Demo · Just now';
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
      {activePage === 'overview' ? (
        <OverviewPage
          stations={stations}
          incidents={incidents}
          onNavigate={setActivePage}
          onSelectStation={handleOpenStation}
          onSelectIncident={handleOpenIncident}
        />
      ) : null}

      {activePage === 'stations' ? (
        <StationsPage
          stations={stations}
          searchQuery={searchQuery}
          selectedStationId={selectedStationId}
          onSelectStation={setSelectedStationId}
        />
      ) : null}

      {activePage === 'incidents' ? (
        <IncidentsPage
          incidents={incidents}
          technicians={technicians}
          searchQuery={searchQuery}
          selectedIncidentId={selectedIncidentId}
          onSelectIncident={setSelectedIncidentId}
          onUpdateStatus={handleUpdateIncidentStatus}
          onAssignTechnician={handleAssignTechnician}
        />
      ) : null}

      {activePage === 'technicians' ? (
        <TechniciansPage
          technicians={technicians}
          incidents={incidents}
          searchQuery={searchQuery}
          onSelectIncident={handleOpenIncident}
        />
      ) : null}

      {activePage === 'analytics' ? <AnalyticsPage /> : null}
    </AppShell>
  );
}
