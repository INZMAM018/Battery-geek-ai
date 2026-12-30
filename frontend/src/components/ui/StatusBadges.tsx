import type {
  DataSource,
  IncidentSeverity,
  IncidentStatus,
  StationStatus,
  TechnicianAvailability,
} from '../../types';
import {
  formatAvailability,
  formatDataSourceLabel,
  formatIncidentStatus,
  formatSeverity,
  formatStationStatus,
} from '../../lib/formatters';
import { Badge, type BadgeTone } from './Badge';

const STATION_TONES: Record<StationStatus, BadgeTone> = {
  online: 'emerald',
  warning: 'amber',
  fault: 'rose',
  maintenance: 'slate',
};

const SEVERITY_TONES: Record<IncidentSeverity, BadgeTone> = {
  critical: 'rose',
  high: 'amber',
  medium: 'sky',
  low: 'slate',
};

const INCIDENT_STATUS_TONES: Record<IncidentStatus, BadgeTone> = {
  open: 'rose',
  investigating: 'amber',
  recovering: 'sky',
  resolved: 'emerald',
};

const AVAILABILITY_TONES: Record<TechnicianAvailability, BadgeTone> = {
  available: 'emerald',
  busy: 'amber',
  off_shift: 'slate',
};

const SOURCE_TONES: Record<DataSource, BadgeTone> = {
  demo: 'amber',
  simulated: 'violet',
  real_hardware: 'emerald',
};

export function StationStatusBadge({ status }: { status: StationStatus }) {
  return (
    <Badge tone={STATION_TONES[status]} dot>
      {formatStationStatus(status)}
    </Badge>
  );
}

export function SeverityBadge({ severity }: { severity: IncidentSeverity }) {
  return <Badge tone={SEVERITY_TONES[severity]}>{formatSeverity(severity)}</Badge>;
}

export function IncidentStatusBadge({ status }: { status: IncidentStatus }) {
  return (
    <Badge tone={INCIDENT_STATUS_TONES[status]} dot>
      {formatIncidentStatus(status)}
    </Badge>
  );
}

export function AvailabilityBadge({
  availability,
}: {
  availability: TechnicianAvailability;
}) {
  return (
    <Badge tone={AVAILABILITY_TONES[availability]} dot>
      {formatAvailability(availability)}
    </Badge>
  );
}

export function DataSourceBadge({ source }: { source: DataSource }) {
  return (
    <Badge tone={SOURCE_TONES[source]} className="text-[11px]">
      {formatDataSourceLabel(source)}
    </Badge>
  );
}
