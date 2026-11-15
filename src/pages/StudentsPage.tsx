import { useState } from 'react';
import { Avatar, Button, Card, Descriptions, Drawer, Input, Popconfirm, Select, Space, Table, Tabs, Tag, Timeline, Typography, Statistic, Row, Col } from 'antd';
import { patch, useAction, useGet } from '../api/hooks';
import { RemoteSelect } from '../components/FormFields';
import { fmtDate, inr, StatusTag } from '../components/common';
import { useAuth } from '../auth/AuthContext';
import { AdjustModal } from './RewardPages';

function AttemptEvents({ id }: { id: string }) {
  const { data } = useGet<any>(`/admin/attempts/${id}`);
  if (!data) return null;
  return data.events.length ? <Timeline items={data.events.map((e: any) => ({ color: 'red', children: `${e.type.replace(/_/g, ' ')} · ${fmtDate(e.createdAt)}${e.detail ? ` · ${e.detail}` : ''}` }))} /> : <Typography.Text type="secondary">No violations recorded</Typography.Text>;
}

function StudentDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { can } = useAuth();
  const [adjust, setAdjust] = useState(false);
  const { data } = useGet<any>(`/admin/students/${id}`);
  const { data: attempts } = useGet<any>('/admin/attempts', { userId: id, limit: 50 });
  const { data: orders } = useGet<any>(can('payments.manage') ? '/admin/orders' : null, { userId: id, limit: 50 });
  const status = useAction((s: string) => patch(`/admin/students/${id}/status`, { status: s }), { success: 'Updated', invalidate: ['/admin/students'] });
  const u = data?.user;
  return (
    <Drawer open onClose={onClose} width={Math.min(900, window.innerWidth)} title={<Space><Avatar src={u?.photoUrl}>{u?.name?.[0]}</Avatar>{u?.name}<StatusTag s={u?.status} /></Space>}
      extra={can('students.manage') && u && (
        <Popconfirm title={u.status === 'active' ? 'Block this student? They will be logged out.' : 'Unblock this student?'} onConfirm={() => status.mutate(u.status === 'active' ? 'blocked' : 'active')}>
          <Button danger={u.status === 'active'}>{u.status === 'active' ? 'Block' : 'Unblock'}</Button>
        </Popconfirm>
      )}>
      {data && (
        <Tabs items={[
          {
            key: 'profile', label: 'Profile', children: (
              <>
                <Row gutter={16} style={{ marginBottom: 16 }}>
                  <Col span={6}><Statistic title="Coins" value={data.wallet.available} /></Col>
                  <Col span={6}><Statistic title="Tests" value={data.stats.attempts} /></Col>
                  <Col span={6}><Statistic title="Orders" value={data.stats.orders} /></Col>
                  <Col span={6}><Statistic title="Spent" value={inr(data.stats.spentInr)} /></Col>
                </Row>
                <Descriptions bordered size="small" column={{ xs: 1, md: 2 }} items={[
                  ['Email', `${u.email} ${u.emailVerified ? '✓' : '(unverified)'}`], ['Phone', u.phone], ['Plan', `${data.entitlements.plan.name}${data.entitlements.subscription ? ` until ${fmtDate(data.entitlements.subscription.endAt)}` : ''}`],
                  ['Targets', u.targetNodeIds?.map((n: any) => n.name).join(', ')], ['Education', [u.educationLevel, u.studentClass, u.qualification].filter(Boolean).join(' · ')],
                  ['Location', [u.city, u.state].filter(Boolean).join(', ')], ['Language', u.language], ['Study streak', `${u.studyStreak?.current ?? 0} (best ${u.studyStreak?.longest ?? 0})`],
                  ['Login streak', `${u.loginStreak?.current ?? 0}`], ['Referral code', u.referralCode], ['Joined', fmtDate(u.createdAt)], ['Last active', fmtDate(u.lastActiveAt)],
                ].map(([label, children]) => ({ label, children: children || '—' }))} />
                <Typography.Title level={5} style={{ marginTop: 16 }}>Enabled features</Typography.Title>
                {Object.entries(data.entitlements.features).filter(([, v]) => v).map(([k]) => <Tag key={k} color="blue">{k}</Tag>)}
              </>
            ),
          },
          {
            key: 'wallet', label: 'Wallet', children: (
              <>
                <Descriptions size="small" items={[
                  { label: 'Available', children: data.wallet.available }, { label: 'Locked', children: data.wallet.locked }, { label: 'Earned', children: data.wallet.totalEarned },
                  { label: 'Bonus', children: data.wallet.totalBonus }, { label: 'Spent', children: data.wallet.totalSpent }, { label: 'Worth', children: inr(data.wallet.inrValue) },
                ]} />
                {can('wallet.manage') && <Button onClick={() => setAdjust(true)}>Adjust coins</Button>}
                {adjust && <AdjustModal userId={id} open onClose={() => setAdjust(false)} />}
              </>
            ),
          },
          {
            key: 'attempts', label: 'Attempts', children: (
              <Table rowKey="_id" size="small" dataSource={attempts?.items ?? []} expandable={{ expandedRowRender: (a: any) => <AttemptEvents id={a._id} />, rowExpandable: (a: any) => a.violations > 0 }}
                columns={[
                  { title: 'Started', render: (_, a: any) => fmtDate(a.startedAt) }, { title: 'Type', dataIndex: 'examType' }, { title: 'Mode', dataIndex: 'mode' },
                  { title: 'Status', dataIndex: 'status', render: (s) => <StatusTag s={s} /> }, { title: 'Score', render: (_, a: any) => (a.result ? `${a.result.score}/${a.result.maxMarks} (${a.result.percentage}%)` : '—') },
                  { title: 'Coins', dataIndex: 'coinsEarned' }, { title: 'Violations', dataIndex: 'violations', render: (v) => (v ? <Tag color="red">{v}</Tag> : 0) },
                ]} />
            ),
          },
          ...(orders ? [{
            key: 'orders', label: 'Orders', children: (
              <Table rowKey="_id" size="small" dataSource={orders.items} columns={[
                { title: 'Order', dataIndex: 'orderNo' }, { title: 'Date', render: (_, o: any) => fmtDate(o.createdAt) }, { title: 'Item', dataIndex: 'itemName' },
                { title: 'Amount', render: (_, o: any) => `${inr(o.amountInr)}${o.coinsUsed ? ` + ${o.coinsUsed} coins` : ''}` }, { title: 'Status', dataIndex: 'status', render: (s) => <StatusTag s={s} /> },
              ]} />
            ),
          }] : []),
        ]} />
      )}
    </Drawer>
  );
}

