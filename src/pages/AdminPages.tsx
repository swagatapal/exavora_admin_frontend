import { Card, Col, Form, Input, InputNumber, Row, Select, Space, Switch, Table, Tabs, Tag, Typography, Button } from 'antd';
import { useGet } from '../api/hooks';
import { ResourcePage } from '../components/ResourcePage';
import { SettingsForm } from '../components/SettingsForm';
import { fmtDate, StatusTag } from '../components/common';
import { useState } from 'react';

export function SettingsPage() {
  return (
    <Row gutter={[16, 16]}>
      <Col xs={24} xl={12}>
        <SettingsForm settingKey="general" title="Application">
          <Form.Item name="appName" label="App name"><Input /></Form.Item>
          <Form.Item name="supportEmail" label="Support email"><Input /></Form.Item>
          <Form.Item name="languages" label="Supported exam languages" help="ISO codes, e.g. en, hi, bn, ta"><Select mode="tags" /></Form.Item>
          <Space>
            <Form.Item name="minAppVersion" label="Minimum app version (force update)"><Input /></Form.Item>
            <Form.Item name="latestAppVersion" label="Latest app version"><Input /></Form.Item>
          </Space>
          <Form.Item name="maintenance" label="Maintenance mode" valuePropName="checked"><Switch /></Form.Item>
        </SettingsForm>
      </Col>
      <Col xs={24} xl={12}>
        <SettingsForm settingKey="grades" title="Grades" extra={<Typography.Text type="secondary">Percentage bands, labels and coin rewards</Typography.Text>}>
          <Form.List name="list">{(items, { add, remove }) => (<>
            {items.map((it) => (
              <Space key={it.key} wrap>
                <Form.Item name={[it.name, 'min']} label="From %" rules={[{ required: true }]}><InputNumber min={0} max={100} /></Form.Item>
                <Form.Item name={[it.name, 'label']} label="Grade" rules={[{ required: true }]}><Input /></Form.Item>
                <Form.Item name={[it.name, 'coins']} label="Coins"><InputNumber min={0} /></Form.Item>
                <Button size="small" danger onClick={() => remove(it.name)}>Remove</Button>
              </Space>
            ))}
            <Button type="dashed" onClick={() => add({ min: 50, label: '', coins: 0 })} style={{ marginBottom: 16 }}>Add band</Button>
          </>)}</Form.List>
        </SettingsForm>
      </Col>
    </Row>
  );
}

export function AdminsPage() {
  const { data: perms } = useGet<string[]>('/admin/permissions');
  const permOptions = [{ value: '*', label: 'Everything (super admin)' }, ...(perms ?? []).map((p) => ({ value: p, label: p }))];
  return (
    <Tabs items={[
      {
        key: 'admins', label: 'Admins', children: (
          <ResourcePage cfg={{
            title: 'Admin users', listUrl: '/admin/admins', createUrl: '/admin/admins',
            columns: [
              { title: 'Name', dataIndex: 'name' }, { title: 'Email', dataIndex: 'email' }, { title: 'Role', render: (_, a: any) => <Tag color="purple">{a.adminRoleId?.name}</Tag> },
              { title: 'Status', dataIndex: 'status', render: (s) => <StatusTag s={s} /> }, { title: 'Created', render: (_, a: any) => fmtDate(a.createdAt) },
            ],
            fields: [
              { name: 'name', label: 'Name', required: true }, { name: 'email', label: 'Email', required: true, hideOnEdit: true },
              { name: 'password', label: 'Password', type: 'password', required: true, hideOnEdit: true },
              { name: 'roleId', label: 'Role', type: 'remote', required: true, remote: { url: '/admin/roles' } },
              { name: 'status', label: 'Status', type: 'select', hideOnEdit: false, options: [{ value: 'active', label: 'active' }, { value: 'blocked', label: 'blocked' }] },
            ],
            toForm: (a: any) => ({ ...a, roleId: a.adminRoleId?._id }),
            toPayload: (v, editing) => (editing ? { name: v.name, roleId: v.roleId, status: v.status } : { name: v.name, email: v.email, password: v.password, roleId: v.roleId }),
          }} />
        ),
      },
      {
        key: 'roles', label: 'Roles & permissions', children: (
          <ResourcePage cfg={{
            title: 'Roles', listUrl: '/admin/roles', createUrl: '/admin/roles', deleteUrl: (r: any) => `/admin/roles/${r._id}`,
            columns: [
              { title: 'Role', render: (_, r: any) => <Space>{r.name}{r.system && <Tag>system</Tag>}</Space> },
              { title: 'Permissions', render: (_, r: any) => r.permissions.map((p: string) => <Tag key={p}>{p}</Tag>) },
            ],
            fields: [{ name: 'name', label: 'Name', required: true }, { name: 'description', label: 'Description' }, { name: 'permissions', label: 'Permissions', type: 'multiselect', options: permOptions }],
          }} />
        ),
      },
    ]} />
  );
}

export function AuditPage() {
  const [page, setPage] = useState(1);
  const { data, isLoading } = useGet<any>('/admin/audit-logs', { page, limit: 30 });
  return (
    <Card title={<Typography.Title level={4} style={{ margin: 0 }}>Audit log</Typography.Title>}>
      <Table rowKey="_id" loading={isLoading} dataSource={data?.items ?? []} scroll={{ x: true }} pagination={{ current: page, total: data?.total, pageSize: 30, onChange: setPage }}
        expandable={{ expandedRowRender: (l: any) => <pre style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{JSON.stringify(l.data, null, 2)}</pre> }}
        columns={[
          { title: 'When', render: (_, l: any) => fmtDate(l.createdAt) }, { title: 'Admin', render: (_, l: any) => l.actorId?.email },
          { title: 'Action', dataIndex: 'action', render: (a) => <Tag>{a}</Tag> }, { title: 'Path', dataIndex: 'path' }, { title: 'IP', dataIndex: 'ip' },
        ]} />
    </Card>
  );
}
