import { useState } from 'react';
import { Alert, Button, Checkbox, Col, Descriptions, Drawer, Form, Input, InputNumber, Modal, Row, Select, Space, Switch, Table, Tabs, Tag, Typography } from 'antd';
import { patch, post, useAction, useGet } from '../api/hooks';
import { fmtDate, inr, StatusTag } from '../components/common';
import { SettingsForm } from '../components/SettingsForm';

/** Prompts for one required text (a reason or a payment reference), then calls the action. */
function useAsk() {
  const [ask, setAsk] = useState<{ title: string; label: string; run: (v: string) => void } | null>(null);
  const [v, setV] = useState('');
  const node = (
    <Modal open={!!ask} title={ask?.title} okText="Confirm" okButtonProps={{ disabled: !v.trim() }} onCancel={() => setAsk(null)} onOk={() => { ask?.run(v.trim()); setAsk(null); }}>
      <Input.TextArea autoFocus rows={2} maxLength={300} placeholder={ask?.label} value={v} onChange={(e) => setV(e.target.value)} />
    </Modal>
  );
  return { node, open: (a: NonNullable<typeof ask>) => { setV(''); setAsk(a); } };
}

function Mentors() {
  const [status, setStatus] = useState<string>();
  const [openId, setOpenId] = useState<string | null>(null);
  const { data, isLoading } = useGet<any>('/admin/mentors', { status });
  const { data: m } = useGet<any>(openId ? `/admin/mentors/${openId}` : null);
  const [verified, setVerified] = useState<number[] | null>(null);
  const asker = useAsk();
  const inv = { invalidate: ['/admin/mentors', `/admin/mentors/${openId}`] };
  const decide = useAction((v: { to: string; reason: string }) => patch(`/admin/mentors/${openId}`, { status: v.to, reason: v.reason, verifiedCredentials: verified ?? undefined }), { success: 'Saved', ...inv });
  const payout = useAction((v: { amountInr: number; reference: string }) => post(`/admin/mentors/${openId}/payouts`, v), { success: 'Payout recorded', ...inv });
  const [amount, setAmount] = useState<number | null>(null);
  const credentials: any[] = m?.credentials ?? [];
  const checked = verified ?? credentials.map((c, i) => (c.verified ? i : -1)).filter((i) => i >= 0);
  const act = (to: string, title: string) => asker.open({ title, label: 'Reason (kept in the record)', run: (reason) => decide.mutate({ to, reason }) });
  return (
    <Space direction="vertical" style={{ width: '100%' }}>
      <Alert type="info" showIcon message="Mentors stay hidden from students until you verify and approve them, and the feature flag is on." />
      <Select allowClear placeholder="Any status" style={{ width: 180 }} value={status} onChange={setStatus} options={['applied', 'approved', 'rejected', 'suspended'].map((s) => ({ value: s, label: s }))} />
      <Table loading={isLoading} rowKey="_id" dataSource={data?.items ?? []} pagination={false} onRow={(r) => ({ onClick: () => { setVerified(null); setOpenId(r._id); } })}
        columns={[
          { title: 'Mentor', render: (_: unknown, r: any) => <>{r.displayName}<br /><Typography.Text type="secondary">{r.userId?.email}</Typography.Text></> },
          { title: 'Price', dataIndex: 'priceInr', render: inr }, { title: 'Status', dataIndex: 'status', render: (s: string) => <StatusTag s={s} /> },
          { title: 'Rating', render: (_: unknown, r: any) => (r.ratingCount ? `${(r.ratingSum / r.ratingCount).toFixed(1)} (${r.ratingCount})` : '—') }, { title: 'Applied', dataIndex: 'createdAt', render: fmtDate },
        ]} />
      <Drawer open={!!openId} onClose={() => setOpenId(null)} width={620} title={m?.displayName}>
        {m && (
          <Space direction="vertical" style={{ width: '100%' }} size="middle">
            <Descriptions column={1} size="small" bordered items={[
              { key: 's', label: 'Status', children: <StatusTag s={m.status} /> },
              { key: 'h', label: 'Headline', children: m.headline ?? '—' }, { key: 'b', label: 'Bio', children: m.bio ?? '—' },
              { key: 'x', label: 'Subjects / languages', children: `${(m.subjects ?? []).join(', ') || '—'} / ${(m.languages ?? []).join(', ') || '—'}` },
              { key: 'p', label: 'Session', children: `${inr(m.priceInr)} · ${m.durationMin} min` }, { key: 'l', label: 'Session link', children: m.sessionLink ?? <Tag color="red">missing</Tag> },
              { key: 'e', label: 'Verification evidence (private)', children: m.verification?.evidenceNote ?? '—' }, { key: 'r', label: 'Last decision', children: m.verification?.reason ?? '—' },
            ]} />
            <div>
              <Typography.Text strong>Credentials: tick only what you verified</Typography.Text><br />
              {credentials.length === 0 && <Typography.Text type="secondary">None listed</Typography.Text>}
              <Checkbox.Group value={checked} onChange={(v) => setVerified(v as number[])} options={credentials.map((c, i) => ({ value: i, label: c.label }))} style={{ display: 'grid' }} />
            </div>
            <Space>
              {['applied', 'suspended', 'rejected'].includes(m.status) && <Button type="primary" onClick={() => act('approved', 'Approve this mentor')}>Approve</Button>}
              {m.status === 'applied' && <Button danger onClick={() => act('rejected', 'Reject this application')}>Reject</Button>}
              {m.status === 'approved' && <Button danger onClick={() => act('suspended', 'Suspend this mentor: open slots are removed')}>Suspend</Button>}
            </Space>
            {m.status === 'approved' && (
              <>
                <Descriptions size="small" bordered column={3} items={[{ key: 'a', label: 'Balance', children: inr(m.balanceInr) }, { key: 'b', label: 'Held (dispute window)', children: inr(m.holdingInr) }, { key: 'c', label: 'Payable now', children: inr(m.payableInr) }]} />
                <Space>
                  <InputNumber min={1} max={m.payableInr} value={amount} onChange={setAmount} placeholder="Amount" />
                  <Button disabled={!amount || !m.payableInr} onClick={() => asker.open({ title: `Record payout of ${inr(amount ?? 0)}`, label: 'Bank transfer reference', run: (reference) => payout.mutate({ amountInr: amount!, reference }) })}>Record payout</Button>
                </Space>
                <Typography.Text type="secondary">Recording a payout does not send money: pay the mentor outside the app, then record the reference here.</Typography.Text>
                <Table size="small" rowKey="_id" pagination={false} dataSource={m.ledger ?? []} columns={[{ title: 'When', dataIndex: 'createdAt', render: fmtDate }, { title: 'Type', dataIndex: 'type' }, { title: 'Amount', dataIndex: 'amountInr', render: inr }, { title: 'Ref', dataIndex: 'ref' }]} />
              </>
            )}
          </Space>
        )}
      </Drawer>
      {asker.node}
    </Space>
  );
}

