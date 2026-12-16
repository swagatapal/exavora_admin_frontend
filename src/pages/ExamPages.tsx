import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { App, Button, Card, Col, Dropdown, Input, Row, Select, Space, Statistic, Table, Tag, Typography } from 'antd';
import { CopyOutlined, DeleteOutlined, EditOutlined, MoreOutlined, PlusOutlined } from '@ant-design/icons';
import { del, post, useAction, useGet } from '../api/hooks';
import { RemoteSelect } from '../components/FormFields';
import { ResourcePage } from '../components/ResourcePage';
import { inr, StatusTag } from '../components/common';
import { EXAM_TYPES, PatternModal } from './ExamBuilder';
import { PaperImport } from '../components/PaperImport';

export { EXAM_TYPES, ExamBuilderPage } from './ExamBuilder';

const EXAM_STATUS = [
  { key: undefined, label: 'All' }, { key: 'published', label: 'Published' }, { key: 'draft', label: 'Drafts' }, { key: 'archived', label: 'Archived' },
] as const;
const MODE_LABEL: Record<string, string> = { practice: 'Practice', competitive: 'Competitive', proctored: 'Proctored' };

function accessTags(e: any) {
  return (
    <Space size={[4, 4]} wrap>
      {e.access === 'paid' ? <Tag color="gold">{inr(e.priceInr)}{e.coinPrice ? ` · ${e.coinPrice} coins` : ''}</Tag> : <Tag color={e.access === 'premium' ? 'purple' : 'green'}>{e.access === 'premium' ? 'Premium' : 'Free'}</Tag>}
      {e.visibility === 'package' && <Tag color="blue">Package only</Tag>}
      {e.visibility === 'daily_practice' && <Tag color="cyan">Daily practice only</Tag>}
      {e.visibility === 'tournament' && <Tag color="orange">Tournament only</Tag>}
    </Space>
  );
}

export function ExamsPage() {
  const nav = useNavigate();
  const { modal } = App.useApp();
  const [filters, setFilters] = useState<Record<string, any>>({});
  const [search, setSearch] = useState('');
  const [page, setPage] = useState({ page: 1, limit: 20 });
  const [pattern, setPattern] = useState(false);
  const { data, isLoading } = useGet<any>('/admin/exams', { ...filters, ...page });
  // limit 1: only the totals are needed for the counters
  const counts = [useGet<any>('/admin/exams', { limit: 1 }).data?.total, useGet<any>('/admin/exams', { status: 'published', limit: 1 }).data?.total, useGet<any>('/admin/exams', { status: 'draft', limit: 1 }).data?.total, useGet<any>('/admin/exams', { status: 'archived', limit: 1 }).data?.total];
  const act = (fn: (id: string) => Promise<any>, success: string) => useAction(fn, { success, invalidate: ['/admin/exams'] }); // eslint-disable-line react-hooks/rules-of-hooks
  const publish = act((id) => post(`/admin/exams/${id}/publish`), 'Published');
  const unpublish = act((id) => post(`/admin/exams/${id}/unpublish`), 'Moved to draft');
  const clone = act((id) => post(`/admin/exams/${id}/clone`), 'Copied as a draft');
  const archive = act((id) => del(`/admin/exams/${id}`), 'Archived');
  const set = (p: Record<string, any>) => { setFilters((f) => ({ ...f, ...p })); setPage((x) => ({ ...x, page: 1 })); };
  const active = Object.entries(filters).filter(([k, v]) => k !== 'status' && v !== undefined && v !== '').length;

  return (
    <Card title={<Space orientation="vertical" size={0}><Typography.Title level={4} style={{ margin: 0 }}>Exams</Typography.Title><Typography.Text type="secondary">Open an exam to edit its sections, questions and rules.</Typography.Text></Space>}
      extra={<Space wrap><PaperImport /><Button icon={<CopyOutlined />} onClick={() => setPattern(true)}>From a pattern</Button><Button type="primary" icon={<PlusOutlined />} onClick={() => nav('/exams/new')}>New exam</Button></Space>}>
      <PatternModal open={pattern} onClose={() => setPattern(false)} />
      <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
        {EXAM_STATUS.map((t, i) => {
          const on = filters.status === t.key;
          return (
            <Col key={t.label} xs={12} md={6}>
              <Card size="small" hoverable onClick={() => set({ status: t.key })} style={{ borderColor: on ? 'var(--ant-color-primary)' : undefined, background: on ? 'var(--ant-color-primary-bg)' : undefined }}
                role="button" aria-pressed={on} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && set({ status: t.key })}>
                <Statistic title={t.key ? t.label : 'All exams'} value={counts[i] ?? '…'} />
              </Card>
            </Col>
          );
        })}
      </Row>
      <Card size="small" style={{ marginBottom: 12 }}>
        <Space wrap>
          <Input.Search placeholder="Search title" allowClear value={search} onChange={(e) => setSearch(e.target.value)} onSearch={(v) => set({ search: v || undefined })} style={{ width: 240 }} />
          <RemoteSelect url="/admin/catalog/tree" placeholder="Category" style={{ width: 240 }} value={filters.nodeId} onChange={(nodeId) => set({ nodeId })} />
          <Select placeholder="Type" allowClear options={EXAM_TYPES} style={{ width: 190 }} value={filters.examType} onChange={(examType) => set({ examType })} />
          {active > 0 && <Button type="link" onClick={() => { setFilters((f) => ({ status: f.status })); setSearch(''); }}>Clear filters ({active})</Button>}
        </Space>
      </Card>
      <Table rowKey="_id" loading={isLoading} dataSource={data?.items ?? []} scroll={{ x: true }}
        onRow={(e: any) => ({ onDoubleClick: () => nav(`/exams/${e._id}`) })}
        locale={{ emptyText: active || filters.status ? 'No exams match these filters' : 'No exams yet' }}
        pagination={{ current: page.page, pageSize: page.limit, total: data?.total, showSizeChanger: true, showTotal: (t) => `${t} exams`, onChange: (p, l) => setPage({ page: p, limit: l }) }}
        columns={[
          {
            title: 'Exam', render: (_, e: any) => (
              <Space orientation="vertical" size={2}>
                <Link to={`/exams/${e._id}`} style={{ fontWeight: 600 }}>{e.title}</Link>
                <Space size={4} wrap>
                  <Tag variant="filled">{EXAM_TYPES.find((x) => x.value === e.examType)?.label ?? e.examType}</Tag>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>{e.nodeId?.name ?? 'No category'} · {MODE_LABEL[e.mode] ?? e.mode}</Typography.Text>
                </Space>
              </Space>
            ),
          },
          { title: 'Paper', render: (_, e: any) => <Space orientation="vertical" size={0}><Typography.Text>{e.totalQuestions} questions</Typography.Text><Typography.Text type="secondary" style={{ fontSize: 12 }}>{e.totalMarks} marks · {e.durationMin} min</Typography.Text></Space> },
          { title: 'Access', render: (_, e: any) => accessTags(e) },
          { title: 'Students', render: (_, e: any) => <Space orientation="vertical" size={0}><Typography.Text>{(e.attemptCount ?? 0).toLocaleString('en-IN')} attempts</Typography.Text><Typography.Text type="secondary" style={{ fontSize: 12 }}>{e.ratingCount ? `${e.ratingAvg}★ (${e.ratingCount})` : 'No ratings yet'}</Typography.Text></Space> },
          { title: 'Status', dataIndex: 'status', render: (st) => <StatusTag s={st} /> },
          {
            title: '', width: 1, render: (_, e: any) => (
              <Space>
                <Button size="small" icon={<EditOutlined />} onClick={() => nav(`/exams/${e._id}`)}>Edit</Button>
                {e.status === 'published'
                  ? <Button size="small" onClick={() => unpublish.mutate(e._id)}>Unpublish</Button>
                  : e.status !== 'archived' && <Button size="small" type="primary" onClick={() => publish.mutate(e._id)}>Publish</Button>}
                <Dropdown trigger={['click']} menu={{
                  items: [
                    { key: 'clone', icon: <CopyOutlined />, label: 'Duplicate as draft' },
                    ...(e.status !== 'archived' ? [{ key: 'archive', icon: <DeleteOutlined />, label: 'Archive', danger: true }] : []),
                  ],
                  onClick: ({ key }) => key === 'clone'
                    ? clone.mutate(e._id)
                    : modal.confirm({ title: `Archive "${e.title}"?`, content: 'Students will no longer see it. Past attempts and results are kept.', okText: 'Archive', okButtonProps: { danger: true }, onOk: () => archive.mutateAsync(e._id) }),
                }}>
                  <Button size="small" icon={<MoreOutlined />} aria-label="More actions" />
                </Dropdown>
              </Space>
            ),
          },
        ]} />
    </Card>
  );
}

