import { Card, Col, Form, Input, InputNumber, List, Popconfirm, Row, Select, Space, Switch, Table, Tabs, Tag, Typography, Button } from 'antd';
import { post, put, useAction, useGet } from '../api/hooks';
import { ResourcePage } from '../components/ResourcePage';
import { SettingsForm } from '../components/SettingsForm';
import { fmtDate, StatusTag } from '../components/common';
import { useEffect, useState } from 'react';

/** Sends the push + inbox message built from the *saved* service-down / version settings. */
function NotifyButton({ kind, label }: { kind: 'maintenance' | 'update'; label: string }) {
  const send = useAction(() => post(`/admin/settings/general/notify/${kind}`), { success: 'Notification sent to students' });
  return (
    <Popconfirm title="Send this notification to all active students?" description="It uses the last saved text." okText="Send" onConfirm={() => send.mutate(undefined)}>
      <Button size="small" loading={send.isPending}>{label}</Button>
    </Popconfirm>
  );
}

export function SettingsPage() {
  return (
    <Row gutter={[16, 16]}>
      <Col xs={24} xl={12}>
        <SettingsForm settingKey="general" title="Application">
          <Form.Item name="appName" label="App name"><Input /></Form.Item>
          <Form.Item name="supportEmail" label="Support email"><Input /></Form.Item>
          <Form.Item name="languages" label="Supported exam languages" help="ISO codes, e.g. en, hi, bn, ta"><Select mode="tags" /></Form.Item>
          <Form.Item name="maxDevices" label="Devices per student account" help="How many devices one account can be signed in on at once. A new sign-in beyond this asks the student first, then signs out the oldest device. Does not apply to admins." rules={[{ required: true }]}><InputNumber min={1} max={10} precision={0} /></Form.Item>
          <Form.Item name="maxTargets" label="Target exams per student" help="How many target exams a student can pick at once (profile setup, edit profile, 'add as target'). Students already above a lowered limit keep their exams, but cannot add more." rules={[{ required: true }]}><InputNumber min={1} max={50} precision={0} /></Form.Item>
        </SettingsForm>
        <div style={{ height: 16 }} />
        <SettingsForm settingKey="general" title="Service status" extra={<NotifyButton kind="maintenance" label="Notify students: service down" />}>
          <Form.Item name="maintenance" label="Service down" valuePropName="checked" help="Students see one 'service down' screen and cannot open anything else. Admin panel keeps working."><Switch /></Form.Item>
          <Form.Item name="maintenanceReason" label="Reason shown to students" help="Required when service is down. Also used as the notification text." rules={[{ max: 500 }]}><Input.TextArea rows={3} maxLength={500} showCount /></Form.Item>
          <Typography.Paragraph type="secondary">Save first, then use the button above to send the push notification (optional).</Typography.Paragraph>
        </SettingsForm>
        <div style={{ height: 16 }} />
        <SettingsForm settingKey="general" title="App version" extra={<NotifyButton kind="update" label="Notify students: new version" />}>
          <Space wrap>
            <Form.Item name="latestAppVersion" label="Latest version" help="Students on older versions see 'update available'." rules={[{ pattern: /^\d+(\.\d+){0,3}$/, message: 'Use 1.2.3' }]}><Input placeholder="1.2.0" /></Form.Item>
            <Form.Item name="minAppVersion" label="Minimum version (force update)" help="Older versions are blocked until they update." rules={[{ pattern: /^\d+(\.\d+){0,3}$/, message: 'Use 1.2.3' }]}><Input placeholder="1.0.0" /></Form.Item>
          </Space>
          <Form.Item name="updateNotes" label="What's new" rules={[{ max: 500 }]}><Input.TextArea rows={3} maxLength={500} showCount /></Form.Item>
          <Form.Item name="storeUrlAndroid" label="Play Store link"><Input placeholder="https://play.google.com/store/apps/details?id=…" /></Form.Item>
          <Form.Item name="storeUrlIos" label="App Store link"><Input placeholder="https://apps.apple.com/app/id…" /></Form.Item>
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

/** Master data maintained without a deploy. States feed the student profile's state picker. */
export function MastersPage() {
  const { data, isLoading } = useGet<any>('/admin/settings');
  const [states, setStates] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  useEffect(() => { if (data?.masters?.states) setStates(data.masters.states); }, [data]);
  const save = useAction((list: string[]) => put('/admin/settings/masters', { value: { ...data?.masters, states: list } }), { success: 'States saved', invalidate: ['/admin/settings'] });
  const add = () => {
    const name = draft.trim();
    if (!name || states.some((s) => s.toLowerCase() === name.toLowerCase())) return;
    setStates([...states, name]);
    setDraft('');
  };
  const move = (i: number, d: number) => {
    const next = [...states];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    setStates(next);
  };
  return (
    <Card title="Master data · States" loading={isLoading} extra={<Typography.Text type="secondary">{states.length} states / UTs</Typography.Text>}>
      <Typography.Paragraph type="secondary">Students pick their state from this list in the app (sign-up setup and Edit profile). Order here is the order shown.</Typography.Paragraph>
      <Space.Compact style={{ width: '100%', maxWidth: 420, marginBottom: 16 }}>
        <Input placeholder="Add a state or UT" value={draft} maxLength={60} onChange={(e) => setDraft(e.target.value)} onPressEnter={add} />
        <Button onClick={add} disabled={!draft.trim()}>Add</Button>
      </Space.Compact>
      <List
        bordered
        dataSource={states}
        style={{ maxWidth: 520 }}
        renderItem={(s, i) => (
          <List.Item actions={[
            <Button key="up" size="small" disabled={i === 0} onClick={() => move(i, -1)}>↑</Button>,
            <Button key="down" size="small" disabled={i === states.length - 1} onClick={() => move(i, 1)}>↓</Button>,
            <Button key="del" size="small" danger onClick={() => setStates(states.filter((_, k) => k !== i))}>Remove</Button>,
          ]}>{s}</List.Item>
        )}
      />
      <Button type="primary" style={{ marginTop: 16 }} loading={save.isPending} disabled={!states.length} onClick={() => save.mutate(states)}>Save</Button>
    </Card>
  );
}
