import { useState } from 'react';
import dayjs from 'dayjs';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import { Alert, Avatar, Button, Card, Col, DatePicker, Form, Input, InputNumber, List, Modal, Popover, Row, Select, Space, Switch, Table, Tabs, Tag, Typography } from 'antd';
import { patch, post, useAction, useGet } from '../api/hooks';
import { ResourcePage } from '../components/ResourcePage';
import { RemoteSelect, StudentSelect, studentLabel } from '../components/FormFields';
import { SettingsForm } from '../components/SettingsForm';
import { fmtDate, inr, StatusTag, yesNo } from '../components/common';

const TXN_TYPES = ['exam_reward', 'leaderboard_reward', 'competition_reward', 'streak_reward', 'referral_reward', 'rewarded_ad', 'gift', 'package_purchase', 'exam_purchase', 'subscription_purchase', 'upgrade_credit', 'admin_adjustment', 'refund', 'battle_reward', 'learning_reward'];

export function AdjustModal({ userId, open, onClose }: { userId: string; open: boolean; onClose: () => void }) {
  const [key] = useState(() => crypto.randomUUID());
  const adjust = useAction((v: any) => post(`/admin/wallets/${userId}/adjust`, { ...v, idempotencyKey: key }), { success: 'Wallet adjusted', invalidate: ['/admin/wallet', '/admin/students'] });
  return (
    <Modal open={open} onCancel={onClose} footer={null} title="Adjust coins" destroyOnHidden>
      <Form layout="vertical" onFinish={(v) => adjust.mutate(v, { onSuccess: onClose })}>
        <Form.Item name="amount" label="Coins (+ to add, − to deduct)" rules={[{ required: true }, { validator: (_, v) => (v ? Promise.resolve() : Promise.reject(new Error('Cannot be 0'))) }]}><InputNumber style={{ width: '100%' }} /></Form.Item>
        <Form.Item name="note" label="Reason (recorded in the ledger)" rules={[{ required: true }]}><Input /></Form.Item>
        <Button type="primary" htmlType="submit" loading={adjust.isPending}>Apply</Button>
      </Form>
    </Modal>
  );
}

export function WalletPage() {
  const [filters, setFilters] = useState<Record<string, any>>({});
  const [page, setPage] = useState(1);
  const [adjustFor, setAdjustFor] = useState<string | null>(null);
  const { data, isLoading } = useGet<any>('/admin/wallet-transactions', { ...filters, page, limit: 25 });
  const small = { fontSize: 12 };
  return (
    <Card
      title={<Space direction="vertical" size={0}><Typography.Title level={4} style={{ margin: 0 }}>Wallet ledger</Typography.Title><Typography.Text type="secondary">Every coin movement, append-only. Coins cannot be withdrawn, transferred or converted to cash.</Typography.Text></Space>}
      extra={filters.userId && <Button onClick={() => setAdjustFor(filters.userId)}>Adjust this wallet</Button>}>
      <Space wrap style={{ marginBottom: 12 }}>
        <StudentSelect placeholder="Filter by student" style={{ width: 280 }} value={filters.userId} onChange={(userId) => setFilters({ ...filters, userId })} />
        <Select placeholder="All types" allowClear style={{ width: 200 }} options={TXN_TYPES.map((v) => ({ value: v, label: v.replace(/_/g, ' ') }))} onChange={(type) => setFilters({ ...filters, type })} />
      </Space>
      <Table rowKey="_id" size="middle" loading={isLoading} dataSource={data?.items ?? []} scroll={{ x: true }} sticky={{ offsetHeader: 64 }}
        pagination={{ current: page, total: data?.total, pageSize: 25, onChange: setPage, showSizeChanger: false, showTotal: (t) => `${t.toLocaleString('en-IN')} entries` }}
        columns={[
          { title: 'Date', width: 120, render: (_, t: any) => (
            <div style={{ whiteSpace: 'nowrap', lineHeight: 1.35 }}>{dayjs(t.createdAt).format('DD MMM YYYY')}<br /><Typography.Text type="secondary" style={small}>{dayjs(t.createdAt).format('HH:mm')}</Typography.Text></div>
          ) },
          { title: 'Student', render: (_, t: any) => (
            <div style={{ lineHeight: 1.35, maxWidth: 280 }}>
              <Typography.Text strong ellipsis style={{ display: 'block' }}>{t.userId?.name || t.userId?.email || '—'}</Typography.Text>
              {t.userId?.name && <Typography.Text type="secondary" ellipsis={{ tooltip: t.userId.email }} style={{ ...small, display: 'block' }}>{t.userId.email}</Typography.Text>}
            </div>
          ) },
          { title: 'Type', dataIndex: 'type', render: (v) => <Tag className="ex-status" style={{ marginInlineEnd: 0, whiteSpace: 'nowrap' }}>{v.replace(/_/g, ' ')}</Tag> },
          { title: 'Coins', dataIndex: 'amount', align: 'right', render: (a) => <Typography.Text strong type={a > 0 ? 'success' : 'danger'} style={{ whiteSpace: 'nowrap' }}>{a > 0 ? '+' : ''}{a.toLocaleString('en-IN')}</Typography.Text> },
          { title: 'Balance', dataIndex: 'balanceAfter', align: 'right', render: (b) => <span style={{ whiteSpace: 'nowrap' }}>{b?.toLocaleString('en-IN') ?? '—'}</span> },
          { title: 'Status', dataIndex: 'status', render: (s) => <StatusTag s={s} /> },
          { title: 'Rate', render: (_, t: any) => t.conversion
            ? <Typography.Text type="secondary" style={{ ...small, whiteSpace: 'nowrap' }}>v{t.conversion.version} · {t.conversion.coins.toLocaleString('en-IN')} = {inr(t.conversion.inr)}</Typography.Text> : '—' },
          { title: 'Reference', render: (_, t: any) => <Typography.Text ellipsis={{ tooltip: t.note ?? t.referenceId }} style={{ maxWidth: 220, display: 'block' }}>{t.note ?? t.referenceId ?? '—'}</Typography.Text> },
        ]} />
      {adjustFor && <AdjustModal userId={adjustFor} open onClose={() => setAdjustFor(null)} />}
    </Card>
  );
}

