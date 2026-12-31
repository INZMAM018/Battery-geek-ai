import { useState } from 'react';
import {
  Award,
  Clock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  UserCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { useFilteredTechnicians } from '../hooks/useDashboardFilters';
import { formatMinutes } from '../lib/formatters';
import type {
  Incident,
  Technician,
  TechnicianAvailability,
} from '../types';
import { Badge } from '../components/ui/Badge';
import { Card, CardHeader } from '../components/ui/Card';
import { DemoDataBanner } from '../components/ui/DemoDataBanner';
import { PageHeader } from '../components/ui/PageHeader';
import { StatCard } from '../components/ui/StatCard';
import {
  AvailabilityBadge,
  IncidentStatusBadge,
} from '../components/ui/StatusBadges';

interface TechniciansPageProps {
  technicians: Technician[];
  incidents: Incident[];
  searchQuery: string;
  isSupabaseMode?: boolean;
  onSelectIncident: (incidentId: string) => void;
}

const AVAILABILITY_FILTERS: Array<{
  id: TechnicianAvailability | 'all';
  label: string;
}> = [
  { id: 'all', label: 'All' },
  { id: 'available', label: 'Available' },
  { id: 'busy', label: 'On Site' },
  { id: 'off_shift', label: 'Off Shift' },
];

export function TechniciansPage({
  technicians,
  incidents,
  searchQuery,
  isSupabaseMode = false,
  onSelectIncident,
}: TechniciansPageProps) {
  const [availabilityFilter, setAvailabilityFilter] = useState<
    TechnicianAvailability | 'all'
  >('all');
  const [selectedTechId, setSelectedTechId] = useState<string>(
    technicians[0]?.id ?? '',
  );

  const filtered = useFilteredTechnicians(
    technicians,
    searchQuery,
    availabilityFilter,
  );

  const selectedTech =
    technicians.find((t) => t.id === selectedTechId) ?? filtered[0] ?? null;

  const assignedIncidentsForTech = selectedTech
    ? incidents.filter((i) => i.assignedTechnicianId === selectedTech.id)
    : [];

  const availableCount = technicians.filter(
    (t) => t.availability === 'available',
  ).length;
  const busyCount = technicians.filter((t) => t.availability === 'busy').length;
  const offShiftCount = technicians.filter(
    (t) => t.availability === 'off_shift',
  ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Technician Management"
        description="Coordinate field engineers, availability status, and incident assignments."
        actions={
          <div className="flex flex-wrap gap-1.5">
            {AVAILABILITY_FILTERS.map((filter) => {
              const active = availabilityFilter === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  onClick={() => setAvailabilityFilter(filter.id)}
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
        <DemoDataBanner note="Technician profiles, shift schedules, and contact details (@example.com / 555 numbers) are placeholder demo records." />
      ) : null}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Technicians"
          value={String(technicians.length)}
          hint="Across 5 regional zones (Demo)"
          icon={Users}
          accent="sky"
        />
        <StatCard
          label="Available Now"
          value={String(availableCount)}
          hint="Ready for immediate dispatch (Demo)"
          icon={UserCheck}
          accent="emerald"
        />
        <StatCard
          label="On Site / Active"
          value={String(busyCount)}
          hint="Assigned to active tickets (Demo)"
          icon={Wrench}
          accent="amber"
        />
        <StatCard
          label="Off Shift"
          value={String(offShiftCount)}
          hint="Next scheduled rotation (Demo)"
          icon={Clock}
          accent="sky"
        />
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Technician Directory */}
        <Card className="xl:col-span-7">
          <CardHeader
            title={`Field Team (${filtered.length})`}
            subtitle="Click a technician to inspect assigned incidents and certifications"
            action={
              isSupabaseMode ? (
                <Badge tone="emerald">Supabase</Badge>
              ) : (
                <Badge tone="amber">Demo Data</Badge>
              )
            }
          />
          <div className="divide-y divide-navy-700/80">
            {filtered.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-slate-400">
                No technicians match your current filter.
              </p>
            ) : (
              filtered.map((tech) => {
                const isSelected = selectedTech?.id === tech.id;
                const activeCount = incidents.filter(
                  (i) =>
                    i.assignedTechnicianId === tech.id &&
                    i.status !== 'resolved',
                ).length;

                return (
                  <button
                    key={tech.id}
                    type="button"
                    onClick={() => setSelectedTechId(tech.id)}
                    className={`flex w-full flex-wrap items-center justify-between gap-4 px-5 py-4 text-left transition-colors ${
                      isSelected ? 'bg-emerald-500/10' : 'hover:bg-navy-750/70'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-navy-600 bg-navy-750 text-xs font-semibold text-emerald-300">
                        {tech.initials}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-white">
                          {tech.name}
                        </p>
                        <p className="truncate text-xs text-slate-400">
                          {tech.role} · {tech.region}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {tech.specialization}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="text-right text-[11px]">
                        <p className="tabular-nums font-medium text-slate-200">
                          {activeCount} open
                        </p>
                        <p className="tabular-nums text-slate-400">
                          {tech.completedThisMonth} resolved / mo
                        </p>
                      </div>
                      <AvailabilityBadge availability={tech.availability} />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </Card>

        {/* Technician Profile Detail */}
        <div className="xl:col-span-5">
          {selectedTech ? (
            <Card className="sticky top-20">
              <CardHeader
                title={selectedTech.name}
                subtitle={`${selectedTech.role} · ${selectedTech.id}`}
                action={
                  <AvailabilityBadge availability={selectedTech.availability} />
                }
              />

              <div className="space-y-5 p-5">
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg border border-navy-700 bg-navy-900/60 p-3">
                    <p className="text-[11px] text-slate-400">Avg. Resolution</p>
                    <p className="tabular-nums mt-1 text-base font-semibold text-white">
                      {formatMinutes(selectedTech.avgResolutionMins)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-navy-700 bg-navy-900/60 p-3">
                    <p className="text-[11px] text-slate-400">Completed (30d)</p>
                    <p className="tabular-nums mt-1 text-base font-semibold text-white">
                      {selectedTech.completedThisMonth}
                    </p>
                  </div>
                </div>

                {/* Contact & Region */}
                <div className="space-y-2 rounded-lg border border-navy-700 bg-navy-900/60 p-3.5 text-xs">
                  <div className="flex items-center gap-2 text-slate-300">
                    <MapPin className="h-3.5 w-3.5 text-emerald-400" />
                    <span>
                      {selectedTech.region} · Shift {selectedTech.shiftWindow}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-300">
                    <Mail className="h-3.5 w-3.5 text-slate-400" />
                    <span>{selectedTech.email}</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-300">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    <span>{selectedTech.phone}</span>
                  </div>
                </div>

                {/* Certifications */}
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    <Award className="h-3.5 w-3.5 text-emerald-400" />
                    Certifications (Demo)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {selectedTech.certifications.map((cert) => (
                      <Badge key={cert} tone="slate">
                        <ShieldCheck className="h-3 w-3 text-emerald-400" />
                        {cert}
                      </Badge>
                    ))}
                  </div>
                </div>

                {/* Assigned Stations */}
                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Covered Stations
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {selectedTech.assignedStations.map((stationId) => (
                      <Badge key={stationId} tone="emerald">
                        {stationId}
                      </Badge>
                    ))}
                  </div>
                </div>

                {/* Assigned Incidents */}
                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Assigned Incidents ({assignedIncidentsForTech.length})
                  </p>
                  {assignedIncidentsForTech.length === 0 ? (
                    <p className="rounded-lg border border-navy-700 bg-navy-900/50 px-3 py-4 text-center text-xs text-slate-400">
                      No incidents currently assigned.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {assignedIncidentsForTech.map((incident) => (
                        <button
                          key={incident.id}
                          type="button"
                          onClick={() => onSelectIncident(incident.id)}
                          className="flex w-full items-center justify-between gap-3 rounded-lg border border-navy-700 bg-navy-900/60 px-3 py-2.5 text-left transition-colors hover:border-emerald-500/40"
                        >
                          <div className="min-w-0">
                            <p className="text-[11px] text-slate-400">
                              {incident.id} · {incident.stationId}
                            </p>
                            <p className="truncate text-xs font-medium text-white">
                              {incident.title}
                            </p>
                          </div>
                          <IncidentStatusBadge status={incident.status} />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </Card>
          ) : (
            <Card className="p-8 text-center">
              <p className="text-sm font-medium text-slate-200">
                No technician selected
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {technicians.length === 0 && isSupabaseMode
                  ? 'No technician records found in Supabase yet.'
                  : 'Adjust your search or availability filter to view technician details.'}
              </p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
