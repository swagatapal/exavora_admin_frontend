import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  App, Avatar, Badge, Button, Card, Col, Drawer, Empty, Form, Input, InputNumber, List, Popconfirm, Row, Segmented, Select, Space, Statistic, Switch, Table, Tag, Tooltip, Tree, Typography,
} from 'antd';
import {
  ApartmentOutlined, AimOutlined, AppstoreOutlined, BookOutlined, DeleteOutlined, EditOutlined, FolderOutlined, MinusSquareOutlined, PlusOutlined, PlusSquareOutlined, StopOutlined,
} from '@ant-design/icons';
import { del, patch, post, useAction, useGet } from '../api/hooks';
import { Field, FieldItem, ImageInput, RemoteSelect } from '../components/FormFields';
import { useAuth } from '../auth/AuthContext';
import { CatalogImport } from '../components/CatalogImport';

const KINDS = [
  { value: 'category', label: 'Category', color: 'blue', icon: <AppstoreOutlined /> },
  { value: 'subcategory', label: 'Subcategory', color: 'cyan', icon: <FolderOutlined /> },
  { value: 'exam_target', label: 'Target exam', color: 'green', icon: <AimOutlined /> },
  { value: 'group', label: 'Group', color: 'purple', icon: <ApartmentOutlined /> },
];
const kindOf = (k: string) => KINDS.find((x) => x.value === k) ?? KINDS[0];

type Node = { _id: string; name: string; kind: string; active: boolean; cascadeOff?: string | null; iconUrl?: string; order: number; parentId?: string | null; children: Node[] };
type Status = 'all' | 'active' | 'off';

/** Every node in the tree, depth first. */
const flatten = (ns: Node[]): Node[] => ns.flatMap((n) => [n, ...flatten(n.children ?? [])]);

/** Keeps nodes that match (and the path to them), so a search or filter never hides where a match lives. */
function filterTree(ns: Node[], match: (n: Node) => boolean): Node[] {
  return ns.flatMap((n) => {
    const children = filterTree(n.children ?? [], match);
    return match(n) || children.length ? [{ ...n, children }] : [];
  });
}

function Highlight({ text, q }: { text: string; q: string }) {
  const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (i < 0) return <>{text}</>;
  return <>{text.slice(0, i)}<mark style={{ padding: 0 }}>{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length)}</>;
}

