import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Alert, App, Button, Card, Checkbox, Col, Drawer, Form, Input, InputNumber, List, Modal, Row, Select, Space, Statistic, Table, Tabs, Tag, Tooltip, Typography, Upload,
} from 'antd';
import { CheckCircleFilled, DownloadOutlined, EditOutlined, EyeOutlined, HistoryOutlined, InboxOutlined, MinusCircleOutlined, PlusOutlined, RobotOutlined } from '@ant-design/icons';
import { api, errorMessage } from '../api/client';
import { post, patch, useAction, useGet } from '../api/hooks';
import { ImageInput, RemoteSelect } from '../components/FormFields';
import { RichPreview } from '../components/RichPreview';
import { fmtDate, StatusTag } from '../components/common';

const TYPES = [
  { value: 'single', label: 'Single correct' }, { value: 'multiple', label: 'Multiple correct' }, { value: 'numerical', label: 'Numerical' },
  { value: 'assertion_reason', label: 'Assertion & reason' }, { value: 'match', label: 'Match the following' }, { value: 'passage', label: 'Passage based' },
];
const DIFF = ['easy', 'medium', 'hard'].map((d) => ({ value: d, label: d }));
const STATUS = ['draft', 'published', 'archived'].map((d) => ({ value: d, label: d }));
const KEYS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const AR_OPTIONS = [
  'Both A and R are true and R is the correct explanation of A', 'Both A and R are true but R is not the correct explanation of A',
  'A is true but R is false', 'A is false but R is true',
];

function TranslationTab({ lang, type }: { lang: string; type: string }) {
  const p = ['translations', lang];
  return (
    <>
      <Form.Item name={[...p, 'text']} label="Question text (Markdown, tables, LaTeX in $…$)" rules={[{ required: true }]}><Input.TextArea rows={4} /></Form.Item>
      {type === 'passage' && <Form.Item name={[...p, 'passage']} label="Passage"><Input.TextArea rows={5} /></Form.Item>}
      {type === 'assertion_reason' && (
        <Row gutter={12}>
          <Col span={12}><Form.Item name={[...p, 'assertion']} label="Assertion (A)" rules={[{ required: true }]}><Input.TextArea rows={2} /></Form.Item></Col>
          <Col span={12}><Form.Item name={[...p, 'reason']} label="Reason (R)" rules={[{ required: true }]}><Input.TextArea rows={2} /></Form.Item></Col>
        </Row>
      )}
      {type === 'match' && (
        <Row gutter={12}>
          <Col span={12}><Form.Item name={[...p, 'matchLeft']} label="Column I" rules={[{ required: true }]}><Select mode="tags" placeholder="Add items" /></Form.Item></Col>
          <Col span={12}><Form.Item name={[...p, 'matchRight']} label="Column II" rules={[{ required: true }]}><Select mode="tags" placeholder="Add items" /></Form.Item></Col>
        </Row>
      )}
      {type !== 'numerical' && (
        <Form.Item label="Options">
          <Form.List name={[...p, 'options']}>
            {(items, { add, remove }) => (
              <>
                {items.map((it, i) => (
                  <Space key={it.key} align="start" style={{ display: 'flex' }}>
                    <Form.Item name={[it.name, 'key']} initialValue={KEYS[i]} style={{ width: 56 }}><Input readOnly /></Form.Item>
                    <Form.Item name={[it.name, 'text']} style={{ flex: 1, minWidth: 260 }}><Input.TextArea autoSize placeholder="Option text" /></Form.Item>
                    <Form.Item name={[it.name, 'imageUrl']} style={{ width: 260 }}><ImageInput /></Form.Item>
                    <MinusCircleOutlined aria-label="Remove option" onClick={() => remove(it.name)} style={{ marginTop: 8 }} />
                  </Space>
                ))}
                {items.length < 8 && <Button type="dashed" icon={<PlusOutlined />} onClick={() => add({ key: KEYS[items.length], text: '' })}>Add option</Button>}
              </>
            )}
          </Form.List>
        </Form.Item>
      )}
      <Form.Item name={[...p, 'explanation']} label="Explanation"><Input.TextArea rows={3} /></Form.Item>
    </>
  );
}

