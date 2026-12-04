import { Alert, Card, Col, Form, InputNumber, Row, Space, Table, Tabs, Tag, Typography } from 'antd';
import { useGet } from '../api/hooks';
import { fmtDate, inr } from '../components/common';
import { SettingsForm } from '../components/SettingsForm';

/** Read-only oversight for finance (F24). Nothing here changes an order, a right or a price. */
function Audit() {
  const { data, isLoading } = useGet<any>('/admin/commerce/audit');
  return (
    <Space direction="vertical" style={{ width: '100%' }} size="middle">
      {data && (data.clean
        ? <Alert type="success" showIcon message="Orders, purchases and subscriptions agree" description={`Checked ${fmtDate(data.generatedAt)}`} />
        : <Alert type="warning" showIcon message="Some orders and rights do not agree" description="Open the order under Payments to reconcile or refund it. This page never changes anything." />)}
      {(data?.checks ?? []).map((c: any) => (
        <Card key={c.key} loading={isLoading} size="small" title={<Space>{c.label}<Tag color={c.count ? 'red' : 'green'}>{c.count}</Tag></Space>} extra={<Typography.Text type="secondary">{c.hint}</Typography.Text>}>
          {c.count > 0 && (
            <Table size="small" rowKey={(r: any) => r.orderNo ?? r._id} pagination={false} dataSource={c.sample}
              columns={[
                { title: 'Order', dataIndex: 'orderNo', render: (v: string) => v ?? '—' },
                { title: 'Item', render: (_: unknown, r: any) => r.itemName ?? r.itemType },
                { title: 'Amount', render: (_: unknown, r: any) => (r.amountInr === undefined ? '—' : inr(r.amountInr)) },
                { title: 'Status', render: (_: unknown, r: any) => r.status ?? r.orderStatus ?? 'no order' },
                { title: 'Created', dataIndex: 'createdAt', render: fmtDate },
              ]} />
          )}
          {c.count > c.sample.length && <Typography.Text type="secondary">Showing the latest {c.sample.length} of {c.count}.</Typography.Text>}
        </Card>
      ))}
    </Space>
  );
}

function Catalog() {
  const { data, isLoading } = useGet<any[]>('/admin/commerce/catalog');
  return (
    <Table loading={isLoading} rowKey="key" pagination={false} dataSource={data ?? []}
      columns={[
        { title: 'Product type', dataIndex: 'label' },
        { title: 'Status', dataIndex: 'status', render: (s: string) => <Tag color={s === 'sold' ? 'green' : 'default'}>{s === 'sold' ? 'On sale' : 'Not sold'}</Tag> },
        { title: 'Total', dataIndex: 'total' }, { title: 'Active', dataIndex: 'active' },
        { title: 'What it grants', render: (_: unknown, r: any) => <>{r.entitlement}{r.note && <><br /><Typography.Text type="secondary">{r.note}</Typography.Text></>}</> },
      ]} />
  );
}

function Revenue() {
  const { data, isLoading } = useGet<any>('/admin/commerce/revenue', { months: 6 });
  return (
    <Space direction="vertical" style={{ width: '100%' }} size="middle">
      <Table loading={isLoading} rowKey="month" pagination={false} dataSource={data?.rows ?? []}
        columns={[
          { title: 'Month (IST)', dataIndex: 'month' },
          { title: 'Gross', dataIndex: 'grossInr', render: inr }, { title: 'Refunded', dataIndex: 'refundedInr', render: inr }, { title: 'Net', dataIndex: 'netInr', render: inr },
          { title: 'By type', render: (_: unknown, r: any) => Object.entries(r.byType).map(([t, v]) => <Tag key={t}>{t}: {inr(v as number)}</Tag>) },
          { title: 'AI usage', render: (_: unknown, r: any) => r.ai.map((a: any) => <Tag key={a.operation}>{a.operation}: {a.calls} calls · {a.students} students{a.costInr !== null ? ` · ~${inr(a.costInr)}` : ''}</Tag>) },
          { title: 'AI cost (est.)', dataIndex: 'aiCostInr', render: (v: number | null) => (v === null ? 'not set' : inr(v)) },
        ]} />
      {data && <Typography.Text type="secondary">{data.note}</Typography.Text>}
      <SettingsForm settingKey="aiCost" title="AI cost per call (INR)">
        <Row gutter={16}>
          <Col xs={24} md={8}><Form.Item name={['unitCostInr', 'tutor']} label="AI tutor, per message" help="Leave empty to show usage only."><InputNumber min={0} max={1000} step={0.01} style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={24} md={8}><Form.Item name={['unitCostInr', 'revision_book']} label="Revision book, per generation"><InputNumber min={0} max={1000} step={0.01} style={{ width: '100%' }} /></Form.Item></Col>
        </Row>
      </SettingsForm>
    </Space>
  );
}

export function CommercePage() {
  return <Tabs destroyOnHidden items={[{ key: 'audit', label: 'Purchase audit', children: <Audit /> }, { key: 'catalog', label: 'Product catalog', children: <Catalog /> }, { key: 'revenue', label: 'Revenue & AI usage', children: <Revenue /> }]} />;
}
