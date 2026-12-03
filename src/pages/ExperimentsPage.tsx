import { useState } from 'react';
import { Button, Input, Modal, Space, Table, Tag, Typography } from 'antd';
import { ResourcePage } from '../components/ResourcePage';
import { post, useAction, useGet } from '../api/hooks';
import { fmtDate } from '../components/common';

const COLOR: Record<string, string> = { draft: 'default', running: 'green', stopped: 'red' };

/** Experiment registry (F26): what is tested, how it ends and how to roll back. Experiments choose what to show; they never touch prices, paid rights, safety or marking. */
export function ExperimentsPage() {
  const [stopping, setStopping] = useState<any>(null);
  const [reason, setReason] = useState('');
  const [viewing, setViewing] = useState<any>(null);
  const { data: res } = useGet<any>(viewing ? `/admin/experiments/${viewing._id}/results` : null);
  const inv = { invalidate: ['/admin/experiments'] };
  const start = useAction((id: string) => post(`/admin/experiments/${id}/start`, {}), { success: 'Started', ...inv });
  const stop = useAction(({ id, reason }: { id: string; reason: string }) => post(`/admin/experiments/${id}/stop`, { reason }), { success: 'Stopped', ...inv });
  return (
    <>
      <ResourcePage cfg={{
        title: 'Experiments',
        description: 'Each student is assigned once and keeps their variant. Exposure counts only when the app actually shows the variant. Results stay hidden until each variant reaches the minimum sample.',
        listUrl: '/admin/experiments', createLabel: 'New experiment', drawerWidth: 640,
        columns: [
          { title: 'Experiment', render: (_, r: any) => <Space direction="vertical" size={0}><Typography.Text strong>{r.name}</Typography.Text><Typography.Text type="secondary" style={{ fontSize: 12 }}>{r.key} · {r.area}</Typography.Text></Space> },
          { title: 'Variants', render: (_, r: any) => r.variants.map((v: any) => <Tag key={v.key}>{v.key} {v.weight}%</Tag>) },
          { title: 'Metric', render: (_, r: any) => `${r.primaryMetric} (min ${r.minSample}/variant)` },
          { title: 'Status', width: 150, render: (_, r: any) => <Space direction="vertical" size={0}><Tag color={COLOR[r.status]}>{r.status}</Tag>{r.startedAt && <Typography.Text type="secondary" style={{ fontSize: 12 }}>since {fmtDate(r.startedAt)}</Typography.Text>}</Space> },
        ],
        rowActions: (r: any) => (
          <Space>
            {r.status === 'draft' && <Button size="small" type="primary" onClick={() => start.mutate(r._id)}>Start</Button>}
            {r.status === 'running' && <Button size="small" danger onClick={() => { setReason(''); setStopping(r); }}>Stop</Button>}
            {r.status !== 'draft' && <Button size="small" onClick={() => setViewing(r)}>Results</Button>}
          </Space>
        ),
        fields: [
          { name: 'key', label: 'Key', required: true, hideOnEdit: true, help: 'lowercase, e.g. plan_card_copy' },
          { name: 'name', label: 'Name', required: true },
          { name: 'hypothesis', label: 'Hypothesis', type: 'textarea', required: true },
          { name: 'area', label: 'Area', type: 'select', options: [['ui', 'Screen / layout'], ['content', 'Content'], ['pricing_display', 'How plans are shown'], ['engagement', 'Engagement'], ['other', 'Other']].map(([value, label]) => ({ value, label })) },
          { name: 'variants', label: 'Variants (weights add up to 100)', type: 'list', fields: [{ name: 'key', label: 'Key', required: true }, { name: 'weight', label: 'Weight %', type: 'number', required: true }] },
          { name: 'primaryMetric', label: 'Primary metric', required: true, span: 'half' },
          { name: 'minSample', label: 'Minimum exposed per variant', type: 'number', required: true, span: 'half' },
          { name: 'guardrailMetrics', label: 'Guardrail metrics', type: 'tags' },
          { name: 'stoppingRule', label: 'Stopping rule', required: true },
          { name: 'rollbackPlan', label: 'Rollback plan', required: true },
        ],
        toPayload: (v: any) => ({ ...v, area: v.area || undefined, guardrailMetrics: v.guardrailMetrics ?? [] }),
      }} />
      <Modal open={!!stopping} title={`Stop "${stopping?.name}"?`} okText="Stop" okButtonProps={{ danger: true, disabled: reason.trim().length < 5 }}
        onOk={() => { stop.mutate({ id: stopping._id, reason }); setStopping(null); }} onCancel={() => setStopping(null)}>
        <Typography.Paragraph type="secondary">Students go back to the default experience. Recorded exposures are kept.</Typography.Paragraph>
        <Input.TextArea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason" />
      </Modal>
      <Modal open={!!viewing} title={`Results: ${viewing?.name}`} footer={null} onCancel={() => setViewing(null)}>
        <Table size="small" pagination={false} rowKey="key" dataSource={res?.variants ?? []} columns={[
          { title: 'Variant', dataIndex: 'key' }, { title: 'Exposed', dataIndex: 'exposed' },
          { title: 'Bought a plan after', render: (_, v: any) => (v.enough ? `${v.purchased} (${(v.purchaseRate * 100).toFixed(1)}%)` : <Tag>needs {res?.experiment?.minSample} exposed</Tag>) },
        ]} />
        <Typography.Text type="secondary">Observed counts only; no significance is claimed. Compare variants only once every one has enough exposures.</Typography.Text>
      </Modal>
    </>
  );
}
