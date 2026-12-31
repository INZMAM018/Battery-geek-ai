import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Lock,
  ShieldAlert,
  ShieldCheck,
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
  WorkflowState,
} from '../types';
import { Badge } from '../components/ui/Badge';
import { Card, CardHeader } from '../components/ui/Card';
import { DemoDataBanner } from '../components/ui/DemoDataBanner';
import { PageHeader } from '../components/ui/PageHeader';
import {
  AvailabilityBadge,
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
  onAnalyzeIncident: (incidentId: string) => Promise<void>;
  onTransitionWorkflow: (
    incidentId: string,
    targetState: WorkflowState,
    options: {
      actor: string;
      verificationEvidence?: string;
      notes?: string;
    },
  ) => Promise<void>;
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

const WORKFLOW_STEPS: Array<{ state: WorkflowState; label: string }> = [
  { state: 'DETECTED', label: 'Detected' },
  { state: 'INVESTIGATING', label: 'Investigating' },
  { state: 'ESCALATED', label: 'Escalated' },
  { state: 'REPAIR_IN_PROGRESS', label: 'Repair In Progress' },
  { state: 'VERIFYING', label: 'Verifying' },
  { state: 'RESOLVED', label: 'Resolved' },
];

const NEXT_PRIMARY_ACTION: Partial<
  Record<WorkflowState, { target: WorkflowState; label: string }>
> = {
  DETECTED: { target: 'INVESTIGATING', label: 'Start Investigation' },
  INVESTIGATING: { target: 'ESCALATED', label: 'Escalate to Technician' },
  ESCALATED: { target: 'REPAIR_IN_PROGRESS', label: 'Begin Repair' },
  REPAIR_IN_PROGRESS: { target: 'VERIFYING', label: 'Submit for Verification' },
};

function getWorkflowState(incident: Incident): WorkflowState {
  if (incident.workflowState) return incident.workflowState;
  if (incident.status === 'investigating') return 'INVESTIGATING';
  if (incident.status === 'recovering') return 'REPAIR_IN_PROGRESS';
  if (incident.status === 'resolved') return 'RESOLVED';
  return 'DETECTED';
}

export function IncidentsPage({
  incidents,
  technicians,
  searchQuery,
  selectedIncidentId,
  isSupabaseMode = false,
  onSelectIncident,
  onAnalyzeIncident,
  onTransitionWorkflow,
  onAssignTechnician,
}: IncidentsPageProps) {
  const [statusFilter, setStatusFilter] = useState<IncidentStatus | 'all'>('all');
  const [severityFilter, setSeverityFilter] = useState<IncidentSeverity | 'all'>('all');

  // Demo-only authorization toggle so operators can unlock assignment/workflow actions.
  const [isAuthorizedDemoUser, setIsAuthorizedDemoUser] = useState(true);

  const [actionBusy, setActionBusy] = useState<'analyze' | 'transition' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const [transitionNotes, setTransitionNotes] = useState('');
  const [verificationEvidence, setVerificationEvidence] = useState('');
  const [verificationConfirmed, setVerificationConfirmed] = useState(false);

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

  useEffect(() => {
    setActionError(null);
    setActionSuccess(null);
    setTransitionNotes('');
    setVerificationEvidence('');
    setVerificationConfirmed(false);
  }, [selectedIncident?.id]);

  const counts = useMemo(
    () => ({
      open: incidents.filter((i) => i.status === 'open').length,
      investigating: incidents.filter((i) => i.status === 'investigating').length,
      recovering: incidents.filter((i) => i.status === 'recovering').length,
      resolved: incidents.filter((i) => i.status === 'resolved').length,
    }),
    [incidents],
  );

  const currentWorkflowState = selectedIncident
    ? getWorkflowState(selectedIncident)
    : 'DETECTED';
  const currentStepIndex = WORKFLOW_STEPS.findIndex(
    (step) => step.state === currentWorkflowState,
  );
  const nextPrimary = NEXT_PRIMARY_ACTION[currentWorkflowState];

  const assignedTech = selectedIncident
    ? technicians.find((t) => t.id === selectedIncident.assignedTechnicianId) ?? null
    : null;

  const canCloseIncident =
    currentWorkflowState === 'VERIFYING' &&
    verificationEvidence.trim().length > 0 &&
    verificationConfirmed;

  const handleAnalyze = async () => {
    if (!selectedIncident) return;
    setActionBusy('analyze');
    setActionError(null);
    setActionSuccess(null);
    try {
      await onAnalyzeIncident(selectedIncident.id);
      setActionSuccess('Diagnostic analysis completed and updated.');
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Could not run AI diagnosis. Ensure the FastAPI backend is running.',
      );
    } finally {
      setActionBusy(null);
    }
  };

  const handleTransition = async (targetState: WorkflowState) => {
    if (!selectedIncident) return;
    setActionBusy('transition');
    setActionError(null);
    setActionSuccess(null);
    try {
      await onTransitionWorkflow(selectedIncident.id, targetState, {
        actor: assignedTech?.id ?? 'demo-operator',
        verificationEvidence:
          targetState === 'RESOLVED' ? verificationEvidence.trim() : undefined,
        notes: transitionNotes.trim() || undefined,
      });
      setTransitionNotes('');
      setVerificationEvidence('');
      setVerificationConfirmed(false);
      setActionSuccess(`Workflow transitioned to ${targetState}.`);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Workflow transition failed.',
      );
    } finally {
      setActionBusy(null);
    }
  };

  const confidencePct =
    typeof selectedIncident?.aiPreview.confidence === 'number'
      ? Math.round(selectedIncident.aiPreview.confidence * 100)
      : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Incident Management"
        description="Track automatically detected faults, sensor evidence, AI diagnosis, technician assignment, and verified recovery."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* Demo role switch */}
            <button
              type="button"
              onClick={() => setIsAuthorizedDemoUser((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                isAuthorizedDemoUser
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-navy-600 bg-navy-800 text-slate-300 hover:text-white'
              }`}
              title="Toggle authorized demo operator role"
            >
              {isAuthorizedDemoUser ? (
                <ShieldCheck className="h-3.5 w-3.5" />
              ) : (
                <Lock className="h-3.5 w-3.5" />
              )}
              <span>
                {isAuthorizedDemoUser ? 'Authorized Demo Operator' : 'Read-Only Viewer'}
              </span>
            </button>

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
        <DemoDataBanner note="Supabase is not configured. Showing demo incidents with the same controlled workflow and verification-gated closure." />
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
        <Card className="xl:col-span-6">
          <CardHeader
            title={`Detected Faults & Incidents (${filtered.length})`}
            subtitle="Live updates arrive automatically via Supabase Realtime"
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
            <table className="w-full min-w-[540px] text-left text-xs">
              <thead className="border-b border-navy-700 bg-navy-900/50 text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Incident / Station</th>
                  <th className="px-4 py-3 font-medium">Severity</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Technician</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-700/80">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-5 py-8 text-center text-slate-400">
                      {incidents.length === 0 && isSupabaseMode
                        ? 'No incidents recorded in Supabase yet.'
                        : 'No incidents match the selected filters.'}
                    </td>
                  </tr>
                ) : (
                  filtered.map((incident) => {
                    const isSelected = selectedIncident?.id === incident.id;
                    const assignee = technicians.find(
                      (t) => t.id === incident.assignedTechnicianId,
                    );
                    const state = getWorkflowState(incident);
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
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[11px] text-slate-400">
                              {incident.id}
                            </span>
                            <span className="font-mono text-[11px] text-emerald-300">
                              {incident.stationId}
                            </span>
                            <span className="rounded bg-navy-700 px-1.5 py-0.5 text-[10px] text-slate-300">
                              {incident.category}
                            </span>
                            {incident.evidence.length > 0 ? (
                              <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] text-sky-300">
                                Auto-detected
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-1 font-medium text-white">
                            {incident.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            {incident.stationName} · {state} · {incident.detectedAt}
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
        <div className="xl:col-span-6">
          {selectedIncident ? (
            <Card className="sticky top-20">
              <CardHeader
                title={`${selectedIncident.id} · ${selectedIncident.stationId}`}
                subtitle={`${selectedIncident.stationName} · Detected ${selectedIncident.detectedAt}`}
                action={<SeverityBadge severity={selectedIncident.severity} />}
              />

              <div className="space-y-5 p-5">
                {/* Summary & provenance */}
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <IncidentStatusBadge status={selectedIncident.status} />
                    <DataSourceBadge source={selectedIncident.dataSource} />
                    <Badge tone="slate">{currentWorkflowState}</Badge>
                    {selectedIncident.evidence.length > 0 ? (
                      <Badge tone="sky">Auto-detected fault</Badge>
                    ) : null}
                  </div>
                  <h3 className="mt-2.5 text-sm font-semibold text-white">
                    {selectedIncident.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    {selectedIncident.summary}
                  </p>
                </div>

                {/* Action feedback banners */}
                {actionError ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    <span>{actionError}</span>
                  </div>
                ) : null}
                {actionSuccess ? (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    <span>{actionSuccess}</span>
                  </div>
                ) : null}

                {/* Controlled Workflow Status & Timeline */}
                <div className="rounded-lg border border-navy-700 bg-navy-900/60 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Controlled Recovery Timeline
                    </p>
                    <span className="text-[11px] text-slate-400">
                      Updated {selectedIncident.updatedAt}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {WORKFLOW_STEPS.map((step, index) => {
                      const isDone =
                        currentStepIndex > index ||
                        currentWorkflowState === 'RESOLVED';
                      const isCurrent = step.state === currentWorkflowState;
                      return (
                        <div
                          key={step.state}
                          className={`rounded-lg border px-2.5 py-2 text-[11px] ${
                            isCurrent
                              ? 'border-emerald-500/50 bg-emerald-500/15 font-semibold text-emerald-200'
                              : isDone
                                ? 'border-emerald-500/20 bg-navy-800/80 text-emerald-300/85'
                                : 'border-navy-700 bg-navy-900/50 text-slate-500'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                isCurrent
                                  ? 'bg-emerald-400'
                                  : isDone
                                    ? 'bg-emerald-400/70'
                                    : 'bg-slate-600'
                              }`}
                            />
                            <span className="truncate">{step.label}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {selectedIncident.lastTransitionActor ||
                  selectedIncident.lastTransitionNotes ? (
                    <div className="mt-3 border-t border-navy-700 pt-2.5 text-[11px] text-slate-400">
                      <span>
                        Last transition:{' '}
                        <span className="text-slate-200">
                          {selectedIncident.lastTransitionActor ?? 'operator'}
                        </span>
                      </span>
                      {selectedIncident.lastTransitionAt ? (
                        <span> · {selectedIncident.lastTransitionAt}</span>
                      ) : null}
                      {selectedIncident.lastTransitionNotes ? (
                        <p className="mt-1 text-slate-300">
                          Note: {selectedIncident.lastTransitionNotes}
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {/* Assigned Technician */}
                <div className="rounded-lg border border-navy-700 bg-navy-900/60 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      <UserCheck className="h-3.5 w-3.5 text-emerald-400" />
                      Assigned Technician
                    </span>
                    {assignedTech ? (
                      <AvailabilityBadge availability={assignedTech.availability} />
                    ) : (
                      <Badge tone="slate">Unassigned</Badge>
                    )}
                  </div>

                  <p className="mt-2 text-xs text-slate-200">
                    {assignedTech
                      ? `${assignedTech.name} · ${assignedTech.role} (${assignedTech.region})`
                      : 'No technician assigned yet.'}
                  </p>

                  <div className="mt-3">
                    <select
                      value={selectedIncident.assignedTechnicianId ?? ''}
                      disabled={!isAuthorizedDemoUser}
                      onChange={(event) =>
                        onAssignTechnician(
                          selectedIncident.id,
                          event.target.value || null,
                        )
                      }
                      aria-label="Assign technician"
                      className="w-full rounded-lg border border-navy-600 bg-navy-800 px-2.5 py-1.5 text-xs text-white focus:border-emerald-500/60 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <option value="">Unassigned</option>
                      {technicians.map((tech) => (
                        <option key={tech.id} value={tech.id}>
                          {tech.name} ({tech.region})
                        </option>
                      ))}
                    </select>
                    <p className="mt-1.5 text-[11px] text-slate-500">
                      {!isAuthorizedDemoUser
                        ? 'Switch to Authorized Demo Operator above to assign technicians.'
                        : isSupabaseMode
                          ? 'Authorized demo assignment updates local UI state only until a PATCH /api/incidents/:id endpoint is added.'
                          : 'Authorized demo assignment (local state).'}
                    </p>
                  </div>
                </div>

                {/* Sensor Evidence */}
                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Sensor Evidence
                  </p>
                  {selectedIncident.evidence.length === 0 ? (
                    <p className="rounded-lg border border-navy-700 bg-navy-900/50 px-3 py-3 text-xs text-slate-400">
                      No structured sensor evidence attached yet.
                    </p>
                  ) : (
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
                  )}
                </div>

                {/* AI Diagnosis & Confidence */}
                <div className="rounded-lg border border-emerald-500/20 bg-navy-900/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                      <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                      AI Diagnosis &amp; Safe Recovery
                    </span>
                    <div className="flex items-center gap-2">
                      {selectedIncident.aiPreview.analysisSource === 'gemini' ? (
                        <Badge tone="emerald">Gemini</Badge>
                      ) : selectedIncident.aiPreview.analysisSource ===
                        'deterministic_fallback' ? (
                        <Badge tone="sky">Fallback Mode</Badge>
                      ) : selectedIncident.aiPreview.isDemoPlaceholder ? (
                        <Badge tone="amber">Demo Preview</Badge>
                      ) : (
                        <Badge tone="slate">Pending</Badge>
                      )}

                      {isSupabaseMode && currentWorkflowState !== 'RESOLVED' ? (
                        <button
                          type="button"
                          onClick={handleAnalyze}
                          disabled={!isAuthorizedDemoUser || actionBusy !== null}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-300 transition-colors hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {actionBusy === 'analyze' ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Sparkles className="h-3 w-3" />
                          )}
                          Run AI Diagnosis
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {/* Confidence bar */}
                  <div className="mt-3 flex items-center gap-3">
                    <span className="text-[11px] text-slate-400">Confidence:</span>
                    {confidencePct !== null ? (
                      <>
                        <div className="h-1.5 w-24 overflow-hidden rounded-full bg-navy-700">
                          <div
                            className={`h-full rounded-full ${
                              confidencePct >= 75
                                ? 'bg-emerald-400'
                                : confidencePct >= 50
                                  ? 'bg-amber-400'
                                  : 'bg-rose-400'
                            }`}
                            style={{ width: `${confidencePct}%` }}
                          />
                        </div>
                        <span className="tabular-nums text-[11px] font-medium text-slate-200">
                          {confidencePct}% ({selectedIncident.aiPreview.confidenceLabel})
                        </span>
                      </>
                    ) : (
                      <span className="text-[11px] text-slate-300">
                        {selectedIncident.aiPreview.confidenceLabel}
                      </span>
                    )}
                    {selectedIncident.aiPreview.escalateToTechnician ? (
                      <Badge tone="rose">Escalation Recommended</Badge>
                    ) : null}
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-slate-300">
                    {selectedIncident.aiPreview.summary}
                  </p>

                  {selectedIncident.aiPreview.probableCauses &&
                  selectedIncident.aiPreview.probableCauses.length > 0 ? (
                    <div className="mt-2.5 text-[11px] text-slate-400">
                      <span className="font-medium text-slate-200">
                        Probable Causes:
                      </span>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-300">
                        {selectedIncident.aiPreview.probableCauses.map((cause) => (
                          <li key={cause}>{cause}</li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <p className="mt-2 text-[11px] text-slate-400">
                      <span className="font-medium text-slate-200">Likely Cause:</span>{' '}
                      {selectedIncident.aiPreview.likelyRootCause}
                    </p>
                  )}

                  {selectedIncident.aiPreview.recommendedSafeAction ? (
                    <div className="mt-3 rounded-md border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-100">
                      <span className="font-semibold text-emerald-300">
                        Next Safe Action:{' '}
                      </span>
                      {selectedIncident.aiPreview.recommendedSafeAction}
                    </div>
                  ) : null}

                  {selectedIncident.aiPreview.recoverySteps.length > 0 ? (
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
                  ) : null}

                  <div className="mt-3 flex items-start gap-2 rounded-md border border-amber-500/20 bg-amber-500/10 p-2.5 text-[11px] text-amber-200">
                    <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <span>{selectedIncident.aiPreview.safetyNote}</span>
                  </div>
                </div>

                {/* Repair & Verification Evidence */}
                <div className="rounded-lg border border-navy-700 bg-navy-900/60 p-4">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    <ClipboardCheck className="h-3.5 w-3.5 text-emerald-400" />
                    Repair &amp; Verification Evidence
                  </p>

                  {selectedIncident.verificationEvidence ? (
                    <div className="mt-2.5 rounded-md border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs text-emerald-100">
                      {selectedIncident.verificationEvidence}
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-slate-400">
                      No repair verification evidence submitted yet. Closure is blocked until recovery is verified.
                    </p>
                  )}

                  {/* Controlled workflow transitions (never skip directly to RESOLVED) */}
                  {currentWorkflowState !== 'RESOLVED' ? (
                    <div className="mt-4 space-y-3 border-t border-navy-700 pt-3">
                      {nextPrimary ? (
                        <>
                          <input
                            type="text"
                            value={transitionNotes}
                            disabled={!isAuthorizedDemoUser || actionBusy !== null}
                            onChange={(event) => setTransitionNotes(event.target.value)}
                            placeholder="Optional operator/technician notes..."
                            className="w-full rounded-lg border border-navy-600 bg-navy-800 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none disabled:opacity-50"
                          />
                          <button
                            type="button"
                            disabled={!isAuthorizedDemoUser || actionBusy !== null}
                            onClick={() => void handleTransition(nextPrimary.target)}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {actionBusy === 'transition' ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : null}
                            {nextPrimary.label}
                          </button>
                        </>
                      ) : null}

                      {currentWorkflowState === 'VERIFYING' ? (
                        <div className="space-y-2.5">
                          <label className="block">
                            <span className="text-[11px] font-medium text-slate-300">
                              Required Verification Evidence (before closure)
                            </span>
                            <textarea
                              rows={3}
                              value={verificationEvidence}
                              disabled={!isAuthorizedDemoUser || actionBusy !== null}
                              onChange={(event) =>
                                setVerificationEvidence(event.target.value)
                              }
                              placeholder="e.g. Cooling intake cleared, station temperature stabilized at 34.8 C for 15 minutes."
                              className="mt-1 w-full rounded-lg border border-navy-600 bg-navy-800 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none disabled:opacity-50"
                            />
                          </label>

                          <label className="flex items-start gap-2 text-[11px] text-slate-300">
                            <input
                              type="checkbox"
                              checked={verificationConfirmed}
                              disabled={!isAuthorizedDemoUser || actionBusy !== null}
                              onChange={(event) =>
                                setVerificationConfirmed(event.target.checked)
                              }
                              className="mt-0.5 rounded border-navy-600 bg-navy-800 text-emerald-500"
                            />
                            <span>
                              I confirm station recovery was verified using real evidence — not AI output alone.
                            </span>
                          </label>

                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={
                                !isAuthorizedDemoUser ||
                                !canCloseIncident ||
                                actionBusy !== null
                              }
                              onClick={() => void handleTransition('RESOLVED')}
                              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-45"
                            >
                              {actionBusy === 'transition' ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              )}
                              Verify &amp; Close Incident
                            </button>

                            <button
                              type="button"
                              disabled={!isAuthorizedDemoUser || actionBusy !== null}
                              onClick={() =>
                                void handleTransition('REPAIR_IN_PROGRESS')
                              }
                              className="rounded-lg border border-navy-600 bg-navy-800 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-navy-700 hover:text-white disabled:opacity-45"
                            >
                              Return to Repair
                            </button>

                            <button
                              type="button"
                              disabled={!isAuthorizedDemoUser || actionBusy !== null}
                              onClick={() => void handleTransition('ESCALATED')}
                              className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-medium text-amber-300 hover:bg-amber-500/20 disabled:opacity-45"
                            >
                              Re-escalate
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
            </Card>
          ) : (
            <Card className="p-8 text-center">
              <p className="text-sm font-medium text-slate-200">
                No incident selected
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {incidents.length === 0 && isSupabaseMode
                  ? 'Detected faults written to Supabase will appear here automatically.'
                  : 'Adjust your search or filters to review incident details.'}
              </p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