export function CoinsPage() {
  const { data: conversions } = useGet<any[]>('/admin/coin-conversions');
  const add = useAction((v: any) => post('/admin/coin-conversions', v), { success: 'New conversion version created', invalidate: ['/admin/coin-conversions'] });
  return (
    <Row gutter={[16, 16]}>
      <Col xs={24} xl={14}>
        <SettingsForm settingKey="coinRules" title="Coin earning rules">
          <Form.Item name="mode" label="Reward mode" help="Best: only the highest applicable reward. Combined: completion + the best achievement. Prevents stacking exploits.">
            <Select options={[{ value: 'best', label: 'Best applicable rule' }, { value: 'combined', label: 'Completion + best achievement' }]} />
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}><Form.Item name="completion" label="Complete an exam"><InputNumber min={0} /></Form.Item></Col>
            <Col span={12}><Form.Item name="dailyLoginStreak" label="Daily login streak"><InputNumber min={0} /></Form.Item></Col>
          </Row>
          <Form.Item name="firstAttemptOnly" label="Only the first attempt of an exam earns coins" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item label="Score tiers">
            <Form.List name="scoreTiers">{(items, { add: addTier, remove }) => (<>
              {items.map((it) => (
                <Space key={it.key}>
                  <Form.Item name={[it.name, 'minPercent']} label="Score ≥ %"><InputNumber min={0} max={100} /></Form.Item>
                  <Form.Item name={[it.name, 'coins']} label="Coins"><InputNumber min={0} /></Form.Item>
                  <Button danger size="small" onClick={() => remove(it.name)}>Remove</Button>
                </Space>
              ))}
              <Button type="dashed" onClick={() => addTier({ minPercent: 50, coins: 5 })}>Add tier</Button>
            </>)}</Form.List>
          </Form.Item>
          <Alert type="info" showIcon style={{ marginBottom: 16 }} message="Weekly/monthly leaderboard rewards live under Leaderboards; grade-based coins under Settings → Grades; referral and rewarded-ad coins in their own sections." />
        </SettingsForm>
      </Col>
      <Col xs={24} xl={10}>
        <Card title="Coin conversion (versioned)">
          <Typography.Paragraph type="secondary">A new rate never changes the value of coins already used — each transaction keeps the rate it was made with.</Typography.Paragraph>
          <Form layout="inline" onFinish={(v) => add.mutate(v)} style={{ marginBottom: 16 }}>
            <Form.Item name="coins" rules={[{ required: true }]}><InputNumber min={1} placeholder="Coins" /></Form.Item>
            <Form.Item>=</Form.Item>
            <Form.Item name="inr" rules={[{ required: true }]}><InputNumber min={0.01} placeholder="₹" /></Form.Item>
            <Button type="primary" htmlType="submit" loading={add.isPending}>Add version</Button>
          </Form>
          <List dataSource={conversions ?? []} renderItem={(c: any, i) => <List.Item>v{c.version}: {c.coins} coins = {inr(c.inr)} {i === 0 && <Tag color="green">current</Tag>}<span style={{ opacity: 0.6 }}>{fmtDate(c.createdAt)}</span></List.Item>} />
        </Card>
      </Col>
    </Row>
  );
}

function CampaignModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const create = useAction((v: any) => post('/admin/gift-cards/campaign', { ...v, expiresAt: v.expiresAt?.toISOString() }), { success: 'Campaign created', invalidate: ['/admin/gift-cards'] });
  return (
    <Modal open={open} onCancel={onClose} footer={null} title="Bulk gift campaign" destroyOnHidden>
      <Form layout="vertical" onFinish={(v) => create.mutate(v, { onSuccess: onClose })} initialValues={{ count: 100, coins: 100, maxRedemptions: 1 }}>
        <Form.Item name="campaign" label="Campaign name" rules={[{ required: true }]}><Input /></Form.Item>
        <Form.Item name="partnerName" label="Coaching institute / partner (optional)"><Input /></Form.Item>
        <Space wrap>
          <Form.Item name="count" label="Number of codes" rules={[{ required: true }]}><InputNumber min={1} max={10000} /></Form.Item>
          <Form.Item name="coins" label="Coins per code" rules={[{ required: true }]}><InputNumber min={1} /></Form.Item>
          <Form.Item name="maxRedemptions" label="Uses per code"><InputNumber min={1} /></Form.Item>
          <Form.Item name="prefix" label="Prefix"><Input maxLength={8} style={{ width: 120 }} /></Form.Item>
        </Space>
        <Form.Item name="expiresAt" label="Expires"><DatePicker showTime /></Form.Item>
        <Form.Item name="assignedUserIds" label="Restrict to students (optional)"><StudentSelect multiple /></Form.Item>
        <Form.Item name="notify" label="Notify those students" valuePropName="checked"><Switch /></Form.Item>
        <Button type="primary" htmlType="submit" loading={create.isPending}>Create</Button>
      </Form>
    </Modal>
  );
}

/** "N students" with their names on hover (first 10, loaded when opened). */
function Assignees({ ids }: { ids: string[] }) {
  const [open, setOpen] = useState(false);
  const first = ids.slice(0, 10).map(String);
  const { data, isLoading, isError } = useQuery({
    queryKey: ['gift-assignees', first], enabled: open, staleTime: 60_000,
    queryFn: () => Promise.all(first.map((id) => api.get(`/admin/students/${id}`).then((r) => studentLabel(r.data.user)).catch(() => `Student …${id.slice(-6)}`))),
  });
  const content = isLoading ? 'Loading…' : isError ? 'Could not load names' : (
    <div style={{ maxWidth: 320 }}>
      {data?.map((n, i) => <div key={i}>{n}</div>)}
      {ids.length > first.length && <Typography.Text type="secondary">…and {ids.length - first.length} more</Typography.Text>}
    </div>
  );
  return (
    <Popover title="Only these students can redeem it" content={content} onOpenChange={setOpen}>
      <Typography.Text underline style={{ cursor: 'help', textDecorationStyle: 'dotted', whiteSpace: 'nowrap' }}>{ids.length} student{ids.length === 1 ? '' : 's'}</Typography.Text>
    </Popover>
  );
}

/** Send a code to students. Sending restricts the code to them, so warn before a public code turns private. */
function SendCodeModal({ card, onClose }: { card: any; onClose: () => void }) {
  const [form] = Form.useForm();
  const picked: string[] = Form.useWatch('userIds', form) ?? [];
  const send = useAction((v: any) => post(`/admin/gift-cards/${card._id}/send`, v), { success: 'Sent', invalidate: ['/admin/gift-cards'] });
  const already: string[] = (card.assignedUserIds ?? []).map(String);
  const total = new Set([...already, ...picked]).size;
  return (
    <Modal open onCancel={onClose} footer={null} title={`Send ${card.code}`} destroyOnHidden>
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        {already.length
          ? <Alert type="info" showIcon message={`Already restricted to ${already.length} student${already.length === 1 ? '' : 's'}`} description="The students you pick are added to them." />
          : <Alert type="warning" showIcon message="This code is open to anyone" description="Sending restricts it to the students you pick: nobody else will be able to use it any more. To gift coins without changing this code, create a new code instead." />}
        <Form form={form} layout="vertical" onFinish={(v) => send.mutate(v, { onSuccess: onClose })}>
          <Form.Item name="userIds" label="Students" rules={[{ required: true, message: 'Pick at least one student' }]}><StudentSelect multiple /></Form.Item>
          {picked.length > 0 && total > card.maxRedemptions && (
            <Alert type="warning" showIcon style={{ marginBottom: 16 }} message={`${total} students would share ${card.maxRedemptions} total use${card.maxRedemptions === 1 ? '' : 's'}`}
              description={`${card.redeemedCount} already used. Students who redeem after the limit see "fully redeemed". Edit the code and raise Max redemptions to at least ${total} first.`} />
          )}
          <Space style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Button onClick={onClose}>Cancel</Button>
            <Button type="primary" htmlType="submit" loading={send.isPending}>Send (in-app + push)</Button>
          </Space>
        </Form>
      </Space>
    </Modal>
  );
}

