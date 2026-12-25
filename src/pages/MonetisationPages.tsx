import { useState } from 'react';
import { App, Button, Card, Col, Descriptions, Drawer, Form, Input, InputNumber, Modal, Row, Select, Space, Statistic, Switch, Table, Tabs, Tag, Tooltip, Typography } from 'antd';
import { patch, post, useAction, useGet } from '../api/hooks';
import { useAuth } from '../auth/AuthContext';
import { ResourcePage } from '../components/ResourcePage';
import { RemoteSelect, StudentSelect } from '../components/FormFields';
import { fmtDate, inr, StatusTag, yesNo } from '../components/common';
import { SettingsForm } from '../components/SettingsForm';
import { SeriesChart } from '../components/Charts';

export function PackagesPage() {
  return (
    <ResourcePage cfg={{
      title: 'Exam packages', description: 'Bundles of 10, 50 or 100+ exams sold for money, coins, or both.',
      listUrl: '/admin/packages', createUrl: '/admin/packages', deleteUrl: (r: any) => `/admin/packages/${r._id}`, deleteLabel: 'Deactivate', drawerWidth: 640,
      columns: [
        { title: 'Name', dataIndex: 'name' }, { title: 'Category', render: (_, r: any) => r.nodeId?.name ?? '—' },
        { title: 'Exams', render: (_, r: any) => r.examIds?.length }, { title: 'Price', render: (_, r: any) => <>{r.discountedPriceInr != null && <s style={{ opacity: 0.5 }}>{inr(r.priceInr)}</s>} {inr(r.discountedPriceInr ?? r.priceInr)}</> },
        { title: 'Coins', dataIndex: 'coinPrice' }, { title: 'Validity', render: (_, r: any) => `${r.validityDays} days` },
        { title: 'Featured', dataIndex: 'featured', render: yesNo }, { title: 'Active', dataIndex: 'active', render: yesNo },
      ],
      fields: [
        { name: 'name', label: 'Name', required: true }, { name: 'description', label: 'Description', type: 'textarea' }, { name: 'imageUrl', label: 'Image', type: 'image' },
        { name: 'nodeId', label: 'Target category / exam', type: 'remote', remote: { url: '/admin/catalog/tree' } },
        { name: 'examIds', label: 'Included exams', type: 'remoteMulti', required: true, remote: { url: '/admin/exams', labelKey: 'title', params: { limit: 200 } } },
        { name: 'priceInr', label: 'Original price (₹)', type: 'number', required: true, min: 0 }, { name: 'discountedPriceInr', label: 'Discounted price (₹)', type: 'number', min: 0 },
        { name: 'coinPrice', label: 'Coin price (0 = not sold for coins)', type: 'number', min: 0 }, { name: 'validityDays', label: 'Validity (days)', type: 'number', min: 1 },
        { name: 'purchaseLimit', label: 'Purchase limit per student (0 = unlimited)', type: 'number', min: 0 },
        { name: 'featured', label: 'Featured', type: 'switch' }, { name: 'active', label: 'Active', type: 'switch' }, { name: 'order', label: 'Order', type: 'number' },
      ],
      toForm: (r: any) => ({ ...r, nodeId: r.nodeId?._id ?? r.nodeId }),
    }} />
  );
}

