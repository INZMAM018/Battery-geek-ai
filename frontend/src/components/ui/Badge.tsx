import type { ReactNode } from 'react';

export type BadgeTone =
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'sky'
  | 'slate'
  | 'violet';

interface BadgeProps {
  children: ReactNode;
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
}

const TONE_STYLES: Record<BadgeTone, { wrapper: string; dot: string }> = {
  emerald: {
    wrapper: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
    dot: 'bg-emerald-400',
  },
  amber: {
    wrapper: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
    dot: 'bg-amber-400',
  },
  rose: {
    wrapper: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
    dot: 'bg-rose-400',
  },
  sky: {
    wrapper: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
    dot: 'bg-sky-400',
  },
  violet: {
    wrapper: 'border-violet-500/30 bg-violet-500/10 text-violet-300',
    dot: 'bg-violet-400',
  },
  slate: {
    wrapper: 'border-navy-600 bg-navy-700/80 text-slate-300',
    dot: 'bg-slate-400',
  },
};

export function Badge({
  children,
  tone = 'slate',
  dot = false,
  className = '',
}: BadgeProps) {
  const styles = TONE_STYLES[tone];
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles.wrapper} ${className}`}
    >
      {dot ? (
        <span className={`h-1.5 w-1.5 rounded-full ${styles.dot}`} aria-hidden="true" />
      ) : null}
      {children}
    </span>
  );
}
