import { useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import { ANALYTICS_BY_RANGE } from '../lib/demoData';
import { formatMinutes } from '../lib/formatters';
import { IncidentTrendChart } from '../components/charts/IncidentTrendChart';
import { TelemetryLineChart } from '../components/charts/TelemetryLineChart';
import { UtilizationBarChart } from '../components/charts/UtilizationBarChart';
import { Card, CardHeader } from '../components/ui/Card';
import { DemoDataBanner } from '../components/ui/DemoDataBanner';
import { PageHeader } from '../components/ui/PageHeader';
import { StatCard } from '../components/ui/StatCard';
import { DataSourceBadge } from '../components/ui/StatusBadges';

type DateRange = '7D' | '14D' | '30D';

const RANGES: DateRange[] = ['7D', '14D', '30D'];

export function AnalyticsPage() {
  const [range, setRange] = useState<DateRange>('7D');
  const snapshot = ANALYTICS_BY_RANGE[range];

  const maxFaultCount = Math.max(
    ...snapshot.faultBreakdown.map((item) => item.count),
    1,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reliability Analytics"
        description="Track recovery efficiency, station utilization, and recurring fault categories."
        actions={
          <div className="flex rounded-lg border border-navy-600 bg-navy-900 p-0.5">
            {RANGES.map((item) => {
              const active = range === item;
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => setRange(item)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>
        }
      />

      <DemoDataBanner note={`All charts and metrics below reflect ${snapshot.rangeLabel} placeholder values until Supabase historical data is connected.`} />

      {/* KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Mean Time to Recover"
          value={formatMinutes(snapshot.mttrMinutes)}
          hint={`${snapshot.mttrDelta} (Demo)`}
          icon={Clock}
          accent="emerald"
        />
        <StatCard
          label="Fleet Uptime"
          value={`${snapshot.fleetUptimePct.toFixed(1)}%`}
          hint={`${snapshot.uptimeDelta} (Demo)`}
          icon={Activity}
          accent="emerald"
        />
        <StatCard
          label="Incidents Resolved"
          value={String(snapshot.incidentsResolved)}
          hint={`${snapshot.resolvedDelta} (Demo)`}
          icon={CheckCircle2}
          accent="sky"
        />
        <StatCard
          label="First-Time Fix Rate"
          value={`${snapshot.firstTimeFixPct}%`}
          hint={`${snapshot.fixRateDelta} (Demo)`}
          icon={ShieldCheck}
          accent="amber"
        />
      </section>

      {/* Primary Charts */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader
            title="Incidents Opened vs. Resolved"
            subtitle={snapshot.rangeLabel}
            action={<DataSourceBadge source="demo" />}
          />
          <div className="p-5">
            <IncidentTrendChart data={snapshot.incidentTrend} height={280} />
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Station Utilization (%)"
            subtitle="Average active bay load per station"
            action={<DataSourceBadge source="demo" />}
          />
          <div className="p-5">
            <UtilizationBarChart data={snapshot.utilization} height={280} />
          </div>
        </Card>
      </section>

      {/* Secondary Row */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <Card className="xl:col-span-7">
          <CardHeader
            title="Voltage & Temperature Stability"
            subtitle="Fleet average trend across selected time range"
            action={<DataSourceBadge source="demo" />}
          />
          <div className="p-5">
            <TelemetryLineChart
              data={snapshot.stabilityTrend}
              xKey="day"
              dualAxis
              height={260}
              series={[
                {
                  dataKey: 'avgVoltageV',
                  label: 'Avg Voltage',
                  color: '#34d399',
                  unit: ' V',
                  yAxisId: 'left',
                },
                {
                  dataKey: 'avgTempC',
                  label: 'Avg Temp',
                  color: '#f59e0b',
                  unit: ' °C',
                  yAxisId: 'right',
                },
              ]}
            />
          </div>
        </Card>

        <Card className="xl:col-span-5">
          <CardHeader
            title="Fault Category Breakdown"
            subtitle="Most common anomaly sources (Demo)"
            action={<DataSourceBadge source="demo" />}
          />
          <div className="space-y-4 p-5">
            {snapshot.faultBreakdown.map((item) => {
              const widthPct = Math.round((item.count / maxFaultCount) * 100);
              return (
                <div key={item.category}>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200">
                      {item.category}
                    </span>
                    <span className="tabular-nums text-slate-400">
                      {item.count} events
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-navy-700">
                    <div
                      className="h-full rounded-full bg-emerald-400/90 transition-all"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}

            <div className="mt-4 rounded-lg border border-navy-700 bg-navy-900/60 p-3 text-[11px] leading-relaxed text-slate-400">
              Energy delivered summary and automated anomaly root-cause trends will populate from PostgreSQL once the backend pipeline is active.
            </div>
          </div>
        </Card>
      </section>
    </div>
  );
}
