import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Alert, App, Button, Card, Col, Collapse, Drawer, Form, Input, InputNumber, List, Modal, Row, Segmented, Select, Space, Statistic, Table, Tabs, Tag, Tooltip, Typography, Upload,
} from 'antd';
import { CheckOutlined, DownloadOutlined, EditOutlined, EyeOutlined, HistoryOutlined, InboxOutlined, MinusCircleOutlined, PlusOutlined, RobotOutlined } from '@ant-design/icons';
import { api, errorMessage } from '../api/client';
import { post, patch, useAction, useGet } from '../api/hooks';
import { ImageInput, RemoteSelect } from '../components/FormFields';
import { BAND_INFO, QuestionPreview, TYPES } from '../components/QuestionPreview';
import { QuestionsImport } from '../components/QuestionImport';
import { fmtDate, StatusTag } from '../components/common';

const DIFF = ['easy', 'medium', 'hard'].map((d) => ({ value: d, label: d }));
const STATUS = ['draft', 'published', 'archived'].map((d) => ({ value: d, label: d }));
const KEYS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const AR_OPTIONS = [
  'Both A and R are true and R is the correct explanation of A', 'Both A and R are true but R is not the correct explanation of A',
  'A is true but R is false', 'A is false but R is true',
];

const SHORT_TYPES = [
  { value: 'single', label: 'Single' }, { value: 'multiple', label: 'Multiple' }, { value: 'numerical', label: 'Numerical' },
  { value: 'assertion_reason', label: 'Assertion & reason' }, { value: 'match', label: 'Match' }, { value: 'passage', label: 'Passage' },
];
// what "Save & add next" keeps and the next "New question" starts with (status is never remembered: new ones start as drafts)
const SETUP_KEY = 'exvora.question.setup';
const BANDS = BAND_INFO.map((t, i) => ({ value: i + 1, label: `${i + 1} · ${t.split(' · ')[0]}`, title: t }));
const KEEP = ['type', 'subjectId', 'topicId', 'difficulty', 'band', 'positiveMarks', 'negativeMarks', 'year', 'source', 'tags'] as const;
const blankOptions = (type: string) => (type === 'assertion_reason' ? AR_OPTIONS.map((text, i) => ({ key: KEYS[i], text })) : KEYS.slice(0, 4).map((key) => ({ key, text: '' })));
const remembered = (): { values: Record<string, any>; langs: string[] } => {
  try { return JSON.parse(localStorage.getItem(SETUP_KEY) ?? '') ?? { values: {}, langs: ['en'] }; } catch { return { values: {}, langs: ['en'] }; }
};

/** Shows which option(s) are marked correct; the marking itself is the letter button on each option. */
function CorrectSummary({ value }: { value?: string[] }) {
  return value?.length
    ? <Typography.Text>Correct: <Typography.Text strong>{value.join(', ')}</Typography.Text></Typography.Text>
    : <Typography.Text type="secondary">Click an option’s letter to mark it correct.</Typography.Text>;
}

