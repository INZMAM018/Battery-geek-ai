import { useEffect, useState } from 'react';
import {
  BatteryCharging,
  Cpu,
  Gauge,
  MapPin,
  Thermometer,
  Zap,
} from 'lucide-react';
import { useFilteredStations } from '../hooks/useDashboardFilters';
import type { Station, StationStatus } from '../types';
import { TelemetryLineChart } from '../components/charts/TelemetryLineChart';
import { Card, CardHeader } from '../components/ui/Card';
import { DemoDataBanner } from '../components/ui/DemoDataBanner';
import { PageHeader } from '../components/ui/PageHeader';
import {
  DataSourceBadge,
  StationStatusBadge,
} from '../components/ui/StatusBadges';

interface StationsPageProps {
  stations: Station[];
  searchQuery: string;
  selectedStationId: string | null;
  isSupabaseMode?: boolean;
  onSelectStation: (stationId: string) => void;
}

const STATUS_FILTERS: Array<{ id: StationStatus | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'online', label: 'Online' },
  { id: 'warning', label: 'Warning' },
  { id: 'fault', label: 'Fault' },
  { id: 'maintenance', label: 'Maintenance' },
];

export function StationsPage({
  stations,
  searchQuery,
  selectedStationId,
  isSupabaseMode = false,
  onSelectStation,
}: StationsPageProps) {
  const [statusFilter, setStatusFilter] = useState<StationStatus | 'all'>('all');
  const filteredStations = useFilteredStations(stations, searchQuery, statusFilter);

  const activeStation =
    filteredStations.find((s) => s.id === selectedStationId) ??
    filteredStations[0] ??
    null;

  useEffect(() => {
    if (!selectedStationId && filteredStations[0]) {
      onSelectStation(filteredStations[0].id);
    }
  }, [selectedStationId, filteredStations, onSelectStation]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Station Monitoring"
        description="Inspect station voltage, current, thermal status, and battery state of charge."
        actions={
          <div className="flex flex-wrap gap-1.5">
            {STATUS_FILTERS.map((filter) => {
              const active = statusFilter === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  onClick={() => setStatusFilter(filter.id)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-navy-600 bg-navy-800 text-slate-300 hover:bg-navy-700 hover:text-white'
                  }`}
                >
                  {filter.label}
                </button>
              );
            })}
          </div>
        }
      />

      {!isSupabaseMode ? (
        <DemoDataBanner note="Station readings below are placeholder demo data. Simulated telemetry from backend/app/simulator/ and real hardware feeds will be tagged separately." />
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Station Cards Grid */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:col-span-7">
          {filteredStations.length === 0 ? (
            <Card className="col-span-full p-8 text-center">
              <p className="text-sm text-slate-300">No stations match your current filter.</p>
            </Card>
          ) : (
            filteredStations.map((station) => {
              const isSelected = activeStation?.id === station.id;
              return (
                <button
                  key={station.id}
                  type="button"
                  onClick={() => onSelectStation(station.id)}
                  className={`rounded-xl border p-5 text-left transition-colors ${
                    isSelected
                      ? 'border-emerald-500/60 bg-navy-800 ring-1 ring-emerald-500/20'
                      : 'border-navy-700 bg-navy-800/80 hover:border-navy-600 hover:bg-navy-750'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-medium text-slate-400">
                        {station.id} · {station.region}
                      </p>
                      <h3 className="mt-0.5 text-sm font-semibold text-white">
                        {station.name}
                      </h3>
                    </div>
                    <StationStatusBadge status={station.status} />
                  </div>

                  {/* Metrics Grid */}
                  <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-lg bg-navy-900/70 px-3 py-2">
                      <span className="text-[11px] text-slate-400">Voltage</span>
                      <p className="tabular-nums mt-0.5 font-medium text-white">
                        {station.voltageV.toFixed(1)} V
                      </p>
                    </div>
                    <div className="rounded-lg bg-navy-900/70 px-3 py-2">
                      <span className="text-[11px] text-slate-400">Current</span>
                      <p className="tabular-nums mt-0.5 font-medium text-white">
                        {station.currentA.toFixed(1)} A
                      </p>
                    </div>
                    <div className="rounded-lg bg-navy-900/70 px-3 py-2">
                      <span className="text-[11px] text-slate-400">Temperature</span>
                      <p
                        className={`tabular-nums mt-0.5 font-medium ${
                          station.temperatureC >= 50
                            ? 'text-rose-300'
                            : station.temperatureC >= 45
                              ? 'text-amber-300'
                              : 'text-white'
                        }`}
                      >
                        {station.temperatureC.toFixed(1)} °C
                      </p>
                    </div>
                    <div className="rounded-lg bg-navy-900/70 px-3 py-2">
                      <span className="text-[11px] text-slate-400">Power</span>
                      <p className="tabular-nums mt-0.5 font-medium text-white">
                        {station.powerKw.toFixed(1)} kW
                      </p>
                    </div>
                  </div>

                  {/* SoC Progress */}
                  <div className="mt-4">
                    <div className="mb-1.5 flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">State of Charge</span>
                      <span className="tabular-nums font-medium text-emerald-300">
                        {station.socPct}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-navy-700">
                      <div
                        className={`h-full rounded-full ${
                          station.status === 'fault'
                            ? 'bg-rose-400'
                            : station.status === 'warning'
                              ? 'bg-amber-400'
                              : 'bg-emerald-400'
                        }`}
                        style={{ width: `${station.socPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-navy-700 pt-3">
                    <span className="text-[11px] text-slate-400">
                      {station.lastHeartbeat}
                    </span>
                    <DataSourceBadge source={station.dataSource} />
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Selected Station Detail Panel */}
        <div className="xl:col-span-5">
          {activeStation ? (
            <Card className="sticky top-20">
              <CardHeader
                title={`${activeStation.name} (${activeStation.id})`}
                subtitle={activeStation.address}
                action={<StationStatusBadge status={activeStation.status} />}
              />

              <div className="space-y-5 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <MapPin className="h-3.5 w-3.5 text-emerald-400" />
                    <span>{activeStation.region}</span>
                    <span>·</span>
                    <span>{activeStation.chargerCount} chargers</span>
                  </div>
                  <DataSourceBadge source={activeStation.dataSource} />
                </div>

                {/* Highlight specs */}
                <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                  <div className="rounded-lg border border-navy-700 bg-navy-900/60 p-3">
                    <Zap className="h-4 w-4 text-emerald-400" />
                    <p className="mt-2 text-[11px] text-slate-400">Uptime</p>
                    <p className="tabular-nums text-sm font-semibold text-white">
                      {activeStation.uptimePct}%
                    </p>
                  </div>
                  <div className="rounded-lg border border-navy-700 bg-navy-900/60 p-3">
                    <Thermometer className="h-4 w-4 text-amber-400" />
                    <p className="mt-2 text-[11px] text-slate-400">Pack Temp</p>
                    <p className="tabular-nums text-sm font-semibold text-white">
                      {activeStation.temperatureC.toFixed(1)} °C
                    </p>
                  </div>
                  <div className="rounded-lg border border-navy-700 bg-navy-900/60 p-3">
                    <BatteryCharging className="h-4 w-4 text-sky-400" />
                    <p className="mt-2 text-[11px] text-slate-400">Active Faults</p>
                    <p className="tabular-nums text-sm font-semibold text-white">
                      {activeStation.activeFaults}
                    </p>
                  </div>
                </div>

                {/* Station Telemetry Chart */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-xs font-semibold text-white">
                      Voltage &amp; Temperature Trend (Demo)
                    </p>
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                      <Gauge className="h-3 w-3" />
                      5 sample points
                    </span>
                  </div>
                  <div className="rounded-lg border border-navy-700 bg-navy-900/50 p-3">
                    <TelemetryLineChart
                      data={activeStation.telemetryHistory}
                      xKey="time"
                      dualAxis
                      height={220}
                      series={[
                        {
                          dataKey: 'voltageV',
                          label: 'Voltage',
                          color: '#34d399',
                          unit: ' V',
                          yAxisId: 'left',
                        },
                        {
                          dataKey: 'temperatureC',
                          label: 'Temp',
                          color: '#f59e0b',
                          unit: ' °C',
                          yAxisId: 'right',
                        },
                      ]}
                    />
                  </div>
                </div>

                {/* Hardware metadata placeholder */}
                <div className="rounded-lg border border-navy-700 bg-navy-900/60 p-3.5 text-xs">
                  <div className="flex items-center gap-2 font-medium text-slate-200">
                    <Cpu className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Station Metadata (Placeholder)</span>
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-y-2 text-[11px]">
                    <span className="text-slate-400">Firmware Version</span>
                    <span className="text-right font-medium text-slate-200">
                      {activeStation.firmwareVersion}
                    </span>
                    <span className="text-slate-400">Last Heartbeat</span>
                    <span className="text-right font-medium text-slate-200">
                      {activeStation.lastHeartbeat}
                    </span>
                    <span className="text-slate-400">Realtime Stream</span>
                    <span className="text-right font-medium text-amber-300">
                      Pending Supabase
                    </span>
                  </div>
                </div>
              </div>
            </Card>
          ) : (
            <Card className="p-8 text-center">
              <p className="text-sm font-medium text-slate-200">
                No station selected
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Adjust your search or status filter to inspect station telemetry.
              </p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
