import { useMemo } from 'react';
import { Col, Row, Space, Statistic, Table, Tag, Tree, Typography } from 'antd';
import { useGet } from '../api/hooks';
import { bullets, JsonImport, useCategoryPaths, type ImportConfig, type ImportResult } from './JsonImport';

type Mode = 'categories' | 'subjects';
type Status = 'new' | 'exists' | 'link';
type NodeView = { name: string; kind: string; status: Status; active: boolean; children: NodeView[] };
type SubjectView = { name: string; status: Status; showFor: string[]; addedShowFor: string[]; topics: { name: string; status: Status }[] };
type Result = ImportResult & {
  categories: NodeView[]; subjects: SubjectView[];
  summary: { categories: { new: number; existing: number }; subjects: { new: number; existing: number; linked: number }; topics: { new: number; existing: number } };
};

const KIND_LABEL: Record<string, string> = { category: 'Category', subcategory: 'Subcategory', exam_target: 'Target exam', group: 'Group' };
const STATUS_TAG: Record<Status, React.ReactNode> = {
  new: <Tag color="green">New</Tag>,
  exists: <Tag>Exists</Tag>,
  link: <Tag color="blue">Link added</Tag>,
};

const CATEGORY_EXAMPLE = {
  categories: [
    { name: 'Defence', kind: 'category', children: [
      { name: 'Army', kind: 'subcategory', children: [{ name: 'Agniveer GD', kind: 'exam_target' }, { name: 'Agniveer Technical', kind: 'exam_target' }] },
      { name: 'Navy', kind: 'subcategory', children: [{ name: 'Agniveer SSR', kind: 'exam_target' }] },
    ] },
  ],
};

const SUBJECT_EXAMPLE = {
  subjects: [
    { name: 'Mathematics', showFor: ['Defence > Army > Agniveer GD', 'Defence > Army > Agniveer Technical'], topics: ['Number System', 'Percentage', 'Profit and Loss'] },
    { name: 'General Knowledge', topics: ['Indian History', 'Geography'] },
  ],
};

const categoryPrompt = (existing: string[]) => `I run an exam-preparation app. Build the exam CATEGORY TREE for the topic below as JSON for my admin importer. Reply with only the JSON, no explanation. Do not include subjects or topics: they have a separate importer.

Format:
${JSON.stringify(CATEGORY_EXAMPLE, null, 2)}

Structure:
- A tree of exam groupings, as deep as the real world needs: category > subcategory > ... > exam_target. Example: Defence > Army > Agniveer GD.
- "kind" is one of: category (top level), subcategory (any middle level), exam_target (the actual exam a student prepares for, always a leaf), group (only to bundle related items that are not an exam level).
- Put a real, separately-conducted exam as an exam_target (for example "SSC CGL", "NDA"), never as a category. Do not invent exams: list only exams that exist.

Rules:
- Names are short and in Title Case, no numbering, no year or notification number. At most 80 characters. Every name needs at least one English letter or digit.
- No two items with the same name under the same parent.
- To add under a category that already exists, repeat its exact name and full path from this list (they are reused, never duplicated):
${bullets(existing, '  (none yet)')}
- Optional fields: "order" (whole number, lower shows first), "active" (true/false), "description" (short plain text). Use no other fields.

Topic to cover:
<write here, e.g. "all central government defence recruitment exams in India" or "state police constable exams">`;

const subjectPrompt = (targets: string[], subjects: string[]) => `I run an exam-preparation app. Build the SUBJECTS and TOPICS for the exam(s) below as JSON for my admin importer. Reply with only the JSON, no explanation. Do not include categories: they are already created.

Format:
${JSON.stringify(SUBJECT_EXAMPLE, null, 2)}

Structure:
- "subjects" is a flat list. Each subject has "topics": the chapters or syllabus topics students study under it, in syllabus order.
- "showFor" lists the exams this subject belongs to. Each entry is the full path of a category from the list below, joined with " > ", copied exactly. Leave "showFor" out only for a subject every exam needs.
- A subject used by several exams appears once, with all of those exams in its "showFor".
- Base subjects and topics on the official syllabus of each exam. Do not invent topics.

Rules:
- Names are short and in Title Case, no numbering. Subject names up to 80 characters, topic names up to 100.
- List each subject only once, with all its topics inside it. A topic is a text string, or { "name": "...", "order": 1 }.
- Subjects that already exist (reuse the exact name; only new topics and new "showFor" links are added, nothing is changed or duplicated):
${bullets(subjects, '  (none yet)')}
- Optional fields: "order" (whole number, lower shows first), "active" (true/false). Use no other fields.

Exams you can use in "showFor" (exact paths):
${bullets(targets, '  (none yet: create the categories first)')}

Exam(s) to cover:
<write here, e.g. "Agniveer GD and Agniveer Technical" or paste the official syllabus>`;

