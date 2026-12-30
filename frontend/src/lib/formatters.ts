import type {
  DataSource,
  IncidentSeverity,
  IncidentStatus,
  StationStatus,
  TechnicianAvailability,
} from '../types';

export function formatDataSourceLabel(source: DataSource): string {
  switch (source) {
    case 'demo':
      return 'Demo Data';
    case 'simulated':
      return 'Simulated';
    case 'real_hardware':
      return 'Real Hardware';
  }
}

export function formatStationStatus(status: StationStatus): string {
  switch (status) {
    case 'online':
      return 'Online';
    case 'warning':
      return 'Warning';
    case 'fault':
      return 'Fault';
    case 'maintenance':
      return 'Maintenance';
  }
}

export function formatIncidentStatus(status: IncidentStatus): string {
  switch (status) {
    case 'open':
      return 'Open';
    case 'investigating':
      return 'Investigating';
    case 'recovering':
      return 'Recovering';
    case 'resolved':
      return 'Resolved';
  }
}

export function formatSeverity(severity: IncidentSeverity): string {
  switch (severity) {
    case 'critical':
      return 'Critical';
    case 'high':
      return 'High';
    case 'medium':
      return 'Medium';
    case 'low':
      return 'Low';
  }
}

export function formatAvailability(availability: TechnicianAvailability): string {
  switch (availability) {
    case 'available':
      return 'Available';
    case 'busy':
      return 'On Site';
    case 'off_shift':
      return 'Off Shift';
  }
}

export function formatMinutes(minutes: number): string {
  if (minutes < 60) {
    return `${minutes}m`;
  }
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins === 0 ? `${hrs}h` : `${hrs}h ${mins}m`;
}
