import { useState } from 'react';
import { Button, Card, Drawer, Empty, Form, Input, InputNumber, Popconfirm, Select, Space, Switch, Table, Tag, Tree, Typography } from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import { del, patch, post, useAction, useGet } from '../api/hooks';
import { ImageInput, RemoteSelect } from '../components/FormFields';
import { ResourcePage } from '../components/ResourcePage';
import { yesNo } from '../components/common';

const KINDS = [
  { value: 'category', label: 'Category' }, { value: 'subcategory', label: 'Subcategory' },
  { value: 'exam_target', label: 'Target exam' }, { value: 'group', label: 'Group' },
];

export function CatalogPage() {
  const { data: tree, isLoading } = useGet<any[]>('/admin/catalog/tree');
  const [editing, setEditing] = useState<{ node?: any; parentId?: string | null } | null>(null);
  const [form] = Form.useForm();
  const save = useAction((v: any) => (editing?.node ? patch(`/admin/catalog/nodes/${editing.node._id}`, v) : post('/admin/catalog/nodes', { ...v, parentId: editing?.parentId ?? undefined })), { success: 'Saved', invalidate: ['/admin/catalog'] });
  const remove = useAction((id: string) => del(`/admin/catalog/nodes/${id}`), { success: 'Deleted', invalidate: ['/admin/catalog'] });

  const open = (node?: any, parentId?: string | null) => {
    form.resetFields();
    form.setFieldsValue(node ?? { kind: parentId ? 'subcategory' : 'category', active: true, order: 0 });
    setEditing({ node, parentId });
  };

  const toTree = (nodes: any[]): any[] => nodes.map((n) => ({
    key: n._id,
    title: (
      <Space>
        <span style={{ opacity: n.active ? 1 : 0.5 }}>{n.name}</span>
        <Tag>{KINDS.find((k) => k.value === n.kind)?.label}</Tag>
        <Button size="small" type="text" icon={<PlusOutlined />} onClick={(e) => { e.stopPropagation(); open(undefined, n._id); }} aria-label="Add child" />
        <Button size="small" type="text" icon={<EditOutlined />} onClick={(e) => { e.stopPropagation(); open(n); }} aria-label="Edit" />
        <Popconfirm title="Delete this category?" onConfirm={() => remove.mutate(n._id)}>
          <Button size="small" type="text" danger icon={<DeleteOutlined />} onClick={(e) => e.stopPropagation()} aria-label="Delete" />
        </Popconfirm>
      </Space>
    ),
    children: toTree(n.children ?? []),
  }));

  return (
    <Card title={<Typography.Title level={4} style={{ margin: 0 }}>Exam categories</Typography.Title>}
      extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => open(undefined, null)}>Add top-level category</Button>} loading={isLoading}>
      <Typography.Paragraph type="secondary">Unlimited levels: Category → Subcategory → Target exam. Exams are attached to any node and appear in every parent's listings.</Typography.Paragraph>
      {tree?.length ? <Tree treeData={toTree(tree)} defaultExpandAll blockNode selectable={false} /> : <Empty />}
      <Drawer title={editing?.node ? 'Edit category' : 'New category'} open={!!editing} onClose={() => setEditing(null)} width={460} destroyOnHidden
        extra={<Button type="primary" loading={save.isPending} onClick={() => form.submit()}>Save</Button>}>
        <Form form={form} layout="vertical" onFinish={(v) => save.mutate(v, { onSuccess: () => setEditing(null) })}>
          <Form.Item name="name" label="Name" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="kind" label="Type"><Select options={KINDS} /></Form.Item>
          {editing?.node && <Form.Item name="parentId" label="Move under" help="Leave empty for top level"><RemoteSelect url="/admin/catalog/tree" allowClear /></Form.Item>}
          <Form.Item name="description" label="Description"><Input.TextArea rows={3} /></Form.Item>
          <Form.Item name="iconUrl" label="Icon"><ImageInput /></Form.Item>
          <Form.Item name="order" label="Order"><InputNumber /></Form.Item>
          <Form.Item name="active" label="Active" valuePropName="checked"><Switch /></Form.Item>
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
