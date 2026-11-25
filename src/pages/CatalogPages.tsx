import { useMemo, useState } from 'react';
import {
  App, Avatar, Button, Card, Col, Drawer, Empty, Form, Input, InputNumber, Popconfirm, Row, Segmented, Select, Space, Statistic, Switch, Table, Tag, Tooltip, Tree, Typography,
} from 'antd';
import {
  ApartmentOutlined, AimOutlined, AppstoreOutlined, DeleteOutlined, EditOutlined, FolderOutlined, MinusSquareOutlined, PlusOutlined, PlusSquareOutlined, StopOutlined,
} from '@ant-design/icons';
import { del, patch, post, useAction, useGet } from '../api/hooks';
import { ImageInput, RemoteSelect } from '../components/FormFields';
import { ResourcePage } from '../components/ResourcePage';
import { yesNo } from '../components/common';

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
      extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => open(undefined, null)}>Add category</Button>} loading={isLoading}>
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

function TopicsTable({ subject }: { subject: any }) {
  const [name, setName] = useState('');
  const add = useAction(() => post('/admin/topics', { subjectId: subject._id, name }), { success: 'Topic added', invalidate: ['/admin/subjects'] });
  const toggle = useAction((t: any) => patch(`/admin/topics/${t._id}`, { active: !t.active }), { invalidate: ['/admin/subjects'] });
  return (
    <Space direction="vertical" style={{ width: '100%' }}>
      <Table size="small" rowKey="_id" pagination={false} dataSource={subject.topics} columns={[
        { title: 'Topic', dataIndex: 'name' },
        { title: 'Active', render: (_, t: any) => <Switch size="small" checked={t.active} onChange={() => toggle.mutate(t)} /> },
      ]} />
      <Space.Compact style={{ maxWidth: 420 }}>
        <Input placeholder="New topic" value={name} onChange={(e) => setName(e.target.value)} />
        <Button disabled={!name.trim()} loading={add.isPending} onClick={() => add.mutate(undefined, { onSuccess: () => setName('') })}>Add topic</Button>
      </Space.Compact>
    </Space>
  );
}

export function SubjectsPage() {
  return (
    <ResourcePage cfg={{
      title: 'Subjects', description: 'Expand a subject to manage its topics.', listUrl: '/admin/subjects', createUrl: '/admin/subjects',
      permission: 'catalog.manage',
      columns: [
        { title: 'Subject', dataIndex: 'name', render: (n: string, r: any) => <details><summary style={{ cursor: 'pointer' }}>{n} <Tag>{r.topics?.length ?? 0} topics</Tag></summary><TopicsTable subject={r} /></details> },
        { title: 'Active', dataIndex: 'active', render: yesNo },
      ],
      fields: [
        { name: 'name', label: 'Name', required: true },
        { name: 'nodeIds', label: 'Show for categories (empty = all)', type: 'remoteMulti', remote: { url: '/admin/catalog/tree' } },
        { name: 'iconUrl', label: 'Icon', type: 'image' },
        { name: 'order', label: 'Order', type: 'number' },
        { name: 'active', label: 'Active', type: 'switch' },
      ],
      toForm: (r: any) => ({ ...r, topics: undefined }),
      toPayload: ({ topics: _t, _id, __v, createdAt, updatedAt, ...v }: any) => v,
    }} />
  );
}