function SubscriptionsTab() {
  const [status, setStatus] = useState<string>();
  const [page, setPage] = useState(1);
  const [grantOpen, setGrantOpen] = useState(false);
  const { data, isLoading } = useGet<any>('/admin/subscriptions', { status, page, limit: 20 });
  const cancel = useAction((id: string) => post(`/admin/subscriptions/${id}/cancel`), { success: 'Cancelled', invalidate: ['/admin/subscriptions'] });
  const grant = useAction((v: any) => post('/admin/subscriptions/grant', v), { success: 'Plan granted', invalidate: ['/admin/subscriptions'] });
  return (
    <>
      <Space style={{ marginBottom: 12 }}>
        <Select allowClear placeholder="Status" style={{ width: 150 }} onChange={setStatus} options={['active', 'expired', 'cancelled', 'refunded'].map((v) => ({ value: v, label: v }))} />
        <Button onClick={() => setGrantOpen(true)}>Grant plan manually</Button>
      </Space>
      <Table rowKey="_id" loading={isLoading} dataSource={data?.items ?? []} scroll={{ x: true }} pagination={{ current: page, total: data?.total, onChange: setPage }}
        columns={[
          { title: 'Student', render: (_, s: any) => `${s.userId?.name ?? ''} (${s.userId?.email ?? ''})` }, { title: 'Plan', render: (_, s: any) => s.planId?.name },
          { title: 'Start', render: (_, s: any) => fmtDate(s.startAt) }, { title: 'End', render: (_, s: any) => fmtDate(s.endAt) },
          { title: 'Status', dataIndex: 'status', render: (v) => <StatusTag s={v} /> },
          { title: '', render: (_, s: any) => s.status === 'active' && <Button size="small" danger onClick={() => cancel.mutate(s._id)}>Cancel</Button> },
        ]} />
      <Modal open={grantOpen} onCancel={() => setGrantOpen(false)} footer={null} title="Grant a plan" destroyOnHidden>
        <Form layout="vertical" onFinish={(v) => grant.mutate(v, { onSuccess: () => setGrantOpen(false) })}>
          <Form.Item name="userId" label="Student" rules={[{ required: true }]}><StudentSelect /></Form.Item>
          <Form.Item name="planId" label="Plan" rules={[{ required: true }]}><RemoteSelect url="/admin/plans" /></Form.Item>
          <Form.Item name="days" label="Days (default: plan duration)"><InputNumber min={1} /></Form.Item>
          <Button type="primary" htmlType="submit" loading={grant.isPending}>Grant</Button>
        </Form>
      </Modal>
    </>
  );
}

/** Every plan change is kept. Restoring re-applies an old version (price included) as a new one; it never happens automatically. */
function PlanHistory() {
  const { data: plans } = useGet<any[]>('/admin/plans');
  const [planId, setPlanId] = useState<string>();
  const [target, setTarget] = useState<any>(null);
  const [reason, setReason] = useState('');
  const { data } = useGet<any>(planId ? '/admin/plan-versions' : null, { planId, limit: 50 });
  const rollback = useAction(({ id, versionId, reason }: any) => post(`/admin/plans/${id}/rollback`, { versionId, reason }), { success: 'Plan restored', invalidate: ['/admin/plan-versions', '/admin/plans'] });
  return (
    <Space direction="vertical" style={{ width: '100%' }}>
      <Select style={{ width: 320 }} placeholder="Choose a plan" value={planId} onChange={setPlanId} options={(plans ?? []).map((p) => ({ value: p._id, label: p.name }))} />
      <Table size="small" rowKey="_id" dataSource={data?.items ?? []} pagination={false} columns={[
        { title: 'v', dataIndex: 'version', width: 50 }, { title: 'When', render: (_, v: any) => fmtDate(v.createdAt) }, { title: 'By', render: (_, v: any) => v.changedBy?.name ?? '—' },
        { title: 'Action', dataIndex: 'action' }, { title: 'Price', render: (_, v: any) => `${inr(v.snapshot.priceInr)} / ${v.snapshot.durationDays}d` },
        { title: 'Features', render: (_, v: any) => (v.snapshot.features ?? []).length }, { title: 'Reason', dataIndex: 'reason' },
        { title: '', render: (_, v: any) => <Button size="small" onClick={() => { setReason(''); setTarget(v); }}>Restore</Button> },
      ]} />
      <Modal open={!!target} title={`Restore version ${target?.version}?`} okText="Restore" okButtonProps={{ disabled: reason.trim().length < 5 }}
        onOk={() => { rollback.mutate({ id: planId, versionId: target._id, reason }); setTarget(null); }} onCancel={() => setTarget(null)}>
        <Typography.Paragraph type="secondary">Changes the live price and features for new purchases. Subscriptions already sold keep their term.</Typography.Paragraph>
        <Input.TextArea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason" />
      </Modal>
    </Space>
  );
}

const LIMITS: [string, string, string][] = [['tutorMessages', 'AI tutor messages / month', 'AI/mo'], ['revisionBooks', 'Revision books / month', 'Books/mo'], ['dailyChallenges', 'Daily challenges / day', 'Daily']];

