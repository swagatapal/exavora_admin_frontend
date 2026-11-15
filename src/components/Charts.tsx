import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { chartColors } from '../theme';

export function SeriesChart({ data, keys, height = 260, stacked, type = 'area' }: { data: any[]; keys: { key: string; label: string }[]; height?: number; stacked?: boolean; type?: 'area' | 'bar' }) {
  const Chart = type === 'bar' ? BarChart : AreaChart;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <Chart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.4} />
        <XAxis dataKey="date" tickFormatter={(d: string) => d?.slice(5)} fontSize={12} />
        <YAxis fontSize={12} allowDecimals={false} />
        <Tooltip />
        {keys.length > 1 && <Legend />}
        {keys.map((k, i) =>
          type === 'bar'
            ? <Bar key={k.key} dataKey={k.key} name={k.label} fill={chartColors[i % chartColors.length]} stackId={stacked ? 's' : undefined} radius={[4, 4, 0, 0]} />
            : <Area key={k.key} dataKey={k.key} name={k.label} stroke={chartColors[i % chartColors.length]} fill={chartColors[i % chartColors.length]} fillOpacity={0.15} strokeWidth={2} stackId={stacked ? 's' : undefined} />,
        )}
      </Chart>
    </ResponsiveContainer>
  );
}
