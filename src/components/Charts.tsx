import { theme } from 'antd';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { chartColors } from '../theme';

export function SeriesChart({ data, keys, height = 260, stacked, type = 'area' }: { data: any[]; keys: { key: string; label: string }[]; height?: number; stacked?: boolean; type?: 'area' | 'bar' }) {
  const { token } = theme.useToken();
  const Chart = type === 'bar' ? BarChart : AreaChart;
  const tick = { fontSize: 12, fill: token.colorTextSecondary };
  return (
    <ResponsiveContainer width="100%" height={height}>
      <Chart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={token.colorBorderSecondary} />
        <XAxis dataKey="date" tickFormatter={(d: string) => d?.slice(5)} tick={tick} tickLine={false} axisLine={{ stroke: token.colorBorderSecondary }} minTickGap={20} />
        <YAxis tick={tick} tickLine={false} axisLine={false} allowDecimals={false} />
        <Tooltip cursor={{ fill: token.colorFillQuaternary, stroke: token.colorBorder }}
          contentStyle={{ background: token.colorBgElevated, border: `1px solid ${token.colorBorderSecondary}`, borderRadius: 10, boxShadow: token.boxShadowSecondary, fontSize: 13 }}
          labelStyle={{ color: token.colorText, fontWeight: 600 }} />
        {keys.length > 1 && <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 13, color: token.colorTextSecondary }} />}
        {keys.map((k, i) =>
          type === 'bar'
            ? <Bar key={k.key} dataKey={k.key} name={k.label} fill={chartColors[i % chartColors.length]} stackId={stacked ? 's' : undefined} radius={[6, 6, 0, 0]} maxBarSize={28} />
            : <Area key={k.key} type="monotone" dataKey={k.key} name={k.label} stroke={chartColors[i % chartColors.length]} fill={chartColors[i % chartColors.length]} fillOpacity={0.12} strokeWidth={2.5} stackId={stacked ? 's' : undefined} />,
        )}
      </Chart>
    </ResponsiveContainer>
  );
}
