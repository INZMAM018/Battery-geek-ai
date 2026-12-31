import {
  Activity,
  AlertTriangle,
  BarChart3,
  BatteryCharging,
  Database,
  FlaskConical,
  LayoutDashboard,
  Users,
  X,
} from 'lucide-react';
import type { PageId, SupabaseStatus } from '../../types';

interface SidebarProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  openIncidentCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  supabaseStatus: SupabaseStatus;
}

const NAV_ITEMS: Array<{
  id: PageId;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'stations', label: 'Station Monitoring', icon: Activity },
  { id: 'incidents', label: 'Incidents', icon: AlertTriangle },
  { id: 'technicians', label: 'Technicians', icon: Users },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
];

export function Sidebar({
  activePage,
  onNavigate,
  openIncidentCount,
  mobileOpen,
  onCloseMobile,
  supabaseStatus,
}: SidebarProps) {
  const handleSelect = (page: PageId) => {
    onNavigate(page);
    onCloseMobile();
  };

  return (
    <>
      {/* Backdrop for narrower screens */}
      {mobileOpen ? (
        <div
          className="fixed inset-0 z-30 bg-navy-950/75 backdrop-blur-sm lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      ) : null}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-navy-700 bg-navy-900 transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand */}
        <div className="flex h-16 items-center justify-between border-b border-navy-700 px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
              <BatteryCharging className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold leading-tight text-white">
                Battery-geek AI
              </p>
              <p className="text-[11px] text-slate-400">Station Back in Service</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-navy-800 hover:text-white lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Primary">
          <p className="px-3 pb-2 text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Operations
          </p>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`group flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-inset ring-emerald-500/25'
                    : 'text-slate-300 hover:bg-navy-800 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`h-4 w-4 ${
                      isActive
                        ? 'text-emerald-400'
                        : 'text-slate-400 group-hover:text-slate-200'
                    }`}
                  />
                  {item.label}
                </span>
                {item.id === 'incidents' && openIncidentCount > 0 ? (
                  <span className="tabular-nums rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-300">
                    {openIncidentCount}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Connection status footer */}
        <div className="border-t border-navy-700 p-4">
          {supabaseStatus.state === 'connected_live' ? (
            <div className="rounded-lg border border-emerald-500/25 bg-navy-850 p-3">
              <div className="flex items-center gap-2 text-xs font-medium text-emerald-300">
                <Database className="h-3.5 w-3.5" />
                <span>Supabase Connected</span>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                {supabaseStatus.message ?? 'Receiving live records via Supabase Realtime.'}
              </p>
            </div>
          ) : supabaseStatus.state === 'connected_empty' ? (
            <div className="rounded-lg border border-sky-500/25 bg-navy-850 p-3">
              <div className="flex items-center gap-2 text-xs font-medium text-sky-300">
                <Database className="h-3.5 w-3.5" />
                <span>Supabase Connected</span>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                {supabaseStatus.message ?? 'Tables are empty — showing demo preview.'}
              </p>
            </div>
          ) : supabaseStatus.state === 'error' ? (
            <div className="rounded-lg border border-rose-500/25 bg-navy-850 p-3">
              <div className="flex items-center gap-2 text-xs font-medium text-rose-300">
                <Database className="h-3.5 w-3.5" />
                <span>Supabase Error</span>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                {supabaseStatus.message ?? 'Could not read tables.'} Showing demo preview.
              </p>
            </div>
          ) : (
            <div className="rounded-lg border border-amber-500/20 bg-navy-850 p-3">
              <div className="flex items-center gap-2 text-xs font-medium text-amber-300">
                <FlaskConical className="h-3.5 w-3.5" />
                <span>
                  {supabaseStatus.state === 'checking'
                    ? 'Connecting to Supabase...'
                    : 'Demo Mode Active'}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                {supabaseStatus.state === 'checking'
                  ? 'Checking connection and table access.'
                  : 'Using placeholder data only. Backend & Supabase Realtime are not connected.'}
              </p>
            </div>
          )}
          <p className="mt-3 text-[11px] text-slate-500">
            MVP UI · v0.1.0
          </p>
        </div>
      </aside>
    </>
  );
}