function Bookings() {
  const [filter, setFilter] = useState<'all' | 'refund' | 'dispute'>('all');
  const { data, isLoading } = useGet<any>('/admin/bookings', { refund: filter === 'refund' ? 'due' : undefined, dispute: filter === 'dispute' ? 'open' : undefined });
  const asker = useAsk();
  const inv = { invalidate: ['/admin/bookings'] };
  const pay = useAction((v: { id: string; reference: string }) => post(`/admin/bookings/${v.id}/payment`, { reference: v.reference }), { success: 'Payment recorded', ...inv });
  const refund = useAction((v: { id: string; reference: string }) => post(`/admin/bookings/${v.id}/refund-done`, { reference: v.reference }), { success: 'Refund recorded', ...inv });
  const resolve = useAction((v: { id: string; outcome: string; resolution: string }) => post(`/admin/bookings/${v.id}/dispute`, { outcome: v.outcome, resolution: v.resolution }), { success: 'Dispute decided', ...inv });
  return (
    <Space direction="vertical" style={{ width: '100%' }}>
      <Select style={{ width: 220 }} value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All bookings' }, { value: 'refund', label: 'Refund due' }, { value: 'dispute', label: 'Open disputes' }]} />
      <Table loading={isLoading} rowKey="_id" dataSource={data?.items ?? []} pagination={false}
        columns={[
          { title: 'Session', render: (_: unknown, r: any) => <>{fmtDate(r.startsAt)}<br /><Typography.Text type="secondary">{r.mentorId?.displayName} · {r.studentId?.name}</Typography.Text></> },
          { title: 'Fee', dataIndex: 'priceInr', render: (v: number, r: any) => <>{inr(v)}{r.paymentRef && <><br /><Typography.Text type="secondary">Paid: {r.paymentRef}</Typography.Text></>}</> }, { title: 'Status', render: (_: unknown, r: any) => <><StatusTag s={r.status} />{r.cancelReason && <><br /><Typography.Text type="secondary">{r.cancelledBy}: {r.cancelReason}</Typography.Text></>}</> },
          { title: 'Refund', dataIndex: 'refundStatus', render: (s: string) => (!s || s === 'none' ? '—' : <Tag color={s === 'due' ? 'orange' : 'green'}>{s}</Tag>) },
          { title: 'Dispute', render: (_: unknown, r: any) => (r.dispute ? <><Tag>{r.dispute.status}</Tag><br /><Typography.Text type="secondary">{r.dispute.reason}</Typography.Text></> : '—') },
          { title: '', render: (_: unknown, r: any) => (
            <Space direction="vertical" size={4}>
              {r.status === 'pending_payment' && <Button size="small" onClick={() => asker.open({ title: 'Record a verified payment', label: 'Payment reference', run: (reference) => pay.mutate({ id: r._id, reference }) })}>Record payment</Button>}
              {r.refundStatus === 'due' && <Button size="small" onClick={() => asker.open({ title: 'Confirm the refund was paid', label: 'Refund reference', run: (reference) => refund.mutate({ id: r._id, reference }) })}>Refund paid</Button>}
              {r.dispute?.status === 'open' && <>
                <Button size="small" onClick={() => asker.open({ title: 'Uphold the dispute (refund due)', label: 'Why', run: (resolution) => resolve.mutate({ id: r._id, outcome: 'refund', resolution }) })}>Uphold</Button>
                <Button size="small" onClick={() => asker.open({ title: 'Dismiss the dispute', label: 'Why', run: (resolution) => resolve.mutate({ id: r._id, outcome: 'dismiss', resolution }) })}>Dismiss</Button>
              </>}
            </Space>
          ) },
        ]} />
      {asker.node}
    </Space>
  );
}