export function PlansPage() {
  const { data: flags } = useGet<any[]>('/admin/features');
  const gated = (flags ?? []).map((f) => ({ value: f.key, label: `${f.name}${f.planGated ? '' : ' (not plan-gated: on for everyone, listing it here changes nothing)'}` }));
  const byKey = new Map((flags ?? []).map((f) => [f.key, f]));
  const nameOf = (k: string) => byKey.get(k)?.name ?? k;
  // Paid-only features as readable tags; features open to everyone are folded into one chip so the table stays short.
  const renderFeatures = (p: any) => {
    const paid = p.features.filter((k: string) => !flags || byKey.get(k)?.planGated);
    const open = p.features.filter((k: string) => flags && !byKey.get(k)?.planGated);
    return (
      <div style={{ maxWidth: 520 }}>
        {open.length > 0 && (
          <Tooltip title={open.map(nameOf).join(' · ')}>
            <Tag color="green" style={{ marginBottom: 4 }}>{open.length} features open to everyone</Tag>
          </Tooltip>
        )}
        {paid.length > 0 ? paid.map((k: string) => <Tag key={k} color="geekblue" style={{ marginBottom: 4 }}>{nameOf(k)}</Tag>) : <Typography.Text type="secondary">No paid-only features</Typography.Text>}
      </div>
    );
  };
  return (
    <Tabs items={[
      {
        key: 'plans', label: 'Plans', children: (
          <ResourcePage cfg={{
            title: 'Subscription plans', description: 'Plans are lists of features + allowances. Changes apply to new purchases at once; students already subscribed keep what they bought until their plan ends. Prices only change when you change them here.',
            listUrl: '/admin/plans', createUrl: '/admin/plans', deleteUrl: (r: any) => `/admin/plans/${r._id}`, deleteLabel: 'Deactivate', drawerWidth: 640,
            columns: [
              { title: 'Plan', render: (_, p: any) => <Space>{p.name}{p.isDefault && <Tag color="blue">default</Tag>}{p.highlight && <Tag color="purple">highlighted</Tag>}</Space> },
              { title: 'Code', dataIndex: 'code' }, { title: 'Price', render: (_, p: any) => <span style={{ whiteSpace: 'nowrap' }}>{p.isDefault ? 'Free' : `${inr(p.priceInr)} / ${p.durationDays}d`}</span> }, { title: 'Coins', dataIndex: 'coinPrice' },
              { title: 'Subscribers', dataIndex: 'activeSubscribers', render: (n: number) => n ?? 0 },
              { title: 'Features', render: (_, p: any) => renderFeatures(p) },
              { title: 'Allowances', render: (_, p: any) => LIMITS.filter(([k]) => p.limits?.[k] !== undefined).map(([k, , short]) => <div key={k}>{short}: {p.limits[k] === -1 ? '∞' : p.limits[k]}</div>) },
              { title: 'Active', dataIndex: 'active', render: yesNo },
            ],
            fields: [
              { name: 'code', label: 'Code', required: true, hideOnEdit: true, help: 'lowercase, e.g. premium_yearly' }, { name: 'name', label: 'Name', required: true },
              { name: 'description', label: 'Description', type: 'textarea' }, { name: 'highlights', label: 'Highlights (shown on plan card)', type: 'tags' },
              { name: 'priceInr', label: 'Price (₹)', type: 'number', required: true, min: 0 }, { name: 'coinPrice', label: 'Coin price', type: 'number', min: 0 },
              { name: 'durationDays', label: 'Duration (days)', type: 'number', required: true, min: 1 },
              { name: 'features', label: 'Features', type: 'multiselect', options: gated },
              ...LIMITS.map(([name, label]) => ({ name, label, type: 'number' as const, span: 'half' as const, help: name === LIMITS[0][0] ? 'Allowances for this plan: -1 = unlimited, 0 or more = a cap, empty = use the default setting.' : undefined })),
              { name: 'isDefault', label: 'Default plan for free users', type: 'switch' }, { name: 'highlight', label: 'Highlight', type: 'switch' },
              { name: 'active', label: 'Active', type: 'switch' }, { name: 'order', label: 'Order', type: 'number' },
            ],
            toForm: (p: any) => ({ ...p, ...Object.fromEntries(LIMITS.map(([k]) => [k, p.limits?.[k]])) }),
            // null removes a limit; limits this form does not show are left as they are on the server
            toPayload: ({ ...v }: any) => {
              const limits = Object.fromEntries(LIMITS.map(([k]) => [k, v[k] ?? null]));
              LIMITS.forEach(([k]) => delete v[k]);
              return { ...v, features: v.features ?? [], limits };
            },
          }} />
        ),
      },
      { key: 'history', label: 'Plan history', children: <Card><PlanHistory /></Card> },
      { key: 'subs', label: 'Subscriptions', children: <Card><SubscriptionsTab /></Card> },
    ]} />
  );
}

