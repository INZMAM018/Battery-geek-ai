interface TooltipPayloadItem {
  name?: string;
  value?: number | string;
  color?: string;
  unit?: string;
}

interface ChartTooltipProps {
  active?: boolean;
  label?: string;
  payload?: TooltipPayloadItem[];
  unitMap?: Record<string, string>;
}

export function ChartTooltip({
  active,
  label,
  payload,
  unitMap = {},
}: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  return (
    <div className="rounded-lg border border-navy-600 bg-navy-900/95 px-3 py-2 text-xs shadow-lg">
      <div className="mb-1.5 flex items-center justify-between gap-4 border-b border-navy-700 pb-1">
        <span className="font-semibold text-white">{label}</span>
        <span className="text-[10px] uppercase tracking-wider text-amber-300">
          Demo
        </span>
      </div>
      <div className="space-y-1">
        {payload.map((entry, index) => {
          const name = entry.name ?? 'Value';
          const unit = entry.unit ?? unitMap[name] ?? '';
          return (
            <div
              key={`${name}-${index}`}
              className="flex items-center justify-between gap-4"
            >
              <span className="flex items-center gap-1.5 text-slate-300">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: entry.color ?? '#34d399' }}
                />
                {name}
              </span>
              <span className="tabular-nums font-medium text-white">
                {entry.value}
                {unit}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