function Policy() {
  return (
    <SettingsForm settingKey="mentors" title="Marketplace rules">
      <Row gutter={16}>
        <Col xs={12} md={6}><Form.Item name="commissionPercent" label="Platform commission (%)"><InputNumber min={0} max={90} style={{ width: '100%' }} /></Form.Item></Col>
        <Col xs={12} md={6}><Form.Item name="holdMinutes" label="Payment hold (minutes)"><InputNumber min={5} max={120} style={{ width: '100%' }} /></Form.Item></Col>
        <Col xs={12} md={6}><Form.Item name="cancelCutoffHours" label="Free cancellation until (hours before)"><InputNumber min={0} max={720} style={{ width: '100%' }} /></Form.Item></Col>
        <Col xs={12} md={6}><Form.Item name="disputeWindowDays" label="Dispute window (days)"><InputNumber min={1} max={60} style={{ width: '100%' }} /></Form.Item></Col>
        <Col xs={12} md={6}><Form.Item name="minPriceInr" label="Lowest price (₹)"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
        <Col xs={12} md={6}><Form.Item name="maxPriceInr" label="Highest price (₹)"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
        <Col xs={12} md={6}><Form.Item name="reminderHours" label="Remind (hours before)"><InputNumber min={1} max={72} style={{ width: '100%' }} /></Form.Item></Col>
        <Col xs={12} md={6}><Form.Item name="allowMinors" label="Allow students under 18" valuePropName="checked" help="Age is not verified by the app. Keep off until a guardian and safety process exists."><Switch /></Form.Item></Col>
        <Col xs={24}><Form.Item name="policyText" label="Cancellation, refund and payout policy shown before booking"><Input.TextArea rows={4} maxLength={2000} showCount /></Form.Item></Col>
      </Row>
      <Typography.Text type="secondary">Changes apply to new bookings only; each booking keeps the commission it was made with.</Typography.Text>
    </SettingsForm>
  );
}

export function MentorsPage() {
  return <Tabs destroyOnHidden items={[{ key: 'mentors', label: 'Mentors', children: <Mentors /> }, { key: 'bookings', label: 'Bookings, refunds & disputes', children: <Bookings /> }, { key: 'policy', label: 'Rules', children: <Policy /> }]} />;
}
