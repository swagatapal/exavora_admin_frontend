import { Tag } from 'antd';
import dayjs from 'dayjs';

export const fmtDate = (d?: string | Date | null) => (d ? dayjs(d).format('DD MMM YYYY, HH:mm') : '—');
export const inr = (n?: number) => `₹${(n ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
export const yesNo = (v?: boolean) => (v ? <Tag color="green">Yes</Tag> : <Tag>No</Tag>);

const STATUS_COLORS: Record<string, string> = {
  published: 'green', active: 'green', paid: 'green', resolved: 'green', qualified: 'green', completed: 'green', submitted: 'green',
  draft: 'default', pending: 'gold', open: 'gold', in_progress: 'blue', registered: 'blue', paused: 'purple',
  archived: 'default', failed: 'red', blocked: 'red', refunded: 'volcano', expired: 'default', cancelled: 'default', closed: 'default', reversed: 'default',
};
export const StatusTag = ({ s }: { s?: string }) => <Tag color={STATUS_COLORS[s ?? ''] ?? 'default'}>{(s ?? '—').replace(/_/g, ' ')}</Tag>;