const toTree = (nodes: NodeView[], prefix = ''): any[] => nodes.map((n, i) => ({
  key: `${prefix}${i}`,
  title: <Space size={4} wrap><Typography.Text>{n.name}</Typography.Text>{n.kind && <Tag variant="filled">{KIND_LABEL[n.kind] ?? n.kind}</Tag>}{STATUS_TAG[n.status]}{!n.active && <Tag color="orange">Off</Tag>}</Space>,
  children: toTree(n.children, `${prefix}${i}-`),
}));

function Preview({ r, mode }: { r: Result; mode: Mode }) {
  const s = r.summary;
  const tree = useMemo(() => toTree(r.categories), [r]);
  const exist = (n: number) => <Typography.Text type="secondary" style={{ fontSize: 13 }}>{n ? ` · ${n} exist` : ''}</Typography.Text>;
  return (
    <>
      <Row gutter={[12, 12]}>
        {mode === 'categories'
          ? <Col xs={24}><Statistic title="New categories" value={s.categories.new} suffix={exist(s.categories.existing)} /></Col>
          : <>
            <Col xs={8}><Statistic title="New subjects" value={s.subjects.new} suffix={exist(s.subjects.existing)} /></Col>
            <Col xs={8}><Statistic title="Subjects linked" value={s.subjects.linked} /></Col>
            <Col xs={8}><Statistic title="New topics" value={s.topics.new} suffix={exist(s.topics.existing)} /></Col>
          </>}
      </Row>
      {mode === 'categories'
        ? <div style={{ maxHeight: 360, overflow: 'auto', marginTop: 12 }}><Tree treeData={tree} defaultExpandAll selectable={false} blockNode /></div>
        : (
          <Table<SubjectView> size="small" rowKey="name" style={{ marginTop: 12 }} dataSource={r.subjects} pagination={r.subjects.length > 10 ? { pageSize: 10 } : false}
            expandable={{ rowExpandable: (x) => x.topics.length > 0, expandedRowRender: (x) => <Space size={[4, 6]} wrap>{x.topics.map((t) => <Tag key={t.name} color={t.status === 'new' ? 'green' : undefined}>{t.name}</Tag>)}</Space> }}
            columns={[
              { title: 'Subject', render: (_, x) => <Space size={4}>{x.name}{STATUS_TAG[x.status]}</Space> },
              { title: 'Show for', render: (_, x) => x.showFor.length
                ? <Space size={[4, 4]} wrap>{x.showFor.map((p) => <Tag key={p} color={x.addedShowFor.includes(p) ? 'blue' : undefined}>{p}</Tag>)}</Space>
                : <Typography.Text type="secondary">{x.status === 'new' ? 'Every category' : 'Unchanged'}</Typography.Text> },
              { title: 'Topics', width: 170, render: (_, x) => {
                const n = x.topics.filter((t) => t.status === 'new').length;
                return x.topics.length ? <Typography.Text>{n} new{x.topics.length - n ? <Typography.Text type="secondary"> · {x.topics.length - n} exist</Typography.Text> : ''}</Typography.Text> : <Typography.Text type="secondary">None</Typography.Text>;
              } },
            ]} />
        )}
    </>
  );
}

const config = (mode: Mode): ImportConfig<Result> => ({
  title: mode === 'categories' ? 'Import categories and exams' : 'Import subjects and topics',
  endpoint: '/admin/catalog/import',
  intro: mode === 'categories'
    ? 'Ask ChatGPT for the category tree (category > subcategory > target exam) with the prompt, paste its reply here and press Preview.'
    : 'Create the categories first. Then ask ChatGPT for the subjects and topics of an exam with the prompt (it lists your exams and subjects), paste its reply here and press Preview.',
  useGuide: () => {
    const { paths, loading } = useCategoryPaths(mode === 'subjects');
    const { data: subs, isLoading } = useGet<{ name: string }[]>(mode === 'subjects' ? '/admin/subjects' : null);
    return mode === 'categories'
      ? { prompt: categoryPrompt(paths), example: CATEGORY_EXAMPLE, loading }
      : { prompt: subjectPrompt(paths, (subs ?? []).map((x) => x.name)), example: SUBJECT_EXAMPLE, loading: loading || isLoading };
  },
  newCount: (r) => r.summary.categories.new + r.summary.subjects.new + r.summary.subjects.linked + r.summary.topics.new,
  successText: ({ summary: s }) => mode === 'categories'
    ? `Imported ${s.categories.new} categories`
    : `Imported ${s.subjects.new} subjects and ${s.topics.new} topics${s.subjects.linked ? `, linked ${s.subjects.linked} subjects` : ''}`,
  renderPreview: (r) => <Preview r={r} mode={mode} />,
  invalidate: ['/admin/catalog', '/admin/subjects'],
});
const CONFIGS = { categories: config('categories'), subjects: config('subjects') };

export function CatalogImport({ mode }: { mode: Mode }) {
  return <JsonImport cfg={CONFIGS[mode]} />;
}