export function GiftCardsPage() {
  const [campaignOpen, setCampaignOpen] = useState(false);
  const [sendFor, setSendFor] = useState<any>(null);
  const { data: campaigns } = useGet<any[]>('/admin/gift-cards/campaigns');
  return (
    <Tabs items={[
      {
        key: 'codes', label: 'Gift codes', children: (
          <>
            <ResourcePage cfg={{
              title: 'Gift codes', listUrl: '/admin/gift-cards', createUrl: '/admin/gift-cards', createLabel: 'New code',
              toolbar: <Button onClick={() => setCampaignOpen(true)}>Bulk campaign</Button>,
              columns: [
                { title: 'Code', dataIndex: 'code', render: (c) => <Typography.Text copyable code>{c}</Typography.Text> }, { title: 'Campaign', dataIndex: 'campaign' },
                { title: 'Partner', dataIndex: 'partnerName' }, { title: 'Coins', dataIndex: 'coins' },
                { title: 'Used', render: (_, g: any) => `${g.redeemedCount} / ${g.maxRedemptions}` }, { title: 'Expires', render: (_, g: any) => fmtDate(g.expiresAt) },
                { title: 'Restricted', render: (_, g: any) => (g.assignedUserIds?.length ? <Assignees ids={g.assignedUserIds} /> : 'Anyone') }, { title: 'Active', dataIndex: 'active', render: yesNo },
              ],
              rowActions: (g: any) => <Button size="small" onClick={() => setSendFor(g)}>Send</Button>,
              fields: [
                { name: 'code', label: 'Code (blank = random)', hideOnEdit: true }, { name: 'coins', label: 'Coins', type: 'number', required: true, hideOnEdit: true, min: 1 },
                { name: 'campaign', label: 'Campaign', hideOnEdit: true }, { name: 'partnerName', label: 'Partner', hideOnEdit: true },
                { name: 'assignedUserIds', label: 'Students (empty = anyone)', type: 'students', hideOnEdit: true, help: 'Only these students can redeem it, once each.' },
                { name: 'notify', label: 'Send it to these students now (in-app + push)', type: 'switch', hideOnEdit: true },
                { name: 'maxRedemptions', label: 'Max redemptions', type: 'number', min: 1, help: 'Total uses across everyone. Empty = 1, or the number of students picked.' }, { name: 'expiresAt', label: 'Expires', type: 'date' },
                { name: 'active', label: 'Active', type: 'switch' },
              ],
              newValues: { notify: true, active: true }, // active mirrors the server default
              toPayload: (v, editing) => {
                if (editing) return { active: v.active, expiresAt: v.expiresAt, maxRedemptions: v.maxRedemptions };
                const n = v.assignedUserIds?.length ?? 0;
                return { ...v, maxRedemptions: v.maxRedemptions ?? (n || undefined), notify: n ? !!v.notify : undefined };
              },
            }} />
            <CampaignModal open={campaignOpen} onClose={() => setCampaignOpen(false)} />
            {sendFor && <SendCodeModal card={sendFor} onClose={() => setSendFor(null)} />}
          </>
        ),
      },
      { key: 'campaigns', label: 'Campaigns', children: <Card><Table rowKey="_id" dataSource={campaigns ?? []} columns={[{ title: 'Campaign', dataIndex: '_id' }, { title: 'Codes', dataIndex: 'codes' }, { title: 'Coins each', dataIndex: 'coins' }, { title: 'Redeemed', dataIndex: 'redeemed' }, { title: 'Created', render: (_, c: any) => fmtDate(c.createdAt) }]} /></Card> },
      {
        key: 'history', label: 'Redemption history', children: (
          <ResourcePage cfg={{ title: 'Redemptions', listUrl: '/admin/gift-redemptions', fields: [], createUrl: '', columns: [
            { title: 'Date', render: (_, r: any) => fmtDate(r.createdAt) }, { title: 'Student', render: (_, r: any) => r.userId ? `${r.userId.name ?? ''} ${r.userId.email ?? ''}`.trim() : '—' }, { title: 'Code', dataIndex: 'code' }, { title: 'Coins', dataIndex: 'coins' },
          ] }} />
        ),
      },
    ]} />
  );
}