type Flag = { _id: string; key: string; name: string; enabled: boolean; planGated: boolean; rolloutPercent?: number; dependsOn?: string[]; languages?: string[]; targetNodeIds?: string[]; minAppVersion?: string; startsAt?: string; endsAt?: string; paidPlans?: { code: string; name: string }[]; activeSubscribers?: number };

const andList = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

export function FeaturesPage() {
  const { modal, message } = App.useApp();
  const { data: flags } = useGet<Flag[]>('/admin/features');
  const { can } = useAuth();
  const toggle = useAction((v: { f: Flag; reason?: string }) => patch(`/admin/features/${v.f._id}`, { enabled: !v.f.enabled, ...(v.reason && { reason: v.reason }) }), { success: 'Saved', invalidate: ['/admin/features'] });

  // switching a feature off needs a reason (audit); when paid plans include it, paying students lose it, so say how many
  const flip = (f: Flag) => {
    if (!f.enabled) return toggle.mutate({ f });
    const plans = (f.paidPlans ?? []).map((p) => p.name);
    const n = f.activeSubscribers ?? 0;
    let reason = '';
    modal.confirm({
      title: `Switch off "${f.name}" for everyone?`,
      content: (
        <Space direction="vertical" style={{ width: '100%' }}>
          {f.planGated && plans.length > 0 && <Typography.Text>{andList(plans)} subscribers will lose this benefit ({n} active subscriber{n === 1 ? '' : 's'}). Their purchase is kept and the feature returns when you switch it back on.</Typography.Text>}
          <Input.TextArea rows={2} maxLength={200} placeholder="Why? (required, shown in the audit log)" onChange={(e) => { reason = e.target.value; }} />
        </Space>
      ),
      okText: 'Switch off', okButtonProps: { danger: true }, cancelText: 'Keep it on',
      onOk: () => {
        if (reason.trim().length < 5) { message.error('Please give a reason (at least 5 characters)'); return Promise.reject(); }
        return toggle.mutateAsync({ f, reason: reason.trim() });
      },
    });
  };

  return (
    <ResourcePage<Flag> cfg={{
      title: 'Feature flags',
      description: 'Switching a feature off removes it for everyone, including paying students whose plan includes it. To change who gets a feature, edit the plans instead.',
      listUrl: '/admin/features', createUrl: '/admin/features', deleteUrl: (r) => `/admin/features/${r._id}`,
      columns: [
        { title: 'Feature', render: (_, f) => <Space direction="vertical" size={0}><Typography.Text strong>{f.name}</Typography.Text><code style={{ fontSize: 12 }}>{f.key}</code></Space> },
        {
          title: 'Switched on', render: (_, f) => (
            <Tooltip title={f.enabled ? 'On: available to the students allowed below' : 'Off: nobody can use it, whatever their plan'}>
              <Switch checked={f.enabled} disabled={!can('features.manage')} loading={toggle.isPending && toggle.variables?.f._id === f._id} onChange={() => flip(f)} aria-label={`Switch ${f.name}`} />
            </Tooltip>
          ),
        },
        { title: 'Who gets it', render: (_, f) => (f.planGated ? (f.paidPlans?.length ? <Space size={[4, 4]} wrap>{f.paidPlans.map((p) => <Tag key={p.code} color="gold">{p.name}</Tag>)}</Space> : <Typography.Text type="secondary">Plans that include it</Typography.Text>) : <Tag color="green">Everyone</Tag>) },
        { title: 'Rollout', render: (_, f) => ((f.rolloutPercent ?? 100) < 100 ? <Tooltip title="Share of students who get it; each student stays in the same group as the percentage grows"><Tag color="blue">{f.rolloutPercent}%</Tag></Tooltip> : <Typography.Text type="secondary">100%</Typography.Text>) },
        { title: 'Needs', render: (_, f) => ((f.dependsOn ?? []).length ? <Space size={[4, 4]} wrap>{f.dependsOn!.map((k) => <Tag key={k}>{k}</Tag>)}</Space> : <Typography.Text type="secondary">—</Typography.Text>) },
        { title: 'Paying subscribers', render: (_, f) => (f.planGated && f.paidPlans?.length ? (f.activeSubscribers ?? 0).toLocaleString('en-IN') : '—') },
        { title: 'Category', dataIndex: 'category' },
        { title: 'Description', dataIndex: 'description' },
      ],
      fields: [
        { name: 'key', label: 'Key', required: true, hideOnEdit: true }, { name: 'name', label: 'Name', required: true }, { name: 'description', label: 'Description', type: 'textarea' },
        { name: 'category', label: 'Category' },
        // on/off is changed from the list (with the warning), not from this form
        { name: 'enabled', label: 'Switched on', type: 'switch', hideOnEdit: true, help: 'Off means nobody can use this feature, whatever their plan.' },
        { name: 'planGated', label: 'Only for plans that include it', type: 'switch', help: 'On: students get it only if their plan lists it (Subscriptions › Plans). Off: every student gets it.' },
        { name: 'rolloutPercent', label: 'Rollout (%)', type: 'number', min: 0, help: 'Gradual release: 0-100 % of students (a fixed group per student). Applied before the plan check. Leave empty for 100 %.' },
        { name: 'minAppVersion', label: 'Minimum app version', placeholder: '2.1.0', help: 'Older apps, and apps that do not report a version, do not get this feature. Leave empty for all.' },
        { name: 'languages', label: 'Only for app language', type: 'multiselect', options: [{ value: 'en', label: 'English' }, { value: 'hi', label: 'Hindi' }], help: 'Leave empty for every language.' },
        { name: 'targetNodeIds', label: 'Only for exam targets', type: 'remoteMulti', remote: { url: '/admin/catalog/tree' }, help: 'Only students who picked one of these as their target. Leave empty for every student. Students with no target do not get it.' },
        { name: 'startsAt', label: 'Available from', type: 'date', span: 'half' }, { name: 'endsAt', label: 'Available until', type: 'date', span: 'half' },
        { name: 'dependsOn', label: 'Needs these features on', type: 'multiselect', options: (flags ?? []).map((f) => ({ value: f.key, label: f.name })), help: 'This feature is off for a student while any of these is off. Cycles are rejected.' },
      ],
      toPayload: ({ key, enabled, ...v }: any, editing) => {
        const w = { ...v, languages: v.languages ?? [], targetNodeIds: v.targetNodeIds ?? [], minAppVersion: v.minAppVersion || null, startsAt: v.startsAt ?? null, endsAt: v.endsAt ?? null };
        return editing ? w : { key, enabled, ...w };
      },
    }} />
  );
}

