import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Sparkles,
  Zap,
} from 'lucide-react';
import { ANALYTICS_BY_RANGE } from '../lib/demoData';
import { formatMinutes } from '../lib/formatters';
import type { DataSource, Incident, PageId, Station, TelemetryPoint } from '../types';
import { TelemetryLineChart } from '../components/charts/TelemetryLineChart';
import { Card, CardHeader } from '../components/ui/Card';
import { DemoDataBanner } from '../components/ui/DemoDataBanner';
import { PageHeader } from '../components/ui/PageHeader';
import { StatCard } from '../components/ui/StatCard';
import {
  DataSourceBadge,
  IncidentStatusBadge,
  SeverityBadge,
  StationStatusBadge,
} from '../components/ui/StatusBadges';

interface OverviewPageProps {
  stations: Station[];
  latestTelemetry: TelemetryPoint[];
  incidents: Incident[];
  isSupabaseMode?: boolean;
  onNavigate: (page: PageId) => void;
  onSelectStation: (stationId: string) => void;
  onSelectIncident: (incidentId: string) => void;
}

export function OverviewPage({
  stations,
  latestTelemetry,
  incidents,
  isSupabaseMode = false,
  onNavigate,
  onSelectStation,
  onSelectIncident,
}: OverviewPageProps) {
  const onlineCount = stations.filter((s) => s.status === 'online').length;
  const openIncidents = incidents.filter((i) => i.status !== 'resolved');
  const criticalCount = openIncidents.filter((i) => i.severity === 'critical').length;
  const avgUptime =
    stations.length > 0
      ? stations.reduce((sum, s) => sum + s.uptimePct, 0) / stations.length
      : 0;
  const featuredIncident = openIncidents[0] ?? incidents[0];
  const fleetDataSource: DataSource = !isSupabaseMode
    ? 'demo'
    : stations.some((s) => s.dataSource === 'real_hardware')
      ? 'real_hardware'
      : 'simulated';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fleet Overview"
        description="Real-time-ready monitoring shell for battery stations, active faults, and recovery operations."
        actions={
          <button
            type="button"
            onClick={() => onNavigate('incidents')}
            className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/25"
          >
            Review Incidents
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        }
      />

      {!isSupabaseMode ? <DemoDataBanner /> : null}

      {/* KPI Row */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Stations Online"
          value={`${onlineCount} / ${stations.length}`}
          hint={
            stations.length === 0
              ? 'No stations in database yet'
              : `${stations.length - onlineCount} need attention or maintenance`
          }
          icon={Zap}
          accent="emerald"
        />
        <StatCard
          label="Open Incidents"
          value={String(openIncidents.length)}
          hint={`${criticalCount} critical awaiting recovery`}
          icon={AlertTriangle}
          accent={criticalCount > 0 ? 'rose' : 'amber'}
        />
        <StatCard
          label="Avg. Recovery Time"
          value={
            isSupabaseMode
              ? '—'
              : formatMinutes(ANALYTICS_BY_RANGE['7D'].mttrMinutes)
          }
          hint={
            isSupabaseMode
              ? 'Available once incidents are resolved'
              : '7-day placeholder MTTR metric (Demo)'
          }
          icon={Clock}
          accent="sky"
        />
        <StatCard
          label="Fleet Availability"
          value={stations.length > 0 ? `${avgUptime.toFixed(1)}%` : '—'}
          hint={
            isSupabaseMode
              ? 'Computed from Supabase station records'
              : 'Computed from demo station records'
          }
          icon={Activity}
          accent="emerald"
        />
      </section>

      {/* Main Chart + AI Recovery Preview */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <Card className="xl:col-span-8">
          <CardHeader
            title="Fleet Power Output & Pack Temperature"
            subtitle={
              isSupabaseMode
                ? 'Live Supabase telemetry stream (updates via Realtime)'
                : 'Illustrative placeholder curve — Supabase is not configured'
            }
            action={<DataSourceBadge source={fleetDataSource} />}
          />
          <div className="p-5">
            {latestTelemetry.length === 0 ? (
              <div className="flex h-[290px] items-center justify-center rounded-lg border border-dashed border-navy-600 bg-navy-900/40 px-4 text-center text-xs text-slate-400">
                No telemetry readings yet. Start the backend simulator to stream readings into Supabase.
              </div>
            ) : (
              <TelemetryLineChart
                data={latestTelemetry}
                xKey="time"
                dualAxis
                height={290}
                series={[
                  {
                    dataKey: 'powerKw',
                    label: 'Power',
                    color: '#10b981',
                    unit: ' kW',
                    yAxisId: 'left',
                  },
                  {
                    dataKey: 'temperatureC',
                    label: 'Avg Temp',
                    color: '#f59e0b',
                    unit: ' °C',
                    yAxisId: 'right',
                  },
                ]}
              />
            )}
          </div>
        </Card>

        <Card className="flex flex-col xl:col-span-4">
          <CardHeader
            title="AI Recovery Assistant"
            subtitle="Layout preview for future Gemini analysis"
            action={
              <span className="inline-flex items-center gap-1 rounded-full border border-navy-600 bg-navy-700 px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
                <Sparkles className="h-3 w-3 text-emerald-400" />
                Not Connected
              </span>
            }
          />
          <div className="flex flex-1 flex-col justify-between p-5">
            {featuredIncident ? (
              <div className="space-y-4">
                <div className="rounded-lg border border-navy-700 bg-navy-900/70 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-400">
                      {featuredIncident.id} · {featuredIncident.stationId}
                    </span>
                    <SeverityBadge severity={featuredIncident.severity} />
                  </div>
                  <p className="mt-1.5 text-sm font-medium text-white">
                    {featuredIncident.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    {featuredIncident.aiPreview.summary}
                  </p>
                </div>

                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Sample Safe Recovery Steps (Demo)
                  </p>
                  <ul className="mt-2 space-y-2">
                    {featuredIncident.aiPreview.recoverySteps.slice(0, 3).map((step) => (
                      <li
                        key={step}
                        className="flex items-start gap-2 text-xs text-slate-300"
                      >
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-400">No active incidents to preview.</p>
            )}

            <button
              type="button"
              onClick={() =>
                featuredIncident
                  ? onSelectIncident(featuredIncident.id)
                  : onNavigate('incidents')
              }
              className="mt-5 w-full rounded-lg border border-navy-600 bg-navy-750 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-emerald-500/40 hover:text-white"
            >
              Open Incident Details
            </button>
          </div>
        </Card>
      </section>

      {/* Station Health Table + Active Incidents List */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader
            title="Station Health Snapshot"
            subtitle="Click any station to inspect metrics and telemetry history"
            action={
              <button
                type="button"
                onClick={() => onNavigate('stations')}
                className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
              >
                View all stations
              </button>
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-xs">
              <thead className="border-b border-navy-700 bg-navy-900/50 text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Station</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">SoC</th>
                  <th className="px-4 py-3 font-medium">Temp</th>
                  <th className="px-4 py-3 font-medium">Voltage</th>
                  <th className="px-5 py-3 font-medium">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-700/80">
                {stations.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-8 text-center text-xs text-slate-400"
                    >
                      No stations found in Supabase yet. Run the simulator to populate live station records.
                    </td>
                  </tr>
                ) : (
                  stations.map((station) => (
                  <tr
                    key={station.id}
                    onClick={() => onSelectStation(station.id)}
                    className="cursor-pointer transition-colors hover:bg-navy-750/70"
                  >
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-white">{station.name}</p>
                      <p className="text-[11px] text-slate-400">
                        {station.id} · {station.region}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <StationStatusBadge status={station.status} />
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-14 overflow-hidden rounded-full bg-navy-700">
                          <div
                            className="h-full rounded-full bg-emerald-400"
                            style={{ width: `${station.socPct}%` }}
                          />
                        </div>
                        <span className="tabular-nums text-slate-300">
                          {station.socPct}%
                        </span>
                      </div>
                    </td>
                    <td
                      className={`tabular-nums px-4 py-3.5 ${
                        station.temperatureC >= 50
                          ? 'font-medium text-rose-300'
                          : station.temperatureC >= 45
                            ? 'font-medium text-amber-300'
                            : 'text-slate-300'
                      }`}
                    >
                      {station.temperatureC.toFixed(1)} °C
                    </td>
                    <td className="tabular-nums px-4 py-3.5 text-slate-300">
                      {station.voltageV.toFixed(1)} V
                    </td>
                    <td className="px-5 py-3.5">
                      <DataSourceBadge source={station.dataSource} />
                    </td>
                  </tr>
                ))
                )}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="xl:col-span-5">
          <CardHeader
            title="Recent Incidents"
            subtitle={
              isSupabaseMode
                ? 'Active and recently resolved incidents from Supabase'
                : 'Active and recently resolved demo events'
            }
            action={
              <button
                type="button"
                onClick={() => onNavigate('incidents')}
                className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
              >
                Manage all
              </button>
            }
          />
          <div className="divide-y divide-navy-700/80">
            {incidents.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-slate-400">
                No incidents recorded in Supabase yet.
              </p>
            ) : (
              incidents.slice(0, 4).map((incident) => (
              <button
                key={incident.id}
                type="button"
                onClick={() => onSelectIncident(incident.id)}
                className="flex w-full items-start justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-navy-750/70"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-medium text-slate-400">
                      {incident.id}
                    </span>
                    <SeverityBadge severity={incident.severity} />
                  </div>
                  <p className="mt-1 truncate text-sm font-medium text-white">
                    {incident.title}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {incident.stationName} · {incident.detectedAt}
                  </p>
                </div>
                <div className="shrink-0 pt-0.5">
                  <IncidentStatusBadge status={incident.status} />
                </div>
              </button>
            ))
            )}
          </div>
        </Card>
      </section>
    </div>
  );
}
