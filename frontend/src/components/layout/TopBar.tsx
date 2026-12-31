import { useEffect, useRef, useState } from 'react';
import { Bell, Database, FlaskConical, Menu, Search } from 'lucide-react';
import type { Incident, PageId, SupabaseStatus } from '../../types';
import { SeverityBadge } from '../ui/StatusBadges';

interface TopBarProps {
  activePage: PageId;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onOpenMobileMenu: () => void;
  activeIncidents: Incident[];
  onSelectIncident: (incidentId: string) => void;
  supabaseStatus: SupabaseStatus;
}

const PAGE_META: Record<PageId, { title: string; section: string }> = {
  overview: { title: 'Overview', section: 'Fleet Operations' },
  stations: { title: 'Station Monitoring', section: 'Telemetry' },
  incidents: { title: 'Incident Management', section: 'Recovery' },
  technicians: { title: 'Technician Management', section: 'Field Ops' },
  analytics: { title: 'Analytics', section: 'Reliability' },
};

export function TopBar({
  activePage,
  searchQuery,
  onSearchChange,
  onOpenMobileMenu,
  activeIncidents,
  onSelectIncident,
  supabaseStatus,
}: TopBarProps) {
  const [alertsOpen, setAlertsOpen] = useState(false);
  const alertsRef = useRef<HTMLDivElement>(null);
  const meta = PAGE_META[activePage];
  const searchDisabled = activePage === 'analytics';

  useEffect(() => {
    if (!alertsOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        alertsRef.current &&
        !alertsRef.current.contains(event.target as Node)
      ) {
        setAlertsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAlertsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [alertsOpen]);

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-navy-700 bg-navy-900/95 px-4 backdrop-blur sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="rounded-lg p-2 text-slate-300 hover:bg-navy-800 hover:text-white lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
            {meta.section}
          </p>
          <h1 className="truncate text-base font-semibold text-white">
            {meta.title}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {/* Quick search */}
        <label className="relative hidden md:block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            value={searchDisabled ? '' : searchQuery}
            disabled={searchDisabled}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder={
              searchDisabled
                ? 'Search unavailable on Analytics'
                : 'Search stations, incidents, techs...'
            }
            className="w-60 rounded-lg border border-navy-600 bg-navy-950/70 py-1.5 pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 xl:w-72"
          />
        </label>

        {/* Always-visible data provenance pill */}
        {supabaseStatus.state === 'connected_live' ? (
          <div className="hidden items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300 sm:flex">
            <Database className="h-3.5 w-3.5" />
            <span>Supabase Live</span>
          </div>
        ) : supabaseStatus.state === 'connected_empty' ? (
          <div className="hidden items-center gap-1.5 rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs font-medium text-sky-300 sm:flex">
            <Database className="h-3.5 w-3.5" />
            <span>Supabase Ready · Demo Preview</span>
          </div>
        ) : supabaseStatus.state === 'error' ? (
          <div className="hidden items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-1 text-xs font-medium text-rose-300 sm:flex">
            <Database className="h-3.5 w-3.5" />
            <span>Supabase Error · Demo Preview</span>
          </div>
        ) : (
          <div className="hidden items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300 sm:flex">
            <FlaskConical className="h-3.5 w-3.5" />
            <span>
              {supabaseStatus.state === 'checking'
                ? 'Checking Supabase...'
                : 'Demo Data · Not Live'}
            </span>
          </div>
        )}

        {/* Alerts popover */}
        <div ref={alertsRef} className="relative">
          <button
            type="button"
            onClick={() => setAlertsOpen((prev) => !prev)}
            className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-navy-600 bg-navy-800 text-slate-300 transition-colors hover:border-navy-600 hover:bg-navy-700 hover:text-white"
            aria-label="Open demo alerts"
          >
            <Bell className="h-4 w-4" />
            {activeIncidents.length > 0 ? (
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-400" />
            ) : null}
          </button>

          {alertsOpen ? (
            <div className="absolute right-0 mt-2 w-80 rounded-xl border border-navy-600 bg-navy-850 p-3 shadow-xl">
              <div className="flex items-center justify-between border-b border-navy-700 pb-2">
                <p className="text-xs font-semibold text-white">
                  Active Alerts (Demo)
                </p>
                <span className="text-[11px] text-slate-400">
                  {activeIncidents.length} active
                </span>
              </div>
              <div className="mt-2 space-y-2">
                {activeIncidents.length === 0 ? (
                  <p className="py-3 text-center text-xs text-slate-400">
                    No active demo incidents.
                  </p>
                ) : (
                  activeIncidents.slice(0, 4).map((incident) => (
                    <button
                      key={incident.id}
                      type="button"
                      onClick={() => {
                        setAlertsOpen(false);
                        onSelectIncident(incident.id);
                      }}
                      className="w-full rounded-lg border border-navy-700 bg-navy-800/80 p-2.5 text-left transition-colors hover:border-emerald-500/40"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-slate-400">
                          {incident.id} · {incident.stationId}
                        </span>
                        <SeverityBadge severity={incident.severity} />
                      </div>
                      <p className="mt-1 text-xs font-medium text-slate-100">
                        {incident.title}
                      </p>
                    </button>
                  ))
                )}
              </div>
            </div>
          ) : null}
        </div>

        {/* Operator badge */}
        <div className="flex items-center gap-2.5 border-l border-navy-700 pl-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/15 text-xs font-semibold text-emerald-300">
            OP
          </div>
          <div className="hidden leading-tight xl:block">
            <p className="text-xs font-medium text-slate-100">Ops Console</p>
            <p className="text-[11px] text-slate-400">Local Demo</p>
          </div>
        </div>
      </div>
    </header>
  );
}