export function OrdersPage() {
  const { message } = App.useApp();
  const [filters, setFilters] = useState<Record<string, any>>({});
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState<any>(null);
  const [refundFor, setRefundFor] = useState<any>(null);
  const { data, isLoading } = useGet<any>('/admin/orders', { ...filters, page, limit: 20 });
  const reconcile = useAction((id: string) => post(`/admin/orders/${id}/reconcile`), { success: 'Checked with Cashfree', invalidate: ['/admin/orders'] });
  const refund = useAction((v: { id: string; reason: string }) => post(`/admin/orders/${v.id}/refund`, { reason: v.reason }), { invalidate: ['/admin/orders'] });
  return (
    <Card title={<Typography.Title level={4} style={{ margin: 0 }}>Payments</Typography.Title>}>
      <Space wrap style={{ marginBottom: 16 }}>
        <Input.Search placeholder="Order no." allowClear onSearch={(orderNo) => setFilters({ ...filters, orderNo: orderNo || undefined })} />
        <Select placeholder="Status" allowClear style={{ width: 130 }} options={['pending', 'paid', 'failed', 'refunded'].map((v) => ({ value: v, label: v }))} onChange={(status) => setFilters({ ...filters, status })} />
        <Select placeholder="Item" allowClear style={{ width: 150 }} options={['package', 'exam', 'subscription'].map((v) => ({ value: v, label: v }))} onChange={(itemType) => setFilters({ ...filters, itemType })} />
      </Space>
      <Table rowKey="_id" loading={isLoading} dataSource={data?.items ?? []} scroll={{ x: true }} pagination={{ current: page, total: data?.total, onChange: setPage }}
        columns={[
          { title: 'Order', dataIndex: 'orderNo', render: (n, o: any) => <a onClick={() => setDetail(o)}>{n}</a> }, { title: 'Date', render: (_, o: any) => fmtDate(o.createdAt) },
          { title: 'Student', render: (_, o: any) => o.userId?.email }, { title: 'Item', render: (_, o: any) => <>{o.itemName} <Tag>{o.itemType}</Tag></> },
          { title: 'Paid with', render: (_, o: any) => <>{o.amountInr > 0 && inr(o.amountInr)}{o.amountInr > 0 && o.coinsUsed > 0 && ' + '}{o.coinsUsed > 0 && `${o.coinsUsed} coins`}</> },
          { title: 'Status', dataIndex: 'status', render: (s) => <StatusTag s={s} /> },
          {
            title: '', render: (_, o: any) => (
              <Space>
                {o.status === 'pending' && <Button size="small" onClick={() => reconcile.mutate(o._id)}>Check status</Button>}
                {o.status === 'paid' && <Button size="small" danger onClick={() => setRefundFor(o)}>{o.refundRequest ? 'Approve refund' : 'Refund'}</Button>}
                {o.needsReview && <Tag color="red" title={o.reviewNote}>Needs review</Tag>}
              </Space>
            ),
          },
        ]} />
      <Drawer open={!!detail} onClose={() => setDetail(null)} title={detail?.orderNo} width={480}>
        {detail && <Descriptions column={1} bordered size="small" items={Object.entries({
          Student: `${detail.userId?.name} · ${detail.userId?.email} · ${detail.userId?.phone ?? ''}`, Item: `${detail.itemName} (${detail.itemType})`, 'Pay with': detail.payWith,
          'Listed price': inr(detail.totalInr), 'Charged': inr(detail.amountInr), 'Coins': detail.coinsUsed, Status: detail.status, Gateway: detail.gateway,
          Created: fmtDate(detail.createdAt), Paid: fmtDate(detail.paidAt), Refunded: fmtDate(detail.refundedAt), 'Refund reason': detail.refundReason ?? '—',
        }).map(([label, children]) => ({ label, children: String(children ?? '—') }))} />}
      </Drawer>
      <Modal open={!!refundFor} title={`Refund ${refundFor?.orderNo}`} onCancel={() => setRefundFor(null)} footer={null} destroyOnHidden>
        <Typography.Paragraph>Money goes back via Cashfree, coins return to the wallet, and access is revoked. Larger refunds need a second admin: the first admin requests, a different admin approves.</Typography.Paragraph>
        {refundFor?.refundRequest && <Typography.Paragraph type="warning">Requested: {refundFor.refundRequest.reason}</Typography.Paragraph>}
        <Form layout="vertical" onFinish={(v) => refund.mutate({ id: refundFor._id, reason: v.reason }, { onSuccess: (r: any) => { message[r?.approvalPending ? 'info' : 'success'](r?.approvalPending ? 'Refund requested. A different admin must approve it before money moves.' : 'Refunded'); setRefundFor(null); } })}>
          <Form.Item name="reason" label="Reason" rules={[{ required: true }]}><Input.TextArea rows={2} /></Form.Item>
          <Button danger type="primary" htmlType="submit" loading={refund.isPending}>Refund</Button>
        </Form>
      </Modal>
    </Card>
  );
}

