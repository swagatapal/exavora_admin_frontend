import { useEffect, useState } from 'react';
import { Checkbox, Col, Input, InputNumber, Row, Segmented, Select, Typography } from 'antd';
import { useGet } from '../api/hooks';
import { bullets, JsonImport, ListPreview, type ImportConfig, type ListReport } from './JsonImport';
import { BAND_INFO, QuestionPreview, TYPES } from './QuestionPreview';

/**
 * Paste-JSON import for the question bank. The ChatGPT prompt is built from the choices above it (subject, topic,
 * question types, languages, marks), so it only explains the types asked for and fills "defaults" in for you.
 */

type QReport = ListReport<{ question?: any }>;
type Setup = {
  mode: 'convert' | 'write'; subject?: string; topic?: string; types: string[]; langs: string[];
  difficulty?: string; band?: number; marks: number; negative: number; source?: string; year?: number; count: number;
};
const KEY = 'exvora.questionImport.setup';
const START: Setup = { mode: 'convert', types: ['single'], langs: ['en'], marks: 1, negative: 0, count: 20 };
export const LANG_NAME: Record<string, string> = { en: 'English', hi: 'Hindi', bn: 'Bengali' };

const load = (): Setup => {
  try { return { ...START, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return START; }
};

// one sample per type, used in both the prompt's format and "Insert example"
export const SAMPLE: Record<string, (hi: boolean) => object> = {
  single: (hi) => ({
    q: 'What is 20% of 150?', options: ['20', '25', '30', '35'], answer: 'C', explanation: '20% of 150 = 0.2 × 150 = 30',
    ...(hi && { hi: { q: '150 का 20% कितना है?', options: ['20', '25', '30', '35'], explanation: '150 का 20% = 0.2 × 150 = 30' } }),
  }),
  multiple: (hi) => ({
    type: 'multiple', q: 'Which of these are prime numbers?', options: ['2', '4', '5', '9'], answer: ['A', 'C'], explanation: '2 and 5 have no divisors other than 1 and themselves.',
    ...(hi && { hi: { q: 'इनमें से कौन-सी अभाज्य संख्याएँ हैं?', options: ['2', '4', '5', '9'] } }),
  }),
  numerical: (hi) => ({
    q: 'Find the value of $\\sqrt{144} + 3^2$.', answer: 21, explanation: '$\\sqrt{144} = 12$ and $3^2 = 9$, so 12 + 9 = 21',
    ...(hi && { hi: { q: '$\\sqrt{144} + 3^2$ का मान ज्ञात कीजिए।' } }),
  }),
  assertion_reason: (hi) => ({
    q: 'Choose the correct option.', assertion: 'The Sun rises in the east.', reason: 'The Earth rotates from west to east.', answer: 'A',
    ...(hi && { hi: { q: 'सही विकल्प चुनिए।', assertion: 'सूर्य पूर्व में उगता है।', reason: 'पृथ्वी पश्चिम से पूर्व की ओर घूमती है।' } }),
  }),
  match: (hi) => ({
    q: 'Match List I with List II.', left: ['Kaziranga', 'Gir', 'Sundarbans'], right: ['Asiatic lion', 'One-horned rhino', 'Bengal tiger'],
    options: ['A-II, B-I, C-III', 'A-I, B-II, C-III', 'A-III, B-I, C-II', 'A-II, B-III, C-I'], answer: 'A',
    ...(hi && { hi: { q: 'सूची I को सूची II से सुमेलित कीजिए।', left: ['काज़ीरंगा', 'गिर', 'सुंदरबन'], right: ['एशियाई शेर', 'एक सींग वाला गैंडा', 'बंगाल टाइगर'], options: ['A-II, B-I, C-III', 'A-I, B-II, C-III', 'A-III, B-I, C-II', 'A-II, B-III, C-I'] } }),
  }),
  passage: (hi) => ({
    passage: 'Ravi walks 3 km north, then 4 km east.',
    ...(hi && { hi: { passage: 'रवि 3 किमी उत्तर और फिर 4 किमी पूर्व चलता है।' } }),
    questions: [
      { q: 'How far is Ravi from his starting point?', options: ['5 km', '7 km', '1 km', '12 km'], answer: 'A', explanation: '$\\sqrt{3^2 + 4^2} = 5$',
        ...(hi && { hi: { q: 'रवि अपने आरंभ बिंदु से कितनी दूर है?', options: ['5 किमी', '7 किमी', '1 किमी', '12 किमी'] } }) },
      { q: 'What total distance did Ravi walk, in km?', answer: 7, ...(hi && { hi: { q: 'रवि कुल कितने किमी चला?' } }) },
    ],
  }),
};

// the band scale spelled out for ChatGPT, shared with the paper importer's prompt
export const BAND_RULE = `- "band": 1 to 5, how hard the question is on one scale for every exam, judged by the time a prepared student needs (not by which exam it came from). Unsure between two? pick the lower.
${BAND_INFO.map((t, i) => `  ${i + 1} = ${t}`).join('\n')}`;

export const RULE: Record<string, string> = {
  single: '- Single correct: "options" is 2 to 8 texts in order (A, B, C, …) and "answer" is the one correct letter, e.g. "B".',
  multiple: '- Multiple correct (more than one option is right): add "type": "multiple" and give every correct letter, e.g. "answer": ["A", "C"].',
  numerical: '- Numerical (the student types a number): leave "options" out; "answer" is the number, e.g. 21. Add "tolerance" (e.g. 0.01) only if a range of answers is accepted.',
  assertion_reason: '- Assertion & reason: "assertion" and "reason" texts and "q" as the instruction line. Leave "options" out: the standard four are added (A: both true and R explains A; B: both true but R does not explain A; C: A true, R false; D: A false, R true). "answer" is "A" to "D".',
  match: '- Match the following: "left" and "right" are List I and List II in order; "options" are the combinations, e.g. "A-II, B-I, C-III"; "answer" is the correct letter.',
  passage: '- Passage / comprehension: one block { "passage": "…", "questions": [ … ] } per passage; each question under it is a normal question (options with an answer letter, or a number).',
};

function useQuestionGuide() {
  const [s, setS] = useState<Setup>(load);
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(s)); }, [s]);
  const set = (p: Partial<Setup>) => setS((x) => ({ ...x, ...p }));
  const { data: subjects, isLoading } = useGet<any[]>('/admin/subjects');
  const { data: cfg } = useGet<any>('/config/app');
  const languages: string[] = cfg?.languages ?? ['en', 'hi'];
  const subject = subjects?.find((x) => x.name === s.subject);
  const topics: string[] = (subject?.topics ?? []).map((t: any) => t.name);
  const topic = topics.includes(s.topic ?? '') ? s.topic : undefined;
  const types = s.types.length ? s.types : ['single'];
  const extra = s.langs.filter((l) => l !== 'en' && languages.includes(l));
  const hi = extra.includes('hi');

  const defaults = Object.fromEntries(Object.entries({
    subject: subject?.name, topic, difficulty: s.difficulty, band: s.band, marks: s.marks, negative: s.negative, source: s.source || undefined, year: s.year || undefined,
  }).filter(([, v]) => v !== undefined && v !== ''));
  const example = { defaults, questions: types.map((t) => (s.band ? SAMPLE[t](hi) : { band: 2, ...SAMPLE[t](hi) })) };
  const allSubjects = (subjects ?? []).map((x) => `${x.name}${x.topics?.length ? `: ${x.topics.map((t: any) => t.name).join(', ')}` : ' (no topics)'}`);
  const typeNames = types.map((t) => TYPES.find((x) => x.value === t)?.label.toLowerCase()).join(', ');

  const task = s.mode === 'convert'
    ? `Turn the exam questions I paste below into JSON for my exam-prep app's question importer.`
    : `Write ${s.count} new, original ${typeNames} questions${subject ? ` on ${subject.name}${topic ? ` › ${topic}` : ''}` : ''} as JSON for my exam-prep app's question importer, at the level of Indian competitive exams.`;
  const prompt = `${task} Reply with only the JSON, no explanation.

Format:
${JSON.stringify(example, null, 2)}

Rules:
- "defaults" applies to every question: keep it exactly as given. A question may override "difficulty" (easy, medium or hard), "band", "marks", "negative", "tags" or "topic".
${subject
    ? (topic ? '' : `- "topic" on each question, copied exactly from this list (leave it out if none fits):\n${bullets(topics, '  (this subject has no topics yet: leave "topic" out)')}\n`)
    : `- "subject" and "topic" on each question, copied exactly from this list (subject: topics):\n${bullets(allSubjects, '  (no subjects yet)')}\n`}${s.difficulty ? '' : '- "difficulty" on each question: easy, medium or hard.\n'}${s.band ? '' : `${BAND_RULE}\n`}- Question types to use: ${typeNames}. Only these:
${types.map((t) => RULE[t]).join('\n')}
${s.mode === 'convert'
    ? '- Keep each question\'s wording; fix only obvious typos. Take answers from the answer key I give. If a question has no answer in my material, solve it carefully, and leave it out if you are not certain.'
    : '- Every question must have exactly one correct reading and a correct answer: solve each one yourself before writing it. No two questions alike.'}
- "explanation": a short worked solution or reason for the answer.
- Maths in LaTeX between $ signs, e.g. $\\frac{a}{b}$ (inside JSON write each backslash twice: "$\\\\frac{a}{b}$"). Tables in Markdown.
- Leave out any question that needs a diagram or picture: those are added by hand.
${extra.length
    ? extra.map((l) => `- ${LANG_NAME[l] ?? l}: every question also has "${l}": { "q", "options" (same count and order), "explanation", and "assertion"/"reason" or "left"/"right" when used }. For a passage block put "${l}": { "passage": "…" } on the block. Translate faithfully; keep numbers, letters and LaTeX unchanged.`).join('\n')
    : '- English only: no other languages.'}
- Use no other fields. At most 500 questions in one reply; if there are more, stop and I will ask you to continue.
${s.mode === 'convert' ? '\nQuestions and answer key:\n<paste the questions here>' : ''}`;

  const label = (t: string) => <Typography.Text type="secondary" style={{ fontSize: 12 }}>{t}</Typography.Text>;
  const controls = (
    <Row gutter={[12, 8]} style={{ padding: 12, border: '1px solid var(--ant-color-border-secondary)', borderRadius: 8 }}>
      <Col xs={24}>
        <Segmented value={s.mode} onChange={(mode) => set({ mode: mode as Setup['mode'] })}
          options={[{ value: 'convert', label: 'Convert questions I paste' }, { value: 'write', label: 'Write new questions' }]} />
      </Col>
      <Col xs={24} md={8}>{label('Subject')}<Select allowClear showSearch style={{ width: '100%' }} placeholder="ChatGPT picks per question" loading={isLoading} value={subject?.name}
        onChange={(v) => set({ subject: v, topic: undefined })} options={(subjects ?? []).map((x) => ({ value: x.name, label: x.name }))} /></Col>
      <Col xs={24} md={8}>{label('Topic')}<Select allowClear showSearch style={{ width: '100%' }} placeholder={subject ? 'ChatGPT picks from the list' : 'Choose a subject first'} disabled={!subject}
        value={topic} onChange={(v) => set({ topic: v })} options={topics.map((t) => ({ value: t, label: t }))} /></Col>
      <Col xs={24} md={4}>{label('Band')}<Select allowClear style={{ width: '100%' }} placeholder="ChatGPT decides" value={s.band}
        onChange={(v) => set({ band: v })} options={BAND_INFO.map((t, i) => ({ value: i + 1, label: `${i + 1} · ${t.split(' · ')[0]}`, title: t }))} /></Col>
      <Col xs={24} md={4}>{label('Difficulty')}<Select allowClear style={{ width: '100%' }} placeholder="ChatGPT decides per question" value={s.difficulty}
        onChange={(v) => set({ difficulty: v })} options={['easy', 'medium', 'hard'].map((d) => ({ value: d, label: d }))} /></Col>
      <Col xs={24}>{label('Question types (the prompt explains only these)')}<br />
        <Checkbox.Group value={types} onChange={(v) => set({ types: v as string[] })} options={TYPES.map((t) => ({ value: t.value, label: t.label }))} /></Col>
      <Col xs={24} md={8}>{label('Languages')}<br />
        <Checkbox.Group value={['en', ...extra]} onChange={(v) => set({ langs: ['en', ...(v as string[]).filter((l) => l !== 'en')] })}
          options={languages.map((l) => ({ value: l, label: LANG_NAME[l] ?? l.toUpperCase(), disabled: l === 'en' }))} /></Col>
      <Col xs={8} md={3}>{label('+ Marks')}<InputNumber min={0} step={0.25} style={{ width: '100%' }} value={s.marks} onChange={(v) => set({ marks: v ?? 1 })} /></Col>
      <Col xs={8} md={3}>{label('− Marks')}<InputNumber min={0} step={0.25} style={{ width: '100%' }} value={s.negative} onChange={(v) => set({ negative: v ?? 0 })} /></Col>
      <Col xs={8} md={3}>{label('Year')}<InputNumber min={1950} max={2100} style={{ width: '100%' }} value={s.year} onChange={(v) => set({ year: v ?? undefined })} /></Col>
      <Col xs={24} md={7}>{s.mode === 'convert'
        ? <>{label('Source')}<Input placeholder="e.g. SSC CGL 2023 Tier 1" value={s.source} onChange={(e) => set({ source: e.target.value })} /></>
        : <>{label('How many')}<InputNumber min={1} max={100} style={{ width: '100%' }} value={s.count} onChange={(v) => set({ count: v ?? 20 })} /></>}</Col>
    </Row>
  );
  return { prompt, example, loading: isLoading, controls };
}

const CFG: ImportConfig<QReport> = {
  title: 'Import questions',
  endpoint: '/admin/questions/import-json',
  listKey: 'questions',
  listErrors: false,
  intro: 'Pick the subject, types and languages under “Show ChatGPT prompt”, copy the prompt into ChatGPT with your questions, and paste its reply here. Subjects and topics must already exist. Every question is saved as a draft: check them, then publish from the list.',
  invalidate: ['/admin/questions'],
  useGuide: useQuestionGuide,
  newCount: (r) => r.summary.new,
  successText: (r) => `Imported ${r.summary.new} questions as drafts${r.summary.existing ? ` (${r.summary.existing} already in the bank were skipped)` : ''}`,
  renderPreview: (r) => <ListPreview r={r} noun="questions"
    expand={(x) => x.question && <div style={{ maxWidth: 760 }}><QuestionPreview values={x.question} langs={Object.keys(x.question.translations ?? {})} /></div>} />,
};

export const QuestionsImport = () => <JsonImport cfg={CFG} />;
