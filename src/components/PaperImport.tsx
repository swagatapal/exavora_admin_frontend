import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Checkbox, Col, Descriptions, Input, Row, Select, Table, Typography } from 'antd';
import { useGet } from '../api/hooks';
import { bullets, JsonImport, ListPreview, useCategoryPaths, type ImportConfig, type ListReport } from './JsonImport';
import { QuestionPreview } from './QuestionPreview';
import { BAND_RULE, LANG_NAME, RULE, SAMPLE } from './QuestionImport';

/**
 * A whole previous-year paper in one paste: the exam, its sections in order and every question. Questions already in
 * the bank are reused; new ones are saved as drafts. The paper is checked and opened in Review & publish.
 */

type PReport = ListReport<{ question?: any }> & {
  examId?: string;
  paper?: { title?: string; category?: string; durationMin?: number; totalQuestions: number; totalMarks: number; sections: { name: string; questions: number; marking: string }[] };
};
type Setup = { category?: string; type: string; langs: string[]; source?: string };
const KEY = 'exvora.paperImport.setup';
const START: Setup = { type: 'pyq', langs: ['en'] };
const load = (): Setup => { try { return { ...START, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return START; } };
const TYPES = [{ value: 'pyq', label: 'Previous-year paper' }, { value: 'full_mock', label: 'Full-length mock' }, { value: 'sectional', label: 'Section-wise' }, { value: 'grand_mock', label: 'Grand mock' }];

function usePaperGuide() {
  const [s, setS] = useState<Setup>(load);
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(s)); }, [s]);
  const set = (p: Partial<Setup>) => setS((x) => ({ ...x, ...p }));
  const { data: subjects, isLoading } = useGet<any[]>('/admin/subjects');
  const { data: cfg } = useGet<any>('/config/app');
  const { paths, loading } = useCategoryPaths(true);
  const languages: string[] = cfg?.languages ?? ['en', 'hi'];
  const extra = s.langs.filter((l) => l !== 'en' && languages.includes(l));
  const hi = extra.includes('hi');
  const subjectList = (subjects ?? []).map((x) => `${x.name}${x.topics?.length ? `: ${x.topics.map((t: any) => t.name).join(', ')}` : ' (no topics)'}`);
  const [maths, english] = [subjects?.[0]?.name ?? 'Maths', subjects?.[1]?.name ?? 'English'];

  const example = {
    exam: { title: 'SSC CGL 2023 Tier 1 (14 July, Shift 1)', category: s.category ?? paths[0] ?? 'SSC > CGL', type: s.type, duration: 60, languages: ['en', ...extra] },
    defaults: { year: 2023, source: s.source || 'SSC CGL 2023 Tier 1' },
    sections: [
      { name: 'Quantitative Aptitude', subject: maths, marks: 2, negative: 0.5, questions: [{ ...SAMPLE.single(hi), difficulty: 'easy', band: 1 }, { ...SAMPLE.numerical(hi), difficulty: 'medium', band: 2 }] },
      { name: 'English Comprehension', subject: english, marks: 2, negative: 0.5, questions: [SAMPLE.passage(hi)] },
    ],
  };
  const prompt = `Turn the exam paper I paste below into JSON for my exam-prep app's paper importer. Reply with only the JSON, no explanation.

Format:
${JSON.stringify(example, null, 2)}

Rules:
- "exam.title": the paper's name with year, date and shift, e.g. "SSC CGL 2023 Tier 1 (14 July, Shift 1)".
${s.category ? `- "exam.category": exactly "${s.category}".` : `- "exam.category": copied exactly from this list:\n${bullets(paths, '  (no categories yet)')}`}
- "exam.type": "${s.type}". "exam.duration": the paper's time in minutes. "exam.languages": ${JSON.stringify(['en', ...extra])}.
- "defaults": the year and source of the paper${s.source ? ` (source exactly "${s.source}")` : ''}; they apply to every question.
- One section per part of the paper, in the paper's order. "subject" copied exactly from this list (subject: topics), and "marks" / "negative" as that section's marking:
${bullets(subjectList, '  (no subjects yet)')}
- Every question of the paper, in the paper's order and with its wording; fix only obvious typos. Never leave a question out and never add one.
- "topic" on each question, copied exactly from its subject's topics above (leave it out if none fits). "difficulty" on each: easy, medium or hard.
${BAND_RULE}
- Answers from the official answer key I give. If a question has no answer in my material, solve it carefully; if you are not certain, still include it and add "tags": ["check answer"].
- A question that needs a figure: keep it, describe the figure in words if you can, and add "tags": ["needs image"] so it is completed by hand.
- Question shapes:
${Object.values(RULE).join('\n')}
- "explanation": a short worked solution or reason for the answer.
- Maths in LaTeX between $ signs, e.g. $\\frac{a}{b}$ (inside JSON write each backslash twice: "$\\\\frac{a}{b}$"). Tables in Markdown.
${extra.length
    ? extra.map((l) => `- ${LANG_NAME[l] ?? l}: every question also has "${l}": { "q", "options" (same count and order), "explanation", and "assertion"/"reason" or "left"/"right" when used }; a passage block has "${l}": { "passage": "…" }. Translate faithfully if the paper is not bilingual; keep numbers, letters and LaTeX unchanged.`).join('\n')
    : '- English only: no other languages.'}
- Use no other fields. At most 500 questions; if the paper is longer, stop and I will ask you to continue.

Paper and answer key:
<paste the paper here>`;

  const label = (t: string) => <Typography.Text type="secondary" style={{ fontSize: 12 }}>{t}</Typography.Text>;
  const controls = (
    <Row gutter={[12, 8]} style={{ padding: 12, border: '1px solid var(--ant-color-border-secondary)', borderRadius: 8 }}>
      <Col xs={24} md={10}>{label('Category')}<Select allowClear showSearch style={{ width: '100%' }} placeholder="ChatGPT picks from the list" loading={loading} value={s.category}
        onChange={(v) => set({ category: v })} options={paths.map((p) => ({ value: p, label: p }))} /></Col>
      <Col xs={12} md={6}>{label('Exam type')}<Select style={{ width: '100%' }} value={s.type} onChange={(v) => set({ type: v })} options={TYPES} /></Col>
      <Col xs={12} md={8}>{label('Source (on every question)')}<Input placeholder="e.g. SSC CGL 2023 Tier 1" value={s.source} onChange={(e) => set({ source: e.target.value })} /></Col>
      <Col xs={24}>{label('Languages')}<br />
        <Checkbox.Group value={['en', ...extra]} onChange={(v) => set({ langs: ['en', ...(v as string[]).filter((l) => l !== 'en')] })}
          options={languages.map((l) => ({ value: l, label: LANG_NAME[l] ?? l.toUpperCase(), disabled: l === 'en' }))} /></Col>
    </Row>
  );
  return { prompt, example, loading: isLoading || loading, controls };
}