function TranslationTab({ lang, type, correct, onMark }: { lang: string; type: string; correct: string[]; onMark: (key: string) => void }) {
  const p = ['translations', lang];
  const form = Form.useFormInstance();
  const options: any[] = Form.useWatch(p.concat('options'), form) ?? [];
  return (
    <>
      {type === 'passage' && <Form.Item name={[...p, 'passage']} label="Passage (kept for the next question)"><Input.TextArea autoSize={{ minRows: 3, maxRows: 10 }} /></Form.Item>}
      <Form.Item name={[...p, 'text']} label="Question text (Markdown, tables, LaTeX in $…$)" rules={[{ required: true }]}><Input.TextArea autoSize={{ minRows: 3, maxRows: 12 }} /></Form.Item>
      {type === 'assertion_reason' && (
        <Row gutter={12}>
          <Col xs={24} md={12}><Form.Item name={[...p, 'assertion']} label="Assertion (A)" rules={[{ required: true }]}><Input.TextArea autoSize={{ minRows: 2 }} /></Form.Item></Col>
          <Col xs={24} md={12}><Form.Item name={[...p, 'reason']} label="Reason (R)" rules={[{ required: true }]}><Input.TextArea autoSize={{ minRows: 2 }} /></Form.Item></Col>
        </Row>
      )}
      {type === 'match' && (
        <Row gutter={12}>
          <Col xs={24} md={12}><Form.Item name={[...p, 'matchLeft']} label="Column I" rules={[{ required: true }]}><Select mode="tags" placeholder="Type an item, press Enter" /></Form.Item></Col>
          <Col xs={24} md={12}><Form.Item name={[...p, 'matchRight']} label="Column II" rules={[{ required: true }]}><Select mode="tags" placeholder="Type an item, press Enter" /></Form.Item></Col>
        </Row>
      )}
      {type !== 'numerical' && (
        <Form.Item label={type === 'multiple' ? 'Options: click every correct letter' : 'Options: click the correct letter'} required>
          <Form.List name={[...p, 'options']}>
            {(items, { add, remove }) => (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {items.map((it, i) => {
                  const key = options[it.name]?.key ?? KEYS[i];
                  const on = correct.includes(key);
                  return (
                    <div key={it.key} style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                      <Form.Item name={[it.name, 'key']} initialValue={KEYS[i]} hidden><Input /></Form.Item>
                      <Tooltip title={on ? 'Correct answer (click to unmark)' : 'Mark as correct'}>
                        <Button type={on ? 'primary' : 'default'} icon={on ? <CheckOutlined /> : undefined} onClick={() => onMark(key)} aria-pressed={on}
                          aria-label={`Option ${key}${on ? ', marked correct' : ''}`} style={{ width: 56, flex: 'none', ...(on && { background: 'var(--ant-color-success)' }) }}>{key}</Button>
                      </Tooltip>
                      <Form.Item name={[it.name, 'text']} style={{ flex: 1, minWidth: 0, marginBottom: 0 }}><Input.TextArea autoSize placeholder={`Option ${key}`} /></Form.Item>
                      <Form.Item name={[it.name, 'imageUrl']} style={{ width: 230, flex: 'none', marginBottom: 0 }}><ImageInput /></Form.Item>
                      <Button type="text" icon={<MinusCircleOutlined />} aria-label={`Remove option ${key}`} onClick={() => { if (on) onMark(key); remove(it.name); }} />
                    </div>
                  );
                })}
                {items.length < 8 && <Button type="dashed" icon={<PlusOutlined />} style={{ alignSelf: 'flex-start' }} onClick={() => add({ key: KEYS.find((k) => !options.some((o) => o?.key === k)), text: '' })}>Add option</Button>}
              </div>
            )}
          </Form.List>
        </Form.Item>
      )}
      <Form.Item name={[...p, 'explanation']} label="Explanation"><Input.TextArea autoSize={{ minRows: 2, maxRows: 10 }} /></Form.Item>
    </>
  );
}