export function CatalogPage() {
  const { message } = App.useApp();
  const { data: tree, isLoading } = useGet<Node[]>('/admin/catalog/tree');
  const [editing, setEditing] = useState<{ node?: Node; parent?: Node | null } | null>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<Status>('all');
  const [expanded, setExpanded] = useState<React.Key[] | null>(null); // null = everything open
  const [form] = Form.useForm();

  const save = useAction((v: any) => (editing?.node ? patch(`/admin/catalog/nodes/${editing.node._id}`, v) : post('/admin/catalog/nodes', { ...v, parentId: editing?.parent?._id ?? undefined })), { success: 'Saved', invalidate: ['/admin/catalog'] });
  const remove = useAction((id: string) => del(`/admin/catalog/nodes/${id}`), { success: 'Deleted', invalidate: ['/admin/catalog'] });
  const toggle = useAction((n: Node) => patch(`/admin/catalog/nodes/${n._id}`, { active: !n.active }), { invalidate: ['/admin/catalog'] });

  const all = useMemo(() => flatten(tree ?? []), [tree]);
  const byId = useMemo(() => new Map(all.map((n) => [n._id, n])), [all]);
  const counts = useMemo(() => ({
    category: all.filter((n) => n.kind === 'category').length,
    subcategory: all.filter((n) => n.kind === 'subcategory').length,
    exam_target: all.filter((n) => n.kind === 'exam_target').length,
    off: all.filter((n) => !n.active).length,
  }), [all]);

  const q = query.trim();
  const shown = useMemo(() => filterTree(tree ?? [], (n) =>
    (!q || n.name.toLowerCase().includes(q.toLowerCase())) && (status === 'all' || (status === 'active') === n.active)), [tree, q, status]);
  const filtering = !!q || status !== 'all';
  const allKeys = useMemo(() => flatten(shown).filter((n) => n.children?.length).map((n) => n._id), [shown]);

  const open = (node?: Node, parent?: Node | null) => {
    form.resetFields();
    form.setFieldsValue(node ?? { kind: parent ? (parent.kind === 'category' ? 'subcategory' : 'exam_target') : 'category', active: true, order: 0 });
    setEditing({ node, parent });
  };

  const flip = (n: Node) => toggle.mutate(n, {
    onSuccess: (r: any) => message.success(r.cascaded
      ? `${n.active ? 'Switched off' : 'Switched on'} “${n.name}” and ${r.cascaded} item${r.cascaded > 1 ? 's' : ''} below it`
      : `${n.active ? 'Switched off' : 'Switched on'} “${n.name}”`),
  });

  const row = (n: Node) => {
    const kind = kindOf(n.kind);
    const below = flatten(n.children ?? []);
    const activeBelow = below.filter((c) => c.active).length;
    const parentOff = !!n.parentId && byId.get(n.parentId)?.active === false;
    const sw = <Switch size="small" checked={n.active} disabled={parentOff} loading={toggle.isPending && toggle.variables?._id === n._id}
      onClick={(_, e) => e.stopPropagation()} onChange={n.active && activeBelow ? undefined : () => flip(n)} aria-label={n.active ? `Switch off ${n.name}` : `Switch on ${n.name}`} />;
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '4px 0', opacity: n.active ? 1 : 0.6 }}>
        <Avatar size={28} shape="square" src={n.iconUrl || undefined} icon={n.iconUrl ? undefined : kind.icon} style={n.iconUrl ? undefined : { background: 'transparent', color: 'inherit' }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <Space size={6} wrap>
            <Typography.Text strong={n.kind === 'category'} delete={false}><Highlight text={n.name} q={q} /></Typography.Text>
            <Tag color={kind.color} bordered={false}>{kind.label}</Tag>
            {!n.active && (n.cascadeOff
              ? <Tooltip title={`Switched off with “${byId.get(n.cascadeOff)?.name ?? 'its parent'}”. Comes back when that is switched on.`}><Tag icon={<StopOutlined />}>Off with parent</Tag></Tooltip>
              : <Tag icon={<StopOutlined />} color="default">Off</Tag>)}
            {below.length > 0 && <Typography.Text type="secondary" style={{ fontSize: 12 }}>{below.length} inside</Typography.Text>}
          </Space>
        </div>
        <Space size={2} onClick={(e) => e.stopPropagation()}>
          <Tooltip title={parentOff ? 'Switch on the parent first' : n.active ? 'Active: shown in the app' : 'Off: hidden in the app'}>
            {n.active && activeBelow ? (
              <Popconfirm title={`Switch off “${n.name}”?`} description={`This also switches off ${activeBelow} sub-categor${activeBelow > 1 ? 'ies / target exams' : 'y / target exam'} below it. Switching it on again brings them back.`}
                okText="Switch off" okButtonProps={{ danger: true }} onConfirm={() => flip(n)}>
                <span>{sw}</span>
              </Popconfirm>
            ) : <span>{sw}</span>}
          </Tooltip>
          <Tooltip title="Add inside"><Button size="small" type="text" icon={<PlusOutlined />} onClick={() => open(undefined, n)} aria-label={`Add inside ${n.name}`} /></Tooltip>
          <Tooltip title="Edit"><Button size="small" type="text" icon={<EditOutlined />} onClick={() => open(n)} aria-label={`Edit ${n.name}`} /></Tooltip>
          <Popconfirm title="Delete this category?" description={below.length ? 'Move or delete what is inside first.' : undefined} onConfirm={() => remove.mutate(n._id)}>
            <Tooltip title="Delete"><Button size="small" type="text" danger icon={<DeleteOutlined />} aria-label={`Delete ${n.name}`} /></Tooltip>
          </Popconfirm>
        </Space>
      </div>
    );
  };

  const toTree = (ns: Node[]): any[] => ns.map((n) => ({ key: n._id, title: row(n), children: toTree(n.children ?? []) }));

  return (
    <Card title={<Typography.Title level={4} style={{ margin: 0 }}>Exam categories</Typography.Title>}
      extra={<Space wrap><CatalogImport mode="categories" /><Button type="primary" icon={<PlusOutlined />} onClick={() => open(undefined, null)}>Add category</Button></Space>} loading={isLoading}>
      <Typography.Paragraph type="secondary" style={{ marginTop: 0 }}>
        Category → Subcategory → Target exam, as deep as you need. Switching a category off hides it and everything inside it from the app; switching it on brings back what it switched off.
      </Typography.Paragraph>

      <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
        {([['Categories', counts.category], ['Subcategories', counts.subcategory], ['Target exams', counts.exam_target], ['Switched off', counts.off]] as const).map(([t, v]) => (
          <Col key={t} xs={12} md={6}><Card size="small"><Statistic title={t} value={v} /></Card></Col>
        ))}
      </Row>

      <Space wrap style={{ marginBottom: 12, width: '100%', justifyContent: 'space-between' }}>
        <Space wrap>
          <Input.Search allowClear placeholder="Search categories and exams" value={query} onChange={(e) => setQuery(e.target.value)} style={{ width: 280 }} />
          <Segmented<Status> value={status} onChange={setStatus} options={[{ label: 'All', value: 'all' }, { label: 'Active', value: 'active' }, { label: `Off (${counts.off})`, value: 'off' }]} />
        </Space>
        <Space>
          <Button icon={<PlusSquareOutlined />} onClick={() => setExpanded(null)}>Expand all</Button>
          <Button icon={<MinusSquareOutlined />} onClick={() => setExpanded([])}>Collapse all</Button>
        </Space>
      </Space>

      {shown.length ? (
        <Tree treeData={toTree(shown)} blockNode selectable={false} showLine={{ showLeafIcon: false }}
          expandedKeys={filtering || expanded === null ? allKeys : expanded} onExpand={(keys) => setExpanded(keys)} />
      ) : <Empty description={filtering ? 'Nothing matches this search or filter' : 'No categories yet'} />}

      <Drawer title={editing?.node ? `Edit “${editing.node.name}”` : editing?.parent ? `Add inside “${editing.parent.name}”` : 'New top-level category'}
        open={!!editing} onClose={() => setEditing(null)} width={460} destroyOnHidden
        extra={<Button type="primary" loading={save.isPending} onClick={() => form.submit()}>Save</Button>}>
        <Form form={form} layout="vertical" onFinish={(v) => save.mutate(v, { onSuccess: () => setEditing(null) })}>
          <Form.Item name="name" label="Name" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="kind" label="Type"><Select options={KINDS.map(({ value, label }) => ({ value, label }))} /></Form.Item>
          {editing?.node && <Form.Item name="parentId" label="Move under" help="Leave empty for top level"><RemoteSelect url="/admin/catalog/tree" allowClear /></Form.Item>}
          <Form.Item name="description" label="Description"><Input.TextArea rows={3} /></Form.Item>
          <Form.Item name="iconUrl" label="Icon"><ImageInput /></Form.Item>
          <Form.Item name="order" label="Order" help="Lower numbers show first"><InputNumber /></Form.Item>
          <Form.Item name="active" label="Active" valuePropName="checked"
            help={editing?.parent?.active === false ? 'The parent is switched off, so this starts off too.' : 'Switching off also switches off everything inside.'}>
            <Switch />
          </Form.Item>
        </Form>
      </Drawer>
    </Card>
  );
}

