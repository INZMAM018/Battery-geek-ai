import { AlertCircle, Database, Loader2, RefreshCw } from 'lucide-react';
import { Card } from './Card';

interface DataStateCardProps {
  variant: 'loading' | 'empty' | 'error';
  title: string;
  description: string;
  onRetry?: () => void;
}

export function DataStateCard({
  variant,
  title,
  description,
  onRetry,
}: DataStateCardProps) {
  return (
    <Card className="flex flex-col items-center justify-center px-6 py-12 text-center">
      {variant === 'loading' ? (
        <div className="flex h-11 w-11 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      ) : variant === 'error' ? (
        <div className="flex h-11 w-11 items-center justify-center rounded-full border border-rose-500/30 bg-rose-500/10 text-rose-400">
          <AlertCircle className="h-5 w-5" />
        </div>
      ) : (
        <div className="flex h-11 w-11 items-center justify-center rounded-full border border-navy-600 bg-navy-750 text-slate-300">
          <Database className="h-5 w-5" />
        </div>
      )}

      <h3 className="mt-4 text-sm font-semibold text-white">{title}</h3>
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">
        {description}
      </p>

      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-5 inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/25"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      ) : null}
    </Card>
  );
}
