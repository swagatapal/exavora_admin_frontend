import { useState } from 'react';
import { Card, Col, Rate, Row, Select, Space, Statistic, Table, Tag, Typography } from 'antd';
import { useGet } from '../api/hooks';
import { fmtDate } from '../components/common';

const TOPICS = ['content', 'questions', 'speed', 'design', 'features', 'pricing', 'bugs', 'other'];

/** Overall app feedback from students: who sent it, how they rated, what they want improved. */
export function FeedbackPage() {
  const [filters, setFilters] = useState<{ rating?: number; topic?: string }>({});
  const [page, setPage] = useState(1);
  const { data: sum } = useGet<any>('/admin/feedback/summary');
  const { data, isLoading } = useGet<any>('/admin/feedback', { ...filters, page, limit: 20 });
  const setFilter = (f: typeof filters) => { setFilters(f); setPage(1); };
  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Row gutter={16}>
        <Col xs={12} md={6}><Card><Statistic title="Responses" value={sum?.total ?? 0} /></Card></Col>
        <Col xs={12} md={6}><Card><Statistic title="Average rating" value={sum?.average ?? 0} suffix="/ 5" /></Card></Col>
        <Col xs={24} md={12}>
          <Card title="Most requested improvements" size="small">
            {(sum?.topics ?? []).length ? (sum.topics as any[]).map((t) => <Tag key={t.topic} color="purple">{t.topic} · {t.count}</Tag>) : <Typography.Text type="secondary">No feedback yet</Typography.Text>}
          </Card>
        </Col>
      </Row>
      <Card title={<Typography.Title level={4} style={{ margin: 0 }}>Student feedback</Typography.Title>}>
        <Space style={{ marginBottom: 16 }} wrap>
          <Select allowClear placeholder="Rating" style={{ width: 130 }} onChange={(rating) => setFilter({ ...filters, rating })} options={[5, 4, 3, 2, 1].map((v) => ({ value: v, label: `${v} star${v > 1 ? 's' : ''}` }))} />
          <Select allowClear placeholder="Topic" style={{ width: 150 }} onChange={(topic) => setFilter({ ...filters, topic })} options={TOPICS.map((v) => ({ value: v, label: v }))} />
        </Space>
        <Table rowKey="_id" loading={isLoading} dataSource={data?.items ?? []} scroll={{ x: 800 }}
          pagination={{ current: page, pageSize: 20, total: data?.total ?? 0, onChange: setPage, showSizeChanger: false }}
          columns={[
            { title: 'Student', render: (_, f: any) => <div>{f.userId?.name ?? '—'}<br /><Typography.Text type="secondary">{f.userId?.email ?? f.userId?.phone ?? ''}</Typography.Text></div> },
            { title: 'Rating', dataIndex: 'rating', render: (r: number) => <Rate disabled value={r} /> },
            { title: 'Improve', dataIndex: 'topics', render: (t: string[]) => t.map((x) => <Tag key={x}>{x}</Tag>) },
            { title: 'Feedback', dataIndex: 'message', render: (m: string) => m || <Typography.Text type="secondary">—</Typography.Text>, width: 320 },
            { title: 'App', render: (_, f: any) => [f.platform, f.appVersion].filter(Boolean).join(' ') || '—' },
            { title: 'Sent', render: (_, f: any) => fmtDate(f.createdAt) },
          ]} />
      </Card>
    </Space>
  );
}
