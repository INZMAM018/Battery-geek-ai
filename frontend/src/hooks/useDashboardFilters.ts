import { useMemo } from 'react';
import type {
  Incident,
  IncidentSeverity,
  IncidentStatus,
  Station,
  StationStatus,
  Technician,
  TechnicianAvailability,
} from '../types';

export function useFilteredStations(
  stations: Station[],
  query: string,
  statusFilter: StationStatus | 'all',
) {
  return useMemo(() => {
    const q = query.trim().toLowerCase();
    return stations.filter((station) => {
      const matchesStatus = statusFilter === 'all' || station.status === statusFilter;
      const matchesQuery =
        !q ||
        station.id.toLowerCase().includes(q) ||
        station.name.toLowerCase().includes(q) ||
        station.region.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [stations, query, statusFilter]);
}

export function useFilteredIncidents(
  incidents: Incident[],
  query: string,
  statusFilter: IncidentStatus | 'all',
  severityFilter: IncidentSeverity | 'all',
) {
  return useMemo(() => {
    const q = query.trim().toLowerCase();
    return incidents.filter((incident) => {
      const matchesStatus = statusFilter === 'all' || incident.status === statusFilter;
      const matchesSeverity =
        severityFilter === 'all' || incident.severity === severityFilter;
      const matchesQuery =
        !q ||
        incident.id.toLowerCase().includes(q) ||
        incident.title.toLowerCase().includes(q) ||
        incident.stationName.toLowerCase().includes(q) ||
        incident.category.toLowerCase().includes(q);
      return matchesStatus && matchesSeverity && matchesQuery;
    });
  }, [incidents, query, statusFilter, severityFilter]);
}

export function useFilteredTechnicians(
  technicians: Technician[],
  query: string,
  availabilityFilter: TechnicianAvailability | 'all',
) {
  return useMemo(() => {
    const q = query.trim().toLowerCase();
    return technicians.filter((tech) => {
      const matchesAvailability =
        availabilityFilter === 'all' || tech.availability === availabilityFilter;
      const matchesQuery =
        !q ||
        tech.name.toLowerCase().includes(q) ||
        tech.role.toLowerCase().includes(q) ||
        tech.region.toLowerCase().includes(q) ||
        tech.specialization.toLowerCase().includes(q);
      return matchesAvailability && matchesQuery;
    });
  }, [technicians, query, availabilityFilter]);
}
