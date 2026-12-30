import { FlaskConical } from 'lucide-react';

interface DemoDataBannerProps {
  note?: string;
}

export function DemoDataBanner({
  note = 'Showing temporary placeholder demo data. Live telemetry, FastAPI endpoints, Gemini analysis, and Supabase Realtime are not connected yet.',
}: DemoDataBannerProps) {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-2.5 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200"
    >
      <FlaskConical className="h-4 w-4 shrink-0 text-amber-400" />
      <span className="font-semibold uppercase tracking-wide text-amber-300">
        Demo Data
      </span>
      <span className="text-amber-100/85">{note}</span>
    </div>
  );
}