const PLACEMENTS: [string, string, boolean][] = [
  ['home_banner', 'Home screen banner', false], ['discovery_native', 'Exam discovery native (every N cards)', true],
  ['package_native', 'Package listing native (every N cards)', true], ['result_banner', 'Result page banner', false],
  ['feed_native', 'Question feed: one full-page ad after every N questions', true],
];

export function AdsPage() {
  const { data: stats } = useGet<any>('/admin/ads/stats');
  const byDate = Object.values((stats?.rows ?? []).reduce((acc: any, r: any) => {
    acc[r.date] ??= { date: r.date, app: 0, web: 0, clicks: 0 };
    acc[r.date].web += r.web?.impressions ?? 0;
    acc[r.date].app += r.impressions - (r.web?.impressions ?? 0);
    acc[r.date].clicks += r.clicks;
    return acc;
  }, {}));
  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Row gutter={[16, 16]}>
        {[
          ['Impressions (30d)', stats?.impressions], ['App impressions', (stats?.impressions ?? 0) - (stats?.web?.impressions ?? 0)],
          ['Website impressions', stats?.web?.impressions], ['Clicks', stats?.clicks],
          ['Rewarded ads watched', stats?.rewardedCompletions], ['Estimated revenue', inr(stats?.estimatedRevenueInr)],
        ].map(([t, v]) => (
          <Col key={t} xs={12} md={8} xl={4}><Card><Statistic title={t} value={v ?? 0} /></Card></Col>
        ))}
        <Col xs={24}><Card title="Ad impressions"><SeriesChart data={byDate as any[]} keys={[{ key: 'app', label: 'App' }, { key: 'web', label: 'Website' }, { key: 'clicks', label: 'Clicks' }]} /></Card></Col>
      </Row>
      <SettingsForm settingKey="ads" title="Ad placements" extra={<Typography.Text type="secondary">Never shown during exams or on instructions. Ad-free plans hide all ads.</Typography.Text>}>
        <Row gutter={16}>
          {PLACEMENTS.map(([key, label, everyN]) => (
            <Col xs={24} md={12} key={key}>
              <Card size="small" title={label} style={{ marginBottom: 12 }}>
                <Space>
                  <Form.Item name={['placements', key, 'enabled']} label="Enabled" valuePropName="checked"><Switch /></Form.Item>
                  {everyN && <Form.Item name={['placements', key, 'everyN']} label="Every N cards"><InputNumber min={2} max={50} /></Form.Item>}
                </Space>
              </Card>
            </Col>
          ))}
          <Col xs={24} md={12}>
            <Card size="small" title="Rewarded ads (optional, wallet screen)" style={{ marginBottom: 12 }}>
              <Space wrap>
                <Form.Item name={['placements', 'rewarded', 'enabled']} label="Enabled" valuePropName="checked"><Switch /></Form.Item>
                <Form.Item name={['placements', 'rewarded', 'coins']} label="Coins per ad"><InputNumber min={0} /></Form.Item>
                <Form.Item name={['placements', 'rewarded', 'dailyLimit']} label="Daily limit"><InputNumber min={0} /></Form.Item>
              </Space>
            </Card>
          </Col>
          <Col xs={24} md={12}><Form.Item name="estimatedEcpmInr" label="Estimated eCPM (₹) for revenue reports"><InputNumber min={0} /></Form.Item></Col>
          {(['android', 'ios'] as const).map((p) => (
            <Col xs={24} md={12} key={p}>
              <Card size="small" title={`AdMob unit IDs — ${p}`}>
                {['banner', 'native', 'rewarded'].map((k) => <Form.Item key={k} name={['unitIds', p, k]} label={k}><Input placeholder="ca-app-pub-…/…" /></Form.Item>)}
              </Card>
            </Col>
          ))}
          <Col xs={24} md={12}>
            <Card size="small" title="Google AdSense — website" extra={<Typography.Text type="secondary">Same placements as the app; no rewarded ads on the web</Typography.Text>}>
              <Form.Item name={['unitIds', 'web', 'client']} label="Publisher ID" rules={[{ pattern: /^ca-pub-\d{10,20}$/, message: 'Looks like ca-pub-1234567890123456' }]}><Input placeholder="ca-pub-…" /></Form.Item>
              <Form.Item name={['unitIds', 'web', 'banner']} label="Banner slot ID (home, result)" extra="A display ad unit" rules={[{ pattern: /^\d{5,20}$/, message: 'Digits only' }]}><Input placeholder="1234567890" /></Form.Item>
              <Form.Item name={['unitIds', 'web', 'native']} label="List slot ID (exam list, packages, question feed)" extra="A display ad unit" rules={[{ pattern: /^\d{5,20}$/, message: 'Digits only' }]}><Input placeholder="1234567890" /></Form.Item>
            </Card>
          </Col>
        </Row>
      </SettingsForm>
    </Space>
  );
}
