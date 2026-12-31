import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Alert, App, Button, Card, Col, Collapse, DatePicker, Divider, Drawer, Empty, Form, Input, InputNumber, Modal, Progress, Row, Segmented, Select, Space, Statistic, Steps, Switch, Table, Tag, Tooltip, Typography,
} from 'antd';
import { CloseCircleFilled, CopyOutlined, ExclamationCircleFilled, FilterOutlined, InfoCircleFilled, LockFilled, MinusCircleOutlined, PlusOutlined, SafetyCertificateOutlined, SwapOutlined, UnlockOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { patch, post, useAction, useGet } from '../api/hooks';
import { errorMessage } from '../api/client';
import { RemoteSelect } from '../components/FormFields';
import { RichPreview } from '../components/RichPreview';
import { StatusTag } from '../components/common';

export const EXAM_TYPES = [
  ['full_mock', 'Full-length mock'], ['subject', 'Subject-wise'], ['sectional', 'Section-wise'], ['topic', 'Topic-wise'],
  ['pyq', 'Previous-year paper'], ['practice', 'Practice test'], ['daily_challenge', 'Daily challenge'], ['grand_mock', 'Grand mock'],
].map(([value, label]) => ({ value, label }));
const MODES = [{ value: 'practice', label: 'Practice — can pause/leave' }, { value: 'competitive', label: 'Competitive — strict rules' }, { value: 'proctored', label: 'Proctored — camera preview + violations' }];
const LEVELS = ['easy', 'medium', 'hard'] as const;
type Mix = Partial<Record<(typeof LEVELS)[number], number>>;

/** Picking an exam type on a new exam fills the settings that type almost always uses. */
const PRESETS: Record<string, Record<string, unknown>> = {
  full_mock: { mode: 'competitive', paperType: 'rule_based', recurringDaily: false },
  grand_mock: { mode: 'competitive', paperType: 'rule_based', attemptLimit: 1, recurringDaily: false },
  subject: { mode: 'competitive', paperType: 'rule_based', recurringDaily: false },
  sectional: { mode: 'competitive', paperType: 'rule_based', recurringDaily: false },
  topic: { mode: 'competitive', paperType: 'rule_based', recurringDaily: false },
  pyq: { mode: 'competitive', paperType: 'fixed', questionOrder: 'sequential', recurringDaily: false },
  practice: { mode: 'practice', paperType: 'rule_based', recurringDaily: false },
  daily_challenge: { mode: 'practice', paperType: 'rule_based', recurringDaily: true, durationMin: 10 },
};

const MIX_PRESETS: { label: string; mix: Mix | null }[] = [
  { label: 'Any', mix: null },
  { label: 'Balanced 30/50/20', mix: { easy: 30, medium: 50, hard: 20 } },
  { label: 'Easy 50/40/10', mix: { easy: 50, medium: 40, hard: 10 } },
  { label: 'Tough 20/40/40', mix: { easy: 20, medium: 40, hard: 40 } },
];
const mixSum = (m?: Mix | null) => LEVELS.reduce((s, l) => s + (m?.[l] ?? 0), 0);
const sameMix = (a?: Mix | null, b?: Mix | null) => LEVELS.every((l) => (a?.[l] ?? 0) === (b?.[l] ?? 0));

/** Same split as the server (largest remainder), to warn about a short level before generating. */
function quotas(count: number, mix?: Mix | null) {
  const total = mixSum(mix);
  if (!mix || total <= 0) return null;
  const exact = LEVELS.map((l) => (count * (mix[l] ?? 0)) / total);
  const q = exact.map(Math.floor);
  const order = exact.map((e, i) => [e - Math.floor(e), i] as const).sort((a, b) => b[0] - a[0]);
  for (let k = 0; k < count - q.reduce((a, b) => a + b, 0); k++) q[order[k][1]]++;
  return { easy: q[0], medium: q[1], hard: q[2] };
}

const VISIBILITY_HELP: Record<string, string> = {
  all: 'Shown in Explore, search and Home.',
  package: 'Hidden from Explore, search and Home. Students reach it through a package; it cannot be bought alone.',
  daily_practice: 'Hidden from Explore, search and Home. Students open it only from a Daily practice challenge. Keep it Free so everyone can start it.',
  tournament: 'Hidden from Explore, search and Home. Students open it from a tournament, and only after that tournament starts. Use a new test for each tournament: only a first attempt is ranked.',
};

const blankSection = (n: number, from?: any) => ({ name: `Section ${n}`, positiveMarks: from?.positiveMarks ?? 4, negativeMarks: from?.negativeMarks ?? 1, unansweredMarks: 0, questionIds: [], rules: [] });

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

/** One auto-pick rule: subject, topic (or spread over all), difficulty, count, and how many published questions it can draw from. */
function RuleRow({ path, onRemove }: { path: (string | number)[]; onRemove: () => void }) {
  const form = Form.useFormInstance();
  const rule = Form.useWatch(['sections', ...path], form) ?? {};
  const mix: Mix | undefined = Form.useWatch('difficultyMix', form);
  const [filters, setFilters] = useState(false);
  const hasFilters = !!(rule.yearFrom || rule.yearTo || rule.source);
  const { data: stock } = useQuery({
    queryKey: ['/admin/exams/stock', rule.subjectId, rule.topicId, rule.difficulty, rule.bandMin, rule.bandMax, rule.yearFrom, rule.yearTo, rule.source],
    enabled: !!rule.subjectId,
    queryFn: () => post('/admin/exams/stock', { rules: [{ ...rule, count: rule.count || 1 }] }).then((r) => r[0] as { total: number; easy: number; medium: number; hard: number }),
  });
  const mixed = !rule.difficulty || rule.difficulty === 'mixed';
  const q = mixed ? quotas(rule.count ?? 0, mix) : null;
  const shortLevels = q && stock ? LEVELS.filter((l) => stock[l] < q[l]) : [];
  const short = stock && stock.total < (rule.count ?? 0);
  const name = (n: string) => [path[path.length - 1], n];
  return (
    <div style={{ marginTop: 8 }}>
      <Space wrap>
        <Form.Item name={name('subjectId')} noStyle rules={[{ required: true, message: 'Subject' }]}>
          <RemoteSelect url="/admin/subjects" placeholder="Subject" style={{ width: 180 }} onChange={() => form.setFieldValue(['sections', ...path, 'topicId'], undefined)} />
        </Form.Item>
        <Form.Item name={name('topicId')} noStyle>
          {rule.subjectId ? <RemoteSelect url={`/subjects/${rule.subjectId}/topics`} placeholder="All topics, spread evenly" style={{ width: 210 }} /> : <Select disabled placeholder="All topics, spread evenly" style={{ width: 210 }} />}
        </Form.Item>
        <Form.Item name={name('difficulty')} noStyle initialValue="mixed">
          <Select style={{ width: 150 }} options={[{ value: 'mixed', label: 'Paper mix' }, ...LEVELS.map((v) => ({ value: v, label: `Only ${v}` }))]} />
        </Form.Item>
        <Tooltip title="Question band suggestions: TCS NQT / Infosys / SSC T1 = 1–3 (mostly 2) · TCS Digital / Bank PO = 2–4 · CAT / XAT = 3–5 (mostly 4) · beginner or diagnostic = 1–2. Leave empty to ignore band."><Tag>Band?</Tag></Tooltip>
        <Form.Item name={name('bandMin')} noStyle><Select allowClear placeholder="Band from" style={{ width: 105 }} options={[1, 2, 3, 4, 5].map((v) => ({ value: v, label: `Band ≥ ${v}` }))} /></Form.Item>
        <Form.Item name={name('bandMax')} noStyle><Select allowClear placeholder="Band to" style={{ width: 105 }} options={[1, 2, 3, 4, 5].map((v) => ({ value: v, label: `Band ≤ ${v}` }))} /></Form.Item>
        <Form.Item name={name('count')} noStyle rules={[{ required: true, message: 'Count' }]}><InputNumber min={1} max={500} placeholder="Count" suffix="Qs" style={{ width: 120 }} /></Form.Item>
        {stock && (
          <Tooltip title={`Published: ${stock.easy} easy · ${stock.medium} medium · ${stock.hard} hard${shortLevels.length ? `. Not enough ${shortLevels.join(', ')} for the mix: other levels fill the gap.` : ''}`}>
            <Tag color={short ? 'red' : shortLevels.length ? 'gold' : 'green'}>{short ? `Only ${stock.total} available` : `${stock.total} available`}</Tag>
          </Tooltip>
        )}
        <Button size="small" type={hasFilters ? 'primary' : 'text'} ghost={hasFilters} icon={<FilterOutlined />} onClick={() => setFilters(!filters)} aria-expanded={filters}>Year / source</Button>
        <Button size="small" type="text" danger icon={<MinusCircleOutlined />} aria-label="Remove rule" onClick={onRemove} />
      </Space>
      {(filters || hasFilters) && (
        <Space wrap style={{ marginTop: 6, marginLeft: 4 }}>
          <Form.Item name={name('yearFrom')} noStyle><InputNumber min={1900} max={2100} placeholder="Year from" style={{ width: 110 }} /></Form.Item>
          <Form.Item name={name('yearTo')} noStyle><InputNumber min={1900} max={2100} placeholder="Year to" style={{ width: 110 }} /></Form.Item>
          <Form.Item name={name('source')} noStyle><Input placeholder="Source contains, e.g. SSC CGL" allowClear style={{ width: 240 }} /></Form.Item>
        </Space>
      )}
    </div>
  );
}

/** "Add a section per subject": a full mock's sections in one step. */
function QuickSections({ onAdd }: { onAdd: (subjects: { _id: string; name: string }[], count: number) => void }) {
  const { data: subjects } = useGet<any[]>('/admin/subjects');
  const [picked, setPicked] = useState<string[]>([]);
  const [count, setCount] = useState<number | null>(25);
  return (
    <Space wrap>
      <Typography.Text type="secondary">Quick start:</Typography.Text>
      <Select mode="multiple" placeholder="Subjects, one section each" style={{ minWidth: 280 }} value={picked} onChange={setPicked} optionFilterProp="label"
        options={(subjects ?? []).map((s) => ({ value: s._id, label: `${s.name} (${s.questionCount ?? 0})` }))} />
      <InputNumber min={1} max={500} value={count} onChange={setCount} suffix="Qs each" style={{ width: 150 }} />
      <Button icon={<PlusOutlined />} disabled={!picked.length || !count} onClick={() => { onAdd(picked.map((id) => (subjects ?? []).find((s) => s._id === id)).filter(Boolean), count!); setPicked([]); }}>Add sections</Button>
    </Space>
  );
}

type Check = { key: string; level: 'blocker' | 'warning' | 'info'; title: string; detail?: string; ids: string[] };
type Quality = { score: number; ready: boolean; checks: Check[] };
/** Short label shown on each question card for a finding. */
const FLAG: Record<string, string> = {
  missing: 'Deleted', unpublished: 'Draft', reported: 'Reported', suspect: 'Answer key?', duplicate: 'Duplicate', split_passage: 'Passage split',
  languages: 'Missing language', needs_review: 'Needs review', explanation: 'No explanation', difficulty_label: 'Difficulty label off', reused: 'Used recently',
};
/** What "Fix automatically" swaps out (the server's list). */
const FIXABLE = ['reported', 'suspect', 'duplicate', 'split_passage', 'languages'];
const LEVEL_ICON = {
  blocker: <CloseCircleFilled style={{ color: 'var(--ant-color-error)' }} />,
  warning: <ExclamationCircleFilled style={{ color: 'var(--ant-color-warning)' }} />,
  info: <InfoCircleFilled style={{ color: 'var(--ant-color-info)' }} />,
};


/** Opens from a finding: what it means, the affected questions, and every way to resolve it. */
type Act = { onSwap: (section: number, qid: string) => void; swapping?: string; onStep: (n: number) => void; onRegenerate: () => void; onFix: () => void; fixing: boolean; onPublishDrafts: (ids: string[]) => void; publishing: boolean };
function ResolveDrawer({ c, id, auto, act, onClose }: { c?: Check; id: string; auto: boolean; act: Act; onClose: () => void }) {
  const { data } = useGet<any>(c ? `/admin/exams/${id}/preview` : null);
  const where = new Map<string, { q: any; si: number; n: number; section: string }>();
  (data?.sections ?? []).forEach((s: any, si: number) => s.questionIds.forEach((q: any, n: number) => q && where.set(q._id, { q, si, n: n + 1, section: s.name })));
  const go = (n: number) => { onClose(); act.onStep(n); };
  const canFix = !!c && auto && FIXABLE.includes(c.key) && c.ids.length > 0;
  return (
    <Drawer open={!!c} onClose={onClose} size={560} title={c?.title}>
      {c && (
        <Space orientation="vertical" size={12} style={{ width: '100%' }}>
          {c.detail && <Typography.Text type="secondary">{c.detail}</Typography.Text>}
          <Space wrap>
            {canFix && <Button type="primary" loading={act.fixing} onClick={act.onFix}>Fix automatically ({c.ids.length})</Button>}
            {c.key === 'unpublished' && <Button type="primary" loading={act.publishing} onClick={() => act.onPublishDrafts(c.ids)}>Publish all {c.ids.length}</Button>}
            {c.key === 'mix' && auto && <><Button type="primary" onClick={() => { onClose(); act.onRegenerate(); }}>Regenerate paper</Button><Button onClick={() => go(1)}>Change the mix</Button></>}
            {c.key === 'mix' && !auto && <Button onClick={() => go(1)}>Choose other questions</Button>}
            {c.key === 'time' && <Button type="primary" onClick={() => go(0)}>Change the duration</Button>}
            {c.key === 'empty' && <Button type="primary" onClick={() => go(1)}>{auto ? 'Add rules' : 'Choose questions'}</Button>}
            {c.key === 'missing' && <Button type="primary" onClick={() => (auto ? (onClose(), act.onRegenerate()) : go(1))}>{auto ? 'Regenerate paper' : 'Choose replacements'}</Button>}
          </Space>
          {c.key === 'mix' && <Typography.Text type="secondary" style={{ fontSize: 12 }}>The bank may not have enough questions at some level. Add questions at that level, or accept the paper as it is.</Typography.Text>}
          {c.ids.map((qid) => {
            const w = where.get(qid);
            const t = w?.q.translations?.en ?? Object.values(w?.q.translations ?? {})[0] as any;
            return (
              <Card key={qid} size="small">
                <Space orientation="vertical" size={6} style={{ width: '100%' }}>
                  <Space size={6} wrap>
                    <Typography.Text strong>{w ? `${w.section} · Q${w.n}` : 'Deleted question'}</Typography.Text>
                    {w && <Tag variant="filled">{w.q.difficulty}</Tag>}
                    {w && <Typography.Text type="secondary" style={{ fontSize: 12 }}>{w.q.subjectId?.name}{w.q.topicId?.name ? ` › ${w.q.topicId.name}` : ''}</Typography.Text>}
                  </Space>
                  {t?.text && <Typography.Paragraph ellipsis={{ rows: 2 }} style={{ margin: 0 }}>{String(t.text).replace(/<[^>]+>/g, '')}</Typography.Paragraph>}
                  <Space wrap>
                    {w && <Link to={`/questions?edit=${qid}`} target="_blank"><Button size="small">Edit question</Button></Link>}
                    {w && <Button size="small" icon={<SwapOutlined />} loading={act.swapping === qid} onClick={() => act.onSwap(w.si, qid)}>Swap for another</Button>}
                    {w && c.key === 'unpublished' && <Button size="small" loading={act.publishing} onClick={() => act.onPublishDrafts([qid])}>Publish</Button>}
                  </Space>
                </Space>
              </Card>
            );
          })}
          {c.ids.length > 0 && <Typography.Text type="secondary" style={{ fontSize: 12 }}>After editing a question in the other tab, come back here: the list refreshes.</Typography.Text>}
        </Space>
      )}
    </Drawer>
  );
}

/** Score, every finding with its count, and the one-click fixes. */
function QualityPanel({ q, auto, id, act }: { q?: Quality; auto: boolean; id: string; act: Act }) {
  const [open, setOpen] = useState<string>();
  const { onFix, fixing, onPublishDrafts, publishing } = act;
  if (!q) return <Card size="small" loading style={{ marginBottom: 12 }} />;
  const fixable = new Set(q.checks.filter((c) => FIXABLE.includes(c.key)).flatMap((c) => c.ids)).size;
  const drafts = q.checks.find((c) => c.key === 'unpublished')?.ids ?? [];
  const color = !q.ready ? 'var(--ant-color-error)' : q.score >= 85 ? 'var(--ant-color-success)' : q.score >= 60 ? 'var(--ant-color-warning)' : 'var(--ant-color-error)';
  return (
    <Card size="small" style={{ marginBottom: 12 }}>
      <Space align="start" size={16} style={{ width: '100%' }} wrap>
        <Progress type="circle" size={64} percent={q.score} strokeColor={color} format={(n) => <span style={{ fontSize: 16 }}>{n}</span>} aria-label={`Quality score ${q.score} of 100`} />
        <Space orientation="vertical" size={4} style={{ flex: 1, minWidth: 280 }}>
          <Space wrap>
            <Typography.Text strong><SafetyCertificateOutlined /> Paper quality</Typography.Text>
            <Tag color={q.ready ? (q.checks.some((c) => c.level === 'warning') ? 'gold' : 'green') : 'red'}>{!q.ready ? 'Cannot publish yet' : q.checks.some((c) => c.level === 'warning') ? 'Publishable, with warnings' : 'Ready'}</Tag>
          </Space>
          {!q.checks.length && <Typography.Text type="secondary">No problems found: answers look right, nothing reported, no duplicates, passages whole, every language present.</Typography.Text>}
          {q.checks.map((c) => (
            <div key={c.key} style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
              {LEVEL_ICON[c.level]}
              <span>
                <Typography.Text>{c.title}</Typography.Text>{c.ids.length > 0 && <Tag style={{ marginInlineStart: 6 }}>{c.ids.length}</Tag>}
                {c.detail && <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block' }}>{c.detail}</Typography.Text>}
              </span>
              <Button size="small" type="link" onClick={() => setOpen(c.key)}>Resolve</Button>
            </div>
          ))}
        </Space>
        <Space orientation="vertical">
          {auto && fixable > 0 && <Tooltip title="Swaps flagged questions for clean ones that fit the same rule"><Button type="primary" loading={fixing} onClick={onFix}>Fix automatically ({fixable})</Button></Tooltip>}
          {drafts.length > 0 && <Button loading={publishing} onClick={() => onPublishDrafts(drafts)}>Publish {drafts.length} draft question(s)</Button>}
        </Space>
      </Space>
      <ResolveDrawer c={q.checks.find((c) => c.key === open)} id={id} auto={auto} act={act} onClose={() => setOpen(undefined)} />
    </Card>
  );
}

/** The generated paper, with lock (keep on regenerate) and swap per question, and the quality findings on each card. */
function PaperView({ id, auto, locked, onLock, onSwap, swapping, quality }: { id: string; auto: boolean; locked: Set<string>; onLock: (qid: string) => void; onSwap: (section: number, qid: string) => void; swapping?: string; quality?: Quality }) {
  const { data, isLoading } = useGet<any>(`/admin/exams/${id}/preview`);
  const flags = new Map<string, Check[]>();
  for (const c of quality?.checks ?? []) for (const q of c.ids) if (FLAG[c.key]) flags.set(q, [...(flags.get(q) ?? []), c]);
  if (isLoading) return <Card loading />;
  if (!data?.sections?.some((s: any) => s.questionIds.length)) return <Empty description={auto ? 'No paper yet: click Generate paper.' : 'No questions yet: choose them in the Paper step.'} />;
  return (
    <>
      {data.sections.map((s: any, si: number) => (
        <div key={s._id}>
          <Divider titlePlacement="start">{s.name} · {s.questionIds.length} questions · +{s.positiveMarks} / −{s.negativeMarks}</Divider>
          {s.questionIds.map((q: any, i: number) => {
            const t = q.translations?.en ?? Object.values(q.translations ?? {})[0];
            const on = locked.has(q._id);
            const f = flags.get(q._id) ?? [];
            const worst = f.some((c) => c.level !== 'info') ? 'var(--ant-color-warning)' : undefined;
            return (
              <Card key={q._id} size="small" style={{ marginBottom: 8, borderColor: on ? 'var(--ant-color-primary)' : worst }}
                title={<Space size={6} wrap><span>Q{i + 1}</span><Tag variant="filled">{q.difficulty}</Tag><Typography.Text type="secondary" style={{ fontSize: 12 }}>{q.subjectId?.name}{q.topicId?.name ? ` › ${q.topicId.name}` : ''}{q.year ? ` · ${q.year}` : ''}</Typography.Text>
                  {f.map((c) => <Tooltip key={c.key} title={c.detail}><Tag color={c.level === 'blocker' ? 'red' : c.level === 'warning' ? 'gold' : 'default'} style={{ marginInlineEnd: 0 }}>{FLAG[c.key]}</Tag></Tooltip>)}</Space>}
                extra={<Space size={4}>
                  {auto && <Tooltip title={on ? 'Locked: kept when you regenerate' : 'Lock to keep it when you regenerate'}><Button size="small" type={on ? 'primary' : 'text'} icon={on ? <LockFilled /> : <UnlockOutlined />} aria-pressed={on} aria-label={`Lock question ${i + 1}`} onClick={() => onLock(q._id)} /></Tooltip>}
                  <Tooltip title="Replace with another question of the same difficulty and topic"><Button size="small" type="text" icon={<SwapOutlined />} loading={swapping === q._id} aria-label={`Swap question ${i + 1}`} onClick={() => onSwap(si, q._id)}>Swap</Button></Tooltip>
                </Space>}>
                <RichPreview text={t?.text} />
                {t?.options?.map((o: any) => <div key={o.key} style={{ display: 'flex', gap: 6, color: q.correctOptions.includes(o.key) ? 'var(--ant-color-success)' : undefined, fontWeight: q.correctOptions.includes(o.key) ? 600 : 400 }}>({o.key}) <RichPreview text={o.text} /></div>)}
                {q.type === 'numerical' && <Tag color="green">Answer: {q.numericalAnswer?.value} ± {q.numericalAnswer?.tolerance ?? 0}</Tag>}
              </Card>
            );
          })}
        </div>
      ))}
    </>
  );
}

/** Make one or more new drafts from an auto-pick exam: same settings and rules, fresh questions. */
export function PatternModal({ open, onClose, patternId }: { open: boolean; onClose: () => void; patternId?: string }) {
  const nav = useNavigate();
  const [form] = Form.useForm();
  const [result, setResult] = useState<any[] | null>(null);
  const count = Form.useWatch('count', form) ?? 1;
  const make = useAction((v: any) => post(`/admin/exams/${v.patternId}/series`, { title: v.title, count: v.count, start: v.count > 1 ? v.start : undefined }), { invalidate: ['/admin/exams'] });
  useEffect(() => { if (open) { form.setFieldsValue({ patternId, count: 1, start: 1, title: undefined }); setResult(null); } }, [open, patternId, form]);
  const close = () => { setResult(null); onClose(); };
  return (
    <Modal open={open} onCancel={close} title={result ? 'Mocks created as drafts' : 'New exam from a pattern'} mask={{ closable: false }}
      okText={result ? 'Done' : count > 1 ? `Create ${count} mocks` : 'Create'} confirmLoading={make.isPending}
      onOk={() => (result ? close() : form.validateFields().then((v) => make.mutate(v, {
        onSuccess: (r: any) => (r.created.length === 1 && !r.created[0].shortfalls.length ? (close(), nav(`/exams/${r.created[0]._id}`)) : setResult(r.created)),
      })))}
      cancelButtonProps={{ style: result ? { display: 'none' } : undefined }}>
      {result ? (
        <Space orientation="vertical" style={{ width: '100%' }} size={12}>
          {result.map((c: any) => (
            <Space key={c._id} orientation="vertical" size={2}>
              <Space><Link to={`/exams/${c._id}`} onClick={close}>{c.title}</Link><Tag>{c.totalQuestions} questions</Tag></Space>
              {c.shortfalls.map((s: string) => <Typography.Text key={s} type="danger" style={{ fontSize: 12 }}>{s}</Typography.Text>)}
              {c.notes.map((s: string) => <Typography.Text key={s} type="secondary" style={{ fontSize: 12 }}>{s}</Typography.Text>)}
            </Space>
          ))}
        </Space>
      ) : (
        <Form form={form} name="pattern" layout="vertical" requiredMark={false}>
          <Typography.Paragraph type="secondary">Copies the settings, sections, marking and auto-pick rules, then picks fresh questions. Each new mock avoids the questions of earlier mocks in the same category while the bank has enough.</Typography.Paragraph>
          <Form.Item name="patternId" label="Pattern (an exam that auto-picks questions)" rules={[{ required: true }]}>
            <RemoteSelect url="/admin/exams" labelKey="title" params={{ paperType: 'rule_based', limit: 200 }} placeholder="e.g. SSC CGL Tier 1 mock" />
          </Form.Item>
          <Form.Item name="title" label={count > 1 ? 'Title (a number is added: "… 1", "… 2")' : 'Title'} rules={[{ required: true }]}><Input placeholder="SSC CGL Mock" /></Form.Item>
          <Row gutter={12}>
            <Col span={12}><Form.Item name="count" label="How many"><InputNumber min={1} max={20} style={{ width: '100%' }} /></Form.Item></Col>
            {count > 1 && <Col span={12}><Form.Item name="start" label="Start numbering at"><InputNumber min={1} max={9999} style={{ width: '100%' }} /></Form.Item></Col>}
          </Row>
        </Form>
      )}
    </Modal>
  );
}

const BASICS = ['title', 'nodeId', 'examType', 'durationMin'];

/** `embed` runs the builder inside another page: it holds the exam id itself instead of the URL. */
export function ExamBuilderPage({ embed }: { embed?: { id?: string; onSaved: (id: string) => void; defaults: Record<string, any> } } = {}) {
  const params = useParams();
  const id = embed ? embed.id ?? 'new' : params.id;
  const isNew = id === 'new';
  const nav = useNavigate();
  const { message, modal } = App.useApp();
  const [form] = Form.useForm();
  const [step, setStep] = useState(isNew ? 0 : 2);
  const [locked, setLocked] = useState<Set<string>>(new Set());
  const [gen, setGen] = useState<{ shortfalls: string[]; notes: string[] } | null>(null);
  const [swapping, setSwapping] = useState<string>();
  const [pattern, setPattern] = useState(false);
  const { data: exam, refetch } = useGet<any>(isNew ? null : `/admin/exams/${id}`);
  const { data: stats } = useGet<any>(isNew ? null : `/admin/exams/${id}/stats`);
  const { data: quality } = useGet<Quality>(isNew ? null : `/admin/exams/${id}/quality`);
  const { data: cfg } = useGet<any>('/config/app');
  const paperType = Form.useWatch('paperType', form) ?? 'fixed';
  const auto = paperType === 'rule_based';
  const access = Form.useWatch('access', form);
  const visibility: string | undefined = Form.useWatch('visibility', form);
  const resultVisibility = Form.useWatch('resultVisibility', form);
  const mix: Mix | undefined = Form.useWatch('difficultyMix', form);
  const sections: any[] = Form.useWatch('sections', form) ?? [];
  const settings = Form.useWatch([], form) ?? {};

  useEffect(() => {
    if (exam) form.setFieldsValue({ ...exam, difficultyMix: exam.difficultyMix ?? {}, visibility: exam.visibility ?? 'all', confidenceMode: exam.confidenceMode ?? 'optional', resultAt: exam.resultAt && dayjs(exam.resultAt), scheduledAt: exam.scheduledAt && dayjs(exam.scheduledAt), availableUntil: exam.availableUntil && dayjs(exam.availableUntil) });
    else if (isNew) form.setFieldsValue({ examType: 'full_mock', ...PRESETS.full_mock, languages: ['en'], durationMin: 60, questionOrder: 'sequential', optionOrder: 'fixed', attemptLimit: 0, resultVisibility: 'immediate', allowSectionSwitch: true, access: 'free', visibility: 'all', confidenceMode: 'optional', difficulty: 'mixed', difficultyMix: { easy: 30, medium: 50, hard: 20 }, sections: [blankSection(1)], ...embed?.defaults });
  }, [exam, isNew, form]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = useAction((v: any) => (isNew ? post('/admin/exams', v) : patch(`/admin/exams/${id}`, v)), { invalidate: ['/admin/exams'] });
  const generate = useAction((v: { id: string; keep: string[] }) => post(`/admin/exams/${v.id}/generate`, { keep: v.keep }), { invalidate: ['/admin/exams'] });
  const swap = useAction((v: { section: number; questionId: string }) => post(`/admin/exams/${id}/swap`, v), { invalidate: ['/admin/exams'] });
  const publish = useAction(() => post(`/admin/exams/${id}/publish`), { success: 'Published', invalidate: ['/admin/exams'] });
  const fix = useAction(() => post(`/admin/exams/${id}/fix`), { invalidate: ['/admin/exams'] });
  const publishDrafts = useAction((ids: string[]) => post('/admin/questions/bulk-status', { ids, status: 'published' }), { success: 'Questions published', invalidate: ['/admin/exams', '/admin/questions'] });

  const doSwap = (section: number, questionId: string) => {
    setSwapping(questionId);
    saveAll(true)
      .then(() => swap.mutateAsync({ section, questionId }))
      .then(() => { setLocked((s) => { const n = new Set(s); n.delete(questionId); return n; }); message.success('Swapped'); refetch(); })
      .catch((e) => e?.errorFields || message.error(errorMessage(e)))
      .finally(() => setSwapping(undefined));
  };

  const runFix = () => fix.mutateAsync(undefined).then((r: any) => {
    setLocked(new Set());
    if (r.failed?.length) message.warning(`Replaced ${r.replaced}; could not replace some: ${r.failed.join('; ')}`);
    else message.success(`Replaced ${r.replaced} question(s)`);
    return refetch();
  }).catch(() => {});

  /** Publishing goes through the quality check: blockers stop it, warnings need a second click. */
  const confirmPublish = () => {
    const go = () => publish.mutateAsync(undefined).then(() => refetch());
    const list = (cs: Check[]) => <ul style={{ margin: 0, paddingLeft: 18 }}>{cs.map((c) => <li key={c.key}>{c.title}{c.ids.length ? ` (${c.ids.length})` : ''}</li>)}</ul>;
    const blockers = quality?.checks.filter((c) => c.level === 'blocker') ?? [];
    const warnings = quality?.checks.filter((c) => c.level === 'warning') ?? [];
    if (blockers.length) return modal.error({ title: 'Fix these before publishing', content: list(blockers), okText: 'Review the paper', onOk: () => setStep(2) });
    if (!warnings.length) return go();
    const fixable = new Set(warnings.filter((c) => FIXABLE.includes(c.key)).flatMap((c) => c.ids)).size;
    const m = modal.confirm({
      title: `Publish with ${warnings.length} warning(s)?`,
      content: <>{list(warnings)}<Typography.Paragraph type="secondary" style={{ marginTop: 8 }}>{exam?.paperType === 'rule_based' && fixable > 0 ? 'Fixing swaps the flagged questions for clean ones; check the result, then publish.' : 'Students see the paper as it is now.'}</Typography.Paragraph></>,
      footer: () => (
        <Space style={{ justifyContent: 'flex-end', width: '100%' }}>
          <Button onClick={() => { m.destroy(); setStep(2); }}>Review first</Button>
          {exam?.paperType === 'rule_based' && fixable > 0 && <Button type="primary" onClick={() => { m.destroy(); runFix(); }}>Fix automatically ({fixable})</Button>}
          <Button type={exam?.paperType === 'rule_based' && fixable > 0 ? 'default' : 'primary'} onClick={() => { m.destroy(); go(); }}>Publish anyway</Button>
        </Space>
      ),
    });
  };

  const body = (v: any) => ({
    ...v,
    difficultyMix: mixSum(v.difficultyMix) > 0 ? v.difficultyMix : null,
    resultAt: v.resultAt?.toISOString(), scheduledAt: v.scheduledAt?.toISOString(), availableUntil: v.availableUntil?.toISOString(),
    sections: v.sections.map((s: any) => ({ ...s, questionIds: s.questionIds ?? [], rules: s.rules ?? [] })),
  });

  /** Validate and save everything (creating the exam if new); resolves with the saved exam. */
  const saveAll = async (quiet = false) => {
    try {
      await form.validateFields();
    } catch (e: any) {
      const first = e?.errorFields?.[0]?.name?.[0];
      setStep(BASICS.includes(first) ? 0 : first === 'sections' ? 1 : step);
      message.error('Fix the highlighted fields first');
      throw e;
    }
    // all stored values, not just mounted fields: keeps a generated paper's questionIds (the server drops unknown keys)
    const saved = await save.mutateAsync(body(form.getFieldsValue(true)));
    if (!quiet) message.success('Saved');
    if (isNew) embed ? embed.onSaved(saved._id) : nav(`/exams/${saved._id}`, { replace: true });
    return saved;
  };

  const runGenerate = async (examId: string) => {
    const r: any = await generate.mutateAsync({ id: examId, keep: [...locked] });
    setGen({ shortfalls: r.shortfalls ?? [], notes: r.notes ?? [] });
    if (r.shortfalls?.length) message.warning('Generated with gaps: see the note above the paper');
    else message.success(locked.size ? `Regenerated; kept ${locked.size} locked question(s)` : 'Paper generated');
    if (!isNew) refetch();
  };

  /** Paper step → review: save, and auto-generate the first paper so there is something to review. */
  const toReview = async () => {
    const saved = await saveAll(true).catch(() => null);
    if (!saved) return;
    setStep(2);
    if (auto && !saved.totalQuestions) await runGenerate(saved._id).catch(() => undefined);
    else message.success('Saved');
  };

  const addSubjectSections = (subjects: { _id: string; name: string }[], count: number) => {
    const cur: any[] = form.getFieldValue('sections') ?? [];
    const untouched = cur.length === 1 && !cur[0].rules?.length && !cur[0].questionIds?.length && /^Section \d+$/.test(cur[0].name ?? '');
    const base = untouched ? [] : cur;
    const marks = cur[0] ?? blankSection(1);
    form.setFieldValue('sections', [...base, ...subjects.map((s) => ({
      ...blankSection(0, marks), name: s.name, subjectId: s._id, rules: [{ subjectId: s._id, difficulty: 'mixed', count }],
    }))]);
  };

  const planned = sections.map((s) => (auto ? (s?.rules ?? []).reduce((n: number, r: any) => n + (r?.count ?? 0), 0) : s?.questionIds?.length ?? 0));
  const plannedMarks = sections.reduce((m, s, i) => m + (s?.useQuestionMarks ? 0 : planned[i] * (s?.positiveMarks ?? 0)), 0);
  const moreSummary = [MODES.find((m) => m.value === settings.mode)?.label.split(' —')[0], settings.questionOrder === 'random' ? 'shuffled' : null, settings.attemptLimit ? `${settings.attemptLimit} attempt(s)` : 'unlimited attempts', settings.resultVisibility === 'scheduled' ? 'results scheduled' : null, settings.tags?.length ? `${settings.tags.length} tag(s)` : null].filter(Boolean).join(' · ');
  const mixPreset = MIX_PRESETS.find((p) => sameMix(p.mix, mix))?.label ?? 'Custom';
  const show = (n: number) => ({ display: step === n ? undefined : 'none' });

  return (
    <Space orientation="vertical" style={{ width: '100%' }} size="large">
      <Card title={<Space><Typography.Title level={4} style={{ margin: 0 }}>{isNew ? 'New exam' : exam?.title}</Typography.Title>{exam && <StatusTag s={exam.status} />}</Space>}
        extra={!isNew && (
          <Space wrap>
            {!embed && exam?.paperType === 'rule_based' && <Button icon={<CopyOutlined />} onClick={() => setPattern(true)}>Make more like this</Button>}
            {exam?.status !== 'published' && <Button type="primary" onClick={confirmPublish} loading={publish.isPending}>Publish</Button>}
          </Space>
        )}>
        {stats && stats.attempts > 0 && (
          <Row gutter={16} style={{ marginBottom: 16 }}>
            {[['Attempts', stats.attempts], ['Students', stats.students], ['Avg score', stats.avgScore?.toFixed(1)], ['Avg %', stats.avgPercentage?.toFixed(1)], ['Top score', stats.maxScore], ['Avg time (min)', (stats.avgTime / 60)?.toFixed(1)]].map(([t, v]) => (
              <Col key={t} xs={12} md={4}><Statistic title={t} value={v ?? '—'} /></Col>
            ))}
          </Row>
        )}
        {exam?.status === 'published' && <Alert style={{ marginBottom: 16 }} type="info" showIcon title="This exam is live. Edits apply to new attempts only — attempts in progress keep their snapshot." />}
        <Steps current={step} style={{ marginBottom: 24 }} onChange={isNew ? (n) => n < step && setStep(n) : setStep}
          items={[
            { title: 'Basics', content: 'Name, category, time' },
            { title: 'Paper', content: auto ? 'Auto-pick rules' : 'Chosen questions' },
            { title: 'Review & publish', content: isNew ? 'After saving' : `${exam?.totalQuestions ?? 0} questions · ${exam?.totalMarks ?? 0} marks`, disabled: isNew },
          ]} />
        <Form form={form} layout="vertical" requiredMark={false} onFinish={() => saveAll().catch(() => undefined)}>
          {/* Step 1: basics; rarely changed settings fold away */}
          <div style={show(0)}>
            <Row gutter={16}>
              <Col xs={24} md={12}><Form.Item name="title" label="Title" rules={[{ required: true }]}><Input placeholder="e.g. SSC CGL Tier 1 Mock 1" /></Form.Item></Col>
              <Col xs={24} md={12}><Form.Item name="nodeId" label="Category / target exam" rules={[{ required: true }]}><RemoteSelect url="/admin/catalog/tree" /></Form.Item></Col>
              <Col xs={24} md={8}>
                <Form.Item name="examType" label="Exam type" extra={isNew ? 'Fills the usual settings for this type.' : undefined}>
                  <Select options={EXAM_TYPES} onChange={(t) => isNew && form.setFieldsValue(PRESETS[t] ?? {})} />
                </Form.Item>
              </Col>
              <Col xs={12} md={8}><Form.Item name="durationMin" label="Duration (minutes)" rules={[{ required: true }]}><InputNumber min={1} max={600} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={8}><Form.Item name="languages" label="Languages"><Select mode="multiple" options={(cfg?.languages ?? ['en', 'hi']).map((l: string) => ({ value: l, label: l.toUpperCase() }))} /></Form.Item></Col>
            </Row>
            <Collapse size="small" items={[{
              key: 'more', forceRender: true, label: <Space><span>More settings</span><Typography.Text type="secondary" style={{ fontSize: 12 }}>{moreSummary}</Typography.Text></Space>,
              children: (
                <Row gutter={16}>
                  <Col xs={24} md={8}><Form.Item name="mode" label="Mode"><Select options={MODES} /></Form.Item></Col>
                  <Col xs={12} md={8}><Form.Item name="difficulty" label="Difficulty label (shown to students)"><Select options={['easy', 'medium', 'hard', 'mixed'].map((v) => ({ value: v, label: v }))} /></Form.Item></Col>
                  <Col xs={12} md={8}><Form.Item name="attemptLimit" label="Attempt limit (0 = unlimited)"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
                  <Col xs={12} md={8}><Form.Item name="questionOrder" label="Question order"><Select options={[{ value: 'sequential', label: 'Sequential' }, { value: 'random', label: 'Random per student' }]} /></Form.Item></Col>
                  <Col xs={12} md={8}><Form.Item name="optionOrder" label="Option order"><Select options={[{ value: 'fixed', label: 'Fixed' }, { value: 'random', label: 'Random per student' }]} /></Form.Item></Col>
                  <Col xs={12} md={8}><Form.Item name="resultVisibility" label="Results"><Select options={[{ value: 'immediate', label: 'Immediately' }, { value: 'scheduled', label: 'Scheduled' }]} /></Form.Item></Col>
                  {resultVisibility === 'scheduled' && <Col xs={12} md={8}><Form.Item name="resultAt" label="Result publish time" rules={[{ required: true }]}><DatePicker showTime style={{ width: '100%' }} /></Form.Item></Col>}
                  <Col xs={12} md={8}><Form.Item name="confidenceMode" label="Confidence tagging" extra="Students say how sure they are; results show a confidence matrix."><Select options={[{ value: 'optional', label: 'Optional' }, { value: 'required', label: 'Required (practice mode only)' }, { value: 'off', label: 'Off' }]} /></Form.Item></Col>
                  <Col xs={12} md={8}><Form.Item name="allowSectionSwitch" label="Allow section switching" valuePropName="checked"><Switch /></Form.Item></Col>
                  <Col xs={24} md={16}><Form.Item name="tags" label="Tags"><Select mode="tags" /></Form.Item></Col>
                  <Col xs={24}><Form.Item name="description" label="Description"><Input.TextArea autoSize={{ minRows: 2 }} /></Form.Item></Col>
                  <Col xs={24}><Form.Item name="instructions" label="Instructions shown before the exam"><Input.TextArea autoSize={{ minRows: 3 }} /></Form.Item></Col>
                </Row>
              ),
            }]} />
          </div>

          {/* Step 2: how the paper is made */}
          <div style={show(1)}>
            <Form.Item name="paperType" label="How are questions chosen?" extra={auto ? 'You describe the paper; it picks published questions, prefers ones not used in recent papers of this category, and spreads them across topics. Every student gets the same paper.' : 'You pick every question yourself, in order. Best for previous-year papers.'}>
              <Segmented options={[{ value: 'rule_based', label: 'Auto-pick from question bank' }, { value: 'fixed', label: 'Choose questions myself' }]} />
            </Form.Item>
            {auto && (
              <Card size="small" style={{ marginBottom: 16 }}>
                <Space orientation="vertical" style={{ width: '100%' }}>
                  <Space wrap align="center">
                    <Typography.Text strong>Difficulty mix</Typography.Text>
                    <Segmented size="small" value={mixPreset} options={[...MIX_PRESETS.map((p) => p.label), 'Custom']}
                      onChange={(l) => { const p = MIX_PRESETS.find((x) => x.label === l); if (p) form.setFieldValue('difficultyMix', p.mix ?? {}); }} />
                    {LEVELS.map((l) => <Form.Item key={l} name={['difficultyMix', l]} noStyle><InputNumber min={0} max={100} prefix={l} suffix="%" style={{ width: 130 }} /></Form.Item>)}
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>{mixSum(mix) ? (mixSum(mix) === 100 ? 'Applies to rules set to "Paper mix".' : `Adds up to ${mixSum(mix)}%: shares are scaled to 100%.`) : 'Any difficulty.'}</Typography.Text>
                  </Space>
                  <QuickSections onAdd={addSubjectSections} />
                  {settings.examType === 'daily_challenge' && <Space><Form.Item name="recurringDaily" valuePropName="checked" noStyle><Switch size="small" /></Form.Item><Typography.Text>New paper every day at midnight (daily challenge)</Typography.Text></Space>}
                </Space>
              </Card>
            )}
            <Form.List name="sections">
              {(fields, { add, remove }) => (
                <>
                  {fields.map((s, si) => (
                    <Card key={s.key} size="small" style={{ marginBottom: 12 }}
                      title={<Space><Form.Item name={[s.name, 'name']} noStyle rules={[{ required: true, message: 'Section name' }]}><Input placeholder="Section name" style={{ width: 260 }} /></Form.Item><Tag>{planned[si] ?? 0} questions</Tag></Space>}
                      extra={fields.length > 1 && <Button size="small" type="text" danger icon={<MinusCircleOutlined />} onClick={() => remove(s.name)}>Remove</Button>}>
                      <Space wrap>
                        <Form.Item name={[s.name, 'positiveMarks']} noStyle><InputNumber min={0} step={0.25} prefix="+" suffix="correct" style={{ width: 170 }} /></Form.Item>
                        <Form.Item name={[s.name, 'negativeMarks']} noStyle><InputNumber min={0} step={0.25} prefix="−" suffix="wrong" style={{ width: 170 }} /></Form.Item>
                        <Form.Item name={[s.name, 'subjectId']} noStyle><RemoteSelect url="/admin/subjects" placeholder="Section subject (for analysis)" style={{ width: 240 }} /></Form.Item>
                      </Space>
                      <Collapse size="small" ghost style={{ marginTop: 4 }} items={[{
                        key: 'x', forceRender: true, label: <Typography.Text type="secondary" style={{ fontSize: 12 }}>Section options: unanswered marks, per-question marks, partial marking, instructions</Typography.Text>,
                        children: (
                          <Row gutter={12}>
                            <Col xs={12} md={6}><Form.Item name={[s.name, 'unansweredMarks']} label="Unanswered"><InputNumber style={{ width: '100%' }} /></Form.Item></Col>
                            <Col xs={12} md={6}><Form.Item name={[s.name, 'useQuestionMarks']} label="Use each question's marks" valuePropName="checked"><Switch /></Form.Item></Col>
                            <Col xs={12} md={6}><Form.Item name={[s.name, 'partialMarking']} label="Partial marking" valuePropName="checked"><Switch /></Form.Item></Col>
                            <Col xs={24}><Form.Item name={[s.name, 'instructions']} label="Section instructions"><Input /></Form.Item></Col>
                          </Row>
                        ),
                      }]} />
                      {auto ? (
                        <Form.List name={[s.name, 'rules']}>
                          {(rules, r) => (
                            <>
                              {rules.map((rule) => <RuleRow key={rule.key} path={[s.name, 'rules', rule.name]} onRemove={() => r.remove(rule.name)} />)}
                              <Button size="small" type="dashed" icon={<PlusOutlined />} style={{ marginTop: 8 }}
                                onClick={() => r.add({ subjectId: form.getFieldValue(['sections', s.name, 'subjectId']), difficulty: 'mixed', count: 10 })}>
                                {rules.length ? 'Add rule' : 'Add rule: subject, topic, how many'}
                              </Button>
                            </>
                          )}
                        </Form.List>
                      ) : (
                        <Form.Item name={[s.name, 'questionIds']} style={{ marginTop: 8, marginBottom: 0 }}><QuestionPicker /></Form.Item>
                      )}
                    </Card>
                  ))}
                  <Button type="dashed" block icon={<PlusOutlined />} onClick={() => add(blankSection(fields.length + 1, form.getFieldValue(['sections', 0])))}>Add section</Button>
                  <Typography.Paragraph type="secondary" style={{ marginTop: 8 }}>Planned: {planned.reduce((a, b) => a + b, 0)} questions · {plannedMarks} marks</Typography.Paragraph>
                </>
              )}
            </Form.List>
          </div>

          {/* Step 3: the paper itself, then who can take it and when */}
          <div style={show(2)}>
            {!isNew && (
              <>
                <Space wrap style={{ marginBottom: 12 }}>
                  {auto && <Button type="primary" ghost loading={generate.isPending} onClick={() => saveAll(true).then((e) => runGenerate(e._id)).catch(() => undefined)}>
                    {exam?.totalQuestions ? (locked.size ? `Regenerate the rest (${locked.size} locked)` : 'Regenerate paper') : 'Generate paper'}
                  </Button>}
                  {locked.size > 0 && <Button type="link" onClick={() => setLocked(new Set())}>Unlock all</Button>}
                  <Typography.Text type="secondary">{exam?.totalQuestions ?? 0} questions · {exam?.totalMarks ?? 0} marks{exam?.generatedFor ? ` · generated ${exam.generatedFor}` : ''}</Typography.Text>
                </Space>
                {gen && (gen.shortfalls.length > 0 || gen.notes.length > 0) && (
                  <Alert style={{ marginBottom: 12 }} type={gen.shortfalls.length ? 'warning' : 'info'} showIcon closable onClose={() => setGen(null)}
                    title={gen.shortfalls.length ? 'Not enough published questions for some rules' : 'Paper generated'}
                    description={<ul style={{ margin: 0, paddingLeft: 18 }}>{[...gen.shortfalls, ...gen.notes].map((t) => <li key={t}>{t}</li>)}</ul>} />
                )}
                <QualityPanel q={quality} auto={exam?.paperType === 'rule_based'} id={id!}
                  act={{ onSwap: doSwap, swapping, onStep: setStep, onRegenerate: () => saveAll(true).then((e) => runGenerate(e._id)).catch(() => undefined), onFix: runFix, fixing: fix.isPending, onPublishDrafts: (ids) => publishDrafts.mutate(ids), publishing: publishDrafts.isPending }} />
                <PaperView id={id!} auto={auto} locked={locked} swapping={swapping} quality={quality}
                  onLock={(q) => setLocked((s) => { const n = new Set(s); if (n.has(q)) n.delete(q); else n.add(q); return n; })}
                  onSwap={doSwap} />
              </>
            )}
            <Divider titlePlacement="start">Access & schedule</Divider>
            <Row gutter={16}>
              <Col xs={12} md={6}><Form.Item name="access" label="Access"><Select options={[{ value: 'free', label: 'Free' }, { value: 'paid', label: 'Paid' }, { value: 'premium', label: 'Premium-exclusive' }]} /></Form.Item></Col>
              {access === 'paid' && <>
                <Col xs={12} md={6}><Form.Item name="priceInr" label="Price (₹)"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
                <Col xs={12} md={6}><Form.Item name="coinPrice" label="Coin price"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
              </>}
              <Col xs={24} md={12}>
                <Form.Item name="visibility" label="Where students see it" extra={VISIBILITY_HELP[visibility ?? 'all']}>
                  <Select options={[{ value: 'all', label: 'Everywhere' }, { value: 'package', label: 'Only inside packages' }, { value: 'daily_practice', label: 'Only in Daily practice' }, { value: 'tournament', label: 'Only in tournaments' }]} />
                </Form.Item>
              </Col>
              <Col xs={12} md={6}><Form.Item name="scheduledAt" label="Opens at (upcoming test)"><DatePicker showTime style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="availableUntil" label="Available until"><DatePicker showTime style={{ width: '100%' }} /></Form.Item></Col>
            </Row>
          </div>

          <Divider />
          <Space wrap>
            {step > 0 && <Button onClick={() => setStep(step - 1)}>Back</Button>}
            {step === 0 && <Button type="primary" onClick={() => form.validateFields(BASICS).then(() => setStep(1)).catch(() => undefined)}>Next: paper</Button>}
            {step === 1 && <Button type="primary" loading={save.isPending || generate.isPending} onClick={toReview}>{isNew ? (auto ? 'Save & generate paper' : 'Save & review') : 'Save & review paper'}</Button>}
            {!isNew && step !== 1 && <Button type={step === 2 ? 'primary' : 'default'} htmlType="submit" loading={save.isPending}>Save</Button>}
            {!embed && <Button type="text" onClick={() => nav('/exams')}>Back to exams</Button>}
          </Space>
        </Form>
      </Card>
      {!isNew && <PatternModal open={pattern} onClose={() => setPattern(false)} patternId={id} />}
    </Space>
  );
}
