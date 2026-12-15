import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Card, Statistic, Tag } from 'antd';
import { ArrowRightOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { tint } from '../theme';

export const fmtDate = (d?: string | Date | null) => (d ? dayjs(d).format('DD MMM YYYY, HH:mm') : '—');
export const inr = (n?: number) => `₹${(n ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
export const yesNo = (v?: boolean) => (v ? <Tag color="green">Yes</Tag> : <Tag>No</Tag>);

const STATUS_COLORS: Record<string, string> = {
  published: 'green', active: 'green', paid: 'green', resolved: 'green', qualified: 'green', completed: 'green', submitted: 'green',
  draft: 'default', pending: 'gold', open: 'gold', in_progress: 'blue', registered: 'blue', paused: 'purple',
  archived: 'default', failed: 'red', blocked: 'red', refunded: 'volcano', expired: 'default', cancelled: 'default', closed: 'default', reversed: 'default',
};
export const StatusTag = ({ s }: { s?: string }) => <Tag className="ex-status" color={STATUS_COLORS[s ?? ''] ?? 'default'}>{(s ?? '—').replace(/_/g, ' ')}</Tag>;

/** KPI tile: tinted icon, label and value. With `to`, the whole tile links to that page. */
export function StatCard({ label, value, icon, tone, loading, to }: { label: string; value?: ReactNode; icon: ReactNode; tone: string; loading?: boolean; to?: string }) {
  const card = (
    <Card className="ex-stat" hoverable={!!to} loading={loading} style={{ height: '100%' }}>
      <span className="ex-stat-icon" style={{ color: tone, background: tint(tone) }} aria-hidden>{icon}</span>
      <Statistic title={label} value={value as any} />
      {to && <ArrowRightOutlined className="ex-stat-go" aria-hidden />}
    </Card>
  );
  return to ? <Link to={to} aria-label={`${label}: open`} style={{ display: 'block', height: '100%', borderRadius: 14 }}>{card}</Link> : card;
}
