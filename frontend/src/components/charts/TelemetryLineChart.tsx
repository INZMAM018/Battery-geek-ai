import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartTooltip } from './ChartTooltip';

interface SeriesConfig {
  dataKey: string;
  label: string;
  color: string;
  unit: string;
  yAxisId?: 'left' | 'right';
}

interface TelemetryLineChartProps<T extends object> {
  data: T[];
  xKey: string;
  series: SeriesConfig[];
  height?: number;
  dualAxis?: boolean;
}

export function TelemetryLineChart<T extends object>({
  data,
  xKey,
  series,
  height = 280,
  dualAxis = false,
}: TelemetryLineChartProps<T>) {
  const unitMap = series.reduce<Record<string, string>>((acc, item) => {
    acc[item.label] = item.unit;
    return acc;
  }, {});

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 12, left: -8, bottom: 0 }}>
          <defs>
            {series.map((item) => (
              <linearGradient
                key={item.dataKey}
                id={`grad-${item.dataKey}`}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="5%" stopColor={item.color} stopOpacity={0.22} />
                <stop offset="95%" stopColor={item.color} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid stroke="#192947" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey={xKey}
            stroke="#64748b"
            fontSize={12}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            yAxisId="left"
            stroke="#64748b"
            fontSize={12}
            tickLine={false}
            axisLine={false}
          />
          {dualAxis ? (
            <YAxis
              yAxisId="right"
              orientation="right"
              stroke="#64748b"
              fontSize={12}
              tickLine={false}
              axisLine={false}
            />
          ) : null}
          <Tooltip content={<ChartTooltip unitMap={unitMap} />} />
          <Legend
            wrapperStyle={{ fontSize: '12px', color: '#94a3b8', paddingTop: '8px' }}
          />
          {series.map((item) => (
            <Area
              key={item.dataKey}
              type="monotone"
              dataKey={item.dataKey}
              name={item.label}
              yAxisId={item.yAxisId ?? 'left'}
              stroke={item.color}
              strokeWidth={2}
              fill={`url(#grad-${item.dataKey})`}
              dot={false}
              activeDot={{ r: 4, strokeWidth: 0, fill: item.color }}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