export function StudentsPage() {
  const [filters, setFilters] = useState<Record<string, any>>({});
  const [page, setPage] = useState({ page: 1, limit: 20 });
  const [open, setOpen] = useState<string | null>(null);
  const { data, isLoading } = useGet<any>('/admin/students', { ...filters, ...page });
  return (
    <Card title={<Typography.Title level={4} style={{ margin: 0 }}>Students</Typography.Title>}>
      <Space wrap style={{ marginBottom: 16 }}>
        <Input.Search placeholder="Name, email or phone" allowClear onSearch={(search) => setFilters({ ...filters, search: search || undefined })} style={{ width: 260 }} />
        <Select placeholder="Status" allowClear style={{ width: 130 }} options={[{ value: 'active', label: 'active' }, { value: 'blocked', label: 'blocked' }]} onChange={(status) => setFilters({ ...filters, status })} />
        <RemoteSelect url="/admin/catalog/tree" placeholder="Target exam" style={{ width: 240 }} onChange={(nodeId) => setFilters({ ...filters, nodeId })} />
      </Space>
      <Table rowKey="_id" loading={isLoading} dataSource={data?.items ?? []} scroll={{ x: true }} onRow={(r: any) => ({ onClick: () => setOpen(r._id), style: { cursor: 'pointer' } })}
        pagination={{ current: page.page, pageSize: page.limit, total: data?.total, onChange: (p, l) => setPage({ page: p, limit: l }) }}
        columns={[
          { title: 'Student', render: (_, u: any) => <Space><Avatar src={u.photoUrl}>{u.name?.[0]}</Avatar><span>{u.name || '—'}<br /><Typography.Text type="secondary">{u.email}</Typography.Text></span></Space> },
          { title: 'Phone', dataIndex: 'phone' }, { title: 'City', dataIndex: 'city' }, { title: 'Streak', render: (_, u: any) => u.studyStreak?.current ?? 0 },
          { title: 'Joined', render: (_, u: any) => fmtDate(u.createdAt) }, { title: 'Last active', render: (_, u: any) => fmtDate(u.lastActiveAt) },
          { title: 'Status', dataIndex: 'status', render: (s) => <StatusTag s={s} /> },
        ]} />
      {open && <StudentDetail id={open} onClose={() => setOpen(null)} />}
    </Card>
  );
}