function PaperSummary({ p }: { p: NonNullable<PReport['paper']> }) {
  return (
    <Card size="small" title="The paper">
      <Descriptions size="small" column={{ xs: 1, md: 4 }} items={[
        { label: 'Title', children: p.title ?? '—' }, { label: 'Category', children: p.category ?? '—' },
        { label: 'Questions', children: `${p.totalQuestions} · ${p.totalMarks} marks` }, { label: 'Duration', children: Number.isFinite(p.durationMin) ? `${p.durationMin} min` : '—' },
      ]} />
      <Table size="small" rowKey="name" pagination={false} dataSource={p.sections} style={{ marginTop: 8 }}
        columns={[{ title: 'Section', dataIndex: 'name' }, { title: 'Questions', dataIndex: 'questions' }, { title: 'Marking', dataIndex: 'marking' }]} />
    </Card>
  );
}

const BASE: ImportConfig<PReport> = {
  title: 'Import a paper',
  button: 'Import paper (JSON)',
  endpoint: '/admin/exams/import-json',
  listErrors: true,
  intro: 'For a previous-year paper (or any fixed paper): copy the prompt under “Show ChatGPT prompt” into ChatGPT with the paper and its answer key, and paste the reply here. Questions already in the bank are reused; new ones are saved as drafts. The exam opens in Review & publish, where the quality check lists what to look at before it goes live.',
  invalidate: ['/admin/exams', '/admin/questions'],
  useGuide: usePaperGuide,
  newCount: (r) => (r.errors.length ? 0 : 1),
  successText: (r) => `Paper imported: ${r.paper?.totalQuestions ?? 0} questions (${r.summary.new} new as drafts, ${r.summary.existing} from the bank)`,
  renderPreview: (r) => (
    <>
      {r.paper && <PaperSummary p={r.paper} />}
      <ListPreview r={r} noun="questions" existing="From the bank (reused)"
        expand={(x) => x.question && <div style={{ maxWidth: 760 }}><QuestionPreview values={x.question} langs={Object.keys(x.question.translations ?? {})} /></div>} />
    </>
  ),
};

export function PaperImport() {
  const nav = useNavigate();
  const cfg = useMemo<ImportConfig<PReport>>(() => ({ ...BASE, onImported: (r) => r.examId && nav(`/exams/${r.examId}`) }), [nav]);
  return <JsonImport cfg={cfg} />;
}
