import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Alert, App, Button, Card, Col, DatePicker, Descriptions, Divider, Drawer, Dropdown, Form, Input, InputNumber, Modal, Row, Select, Space, Statistic, Switch, Table, Tag, Typography,
} from 'antd';
import { CopyOutlined, DeleteOutlined, EditOutlined, EyeOutlined, MinusCircleOutlined, MoreOutlined, PlusOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { del, patch, post, useAction, useGet } from '../api/hooks';
import { RemoteSelect } from '../components/FormFields';
import { ResourcePage } from '../components/ResourcePage';
import { RichPreview } from '../components/RichPreview';
import { fmtDate, inr, StatusTag } from '../components/common';

export const EXAM_TYPES = [
  ['full_mock', 'Full-length mock'], ['subject', 'Subject-wise'], ['sectional', 'Section-wise'], ['topic', 'Topic-wise'],
  ['pyq', 'Previous-year paper'], ['practice', 'Practice test'], ['daily_challenge', 'Daily challenge'], ['grand_mock', 'Grand mock'],
].map(([value, label]) => ({ value, label }));
const MODES = [{ value: 'practice', label: 'Practice — can pause/leave' }, { value: 'competitive', label: 'Competitive — strict rules' }, { value: 'proctored', label: 'Proctored — camera preview + violations' }];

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
    <Card title={<Space direction="vertical" size={0}><Typography.Title level={4} style={{ margin: 0 }}>Exams</Typography.Title><Typography.Text type="secondary">Open an exam to edit its sections, questions and rules.</Typography.Text></Space>}
      extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => nav('/exams/new')}>New exam</Button>}>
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
              <Space direction="vertical" size={2}>
                <Link to={`/exams/${e._id}`} style={{ fontWeight: 600 }}>{e.title}</Link>
                <Space size={4} wrap>
                  <Tag bordered={false}>{EXAM_TYPES.find((x) => x.value === e.examType)?.label ?? e.examType}</Tag>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>{e.nodeId?.name ?? 'No category'} · {MODE_LABEL[e.mode] ?? e.mode}</Typography.Text>
                </Space>
              </Space>
            ),
          },
          { title: 'Paper', render: (_, e: any) => <Space direction="vertical" size={0}><Typography.Text>{e.totalQuestions} questions</Typography.Text><Typography.Text type="secondary" style={{ fontSize: 12 }}>{e.totalMarks} marks · {e.durationMin} min</Typography.Text></Space> },
          { title: 'Access', render: (_, e: any) => accessTags(e) },
          { title: 'Students', render: (_, e: any) => <Space direction="vertical" size={0}><Typography.Text>{(e.attemptCount ?? 0).toLocaleString('en-IN')} attempts</Typography.Text><Typography.Text type="secondary" style={{ fontSize: 12 }}>{e.ratingCount ? `${e.ratingAvg}★ (${e.ratingCount})` : 'No ratings yet'}</Typography.Text></Space> },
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

