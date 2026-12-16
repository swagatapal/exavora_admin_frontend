import { useMemo } from 'react';
import { Col, Row, Space, Statistic, Table, Tabs, Tag, Tree, Typography } from 'antd';
import { bullets, JsonImport, useCategoryPaths, type ImportConfig, type ImportResult } from './JsonImport';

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

const EXAMPLE = {
  categories: [
    { name: 'Defence', kind: 'category', children: [
      { name: 'Army', kind: 'subcategory', children: [{ name: 'Agniveer GD', kind: 'exam_target' }, { name: 'Agniveer Technical', kind: 'exam_target' }] },
    ] },
  ],
  subjects: [
    { name: 'Mathematics', showFor: ['Defence > Army > Agniveer GD', 'Defence > Army > Agniveer Technical'], topics: ['Number System', 'Percentage', 'Profit and Loss'] },
    { name: 'General Knowledge', topics: ['Indian History', 'Geography'] },
  ],
};

const prompt = (existing: string[]) => `Convert the syllabus below into JSON for my exam app's categories and subjects importer. Reply with only the JSON, no explanation.

Format:
${JSON.stringify(EXAMPLE, null, 2)}

Rules:
- "kind" is one of: category, subcategory, exam_target, group. Usually category > subcategory > exam_target.
- Names are short and in Title Case, with no numbering. At most 80 characters (topics: 100). Every category name needs at least one English letter or digit.
- No two categories with the same name under the same parent. List each subject only once and put all of its topics in it.
- "showFor" lists the categories (usually exam_target) the subject belongs to, as the full path joined with " > ". Leave "showFor" out to show the subject for every category.
- To add under a category that already exists, repeat its exact name and path from this list:
${bullets(existing, '  (none yet)')}
- Optional fields: "order" (whole number, lower shows first), "active" (true/false), "description" (categories only). Use no other fields.

Syllabus:
<paste the syllabus or exam list here>`;

const toTree = (nodes: NodeView[], prefix = ''): any[] => nodes.map((n, i) => ({
  key: `${prefix}${i}`,
  title: <Space size={4} wrap><Typography.Text>{n.name}</Typography.Text>{n.kind && <Tag variant="filled">{KIND_LABEL[n.kind] ?? n.kind}</Tag>}{STATUS_TAG[n.status]}{!n.active && <Tag color="orange">Off</Tag>}</Space>,
  children: toTree(n.children, `${prefix}${i}-`),
}));

function Preview({ r }: { r: Result }) {
  const s = r.summary;
  const tree = useMemo(() => toTree(r.categories), [r]);
  const exist = (n: number) => <Typography.Text type="secondary" style={{ fontSize: 13 }}>{n ? ` · ${n} exist` : ''}</Typography.Text>;
  return (
    <>
      <Row gutter={[12, 12]}>
        <Col xs={12} md={6}><Statistic title="New categories" value={s.categories.new} suffix={exist(s.categories.existing)} /></Col>
        <Col xs={12} md={6}><Statistic title="New subjects" value={s.subjects.new} suffix={exist(s.subjects.existing)} /></Col>
        <Col xs={12} md={6}><Statistic title="Subjects linked" value={s.subjects.linked} /></Col>
        <Col xs={12} md={6}><Statistic title="New topics" value={s.topics.new} suffix={exist(s.topics.existing)} /></Col>
      </Row>
      <Tabs size="small" key={tree.length ? 'c' : 's'} defaultActiveKey={tree.length ? 'c' : 's'} items={[
        { key: 'c', label: `Categories (${s.categories.new + s.categories.existing})`, disabled: !tree.length,
          children: <div style={{ maxHeight: 360, overflow: 'auto' }}><Tree treeData={tree} defaultExpandAll selectable={false} blockNode /></div> },
        { key: 's', label: `Subjects (${r.subjects.length})`, disabled: !r.subjects.length,
          children: (
            <Table<SubjectView> size="small" rowKey="name" dataSource={r.subjects} pagination={r.subjects.length > 10 ? { pageSize: 10 } : false}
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
          ) },
      ]} />
    </>
  );
}

const CATALOG: ImportConfig<Result> = {
  title: 'Import categories, subjects and topics',
  endpoint: '/admin/catalog/import',
  intro: 'Ask ChatGPT for the JSON with the prompt (it lists your existing categories), paste its reply here and press Preview.',
  useGuide: () => {
    const { paths, loading } = useCategoryPaths();
    return { prompt: prompt(paths), example: EXAMPLE, loading };
  },
  newCount: (r) => r.summary.categories.new + r.summary.subjects.new + r.summary.subjects.linked + r.summary.topics.new,
  successText: ({ summary: s }) => `Imported ${s.categories.new} categories, ${s.subjects.new} subjects, ${s.topics.new} topics${s.subjects.linked ? ` and linked ${s.subjects.linked} subjects` : ''}`,
  renderPreview: (r) => <Preview r={r} />,
  invalidate: ['/admin/catalog', '/admin/subjects'],
};

export function CatalogImport() {
  return <JsonImport cfg={CATALOG} />;
}
