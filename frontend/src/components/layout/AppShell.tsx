import { useState, type ReactNode } from 'react';
import type { Incident, PageId, SupabaseStatus } from '../../types';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

interface AppShellProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  activeIncidents: Incident[];
  onSelectIncident: (incidentId: string) => void;
  supabaseStatus: SupabaseStatus;
  children: ReactNode;
}

export function AppShell({
  activePage,
  onNavigate,
  searchQuery,
  onSearchChange,
  activeIncidents,
  onSelectIncident,
  supabaseStatus,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-navy-950 text-slate-100">
      <Sidebar
        activePage={activePage}
        onNavigate={onNavigate}
        openIncidentCount={activeIncidents.length}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        supabaseStatus={supabaseStatus}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          activePage={activePage}
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          activeIncidents={activeIncidents}
          onSelectIncident={onSelectIncident}
          supabaseStatus={supabaseStatus}
        />

        <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-6 p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
