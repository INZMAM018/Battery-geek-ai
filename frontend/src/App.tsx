import { useMemo, useState } from 'react';
import { AppShell } from './components/layout/AppShell';
import {
  DEMO_INCIDENTS,
  DEMO_STATIONS,
  DEMO_TECHNICIANS,
} from './lib/demoData';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { IncidentsPage } from './pages/IncidentsPage';
import { OverviewPage } from './pages/OverviewPage';
import { StationsPage } from './pages/StationsPage';
import { TechniciansPage } from './pages/TechniciansPage';
import type { Incident, IncidentStatus, PageId } from './types';

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStationId, setSelectedStationId] = useState<string | null>(
    DEMO_STATIONS[0]?.id ?? null,
  );
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(
    DEMO_INCIDENTS[0]?.id ?? null,
  );

  // Local-only React state so incident actions work smoothly in the demo UI.
  // No backend or Supabase calls are made yet.
  const [incidents, setIncidents] = useState<Incident[]>(DEMO_INCIDENTS);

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

  const handleUpdateIncidentStatus = (
    incidentId: string,
    status: IncidentStatus,
  ) => {
    setIncidents((prev) =>
      prev.map((incident) =>
        incident.id === incidentId
          ? { ...incident, status, updatedAt: 'Demo · Just now' }
          : incident,
      ),
    );
  };

  const handleAssignTechnician = (
    incidentId: string,
    technicianId: string | null,
  ) => {
    setIncidents((prev) =>
      prev.map((incident) =>
        incident.id === incidentId
          ? {
              ...incident,
              assignedTechnicianId: technicianId,
              updatedAt: 'Demo · Just now',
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
    >
      {activePage === 'overview' ? (
        <OverviewPage
          stations={DEMO_STATIONS}
          incidents={incidents}
          onNavigate={setActivePage}
          onSelectStation={handleOpenStation}
          onSelectIncident={handleOpenIncident}
        />
      ) : null}

      {activePage === 'stations' ? (
        <StationsPage
          stations={DEMO_STATIONS}
          searchQuery={searchQuery}
          selectedStationId={selectedStationId}
          onSelectStation={setSelectedStationId}
        />
      ) : null}

      {activePage === 'incidents' ? (
        <IncidentsPage
          incidents={incidents}
          technicians={DEMO_TECHNICIANS}
          searchQuery={searchQuery}
          selectedIncidentId={selectedIncidentId}
          onSelectIncident={setSelectedIncidentId}
          onUpdateStatus={handleUpdateIncidentStatus}
          onAssignTechnician={handleAssignTechnician}
        />
      ) : null}

      {activePage === 'technicians' ? (
        <TechniciansPage
          technicians={DEMO_TECHNICIANS}
          incidents={incidents}
          searchQuery={searchQuery}
          onSelectIncident={handleOpenIncident}
        />
      ) : null}

      {activePage === 'analytics' ? <AnalyticsPage /> : null}
    </AppShell>
  );
}
