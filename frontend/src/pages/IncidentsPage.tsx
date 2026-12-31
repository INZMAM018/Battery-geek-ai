import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ShieldAlert,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { useFilteredIncidents } from '../hooks/useDashboardFilters';
import { formatIncidentStatus } from '../lib/formatters';
import type {
  Incident,
  IncidentSeverity,
  IncidentStatus,
  Technician,
} from '../types';
import { Badge } from '../components/ui/Badge';
import { Card, CardHeader } from '../components/ui/Card';
import { DemoDataBanner } from '../components/ui/DemoDataBanner';
import { PageHeader } from '../components/ui/PageHeader';
import {
  DataSourceBadge,
  IncidentStatusBadge,
  SeverityBadge,
} from '../components/ui/StatusBadges';

interface IncidentsPageProps {
  incidents: Incident[];
  technicians: Technician[];
  searchQuery: string;
  selectedIncidentId: string | null;
  isSupabaseMode?: boolean;
  onSelectIncident: (incidentId: string) => void;
  onUpdateStatus: (incidentId: string, status: IncidentStatus) => void;
  onAssignTechnician: (incidentId: string, technicianId: string | null) => void;
}

const STATUS_OPTIONS: IncidentStatus[] = [
  'open',
  'investigating',
  'recovering',
  'resolved',
];

const SEVERITY_OPTIONS: Array<{ id: IncidentSeverity | 'all'; label: string }> = [
  { id: 'all', label: 'All Severities' },
  { id: 'critical', label: 'Critical' },
  { id: 'high', label: 'High' },
  { id: 'medium', label: 'Medium' },
  { id: 'low', label: 'Low' },
];

