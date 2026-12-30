import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { UtilizationPoint } from '../../types';
import { ChartTooltip } from './ChartTooltip';

interface UtilizationBarChartProps {
  data: UtilizationPoint[];
  height?: number;
}

export function UtilizationBarChart({
  data,
  height = 270,
}: UtilizationBarChartProps) {
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid stroke="#192947" strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="stationCode"
            stroke="#64748b"
            fontSize={12}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            stroke="#64748b"
            fontSize={12}
            domain={[0, 100]}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            cursor={{ fill: 'rgba(25, 41, 71, 0.45)' }}
            content={<ChartTooltip unitMap={{ Utilization: '%' }} />}
          />
          <Bar
            dataKey="utilizationPct"
            name="Utilization"
            fill="#34d399"
            radius={[4, 4, 0, 0]}
            maxBarSize={36}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