/** Renders the question exactly as students will see it (per language), including the answer key. */
function QuestionPreview({ values, langs }: { values: any; langs: string[] }) {
  return (
    <Tabs items={langs.map((l) => {
      const t = values?.translations?.[l] ?? {};
      const correct: string[] = values?.correctOptions ?? [];
      return {
        key: l, label: l.toUpperCase(), children: (
          <Space direction="vertical" style={{ width: '100%' }}>
            {t.passage && <Card size="small" title="Passage"><RichPreview text={t.passage} /></Card>}
            <RichPreview text={t.text} />
            {values?.imageUrl && <img src={values.imageUrl} alt="" style={{ maxWidth: '100%' }} />}
            {t.assertion && <div><b>Assertion (A):</b> <RichPreview text={t.assertion} /><b>Reason (R):</b> <RichPreview text={t.reason} /></div>}
            {t.matchLeft?.length > 0 && (
              <Table size="small" pagination={false} rowKey="i" dataSource={Array.from({ length: Math.max(t.matchLeft.length, t.matchRight?.length ?? 0) }, (_, i) => ({ i, l: t.matchLeft[i], r: t.matchRight?.[i] }))}
                columns={[{ title: 'Column I', render: (_: unknown, r: any) => r.l && `${String.fromCharCode(65 + r.i)}. ${r.l}` }, { title: 'Column II', render: (_: unknown, r: any) => r.r && `${['I','II','III','IV','V','VI','VII','VIII'][r.i]}. ${r.r}` }]} />
            )}
            {values?.type === 'numerical'
              ? <Tag color="green">Answer: {values?.numericalAnswer?.value} ± {values?.numericalAnswer?.tolerance ?? 0}</Tag>
              : (t.options ?? []).map((o: any) => (
                <Card key={o.key} size="small" className={`ex-option${correct.includes(o.key) ? ' ex-option-correct' : ''}`}>
                  <span className="ex-option-key">({o.key})</span>
                  <div className="ex-option-body">
                    <div style={{ flex: 1, minWidth: 0 }}><RichPreview text={o.text} /></div>
                    {o.imageUrl && <img src={o.imageUrl} alt="" style={{ height: 60 }} />}
                    {correct.includes(o.key) && <Tag color="success" icon={<CheckCircleFilled />} style={{ marginInlineEnd: 0 }}>Correct</Tag>}
                  </div>
                </Card>
              ))}
            {t.explanation && <Alert type="info" message="Explanation" description={<RichPreview text={t.explanation} />} />}
          </Space>
        ),
      };
    })} />
  );
}