/** Daily practice challenges: a test shown for a day (or every day) to students of chosen categories. */
export function DailyPracticePage() {
  return (
    <ResourcePage cfg={{
      title: 'Daily practice challenges',
      description: 'Shown on students’ home screens. A category reaches every exam inside it; leave categories empty for everyone. Multiple challenges per day are allowed.',
      listUrl: '/admin/daily-practice', drawerWidth: 640, permission: 'exams.manage', createLabel: 'New challenge',
      columns: [
        { title: 'Title', dataIndex: 'title' },
        { title: 'Test', render: (_, d: any) => d.examId?.title ?? '—' },
        { title: 'Categories', render: (_, d: any) => (d.nodeIds?.length ? d.nodeIds.map((n: any) => <Tag key={n._id}>{n.name}</Tag>) : <Tag color="green">Everyone</Tag>) },
        { title: 'Date', render: (_, d: any) => d.date ?? <Tag color="blue">Every day</Tag> },
        { title: 'Coins', dataIndex: 'coins' },
        { title: 'Active', render: (_, d: any) => (d.active ? <Tag color="green">yes</Tag> : <Tag>no</Tag>) },
      ],
      fields: [
        { name: 'title', label: 'Title', required: true },
        { name: 'description', label: 'Description', type: 'textarea' },
        { name: 'examId', label: 'Test', type: 'remote', required: true, help: 'Any published test works. To keep it out of Explore, search and Home, set the test to "Only in Daily practice" (and Free).', remote: { url: '/admin/exams', labelKey: 'title', params: { status: 'published', limit: 200 } } },
        { name: 'nodeIds', label: 'Categories (empty = everyone)', type: 'remoteMulti', remote: { url: '/admin/catalog/tree' } },
        { name: 'date', label: 'Date (empty = every day)', type: 'day', span: 'half' },
        { name: 'coins', label: 'Coins on completion', type: 'number', min: 0, span: 'half' },
        { name: 'order', label: 'Order', type: 'number', span: 'half' },
        { name: 'active', label: 'Active', type: 'switch', span: 'half' },
      ],
      toForm: (d: any) => ({ ...d, examId: d.examId?._id ?? d.examId, nodeIds: (d.nodeIds ?? []).map((n: any) => n._id ?? n) }),
    }} />
  );
}