export function IncidentsPage({
  incidents,
  technicians,
  searchQuery,
  selectedIncidentId,
  isSupabaseMode = false,
  onSelectIncident,
  onUpdateStatus,
  onAssignTechnician,
}: IncidentsPageProps) {
  const [statusFilter, setStatusFilter] = useState<IncidentStatus | 'all'>('all');
  const [severityFilter, setSeverityFilter] = useState<IncidentSeverity | 'all'>('all');

  const filtered = useFilteredIncidents(
    incidents,
    searchQuery,
    statusFilter,
    severityFilter,
  );

  const selectedIncident =
    filtered.find((i) => i.id === selectedIncidentId) ?? filtered[0] ?? null;

  useEffect(() => {
    if (!selectedIncidentId && filtered[0]) {
      onSelectIncident(filtered[0].id);
    }
  }, [selectedIncidentId, filtered, onSelectIncident]);

  const counts = {
    open: incidents.filter((i) => i.status === 'open').length,
    investigating: incidents.filter((i) => i.status === 'investigating').length,
    recovering: incidents.filter((i) => i.status === 'recovering').length,
    resolved: incidents.filter((i) => i.status === 'resolved').length,
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Incident Management"
        description="Track detected station anomalies, structured fault evidence, and recovery workflows."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value as IncidentStatus | 'all')
              }
              aria-label="Filter incidents by status"
              className="rounded-lg border border-navy-600 bg-navy-800 px-3 py-1.5 text-xs text-slate-200 focus:border-emerald-500/60 focus:outline-none"
            >
              <option value="all">All Statuses</option>
              {STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {formatIncidentStatus(status)}
                </option>
              ))}
            </select>

            <select
              value={severityFilter}
              onChange={(event) =>
                setSeverityFilter(event.target.value as IncidentSeverity | 'all')
              }
              aria-label="Filter incidents by severity"
              className="rounded-lg border border-navy-600 bg-navy-800 px-3 py-1.5 text-xs text-slate-200 focus:border-emerald-500/60 focus:outline-none"
            >
              {SEVERITY_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        }
      />

      {!isSupabaseMode ? (
        <DemoDataBanner note="Incidents and AI recommendations are placeholder demo records. Status changes and technician assignments update local React state only." />
      ) : null}

      {/* Compact status strip */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="px-4 py-3.5">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Open</p>
          <p className="tabular-nums mt-1 text-xl font-semibold text-rose-300">
            {counts.open}
          </p>
        </Card>
        <Card className="px-4 py-3.5">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">
            Investigating
          </p>
          <p className="tabular-nums mt-1 text-xl font-semibold text-amber-300">
            {counts.investigating}
          </p>
        </Card>
        <Card className="px-4 py-3.5">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">
            Recovering
          </p>
          <p className="tabular-nums mt-1 text-xl font-semibold text-sky-300">
            {counts.recovering}
          </p>
        </Card>
        <Card className="px-4 py-3.5">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">
            Resolved
          </p>
          <p className="tabular-nums mt-1 text-xl font-semibold text-emerald-300">
            {counts.resolved}
          </p>
        </Card>
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Incidents Table */}
        <Card className="xl:col-span-7">
          <CardHeader
            title={`Incidents (${filtered.length})`}
            subtitle="Select an incident to review fault evidence and recovery guidance"
            action={
              <DataSourceBadge
                source={
                  !isSupabaseMode
                    ? 'demo'
                    : incidents.some((i) => i.dataSource === 'real_hardware')
                      ? 'real_hardware'
                      : 'simulated'
                }
              />
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead className="border-b border-navy-700 bg-navy-900/50 text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Incident</th>
                  <th className="px-4 py-3 font-medium">Severity</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Assignee</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-700/80">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-5 py-8 text-center text-slate-400">
                      No incidents match the selected filters.
                    </td>
                  </tr>
                ) : (
                  filtered.map((incident) => {
                    const isSelected = selectedIncident?.id === incident.id;
                    const assignee = technicians.find(
                      (t) => t.id === incident.assignedTechnicianId,
                    );
                    return (
                      <tr
                        key={incident.id}
                        onClick={() => onSelectIncident(incident.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-emerald-500/10'
                            : 'hover:bg-navy-750/70'
                        }`}
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-slate-400">
                              {incident.id}
                            </span>
                            <span className="rounded bg-navy-700 px-1.5 py-0.5 text-[10px] text-slate-300">
                              {incident.category}
                            </span>
                          </div>
                          <p className="mt-1 font-medium text-white">
                            {incident.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            {incident.stationName} · {incident.detectedAt}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <SeverityBadge severity={incident.severity} />
                        </td>
                        <td className="px-4 py-3.5">
                          <IncidentStatusBadge status={incident.status} />
                        </td>
                        <td className="px-5 py-3.5 text-slate-300">
                          {assignee ? assignee.name : 'Unassigned'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Incident Detail Panel */}
        <div className="xl:col-span-5">
          {selectedIncident ? (
            <Card className="sticky top-20">
              <CardHeader
                title={`${selectedIncident.id} · ${selectedIncident.stationId}`}
                subtitle={selectedIncident.stationName}
                action={<SeverityBadge severity={selectedIncident.severity} />}
              />

              <div className="space-y-5 p-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <IncidentStatusBadge status={selectedIncident.status} />
                    <DataSourceBadge source={selectedIncident.dataSource} />
                  </div>
                  <h3 className="mt-2.5 text-sm font-semibold text-white">
                    {selectedIncident.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    {selectedIncident.summary}
                  </p>
                </div>

                {/* Local workflow controls */}
                <div className="grid grid-cols-1 gap-3 rounded-lg border border-navy-700 bg-navy-900/60 p-3.5 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-[11px] font-medium text-slate-400">
                      Status (Local Demo)
                    </span>
                    <select
                      value={selectedIncident.status}
                      onChange={(event) =>
                        onUpdateStatus(
                          selectedIncident.id,
                          event.target.value as IncidentStatus,
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-navy-600 bg-navy-800 px-2.5 py-1.5 text-xs text-white focus:border-emerald-500/60 focus:outline-none"
                    >
                      {STATUS_OPTIONS.map((status) => (
                        <option key={status} value={status}>
                          {formatIncidentStatus(status)}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="flex items-center gap-1 text-[11px] font-medium text-slate-400">
                      <UserCheck className="h-3 w-3" />
                      Assigned Technician
                    </span>
                    <select
                      value={selectedIncident.assignedTechnicianId ?? ''}
                      onChange={(event) =>
                        onAssignTechnician(
                          selectedIncident.id,
                          event.target.value || null,
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-navy-600 bg-navy-800 px-2.5 py-1.5 text-xs text-white focus:border-emerald-500/60 focus:outline-none"
                    >
                      <option value="">Unassigned</option>
                      {technicians.map((tech) => (
                        <option key={tech.id} value={tech.id}>
                          {tech.name} ({tech.region})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {/* Structured Fault Evidence */}
                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Structured Fault Evidence (Demo)
                  </p>
                  <div className="overflow-hidden rounded-lg border border-navy-700">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-navy-700 bg-navy-900/70 text-[10px] uppercase tracking-wider text-slate-400">
                        <tr>
                          <th className="px-3 py-2 font-medium">Metric</th>
                          <th className="px-3 py-2 font-medium">Observed</th>
                          <th className="px-3 py-2 font-medium">Threshold</th>
                          <th className="px-3 py-2 font-medium">State</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-navy-700/80 bg-navy-800/50">
                        {selectedIncident.evidence.map((ev) => (
                          <tr key={ev.metric}>
                            <td className="px-3 py-2 text-slate-200">{ev.metric}</td>
                            <td className="tabular-nums px-3 py-2 font-medium text-white">
                              {ev.observed}
                            </td>
                            <td className="tabular-nums px-3 py-2 text-slate-400">
                              {ev.threshold}
                            </td>
                            <td className="px-3 py-2">
                              <Badge
                                tone={
                                  ev.status === 'breached'
                                    ? 'rose'
                                    : ev.status === 'elevated'
                                      ? 'amber'
                                      : 'emerald'
                                }
                              >
                                {ev.status}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* AI Recommendation Preview */}
                <div className="rounded-lg border border-emerald-500/20 bg-navy-900/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                      <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                      Recovery Guidance Preview
                    </span>
                    <Badge tone="amber">Gemini API Not Connected</Badge>
                  </div>

                  <p className="mt-2 text-xs leading-relaxed text-slate-300">
                    {selectedIncident.aiPreview.summary}
                  </p>
                  <p className="mt-2 text-[11px] text-slate-400">
                    <span className="font-medium text-slate-200">Likely Cause:</span>{' '}
                    {selectedIncident.aiPreview.likelyRootCause}
                  </p>

                  <ul className="mt-3 space-y-1.5">
                    {selectedIncident.aiPreview.recoverySteps.map((step) => (
                      <li
                        key={step}
                        className="flex items-start gap-2 text-xs text-slate-200"
                      >
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-3 flex items-start gap-2 rounded-md border border-amber-500/20 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
                    <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <span>{selectedIncident.aiPreview.safetyNote}</span>
                  </div>
                </div>
              </div>
            </Card>
          ) : (
            <Card className="p-8 text-center">
              <p className="text-sm font-medium text-slate-200">
                No incident selected
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Adjust your search or filters to review incident details.
              </p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