type Topic = { _id: string; name: string; active: boolean; order: number; questionCount: number; prerequisiteIds?: string[] };
type Subject = { _id: string; name: string; active: boolean; order?: number; iconUrl?: string; nodeIds?: string[]; topics: Topic[]; questionCount: number };

const SUBJECT_FIELDS: Field[] = [
  { name: 'name', label: 'Name', required: true },
  { name: 'nodeIds', label: 'Show for categories', type: 'remoteMulti', remote: { url: '/admin/catalog/tree' }, help: 'Leave empty to show this subject for every category' },
  { name: 'iconUrl', label: 'Icon', type: 'image' },
  { name: 'order', label: 'Order', type: 'number', help: 'Lower numbers show first' },
  { name: 'active', label: 'Active', type: 'switch' },
];

/** Topics of one subject: inline rename, on/off, prerequisites, question counts that open the question bank, quick add. */
function TopicsPanel({ subject, canEdit, allTopics }: { subject: Subject; canEdit: boolean; allTopics: { label: string; value: string }[] }) {
  const nav = useNavigate();
  const [query, setQuery] = useState('');
  const [name, setName] = useState('');
  const add = useAction(() => post('/admin/topics', { subjectId: subject._id, name: name.trim(), order: subject.topics.length }), { success: 'Topic added', invalidate: ['/admin/subjects'] });
  const update = useAction(({ id, ...body }: { id: string; name?: string; active?: boolean; prerequisiteIds?: string[] }) => patch(`/admin/topics/${id}`, body), { success: 'Saved', invalidate: ['/admin/subjects'] });
  const shown = subject.topics.filter((t) => t.name.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <Space direction="vertical" style={{ width: '100%' }} size="middle">
      <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
        <Input.Search allowClear placeholder="Search topics" value={query} onChange={(e) => setQuery(e.target.value)} style={{ width: 240 }} />
        {canEdit && (
          <Space.Compact>
            <Input placeholder="New topic name" value={name} onChange={(e) => setName(e.target.value)} onPressEnter={() => name.trim() && add.mutate(undefined, { onSuccess: () => setName('') })} style={{ width: 'min(220px, 45vw)' }} />
            <Button type="primary" icon={<PlusOutlined />} disabled={!name.trim()} loading={add.isPending} onClick={() => add.mutate(undefined, { onSuccess: () => setName('') })}>Add topic</Button>
          </Space.Compact>
        )}
      </Space>
      <Table<Topic> size="middle" rowKey="_id" pagination={false} dataSource={shown} tableLayout="fixed" scroll={{ x: 720 }} sticky={{ offsetHeader: 64 }}
        locale={{ emptyText: <Empty description={query ? 'No topic matches' : 'No topics yet. Add the first one above.'} /> }}
        columns={[
          { title: '#', width: 48, render: (_, __, i) => <Typography.Text type="secondary">{i + 1}</Typography.Text> },
          {
            title: 'Topic', render: (_, t) => (
              <Typography.Text strong={t.active} type={t.active ? undefined : 'secondary'}
                ellipsis={{ tooltip: t.name }}
                editable={canEdit ? { tooltip: 'Rename', onChange: (v) => v.trim() && v.trim() !== t.name && update.mutate({ id: t._id, name: v.trim() }) } : false}>{t.name}</Typography.Text>
            ),
          },
          {
            title: 'Questions', width: 140, render: (_, t) => (
              <Tooltip title="Open these questions in the question bank">
                <Button type="link" size="small" style={{ padding: 0 }} onClick={() => nav(`/questions?subjectId=${subject._id}&topicId=${t._id}`)}>
                  <Badge color={t.questionCount ? '#16A34A' : '#D97706'} text={`${t.questionCount.toLocaleString('en-IN')} questions`} />
                </Button>
              </Tooltip>
            ),
          },
          {
            title: <Tooltip title="Concepts a student should learn first. Used by mastery, missions and adaptive practice. Cycles are rejected.">Learn first</Tooltip>, width: 240,
            render: (_, t) => (
              <Select mode="multiple" size="small" allowClear placeholder="None" style={{ width: '100%' }} disabled={!canEdit} optionFilterProp="label" maxTagCount="responsive"
                value={t.prerequisiteIds ?? []} options={allTopics.filter((o) => o.value !== t._id)} aria-label={`Prerequisites of ${t.name}`}
                onChange={(prerequisiteIds: string[]) => update.mutate({ id: t._id, prerequisiteIds })} />
            ),
          },
          { title: 'Active', width: 90, render: (_, t) => <Switch size="small" checked={t.active} disabled={!canEdit} onChange={(active) => update.mutate({ id: t._id, active })} aria-label={`Active: ${t.name}`} /> },
        ]} />
    </Space>
  );
}