function BoardViewer() {
  const [q, setQ] = useState<{ scope: string; scopeId?: string; period: string }>({ scope: 'global', period: 'weekly' });
  const { data, isLoading } = useGet<any>(q.scope === 'global' || q.scopeId ? '/admin/leaderboards' : null, q);
  return (
    <Card title="Live leaderboard">
      <Space wrap style={{ marginBottom: 16 }}>
        <Select value={q.scope} style={{ width: 160 }} onChange={(scope) => setQ({ ...q, scope, scopeId: undefined })} options={[{ value: 'global', label: 'Global' }, { value: 'node', label: 'Category / target' }, { value: 'subject', label: 'Subject' }, { value: 'exam', label: 'Single exam' }]} />
        {q.scope === 'node' && <RemoteSelect url="/admin/catalog/tree" style={{ width: 260 }} onChange={(scopeId) => setQ({ ...q, scopeId })} />}
        {q.scope === 'subject' && <RemoteSelect url="/admin/subjects" style={{ width: 200 }} onChange={(scopeId) => setQ({ ...q, scopeId })} />}
        {q.scope === 'exam' && <RemoteSelect url="/admin/exams" labelKey="title" style={{ width: 260 }} onChange={(scopeId) => setQ({ ...q, scopeId })} />}
        <Select value={q.period} style={{ width: 130 }} onChange={(period) => setQ({ ...q, period })} options={[{ value: 'weekly', label: 'This week' }, { value: 'monthly', label: 'This month' }, { value: 'all', label: 'All time' }]} />
      </Space>
      <Table rowKey="userId" size="small" loading={isLoading} dataSource={data?.entries ?? []} pagination={false} columns={[
        { title: '#', dataIndex: 'rank', width: 50 }, { title: 'Student', render: (_, e: any) => <Space><Avatar src={e.photoUrl}>{e.name?.[0]}</Avatar>{e.name}</Space> },
        { title: 'Score', dataIndex: 'score' }, { title: '%', dataIndex: 'percentage' }, { title: 'Accuracy', dataIndex: 'accuracy' }, { title: 'Tests', dataIndex: 'tests' },
      ]} />
    </Card>
  );
}

const rewardList = (name: string, label: string) => (
  <Form.Item label={label}>
    <Form.List name={name}>{(items, { add, remove }) => (<>
      {items.map((it) => (
        <Space key={it.key} wrap>
          <Form.Item name={[it.name, 'rankFrom']} label="From rank"><InputNumber min={1} /></Form.Item>
          <Form.Item name={[it.name, 'rankTo']} label="To rank"><InputNumber min={1} /></Form.Item>
          <Form.Item name={[it.name, 'coins']} label="Coins"><InputNumber min={0} /></Form.Item>
          <Button size="small" danger onClick={() => remove(it.name)}>Remove</Button>
        </Space>
      ))}
      <Button type="dashed" onClick={() => add({ rankFrom: 1, rankTo: 1, coins: 100 })}>Add reward band</Button>
    </>)}</Form.List>
  </Form.Item>
);