function QuestionEditor({ question, open, onClose }: { question: any | null; open: boolean; onClose: () => void }) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const type = Form.useWatch('type', form) ?? 'single';
  const subjectId = Form.useWatch('subjectId', form);
  const bandNow: number | undefined = Form.useWatch('band', form);
  const correct: string[] = Form.useWatch('correctOptions', form) ?? [];
  const more = Form.useWatch([], form) ?? {};
  const { data: cfg } = useGet<any>('/config/app');
  const [langs, setLangs] = useState<string[]>(['en']);
  const [aiBusy, setAiBusy] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [added, setAdded] = useState(0);
  const next = useRef(false);
  const firstLang = langs[0];

  const save = useAction((v: any) => (question ? patch(`/admin/questions/${question._id}`, v) : post('/admin/questions', v)), { invalidate: ['/admin/questions'] });

  const startNew = (values: Record<string, any>, l: string[], keepPassage?: Record<string, string | undefined>) => {
    form.resetFields();
    const t = values.type ?? 'single';
    form.setFieldsValue({
      type: 'single', difficulty: 'medium', status: 'draft', positiveMarks: 1, negativeMarks: 0, ...values,
      translations: Object.fromEntries(l.map((x) => [x, { options: blankOptions(t), passage: keepPassage?.[x] }])),
    });
    setLangs(l);
  };

  useEffect(() => {
    if (!open) return;
    setAdded(0);
    if (question) {
      form.resetFields();
      setLangs(Object.keys(question.translations ?? { en: {} }));
      form.setFieldsValue({ ...question, subjectId: question.subjectId?._id ?? question.subjectId, topicId: question.topicId?._id ?? question.topicId });
    } else {
      const r = remembered();
      startNew(r.values ?? {}, r.langs?.length ? r.langs : ['en']);
    }
  }, [open, question]); // eslint-disable-line react-hooks/exhaustive-deps

  const onType = (t: string) => {
    form.setFieldValue('type', t);
    if (t === 'assertion_reason') for (const l of langs) form.setFieldValue(['translations', l, 'options'], blankOptions(t));
    if (t !== 'multiple' && correct.length > 1) form.setFieldValue('correctOptions', correct.slice(0, 1));
  };

  const mark = (key: string) => {
    const nextCorrect = type === 'multiple' ? (correct.includes(key) ? correct.filter((k) => k !== key) : [...correct, key].sort()) : correct.includes(key) ? [] : [key];
    form.setFieldValue('correctOptions', nextCorrect);
    form.validateFields(['correctOptions']).catch(() => undefined);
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
    const andNext = next.current && !question;
    next.current = false;
    save.mutate(body, {
      onSuccess: (res: any) => {
        const dup = res?.possibleDuplicates ? ` — ${res.possibleDuplicates} possible duplicate(s) found` : '';
        if (!question) {
          const keep = Object.fromEntries(KEEP.map((k) => [k, v[k]]).filter(([, x]) => x !== undefined && x !== null));
          localStorage.setItem(SETUP_KEY, JSON.stringify({ values: keep, langs }));
          if (andNext) {
            // same passage → the next question stays in its group
            const passage = type === 'passage' ? Object.fromEntries(langs.map((l) => [l, v.translations?.[l]?.passage])) : undefined;
            startNew({ ...keep, status: v.status, passageGroup: type === 'passage' ? v.passageGroup : undefined }, langs, passage);
            setAdded((n) => n + 1);
            message.success(`Saved${dup}. Next question: same subject and settings.`);
            setTimeout(() => document.getElementById(`translations_${firstLang}_text`)?.focus(), 50);
            return;
          }
        }
        message.success(`Saved${dup}`);
        onClose();
      },
    });
  };
  const saveNext = () => { next.current = true; form.submit(); };

  const availableLangs = (cfg?.languages ?? ['en', 'hi']).filter((l: string) => !langs.includes(l));
  const moreSummary = [more.status, more.year, more.source, more.tags?.length && `${more.tags.length} tag${more.tags.length > 1 ? 's' : ''}`, more.passageGroup && `group ${more.passageGroup}`, more.imageUrl && 'image'].filter(Boolean).join(' · ');
  return (
    <Drawer title={question ? 'Edit question' : `New question${added ? ` · ${added} added` : ''}`} size={Math.min(960, window.innerWidth)} open={open} onClose={onClose} destroyOnHidden
      extra={<Space>
        <Button icon={<EyeOutlined />} onClick={() => setPreviewOpen(true)}>Preview</Button>
        {question && <Button icon={<RobotOutlined />} loading={aiBusy} onClick={draftExplanation}>AI explanation</Button>}
        {!question && <Tooltip title="Ctrl + Enter"><Button loading={save.isPending && next.current} onClick={saveNext}>Save & add next</Button></Tooltip>}
        <Button type="primary" loading={save.isPending} onClick={() => form.submit()}>Save</Button>
      </Space>}>
      <div onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (question) form.submit(); else saveNext(); } }}>
        <Form form={form} layout="vertical" onFinish={submit} requiredMark={false}>
          <Form.Item name="type" label="Type" rules={[{ required: true }]}>
            <Segmented block options={SHORT_TYPES} onChange={(t) => onType(t as string)} />
          </Form.Item>
          <Row gutter={12}>
            <Col xs={24} md={8}><Form.Item name="subjectId" label="Subject" rules={[{ required: true, message: 'Choose a subject' }]}><RemoteSelect url="/admin/subjects" onChange={(v) => { form.setFieldsValue({ subjectId: v, topicId: undefined }); }} /></Form.Item></Col>
            <Col xs={24} md={8}><Form.Item name="topicId" label="Topic">{subjectId ? <RemoteSelect url={`/subjects/${subjectId}/topics`} allowClear /> : <Select disabled placeholder="Choose a subject first" />}</Form.Item></Col>
            <Col xs={24} md={8}><Form.Item name="difficulty" label="Difficulty"><Segmented block options={DIFF} /></Form.Item></Col>
            <Col xs={24} md={8}><Form.Item name="band" label="Band (1 foundation – 5 elite)" help={bandNow ? BAND_INFO[bandNow - 1] : "Time yourself: <30s=1, ~1min=2, ~2min=3, 2–3min=4, more=5. Unsure? pick the lower band."}><Select allowClear options={BANDS} placeholder="Not set" /></Form.Item></Col>
            <Col xs={12} md={4}><Form.Item name="positiveMarks" label="+ Marks"><InputNumber min={0} step={0.25} style={{ width: '100%' }} /></Form.Item></Col>
            <Col xs={12} md={4}><Form.Item name="negativeMarks" label="− Marks"><InputNumber min={0} step={0.25} style={{ width: '100%' }} /></Form.Item></Col>
            {type === 'passage' && <Col xs={24} md={16}><Form.Item name="passageGroup" label="Passage group" rules={[{ required: true, message: 'Questions on the same passage share one group key' }]} help="Same key for every question on this passage (kept by Save & add next)"><Input placeholder="e.g. cgl23-rc-1" /></Form.Item></Col>}
          </Row>
          <Collapse size="small" style={{ marginBottom: 16 }} items={[{
            key: 'more', forceRender: true,
            label: <Space size={8}><span>More details</span><Typography.Text type="secondary" style={{ fontSize: 12 }}>{moreSummary || 'status, year, source, tags, image'}</Typography.Text></Space>,
            children: (
              <Row gutter={12}>
                <Col xs={12} md={6}><Form.Item name="status" label="Status"><Select options={STATUS} /></Form.Item></Col>
                <Col xs={12} md={6}><Form.Item name="year" label="Year"><InputNumber min={1950} max={2100} style={{ width: '100%' }} /></Form.Item></Col>
                <Col xs={24} md={12}><Form.Item name="source" label="Source"><Input placeholder="e.g. SSC CGL 2023 Tier 1" /></Form.Item></Col>
                <Col xs={24} md={12}><Form.Item name="tags" label="Tags"><Select mode="tags" tokenSeparators={[',']} /></Form.Item></Col>
                {type !== 'passage' && <Col xs={24} md={12}><Form.Item name="passageGroup" label="Passage group"><Input /></Form.Item></Col>}
                <Col xs={24}><Form.Item name="imageUrl" label="Question image / diagram" style={{ marginBottom: 0 }}><ImageInput /></Form.Item></Col>
              </Row>
            ),
          }]} />
          <Tabs
            items={langs.map((l) => ({ key: l, label: l.toUpperCase(), forceRender: true, children: <TranslationTab lang={l} type={type} correct={correct} onMark={mark} />, closable: langs.length > 1 }))}
            type="editable-card" hideAdd
            onEdit={(key, action) => {
              if (action === 'remove') setLangs(langs.filter((x) => x !== key));
            }}
            tabBarExtraContent={availableLangs.length ? <Select size="small" placeholder="+ Translation" style={{ width: 140 }} value={null as any}
              options={availableLangs.map((l: string) => ({ value: l, label: l.toUpperCase() }))}
              onChange={(l: string) => {
                setLangs([...langs, l]);
                form.setFieldValue(['translations', l, 'options'], (form.getFieldValue(['translations', firstLang, 'options']) ?? []).map((o: any) => ({ key: o.key, text: type === 'assertion_reason' ? o.text : '' })));
              }} /> : null}
          />
          {type === 'numerical' ? (
            <Row gutter={12}>
              <Col span={12}><Form.Item name={['numericalAnswer', 'value']} label="Correct value" rules={[{ required: true }]}><InputNumber style={{ width: '100%' }} /></Form.Item></Col>
              <Col span={12}><Form.Item name={['numericalAnswer', 'tolerance']} label="Tolerance (±)"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
            </Row>
          ) : (
            <Form.Item name="correctOptions" rules={[{ required: true, message: 'Mark the correct option: click its letter' }]}><CorrectSummary /></Form.Item>
          )}
        </Form>
      </div>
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
      <Space orientation="vertical" style={{ width: '100%' }}>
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
  // every question matching the filters, on all pages (the server applies the filter, not a list of ids)
  const [allMatching, setAllMatching] = useState(false);
  const { modal } = App.useApp();
  const [editing, setEditing] = useState<{ q: any | null } | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [dupOpen, setDupOpen] = useState(false);
  const [revFor, setRevFor] = useState<string | null>(null);
  const { data, isLoading } = useGet<any>('/admin/questions', { ...filters, ...page });
  const counts = [useStatusCount(), useStatusCount('published'), useStatusCount('draft'), useStatusCount('archived')];
  const { data: dups } = useGet<any[]>(dupOpen ? '/admin/questions/duplicates' : null);
  const { data: revisions } = useGet<any[]>(revFor ? `/admin/questions/${revFor}/revisions` : null);
  const bulk = useAction((status: string) => post('/admin/questions/bulk-status', allMatching ? { filter: filters, status } : { ids: selected, status }), { success: 'Updated', invalidate: ['/admin/questions'] });
  const items: any[] = data?.items ?? [];
  const total: number = data?.total ?? 0;
  const pageAll = items.length > 0 && items.every((q) => selected.includes(q._id));
  const clearSelection = () => { setSelected([]); setAllMatching(false); };
  const runBulk = (status: 'published' | 'draft' | 'archived') => {
    if (!allMatching) return bulk.mutate(status, { onSuccess: clearSelection });
    const verb = { published: 'Publish', draft: 'Move to draft', archived: 'Archive' }[status];
    modal.confirm({
      title: `${verb}: ${total.toLocaleString('en-IN')} questions?`,
      content: 'This changes every question that matches the current filters, on all pages, not only the ones on screen.',
      okText: verb, okButtonProps: { danger: status === 'archived' },
      onOk: () => bulk.mutateAsync(status).then(clearSelection).catch(() => undefined),
    });
  };
  const openQuestion = async (id: string) => setEditing({ q: (await api.get(`/admin/questions/${id}`)).data });
  // deep link from Question reports: /questions?edit=<id>
  useEffect(() => {
    const id = params.get('edit');
    if (id) openQuestion(id).catch(() => undefined);
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (patchF: Record<string, any>) => { setFilters((f) => ({ ...f, ...patchF })); setPage((p) => ({ ...p, page: 1 })); setAllMatching(false); };
  const active = Object.values(filters).filter((v) => v !== undefined && v !== '').length;

  return (
    <Card title={<Space orientation="vertical" size={0}><Typography.Title level={4} style={{ margin: 0 }}>Question bank</Typography.Title><Typography.Text type="secondary">Click a row's arrow to preview it as students see it.</Typography.Text></Space>}
      extra={<Space wrap><Button onClick={() => setDupOpen(true)}>Duplicates</Button><QuestionsImport /><Button onClick={() => setImportOpen(true)}>Excel/CSV</Button><Button type="primary" icon={<PlusOutlined />} onClick={() => setEditing({ q: null })}>New question</Button></Space>}>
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
          <Select placeholder="Band" allowClear options={BANDS} style={{ width: 120 }} value={filters.band} onChange={(band) => set({ band })} />
          <Select placeholder="Type" allowClear options={TYPES} style={{ width: 180 }} value={filters.type} onChange={(type) => set({ type })} />
          <Input placeholder="Tag" allowClear style={{ width: 130 }} value={filters.tag} onChange={(e) => set({ tag: e.target.value || undefined })} />
          {active > 0 && <Button type="link" onClick={() => { setFilters({}); setSearch(''); setPage((p) => ({ ...p, page: 1 })); setAllMatching(false); }}>Clear filters ({active})</Button>}
        </Space>
      </Card>
      {(selected.length > 0 || allMatching) && (
        <Alert type="info" style={{ marginBottom: 12 }} message={
          <Space wrap>
            <Typography.Text strong>
              {allMatching ? `All ${total.toLocaleString('en-IN')} ${filters.status === 'draft' ? 'drafts' : 'matching questions'} selected` : `${selected.length} selected`}
            </Typography.Text>
            <Button size="small" type="primary" loading={bulk.isPending} onClick={() => runBulk('published')}>Publish</Button>
            <Button size="small" disabled={bulk.isPending} onClick={() => runBulk('draft')}>Move to draft</Button>
            <Button size="small" danger disabled={bulk.isPending} onClick={() => runBulk('archived')}>Archive</Button>
            {!allMatching && pageAll && total > items.length && (
              <Button size="small" type="link" onClick={() => setAllMatching(true)}>
                Select all {total.toLocaleString('en-IN')} {filters.status === 'draft' ? 'drafts' : 'matching questions'}
              </Button>
            )}
            <Button size="small" type="link" onClick={clearSelection}>Clear selection</Button>
          </Space>
        } />
      )}
      <Table rowKey="_id" loading={isLoading} dataSource={items} scroll={{ x: true }}
        rowSelection={{ selectedRowKeys: allMatching ? items.map((q) => q._id) : selected, onChange: (k) => { setAllMatching(false); setSelected(k as string[]); } }}
        expandable={{ expandedRowRender: (q: any) => <div style={{ maxWidth: 760 }}><QuestionPreview values={q} langs={Object.keys(q.translations ?? { en: {} })} /></div> }}
        pagination={{ current: page.page, pageSize: page.limit, total: data?.total, showSizeChanger: true, showTotal: (t) => `${t.toLocaleString('en-IN')} questions`, onChange: (p, l) => setPage({ page: p, limit: l }) }}
        locale={{ emptyText: active ? 'No questions match these filters' : 'No questions yet' }}
        columns={[
          { title: 'Question', render: (_, q: any) => <Typography.Paragraph ellipsis={{ rows: 2 }} style={{ margin: 0, maxWidth: 520 }}>{preview(q).replace(/[*`>#|]/g, ' ')}</Typography.Paragraph> },
          { title: 'Subject / topic', render: (_, q: any) => <Space orientation="vertical" size={0}><Typography.Text>{q.subjectId?.name ?? '—'}</Typography.Text>{q.topicId && <Typography.Text type="secondary" style={{ fontSize: 12 }}>{q.topicId.name}</Typography.Text>}</Space> },
          { title: 'Type', dataIndex: 'type', render: (t) => <Tag>{TYPES.find((x) => x.value === t)?.label}</Tag> },
          { title: 'Band', dataIndex: 'band', render: (b) => b ?? '–' },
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