export function SubjectsPage() {
  const { can } = useAuth();
  const canEdit = can('catalog.manage');
  const { data, isLoading } = useGet<Subject[]>('/admin/subjects');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Subject | null | undefined>(undefined); // undefined = closed, null = new
  const [form] = Form.useForm();
  const subjects = data ?? [];
  const selected = subjects.find((s) => s._id === selectedId) ?? subjects[0];
  const shown = subjects.filter((s) => s.name.toLowerCase().includes(query.trim().toLowerCase()));
  const totals = { subjects: subjects.length, topics: subjects.reduce((n, s) => n + s.topics.length, 0), questions: subjects.reduce((n, s) => n + s.questionCount, 0) };
  const allTopics = useMemo(() => subjects.flatMap((s) => s.topics.map((t) => ({ label: `${s.name} › ${t.name}`, value: t._id }))), [subjects]);

  const save = useAction((v: any) => (editing ? patch(`/admin/subjects/${editing._id}`, v) : post('/admin/subjects', v)), { success: 'Saved', invalidate: ['/admin/subjects'] });
  const toggle = useAction((s: Subject) => patch(`/admin/subjects/${s._id}`, { active: !s.active }), { invalidate: ['/admin/subjects'] });
  const openForm = (s: Subject | null) => {
    form.resetFields();
    form.setFieldsValue(s ? { name: s.name, nodeIds: s.nodeIds, iconUrl: s.iconUrl, order: s.order, active: s.active } : { active: true, order: subjects.length });
    setEditing(s);
  };

  return (
    <Card loading={isLoading}
      title={<Space direction="vertical" size={0}><Typography.Title level={4} style={{ margin: 0 }}>Subjects &amp; topics</Typography.Title><Typography.Text type="secondary">Pick a subject on the left to manage its topics.</Typography.Text></Space>}
      extra={canEdit && <Space wrap><CatalogImport mode="subjects" /><Button type="primary" icon={<PlusOutlined />} onClick={() => openForm(null)}>Add subject</Button></Space>}>
      <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
        {([['Subjects', totals.subjects], ['Topics', totals.topics], ['Questions (not archived)', totals.questions]] as const).map(([t, v]) => (
          <Col key={t} xs={8}><Card size="small"><Statistic title={t} value={v} /></Card></Col>
        ))}
      </Row>
      {subjects.length === 0 ? <Empty description="No subjects yet" /> : (
        <Row gutter={[16, 16]}>
          <Col xs={24} md={9} lg={7} className="ex-split-side">
            <Input.Search allowClear placeholder="Search subjects" value={query} onChange={(e) => setQuery(e.target.value)} style={{ marginBottom: 8 }} />
            <List className="ex-split-list" dataSource={shown} locale={{ emptyText: 'No subject matches' }} renderItem={(s) => {
              const active = s._id === selected?._id;
              return (
                <List.Item onClick={() => setSelectedId(s._id)} role="button" tabIndex={0} aria-pressed={active}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setSelectedId(s._id)}
                  style={{ cursor: 'pointer', padding: '10px 12px', marginBottom: 6, borderRadius: 8, border: `1px solid ${active ? 'var(--ant-color-primary)' : 'var(--ant-color-border-secondary)'}`, background: active ? 'var(--ant-color-primary-bg)' : undefined, opacity: s.active ? 1 : 0.6 }}>
                  <List.Item.Meta
                    avatar={<Avatar shape="square" src={s.iconUrl || undefined} icon={!s.iconUrl && <BookOutlined />} />}
                    title={<Space size={6}>{s.name}{!s.active && <Tag>Off</Tag>}</Space>}
                    description={`${s.topics.length} topics · ${s.questionCount.toLocaleString('en-IN')} questions`} />
                </List.Item>
              );
            }} />
          </Col>
          <Col xs={24} md={15} lg={17}>
            {selected && (
              <Card size="small"
                title={<Space><Avatar shape="square" src={selected.iconUrl || undefined} icon={!selected.iconUrl && <BookOutlined />} /><Typography.Text strong style={{ fontSize: 16 }}>{selected.name}</Typography.Text>
                  <Tag>{selected.topics.length} topics</Tag><Tag color="green">{selected.questionCount.toLocaleString('en-IN')} questions</Tag></Space>}
                extra={canEdit && (
                  <Space>
                    <Tooltip title={selected.active ? 'Active: shown to students' : 'Off: hidden from students'}>
                      <Switch checked={selected.active} onChange={() => toggle.mutate(selected)} aria-label={`Active: ${selected.name}`} />
                    </Tooltip>
                    <Button icon={<EditOutlined />} onClick={() => openForm(selected)}>Edit subject</Button>
                  </Space>
                )}>
                <TopicsPanel key={selected._id} subject={selected} canEdit={canEdit} allTopics={allTopics} />
              </Card>
            )}
          </Col>
        </Row>
      )}
      <Drawer title={editing ? `Edit "${editing.name}"` : 'New subject'} width={480} open={editing !== undefined} onClose={() => setEditing(undefined)} destroyOnHidden
        extra={<Button type="primary" loading={save.isPending} onClick={() => form.submit()}>Save</Button>}>
        <Form form={form} layout="vertical" onFinish={(v) => save.mutate(v, { onSuccess: (r: any) => { setEditing(undefined); if (r?._id) setSelectedId(r._id); } })}>
          {SUBJECT_FIELDS.map((f) => <FieldItem key={f.name} f={f} />)}
        </Form>
      </Drawer>
    </Card>
  );
}