export function LeaderboardsPage() {
  return (
    <Tabs items={[
      { key: 'board', label: 'Leaderboards', children: <BoardViewer /> },
      {
        key: 'improvement', label: 'Most improved', children: (
          <SettingsForm settingKey="fairBoards" title="Personal bests & most improved" extra={<Typography.Text type="secondary">Gain counts only new papers with the same pattern as the student's first one; retakes never count. No rewards are attached.</Typography.Text>}>
            <Row gutter={16}>
              <Col xs={12} md={6}><Form.Item name="minFollowups" label="New comparable papers needed"><InputNumber min={1} max={20} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="size" label="Students shown"><InputNumber min={10} max={200} style={{ width: '100%' }} /></Form.Item></Col>
            </Row>
          </SettingsForm>
        ),
      },
      {
        key: 'competitions', label: 'Weekly competitions', children: (
          <ResourcePage cfg={{
            title: 'Competitions', listUrl: '/admin/competitions', createUrl: '/admin/competitions', deleteUrl: (r: any) => `/admin/competitions/${r._id}`, deleteLabel: 'Deactivate', drawerWidth: 640,
            columns: [
              { title: 'Title', dataIndex: 'title' }, { title: 'Starts', render: (_, c: any) => fmtDate(c.startAt) }, { title: 'Ends', render: (_, c: any) => fmtDate(c.endAt) },
              { title: 'Exams', render: (_, c: any) => c.examIds.length }, { title: 'Rewards', render: (_, c: any) => c.rewards.map((r: any) => `#${r.rankFrom}-${r.rankTo}: ${r.coins}`).join(', ') },
              { title: 'Settled', render: (_, c: any) => (c.settledAt ? fmtDate(c.settledAt) : <Tag>pending</Tag>) },
            ],
            fields: [
              { name: 'title', label: 'Title', required: true }, { name: 'description', label: 'Description', type: 'textarea' },
              { name: 'nodeId', label: 'Category', type: 'remote', remote: { url: '/admin/catalog/tree' } },
              { name: 'examIds', label: 'Exams', type: 'remoteMulti', required: true, help: 'Only a first attempt submitted inside the window is ranked, so use new tests. Set them to "Only in tournaments" to hide them elsewhere until the start.', remote: { url: '/admin/exams', labelKey: 'title', params: { status: 'published', limit: 200 } } },
              { name: 'startAt', label: 'Starts', type: 'date', required: true }, { name: 'endAt', label: 'Ends', type: 'date', required: true },
              { name: 'rewards', label: 'Rewards', type: 'list', fields: [{ name: 'rankFrom', label: 'From', type: 'number', required: true, min: 1 }, { name: 'rankTo', label: 'To', type: 'number', required: true, min: 1 }, { name: 'coins', label: 'Coins', type: 'number', required: true, min: 0 }] },
              { name: 'active', label: 'Active', type: 'switch' },
            ],
          }} />
        ),
      },
      {
        key: 'settings', label: 'Ranking & rewards', children: (
          <SettingsForm settingKey="leaderboard" title="Ranking configuration">
            <Form.Item name="metric" label="Primary ranking metric"><Select options={[{ value: 'totalScore', label: 'Total score' }, { value: 'avgPercentage', label: 'Percentage' }, { value: 'avgAccuracy', label: 'Accuracy' }]} /></Form.Item>
            <Form.Item name="tieBreakers" label="Tie-breakers (in order)" help="Accuracy and marks should come before speed.">
              <Select mode="multiple" options={[{ value: 'accuracy', label: 'Accuracy (higher first)' }, { value: 'percentage', label: 'Percentage' }, { value: 'score', label: 'Score' }, { value: 'timeTaken', label: 'Completion time (faster first)' }, { value: 'submittedAt', label: 'Earlier submission' }]} />
            </Form.Item>
            <Form.Item name="size" label="Entries shown"><InputNumber min={10} max={500} /></Form.Item>
            {rewardList('weeklyRewards', 'Weekly leaderboard winners (global)')}
            {rewardList('monthlyRewards', 'Monthly leaderboard winners (global)')}
            {rewardList('dailyQuizRewards', 'Daily quiz winners (each quiz, every day)')}
          </SettingsForm>
        ),
      },
    ]} />
  );
}

function PartnerCommissions({ partner }: { partner: any }) {
  const { data } = useGet<any>(`/admin/partners/${partner._id}/commissions`, { limit: 100 });
  const mark = useAction((v: { id: string; status: string }) => patch(`/admin/partner-commissions/${v.id}`, { status: v.status }), { success: 'Updated', invalidate: ['/admin/partners'] });
  return <Table size="small" rowKey="_id" dataSource={data?.items ?? []} pagination={false} columns={[
    { title: 'Date', render: (_, c: any) => fmtDate(c.createdAt) }, { title: 'Student', render: (_, c: any) => c.userId?.email },
    { title: 'Order ₹', dataIndex: 'orderAmountInr' }, { title: 'Commission ₹', dataIndex: 'commissionInr' }, { title: 'Status', dataIndex: 'status', render: (s) => <StatusTag s={s} /> },
    { title: '', render: (_, c: any) => c.status === 'pending' && <Button size="small" onClick={() => mark.mutate({ id: c._id, status: 'paid' })}>Mark paid</Button> },
  ]} />;
}

export function ReferralsPage() {
  return (
    <Tabs items={[
      {
        key: 'partners', label: 'Coaching partners', children: (
          <ResourcePage cfg={{
            title: 'Partners', description: 'Students who sign up with a partner code earn the partner a commission on their purchases.',
            listUrl: '/admin/partners', createUrl: '/admin/partners',
            columns: [
              { title: 'Partner', render: (_, p: any) => <details><summary style={{ cursor: 'pointer' }}>{p.name}</summary><PartnerCommissions partner={p} /></details> },
              { title: 'Code', dataIndex: 'code', render: (c) => <Typography.Text code copyable>{c}</Typography.Text> }, { title: 'Commission', render: (_, p: any) => `${p.commissionPercent}%` },
              { title: 'Students', dataIndex: 'students' }, { title: 'Revenue', render: (_, p: any) => inr(p.revenueInr) }, { title: 'Commission due', render: (_, p: any) => inr(p.pendingInr) },
              { title: 'Active', dataIndex: 'active', render: yesNo },
            ],
            fields: [
              { name: 'name', label: 'Name', required: true }, { name: 'contactEmail', label: 'Contact email' }, { name: 'code', label: 'Referral code', required: true },
              { name: 'commissionPercent', label: 'Commission %', type: 'number', required: true, min: 0 }, { name: 'active', label: 'Active', type: 'switch' },
            ],
            toPayload: ({ students: _s, revenueInr: _r, commissionInr: _c, pendingInr: _p, ...v }: any) => v,
          }} />
        ),
      },
      {
        key: 'referrals', label: 'Student referrals', children: (
          <ResourcePage cfg={{ title: 'Referrals', listUrl: '/admin/referrals', createUrl: '', fields: [], columns: [
            { title: 'Date', render: (_, r: any) => fmtDate(r.createdAt) }, { title: 'Referrer', render: (_, r: any) => r.referrerId?.email }, { title: 'Friend', render: (_, r: any) => r.refereeId?.email },
            { title: 'Status', dataIndex: 'status', render: (s) => <StatusTag s={s} /> }, { title: 'Coins (referrer / friend)', render: (_, r: any) => (r.status === 'qualified' ? `${r.referrerCoins} / ${r.refereeCoins}` : '—') },
          ] }} />
        ),
      },
      {
        key: 'settings', label: 'Referral rewards', children: (
          <SettingsForm settingKey="referral" title="Referral rewards">
            <Form.Item name="enabled" label="Enabled" valuePropName="checked"><Switch /></Form.Item>
            <Form.Item name="referrerCoins" label="Coins for the referrer"><InputNumber min={0} /></Form.Item>
            <Form.Item name="refereeCoins" label="Coins for the new student"><InputNumber min={0} /></Form.Item>
            <Form.Item name="qualifyOn" label="Reward when the friend…"><Select options={[{ value: 'registration', label: 'registers' }, { value: 'first_exam', label: 'completes the first exam' }, { value: 'first_purchase', label: 'makes the first purchase' }]} /></Form.Item>
          </SettingsForm>
        ),
      },
    ]} />
  );
}

/** Reward store (F05): what students can redeem coins for. Price or benefit edits bump the version so nobody pays a price they did not see. */
/** Learning rewards (F05): off until enabled; one reward per question; reversal only reclaims unspent coins and only if the policy allows it. */
function LearningRewards() {
  const [reason, setReason] = useState('');
  const [target, setTarget] = useState<any>(null);
  const reverse = useAction((id: string) => post(`/admin/learning-rewards/${id}/reverse`, { reason }), { success: 'Reclaimed', invalidate: ['/admin/learning-rewards'] });
  const rule = (k: string, label: string) => (
    <Col xs={24} md={12} key={k}>
      <Card size="small" title={label}>
        <Form.Item name={['rules', k, 'enabled']} label="On" valuePropName="checked"><Switch /></Form.Item>
        <Row gutter={12}>
          <Col span={12}><Form.Item name={['rules', k, 'coins']} label="Coins each"><InputNumber min={0} max={10000} style={{ width: '100%' }} /></Form.Item></Col>
          <Col span={12}><Form.Item name={['rules', k, 'dailyLimit']} label="Per student per day"><InputNumber min={0} max={1000} style={{ width: '100%' }} /></Form.Item></Col>
        </Row>
      </Card>
    </Col>
  );
  return (
    <Space direction="vertical" style={{ width: '100%' }} size="large">
      <SettingsForm settingKey="learningRewards" title="Learning rewards">
        <Alert type="info" showIcon style={{ marginBottom: 16 }} message="Nothing is paid until this is on, a rule is on and a monthly budget above 0 is set. Each question pays once, whatever the plan. Logins never earn coins." />
        <Row gutter={16}>
          <Col xs={12} md={6}><Form.Item name="enabled" label="Learning rewards on" valuePropName="checked"><Switch /></Form.Item></Col>
          <Col xs={12} md={6}><Form.Item name="monthlyBudgetCoins" label="Monthly budget, all students (coins)"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={12} md={6}><Form.Item name="dailyCapCoins" label="Daily cap per student (coins)"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={12} md={6}><Form.Item name="reversal" label="Taking a reward back"><Select options={[{ value: 'none', label: 'Never' }, { value: 'clawback_available', label: 'Reclaim only unspent coins' }]} /></Form.Item></Col>
          <Col xs={12} md={6}><Form.Item name="startsAt" label="Starts (ISO date, optional)"><Input placeholder="2026-01-01" /></Form.Item></Col>
          <Col xs={12} md={6}><Form.Item name="endsAt" label="Ends (ISO date, optional)"><Input placeholder="2026-12-31" /></Form.Item></Col>
        </Row>
        <Row gutter={16} style={{ marginBottom: 16 }}>{rule('verified_revision', 'Verified revision (a due review answered correctly)')}{rule('mastered_concept', 'Newly mastered question (last review passed)')}</Row>
      </SettingsForm>
      <ResourcePage cfg={{
        title: 'Rewards granted', listUrl: '/admin/learning-rewards', fields: [],
        columns: [
          { title: 'When', width: 170, render: (_, r: any) => fmtDate(r.createdAt) },
          { title: 'Student', render: (_, r: any) => r.userId?.email ?? r.userId },
          { title: 'Rule', dataIndex: 'note', width: 180 },
          { title: 'Coins', dataIndex: 'amount', width: 90 },
          { title: '', width: 120, render: (_, r: any) => <Button size="small" onClick={() => { setReason(''); setTarget(r); }}>Reclaim…</Button> },
        ],
      }} />
      <Modal open={!!target} title="Reclaim this reward" okText="Reclaim" okButtonProps={{ disabled: reason.trim().length < 10, loading: reverse.isPending }} onCancel={() => setTarget(null)} onOk={() => { reverse.mutate(target._id); setTarget(null); }}>
        <Input.TextArea rows={2} maxLength={300} placeholder="Reason (at least 10 characters). Only unspent coins can be reclaimed, and only if the policy allows it." value={reason} onChange={(e) => setReason(e.target.value)} />
      </Modal>
    </Space>
  );
}

export function RewardStorePage() {
  return (
    <Tabs items={[
      {
        key: 'items', label: 'Rewards', children: (
          <ResourcePage cfg={{
            title: 'Reward store',
            description: 'Coins can only be spent here, never cashed out or transferred. A reward is refused if the student already has a different active plan, so paid plans are never replaced.',
            listUrl: '/admin/reward-items', createUrl: '/admin/reward-items', updateUrl: (r: any) => `/admin/reward-items/${r._id}`,
            columns: [
              { title: 'Reward', render: (_, r: any) => <Space direction="vertical" size={0}><Typography.Text strong>{r.title}</Typography.Text><Typography.Text type="secondary">{r.days} days of {r.planId?.name ?? '—'} · v{r.version}</Typography.Text></Space> },
              { title: 'Price', width: 110, render: (_, r: any) => `${r.priceCoins.toLocaleString('en-IN')} coins` },
              { title: 'Redeemed', width: 120, render: (_, r: any) => (r.stock == null ? `${r.redeemed} (no limit)` : `${r.redeemed} / ${r.stock}`) },
              { title: 'Per student', width: 100, dataIndex: 'perStudentLimit' },
              { title: 'Window', width: 220, render: (_, r: any) => `${r.startsAt ? fmtDate(r.startsAt) : 'now'} → ${r.endsAt ? fmtDate(r.endsAt) : 'open'}` },
              { title: 'Active', width: 80, render: (_, r: any) => yesNo(r.active) },
            ],
            toForm: (r: any) => ({ ...r, planId: r.planId?._id ?? r.planId }),
            fields: [
              { name: 'title', label: 'Title', required: true },
              { name: 'description', label: 'Description', type: 'textarea' },
              { name: 'planId', label: 'Plan granted', type: 'remote', required: true, remote: { url: '/admin/plans' } },
              { name: 'days', label: 'Days of that plan', type: 'number', required: true, min: 1, span: 'half' },
              { name: 'priceCoins', label: 'Price (coins)', type: 'number', required: true, min: 1, span: 'half' },
              { name: 'stock', label: 'Stock (empty = unlimited)', type: 'number', min: 0, span: 'half' },
              { name: 'perStudentLimit', label: 'Times per student', type: 'number', min: 1, span: 'half' },
              { name: 'startsAt', label: 'Starts', type: 'date', span: 'half' }, { name: 'endsAt', label: 'Ends', type: 'date', span: 'half' },
              { name: 'order', label: 'Order', type: 'number', span: 'half' }, { name: 'active', label: 'Active', type: 'switch', span: 'half' },
            ],
          }} />
        ),
      },
      { key: 'learning', label: 'Learning rewards', children: <LearningRewards /> },
      {
        key: 'redemptions', label: 'Redemptions', children: (
          <ResourcePage cfg={{
            title: 'Redemptions', listUrl: '/admin/reward-redemptions', fields: [],
            columns: [
              { title: 'When', width: 170, render: (_, r: any) => fmtDate(r.createdAt) },
              { title: 'Student', render: (_, r: any) => <Space direction="vertical" size={0}><span>{r.userId?.name}</span><Typography.Text type="secondary">{r.userId?.email}</Typography.Text></Space> },
              { title: 'Reward', render: (_, r: any) => `${r.title} × ${r.quantity} (v${r.itemVersion})` },
              { title: 'Coins', width: 100, dataIndex: 'coins' },
              { title: 'Granted until', width: 170, render: (_, r: any) => fmtDate(r.grant?.endAt) },
            ],
          }} />
        ),
      },
    ]} />
  );
}