function QuestionEditor({ question, open, onClose }: { question: any | null; open: boolean; onClose: () => void }) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const type = Form.useWatch('type', form) ?? 'single';
  const subjectId = Form.useWatch('subjectId', form);
  const translations = Form.useWatch('translations', form) ?? {};
  const { data: cfg } = useGet<any>('/config/app');
  const [langs, setLangs] = useState<string[]>(['en']);
  const [aiBusy, setAiBusy] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const firstLang = langs[0];
  const optionKeys: string[] = (translations[firstLang]?.options ?? []).map((o: any) => o?.key).filter(Boolean);

  const save = useAction((v: any) => (question ? patch(`/admin/questions/${question._id}`, v) : post('/admin/questions', v)), { invalidate: ['/admin/questions'] });

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    if (question) {
      setLangs(Object.keys(question.translations ?? { en: {} }));
      form.setFieldsValue({ ...question, subjectId: question.subjectId?._id ?? question.subjectId, topicId: question.topicId?._id ?? question.topicId });
    } else {
      setLangs(['en']);
      form.setFieldsValue({ type: 'single', difficulty: 'medium', status: 'draft', positiveMarks: 1, negativeMarks: 0, translations: { en: { options: KEYS.slice(0, 4).map((key) => ({ key, text: '' })) } } });
    }
  }, [open, question]); // eslint-disable-line react-hooks/exhaustive-deps

  const onType = (t: string) => {
    if (t === 'assertion_reason') {
      for (const l of langs) form.setFieldValue(['translations', l, 'options'], AR_OPTIONS.map((text, i) => ({ key: KEYS[i], text })));
    }
  };

  const draftExplanation = async () => {
    if (!question) return;
    setAiBusy(true);
    try {
      const { data } = await api.post(`/admin/ai/questions/${question._id}/explanation`, null, { params: { language: firstLang } });
      form.setFieldValue(['translations', firstLang, 'explanation'], data.explanation);
      message.success('Draft explanation added — review before saving');
    } catch (e) { message.error(errorMessage(e)); } finally { setAiBusy(false); }
  };

  const submit = (v: any) => {
    const body = { ...v, translations: Object.fromEntries(langs.map((l) => [l, v.translations?.[l] ?? {}])) };
    if (type === 'numerical') body.correctOptions = [];
    else delete body.numericalAnswer;
    save.mutate(body, {
      onSuccess: (res: any) => {
        message.success(res?.possibleDuplicates ? `Saved — ${res.possibleDuplicates} possible duplicate(s) found` : 'Saved');
        onClose();
      },
    });
  };

  const availableLangs = (cfg?.languages ?? ['en', 'hi']).filter((l: string) => !langs.includes(l));
  return (
    <Drawer title={question ? 'Edit question' : 'New question'} width={Math.min(960, window.innerWidth)} open={open} onClose={onClose} destroyOnHidden
      extra={<Space><Button icon={<EyeOutlined />} onClick={() => setPreviewOpen(true)}>Preview</Button>{question && <Button icon={<RobotOutlined />} loading={aiBusy} onClick={draftExplanation}>AI explanation</Button>}<Button type="primary" loading={save.isPending} onClick={() => form.submit()}>Save</Button></Space>}>
      <Form form={form} layout="vertical" onFinish={submit}>
        <Row gutter={12}>
          <Col xs={24} md={8}><Form.Item name="type" label="Type" rules={[{ required: true }]}><Select options={TYPES} onChange={onType} /></Form.Item></Col>
          <Col xs={24} md={8}><Form.Item name="subjectId" label="Subject" rules={[{ required: true }]}><RemoteSelect url="/admin/subjects" /></Form.Item></Col>
          <Col xs={24} md={8}><Form.Item name="topicId" label="Topic">{subjectId ? <RemoteSelect url={`/subjects/${subjectId}/topics`} /> : <Select disabled placeholder="Choose a subject first" />}</Form.Item></Col>
          <Col xs={12} md={4}><Form.Item name="difficulty" label="Difficulty"><Select options={DIFF} /></Form.Item></Col>
          <Col xs={12} md={4}><Form.Item name="positiveMarks" label="+ Marks"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={12} md={4}><Form.Item name="negativeMarks" label="− Marks"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={12} md={4}><Form.Item name="status" label="Status"><Select options={STATUS} /></Form.Item></Col>
          <Col xs={12} md={4}><Form.Item name="year" label="Year"><InputNumber style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={12} md={4}><Form.Item name="source" label="Source"><Input /></Form.Item></Col>
          <Col xs={24} md={12}><Form.Item name="tags" label="Tags"><Select mode="tags" tokenSeparators={[',']} /></Form.Item></Col>
          <Col xs={24} md={12}><Form.Item name="passageGroup" label="Passage group" help="Questions sharing a passage use the same group key"><Input /></Form.Item></Col>
          <Col xs={24}><Form.Item name="imageUrl" label="Question image / diagram"><ImageInput /></Form.Item></Col>
        </Row>
        <Tabs
          items={langs.map((l) => ({ key: l, label: l.toUpperCase(), forceRender: true, children: <TranslationTab lang={l} type={type} />, closable: langs.length > 1 }))}
          type="editable-card" hideAdd={!availableLangs.length}
          onEdit={(key, action) => {
            if (action === 'remove') setLangs(langs.filter((x) => x !== key));
          }}
          tabBarExtraContent={availableLangs.length ? <Select size="small" placeholder="+ Translation" style={{ width: 140 }} value={null as any}
            options={availableLangs.map((l: string) => ({ value: l, label: l.toUpperCase() }))}
            onChange={(l: string) => {
              setLangs([...langs, l]);
              form.setFieldValue(['translations', l, 'options'], (translations[firstLang]?.options ?? []).map((o: any) => ({ key: o.key, text: '' })));
            }} /> : null}
        />
        {type === 'numerical' ? (
          <Row gutter={12}>
            <Col span={12}><Form.Item name={['numericalAnswer', 'value']} label="Correct value" rules={[{ required: true }]}><InputNumber style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={12}><Form.Item name={['numericalAnswer', 'tolerance']} label="Tolerance (±)"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
          </Row>
        ) : (
          <Form.Item name="correctOptions" label={type === 'multiple' ? 'Correct options' : 'Correct option'} rules={[{ required: true }]}>
            {type === 'multiple'
              ? <Checkbox.Group options={optionKeys.map((k) => ({ value: k, label: k }))} />
              : <Select style={{ maxWidth: 200 }} options={optionKeys.map((k) => ({ value: k, label: k }))} onChange={(v: any) => form.setFieldValue('correctOptions', [v].flat())} />}
          </Form.Item>
        )}
      </Form>
      <Modal open={previewOpen} onCancel={() => setPreviewOpen(false)} footer={null} width={720} title="Student preview" destroyOnHidden>
        <QuestionPreview values={form.getFieldsValue(true)} langs={langs} />
      </Modal>
    </Drawer>
  );
}

function ImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { message } = App.useApp();
  const [result, setResult] = useState<any>(null);
  const download = async () => {
    const res = await api.get('/admin/questions/import-template', { responseType: 'blob' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(res.data);
    a.download = 'question-import-template.xlsx';
    a.click();
  };
  return (
    <Modal open={open} onCancel={() => { setResult(null); onClose(); }} footer={null} title="Bulk import questions" width={640}>
      <Space direction="vertical" style={{ width: '100%' }}>
        <Typography.Paragraph>Upload an Excel (.xlsx) or CSV file with answer keys. Rows sharing a <code>groupKey</code> become one question in multiple languages. Subjects must exist; topics are created automatically.</Typography.Paragraph>
        <Button icon={<DownloadOutlined />} onClick={download}>Download template</Button>
        <Upload.Dragger accept=".xlsx,.csv" showUploadList={false} customRequest={async ({ file, onSuccess, onError }) => {
          const fd = new FormData();
          fd.append('file', file as Blob);
          try { const { data } = await api.post('/admin/questions/import', fd); setResult(data); onSuccess?.(data); } catch (e) { message.error(errorMessage(e)); onError?.(e as Error); }
        }}>
          <p className="ant-upload-drag-icon"><InboxOutlined /></p>
          <p>Click or drop a file here</p>
        </Upload.Dragger>
        {result && (
          <>
            <Alert type={result.failed ? 'warning' : 'success'} message={`${result.created} created, ${result.failed} failed, ${result.possibleDuplicates} possible duplicate group(s). Imported questions are drafts unless the status column says published.`} />
            {result.errors?.length > 0 && <List size="small" bordered dataSource={result.errors} renderItem={(e: any) => <List.Item>Rows {e.rows.join(', ')}: {e.message}</List.Item>} />}
          </>
        )}
      </Space>
    </Modal>
  );
}

const preview = (q: any) => (q?.translations?.en ?? Object.values(q?.translations ?? {})[0] as any)?.text ?? '';
const DIFF_COLOR: Record<string, string> = { easy: 'green', medium: 'gold', hard: 'red' };
const STATUS_TILES = [
  { key: undefined, label: 'In bank', hint: 'Draft + published' },
  { key: 'published', label: 'Published', hint: 'Usable in exams' },
  { key: 'draft', label: 'Drafts', hint: 'Need review' },
  { key: 'archived', label: 'Archived', hint: 'Hidden everywhere' },
] as const;

/** Count of questions with a status (limit 1: only the total is needed). */
function useStatusCount(status?: string) {
  return useGet<any>('/admin/questions', { status, limit: 1 }).data?.total;
}

export function QuestionsPage() {
  const [params] = useSearchParams();
  // the Subjects & topics page links here with ?subjectId=…&topicId=…
  const [filters, setFilters] = useState<Record<string, any>>(() => ({ subjectId: params.get('subjectId') ?? undefined, topicId: params.get('topicId') ?? undefined }));
  const [search, setSearch] = useState('');
  const [page, setPage] = useState({ page: 1, limit: 20 });
  const [selected, setSelected] = useState<string[]>([]);
  const [editing, setEditing] = useState<{ q: any | null } | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [dupOpen, setDupOpen] = useState(false);
  const [revFor, setRevFor] = useState<string | null>(null);
  const { data, isLoading } = useGet<any>('/admin/questions', { ...filters, ...page });
  const counts = [useStatusCount(), useStatusCount('published'), useStatusCount('draft'), useStatusCount('archived')];
  const { data: dups } = useGet<any[]>(dupOpen ? '/admin/questions/duplicates' : null);
  const { data: revisions } = useGet<any[]>(revFor ? `/admin/questions/${revFor}/revisions` : null);
  const bulk = useAction((status: string) => post('/admin/questions/bulk-status', { ids: selected, status }), { success: 'Updated', invalidate: ['/admin/questions'] });
  const openQuestion = async (id: string) => setEditing({ q: (await api.get(`/admin/questions/${id}`)).data });
  // deep link from Question reports: /questions?edit=<id>
  useEffect(() => {
    const id = params.get('edit');
    if (id) openQuestion(id).catch(() => undefined);
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (patchF: Record<string, any>) => { setFilters((f) => ({ ...f, ...patchF })); setPage((p) => ({ ...p, page: 1 })); };
  const active = Object.values(filters).filter((v) => v !== undefined && v !== '').length;

  return (
    <Card title={<Space direction="vertical" size={0}><Typography.Title level={4} style={{ margin: 0 }}>Question bank</Typography.Title><Typography.Text type="secondary">Click a row's arrow to preview it as students see it.</Typography.Text></Space>}
      extra={<Space wrap><Button onClick={() => setDupOpen(true)}>Duplicates</Button><Button onClick={() => setImportOpen(true)}>Import Excel/CSV</Button><Button type="primary" icon={<PlusOutlined />} onClick={() => setEditing({ q: null })}>New question</Button></Space>}>
      <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
        {STATUS_TILES.map((t, i) => {
          const on = filters.status === t.key;
          return (
            <Col key={t.label} xs={12} md={6}>
              <Card size="small" hoverable onClick={() => set({ status: t.key })} style={{ borderColor: on ? 'var(--ant-color-primary)' : undefined, background: on ? 'var(--ant-color-primary-bg)' : undefined }}
                role="button" aria-pressed={on} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && set({ status: t.key })}>
                <Statistic title={t.label} value={counts[i] ?? '…'} />
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>{t.hint}</Typography.Text>
              </Card>
            </Col>
          );
        })}
      </Row>
      <Card size="small" style={{ marginBottom: 12 }}>
        <Space wrap>
          <Input.Search placeholder="Search question text" allowClear value={search} onChange={(e) => setSearch(e.target.value)} onSearch={(v) => set({ search: v || undefined })} style={{ width: 240 }} />
          <RemoteSelect url="/admin/subjects" placeholder="Subject" style={{ width: 190 }} value={filters.subjectId} onChange={(subjectId) => set({ subjectId, topicId: undefined })} />
          {filters.subjectId && <RemoteSelect url={`/subjects/${filters.subjectId}/topics`} placeholder="Topic" style={{ width: 200 }} value={filters.topicId} onChange={(topicId) => set({ topicId })} />}
          <Select placeholder="Difficulty" allowClear options={DIFF} style={{ width: 130 }} value={filters.difficulty} onChange={(difficulty) => set({ difficulty })} />
          <Select placeholder="Type" allowClear options={TYPES} style={{ width: 180 }} value={filters.type} onChange={(type) => set({ type })} />
          <Input placeholder="Tag" allowClear style={{ width: 130 }} value={filters.tag} onChange={(e) => set({ tag: e.target.value || undefined })} />
          {active > 0 && <Button type="link" onClick={() => { setFilters({}); setSearch(''); setPage((p) => ({ ...p, page: 1 })); }}>Clear filters ({active})</Button>}
        </Space>
      </Card>
      {selected.length > 0 && (
        <Alert type="info" style={{ marginBottom: 12 }} message={
          <Space wrap>
            <Typography.Text strong>{selected.length} selected</Typography.Text>
            <Button size="small" type="primary" onClick={() => bulk.mutate('published', { onSuccess: () => setSelected([]) })}>Publish</Button>
            <Button size="small" onClick={() => bulk.mutate('draft', { onSuccess: () => setSelected([]) })}>Move to draft</Button>
            <Button size="small" danger onClick={() => bulk.mutate('archived', { onSuccess: () => setSelected([]) })}>Archive</Button>
            <Button size="small" type="link" onClick={() => setSelected([])}>Clear selection</Button>
          </Space>
        } />
      )}
      <Table rowKey="_id" loading={isLoading} dataSource={data?.items ?? []} scroll={{ x: true }}
        rowSelection={{ selectedRowKeys: selected, onChange: (k) => setSelected(k as string[]) }}
        expandable={{ expandedRowRender: (q: any) => <div style={{ maxWidth: 760 }}><QuestionPreview values={q} langs={Object.keys(q.translations ?? { en: {} })} /></div> }}
        pagination={{ current: page.page, pageSize: page.limit, total: data?.total, showSizeChanger: true, showTotal: (t) => `${t.toLocaleString('en-IN')} questions`, onChange: (p, l) => setPage({ page: p, limit: l }) }}
        locale={{ emptyText: active ? 'No questions match these filters' : 'No questions yet' }}
        columns={[
          { title: 'Question', render: (_, q: any) => <Typography.Paragraph ellipsis={{ rows: 2 }} style={{ margin: 0, maxWidth: 520 }}>{preview(q).replace(/[*`>#|]/g, ' ')}</Typography.Paragraph> },
          { title: 'Subject / topic', render: (_, q: any) => <Space direction="vertical" size={0}><Typography.Text>{q.subjectId?.name ?? '—'}</Typography.Text>{q.topicId && <Typography.Text type="secondary" style={{ fontSize: 12 }}>{q.topicId.name}</Typography.Text>}</Space> },
          { title: 'Type', dataIndex: 'type', render: (t) => <Tag>{TYPES.find((x) => x.value === t)?.label}</Tag> },
          { title: 'Difficulty', dataIndex: 'difficulty', render: (d) => <Tag color={DIFF_COLOR[d]}>{d}</Tag> },
          { title: 'Lang', render: (_, q: any) => Object.keys(q.translations ?? {}).join(', ').toUpperCase() },
          { title: 'Status', render: (_, q: any) => <Space size={4}><StatusTag s={q.status} />{q.version > 1 && <Typography.Text type="secondary" style={{ fontSize: 12 }}>v{q.version}</Typography.Text>}</Space> },
          { title: '', width: 1, render: (_, q: any) => <Space><Tooltip title="Edit"><Button size="small" icon={<EditOutlined />} onClick={() => openQuestion(q._id)} aria-label="Edit" /></Tooltip><Tooltip title="Revision history"><Button size="small" icon={<HistoryOutlined />} onClick={() => setRevFor(q._id)} aria-label="Revision history" /></Tooltip></Space> },
        ]} />
      <QuestionEditor open={!!editing} question={editing?.q ?? null} onClose={() => setEditing(null)} />
      <ImportModal open={importOpen} onClose={() => setImportOpen(false)} />
      <Modal open={dupOpen} onCancel={() => setDupOpen(false)} footer={null} title="Possible duplicate questions" width={720}>
        <List dataSource={dups ?? []} locale={{ emptyText: 'No duplicates found' }} renderItem={(g: any) => (
          <List.Item actions={g.ids.map((id: string, i: number) => <Button key={id} size="small" onClick={() => { setDupOpen(false); openQuestion(id); }}>Open #{i + 1}</Button>)}>
            <List.Item.Meta title={`${g.n} copies`} description={(g.sample?.en ?? Object.values(g.sample ?? {})[0] as any)?.text} />
          </List.Item>
        )} />
      </Modal>
      <Modal open={!!revFor} onCancel={() => setRevFor(null)} footer={null} title="Revision history" width={720}>
        <List dataSource={revisions ?? []} locale={{ emptyText: 'No earlier versions' }} renderItem={(r: any) => (
          <List.Item><List.Item.Meta title={`Version ${r.version} — ${r.editedBy?.name ?? 'admin'} · ${fmtDate(r.createdAt)}`} description={preview(r.snapshot)} /></List.Item>
        )} />
      </Modal>
    </Card>
  );
}