function QuestionPicker({ value = [], onChange }: { value?: string[]; onChange?: (v: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [filters, setFilters] = useState<Record<string, any>>({ status: 'published' });
  const [page, setPage] = useState(1);
  const { data, isLoading } = useGet<any>(open ? '/admin/questions' : null, { ...filters, page, limit: 20 });
  const text = (q: any) => (q.translations?.en ?? Object.values(q.translations ?? {})[0] as any)?.text;
  return (
    <>
      <Space><Tag color="blue">{value.length} questions</Tag><Button size="small" onClick={() => setOpen(true)}>Choose questions</Button>{value.length > 0 && <Button size="small" type="link" onClick={() => onChange?.([])}>Clear</Button>}</Space>
      <Modal open={open} onCancel={() => setOpen(false)} onOk={() => setOpen(false)} width={900} title={`Select questions (${value.length} selected, order = selection order)`}>
        <Space wrap style={{ marginBottom: 12 }}>
          <Input.Search placeholder="Search" allowClear onSearch={(search) => setFilters({ ...filters, search: search || undefined })} />
          <RemoteSelect url="/admin/subjects" placeholder="Subject" style={{ width: 180 }} onChange={(subjectId) => setFilters({ ...filters, subjectId })} />
          <Select placeholder="Difficulty" allowClear style={{ width: 130 }} options={['easy', 'medium', 'hard'].map((v) => ({ value: v, label: v }))} onChange={(difficulty) => setFilters({ ...filters, difficulty })} />
          <Input placeholder="Tag (e.g. NEET 2025)" allowClear onChange={(e) => setFilters({ ...filters, tag: e.target.value || undefined })} />
        </Space>
        <Table rowKey="_id" size="small" loading={isLoading} dataSource={data?.items ?? []}
          rowSelection={{
            selectedRowKeys: value, preserveSelectedRowKeys: true,
            onSelect: (r: any, sel) => onChange?.(sel ? [...value, r._id] : value.filter((v) => v !== r._id)),
            onSelectAll: (sel, _rows, changed: any[]) => onChange?.(sel ? [...value, ...changed.map((r) => r._id)] : value.filter((v) => !changed.some((c) => c._id === v))),
          }}
          pagination={{ current: page, total: data?.total, pageSize: 20, onChange: setPage }}
          columns={[
            { title: 'Question', render: (_, q: any) => <Typography.Text ellipsis style={{ maxWidth: 480 }}>{text(q)}</Typography.Text> },
            { title: 'Subject', render: (_, q: any) => q.subjectId?.name }, { title: 'Type', dataIndex: 'type' }, { title: 'Difficulty', dataIndex: 'difficulty' },
          ]} />
      </Modal>
    </>
  );
}

function PreviewDrawer({ id, open, onClose }: { id: string; open: boolean; onClose: () => void }) {
  const { data } = useGet<any>(open ? `/admin/exams/${id}/preview` : null);
  return (
    <Drawer open={open} onClose={onClose} width={Math.min(820, window.innerWidth)} title={`Preview: ${data?.title ?? ''}`}>
      {data?.sections?.map((s: any) => (
        <div key={s._id}>
          <Divider titlePlacement="start">{s.name} · +{s.positiveMarks} / −{s.negativeMarks}</Divider>
          {s.questionIds.map((q: any, i: number) => {
            const t = q.translations?.en ?? Object.values(q.translations ?? {})[0];
            return (
              <Card key={q._id} size="small" style={{ marginBottom: 8 }} title={`Q${i + 1} · ${q.type} · ${q.difficulty}`}>
                <RichPreview text={t?.text} />
                {t?.options?.map((o: any) => <div key={o.key} style={{ display: 'flex', gap: 6, color: q.correctOptions.includes(o.key) ? 'var(--ant-color-success)' : undefined, fontWeight: q.correctOptions.includes(o.key) ? 600 : 400 }}>({o.key}) <RichPreview text={o.text} /></div>)}
                {q.type === 'numerical' && <Tag color="green">Answer: {q.numericalAnswer?.value} ± {q.numericalAnswer?.tolerance ?? 0}</Tag>}
                {t?.explanation && <Alert style={{ marginTop: 8 }} type="info" message={<RichPreview text={t.explanation} />} />}
              </Card>
            );
          })}
        </div>
      ))}
    </Drawer>
  );
}

const VISIBILITY_HELP: Record<string, string> = {
  all: 'Shown in Explore, search and Home.',
  package: 'Hidden from Explore, search and Home. Students reach it through a package; it cannot be bought alone.',
  daily_practice: 'Hidden from Explore, search and Home. Students open it only from a Daily practice challenge. Keep it Free so everyone can start it.',
  tournament: 'Hidden from Explore, search and Home. Students open it from a tournament, and only after that tournament starts. Use a new test for each tournament: only a first attempt is ranked.',
};

export function ExamBuilderPage() {
  const { id } = useParams();
  const isNew = id === 'new';
  const nav = useNavigate();
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [preview, setPreview] = useState(false);
  const { data: exam, refetch } = useGet<any>(isNew ? null : `/admin/exams/${id}`);
  const { data: stats } = useGet<any>(isNew ? null : `/admin/exams/${id}/stats`);
  const { data: cfg } = useGet<any>('/config/app');
  const paperType = Form.useWatch('paperType', form) ?? 'fixed';
  const access = Form.useWatch('access', form);
  const visibility: string | undefined = Form.useWatch('visibility', form);
  const resultVisibility = Form.useWatch('resultVisibility', form);

  useEffect(() => {
    if (exam) form.setFieldsValue({ ...exam, visibility: exam.visibility ?? 'all', confidenceMode: exam.confidenceMode ?? 'optional', resultAt: exam.resultAt && dayjs(exam.resultAt), scheduledAt: exam.scheduledAt && dayjs(exam.scheduledAt), availableUntil: exam.availableUntil && dayjs(exam.availableUntil) });
    else if (isNew) form.setFieldsValue({ examType: 'full_mock', mode: 'competitive', paperType: 'fixed', languages: ['en'], durationMin: 60, questionOrder: 'sequential', optionOrder: 'fixed', attemptLimit: 0, resultVisibility: 'immediate', allowSectionSwitch: true, access: 'free', visibility: 'all', confidenceMode: 'optional', difficulty: 'mixed', sections: [{ name: 'Section 1', positiveMarks: 4, negativeMarks: 1, unansweredMarks: 0, questionIds: [], rules: [] }] });
  }, [exam, isNew, form]);

  const save = useAction((v: any) => (isNew ? post('/admin/exams', v) : patch(`/admin/exams/${id}`, v)), { success: 'Saved', invalidate: ['/admin/exams'] });
  const generate = useAction(() => post(`/admin/exams/${id}/generate`), { invalidate: ['/admin/exams'] });
  const publish = useAction(() => post(`/admin/exams/${id}/publish`), { success: 'Published', invalidate: ['/admin/exams'] });

  const submit = (v: any) => {
    const body = { ...v, resultAt: v.resultAt?.toISOString(), scheduledAt: v.scheduledAt?.toISOString(), availableUntil: v.availableUntil?.toISOString() };
    body.sections = body.sections.map((s: any) => ({ ...s, questionIds: s.questionIds ?? [], rules: s.rules ?? [] }));
    save.mutate(body, { onSuccess: (res: any) => { if (isNew) nav(`/exams/${res._id}`, { replace: true }); else refetch(); } });
  };

  return (
    <Space direction="vertical" style={{ width: '100%' }} size="large">
      <Card title={<Space><Typography.Title level={4} style={{ margin: 0 }}>{isNew ? 'New exam' : exam?.title}</Typography.Title>{exam && <StatusTag s={exam.status} />}</Space>}
        extra={!isNew && (
          <Space wrap>
            <Button icon={<EyeOutlined />} onClick={() => setPreview(true)}>Preview</Button>
            {paperType === 'rule_based' && <Button onClick={() => generate.mutate(undefined, {
              onSuccess: (r: any) => { r.shortfalls?.length ? message.warning(`Generated with gaps: ${r.shortfalls.join('; ')}`) : message.success('Paper generated'); refetch(); },
            })} loading={generate.isPending}>Generate paper</Button>}
            {exam?.status !== 'published' && <Button type="primary" onClick={() => publish.mutate(undefined, { onSuccess: () => refetch() })} loading={publish.isPending}>Publish</Button>}
          </Space>
        )}>
        {stats && stats.attempts > 0 && (
          <Row gutter={16} style={{ marginBottom: 16 }}>
            {[['Attempts', stats.attempts], ['Students', stats.students], ['Avg score', stats.avgScore?.toFixed(1)], ['Avg %', stats.avgPercentage?.toFixed(1)], ['Top score', stats.maxScore], ['Avg time (min)', (stats.avgTime / 60)?.toFixed(1)]].map(([t, v]) => (
              <Col key={t} xs={12} md={4}><Statistic title={t} value={v ?? '—'} /></Col>
            ))}
          </Row>
        )}
        {exam?.status === 'published' && <Alert style={{ marginBottom: 16 }} type="info" showIcon message="This exam is live. Edits apply to new attempts only — attempts in progress keep their snapshot." />}
        <Form form={form} layout="vertical" onFinish={submit}>
          <Row gutter={16}>
            <Col xs={24} md={12}><Form.Item name="title" label="Title" rules={[{ required: true }]}><Input /></Form.Item></Col>
            <Col xs={24} md={12}><Form.Item name="nodeId" label="Category / target exam" rules={[{ required: true }]}><RemoteSelect url="/admin/catalog/tree" /></Form.Item></Col>
            <Col xs={12} md={6}><Form.Item name="examType" label="Exam type"><Select options={EXAM_TYPES} /></Form.Item></Col>
            <Col xs={12} md={6}><Form.Item name="mode" label="Mode"><Select options={MODES} /></Form.Item></Col>
            <Col xs={12} md={6}><Form.Item name="paperType" label="Paper"><Select options={[{ value: 'fixed', label: 'Fixed (e.g. PYQ, order unchanged)' }, { value: 'rule_based', label: 'Rule-based paper builder' }]} /></Form.Item></Col>
            <Col xs={12} md={6}><Form.Item name="durationMin" label="Duration (minutes)" rules={[{ required: true }]}><InputNumber min={1} style={{ width: '100%' }} /></Form.Item></Col>
            <Col xs={12} md={6}><Form.Item name="languages" label="Languages"><Select mode="multiple" options={(cfg?.languages ?? ['en', 'hi']).map((l: string) => ({ value: l, label: l.toUpperCase() }))} /></Form.Item></Col>
            <Col xs={12} md={6}><Form.Item name="difficulty" label="Difficulty"><Select options={['easy', 'medium', 'hard', 'mixed'].map((v) => ({ value: v, label: v }))} /></Form.Item></Col>
            <Col xs={12} md={6}><Form.Item name="questionOrder" label="Question order"><Select options={[{ value: 'sequential', label: 'Sequential' }, { value: 'random', label: 'Random per student' }]} /></Form.Item></Col>
            <Col xs={12} md={6}><Form.Item name="optionOrder" label="Option order"><Select options={[{ value: 'fixed', label: 'Fixed' }, { value: 'random', label: 'Random per student' }]} /></Form.Item></Col>
            <Col xs={12} md={6}><Form.Item name="attemptLimit" label="Attempt limit (0 = unlimited)"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
            <Col xs={12} md={6}><Form.Item name="resultVisibility" label="Results"><Select options={[{ value: 'immediate', label: 'Immediately' }, { value: 'scheduled', label: 'Scheduled' }]} /></Form.Item></Col>
            {resultVisibility === 'scheduled' && <Col xs={12} md={6}><Form.Item name="resultAt" label="Result publish time" rules={[{ required: true }]}><DatePicker showTime style={{ width: '100%' }} /></Form.Item></Col>}
            <Col xs={12} md={6}><Form.Item name="allowSectionSwitch" label="Allow section switching" valuePropName="checked"><Switch /></Form.Item></Col>
            <Col xs={12} md={6}><Form.Item name="confidenceMode" label="Confidence tagging" help="Students say how sure they are; results show a confidence matrix."><Select options={[{ value: 'optional', label: 'Optional' }, { value: 'required', label: 'Required (practice mode only)' }, { value: 'off', label: 'Off' }]} /></Form.Item></Col>
            <Col xs={12} md={6}><Form.Item name="access" label="Access"><Select options={[{ value: 'free', label: 'Free' }, { value: 'paid', label: 'Paid' }, { value: 'premium', label: 'Premium-exclusive' }]} /></Form.Item></Col>
            <Col xs={12} md={6}>
              <Form.Item name="visibility" label="Where students see it" extra={VISIBILITY_HELP[visibility ?? 'all']}>
                <Select options={[{ value: 'all', label: 'Everywhere' }, { value: 'package', label: 'Only inside packages' }, { value: 'daily_practice', label: 'Only in Daily practice' }, { value: 'tournament', label: 'Only in tournaments' }]} />
              </Form.Item>
            </Col>
            {access === 'paid' && <>
              <Col xs={12} md={6}><Form.Item name="priceInr" label="Price (₹)"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="coinPrice" label="Coin price"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
            </>}
            <Col xs={12} md={6}><Form.Item name="scheduledAt" label="Opens at (upcoming test)"><DatePicker showTime style={{ width: '100%' }} /></Form.Item></Col>
            <Col xs={12} md={6}><Form.Item name="availableUntil" label="Available until"><DatePicker showTime style={{ width: '100%' }} /></Form.Item></Col>
            {paperType === 'rule_based' && <Col xs={12} md={6}><Form.Item name="recurringDaily" label="Regenerate daily (daily challenge)" valuePropName="checked"><Switch /></Form.Item></Col>}
            <Col xs={24} md={12}><Form.Item name="tags" label="Tags"><Select mode="tags" /></Form.Item></Col>
            <Col xs={24}><Form.Item name="description" label="Description"><Input.TextArea rows={2} /></Form.Item></Col>
            <Col xs={24}><Form.Item name="instructions" label="Instructions shown before the exam"><Input.TextArea rows={4} /></Form.Item></Col>
          </Row>
          <Divider titlePlacement="start">Sections & marking</Divider>
          <Form.List name="sections">
            {(sections, { add, remove }) => (
              <>
                {sections.map((s) => (
                  <Card key={s.key} size="small" style={{ marginBottom: 12 }} title={<Form.Item name={[s.name, 'name']} noStyle rules={[{ required: true }]}><Input placeholder="Section name" style={{ maxWidth: 320 }} /></Form.Item>}
                    extra={sections.length > 1 && <Button size="small" danger icon={<MinusCircleOutlined />} onClick={() => remove(s.name)}>Remove</Button>}>
                    <Row gutter={12}>
                      <Col xs={12} md={4}><Form.Item name={[s.name, 'positiveMarks']} label="+ per correct"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
                      <Col xs={12} md={4}><Form.Item name={[s.name, 'negativeMarks']} label="− per wrong"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
                      <Col xs={12} md={4}><Form.Item name={[s.name, 'unansweredMarks']} label="Unanswered"><InputNumber style={{ width: '100%' }} /></Form.Item></Col>
                      <Col xs={12} md={4}><Form.Item name={[s.name, 'useQuestionMarks']} label="Use question marks" valuePropName="checked"><Switch /></Form.Item></Col>
                      <Col xs={12} md={4}><Form.Item name={[s.name, 'partialMarking']} label="Partial marking" valuePropName="checked"><Switch /></Form.Item></Col>
                      <Col xs={12} md={4}><Form.Item name={[s.name, 'subjectId']} label="Subject"><RemoteSelect url="/admin/subjects" /></Form.Item></Col>
                      <Col xs={24}><Form.Item name={[s.name, 'instructions']} label="Section instructions"><Input /></Form.Item></Col>
                    </Row>
                    {paperType === 'fixed' ? (
                      <Form.Item name={[s.name, 'questionIds']} label="Questions"><QuestionPicker /></Form.Item>
                    ) : (
                      <Form.List name={[s.name, 'rules']}>
                        {(rules, r) => (
                          <>
                            <Typography.Text strong>Selection rules</Typography.Text>
                            {rules.map((rule) => (
                              <Space key={rule.key} wrap style={{ display: 'flex', marginTop: 8 }}>
                                <Form.Item name={[rule.name, 'subjectId']} noStyle rules={[{ required: true }]}><RemoteSelect url="/admin/subjects" placeholder="Subject" style={{ width: 180 }} /></Form.Item>
                                <Form.Item noStyle shouldUpdate>{() => {
                                  const sub = form.getFieldValue(['sections', s.name, 'rules', rule.name, 'subjectId']);
                                  return <Form.Item name={[rule.name, 'topicId']} noStyle>{sub ? <RemoteSelect url={`/subjects/${sub}/topics`} placeholder="Any topic" style={{ width: 180 }} /> : <Select disabled placeholder="Any topic" style={{ width: 180 }} />}</Form.Item>;
                                }}</Form.Item>
                                <Form.Item name={[rule.name, 'difficulty']} noStyle initialValue="mixed"><Select style={{ width: 120 }} options={['easy', 'medium', 'hard', 'mixed'].map((v) => ({ value: v, label: v }))} /></Form.Item>
                                <Form.Item name={[rule.name, 'count']} noStyle rules={[{ required: true }]}><InputNumber min={1} placeholder="Count" /></Form.Item>
                                <MinusCircleOutlined aria-label="Remove rule" onClick={() => r.remove(rule.name)} />
                              </Space>
                            ))}
                            <div style={{ marginTop: 8 }}><Button size="small" type="dashed" icon={<PlusOutlined />} onClick={() => r.add({ difficulty: 'mixed', count: 10 })}>Add rule</Button></div>
                            <Typography.Paragraph type="secondary" style={{ marginTop: 8 }}>Generated: {exam?.sections?.find((x: any) => x.name === form.getFieldValue(['sections', s.name, 'name']))?.questionIds?.length ?? 0} questions{exam?.generatedFor ? ` (on ${exam.generatedFor})` : ''}</Typography.Paragraph>
                          </>
                        )}
                      </Form.List>
                    )}
                  </Card>
                ))}
                <Button type="dashed" block icon={<PlusOutlined />} onClick={() => add({ name: `Section ${sections.length + 1}`, positiveMarks: 4, negativeMarks: 1, unansweredMarks: 0, questionIds: [], rules: [] })}>Add section</Button>
              </>
            )}
          </Form.List>
          <Divider />
          <Space>
            <Button type="primary" htmlType="submit" loading={save.isPending}>Save</Button>
            <Button onClick={() => nav('/exams')}>Back</Button>
          </Space>
        </Form>
        {exam && <Descriptions size="small" style={{ marginTop: 16 }} items={[
          { label: 'Total questions', children: exam.totalQuestions }, { label: 'Total marks', children: exam.totalMarks },
          { label: 'Published', children: fmtDate(exam.publishedAt) }, { label: 'Rating', children: exam.ratingCount ? `${exam.ratingAvg} (${exam.ratingCount})` : '—' },
        ]} />}
      </Card>
      {!isNew && <PreviewDrawer id={id!} open={preview} onClose={() => setPreview(false)} />}
    </Space>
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
