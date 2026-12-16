import { useState } from 'react';
import { Alert, Button, Card, Col, Drawer, Form, Input, List, Radio, Row, Select, Space, Switch, Table, Tabs, Tag, Typography } from 'antd';
import { patch, post, put, useAction, useGet } from '../api/hooks';
import { api, API_URL } from '../api/client';
import { RemoteSelect, StudentSelect } from '../components/FormFields';
import { ResourcePage } from '../components/ResourcePage';
import { DecksImport } from '../components/SectionImports';
import { fmtDate, StatusTag, yesNo } from '../components/common';

export function NotificationsPage() {
  const [form] = Form.useForm();
  const audience = Form.useWatch(['audience', 'type'], form) ?? 'all';
  const inApp = Form.useWatch('inApp', form);
  const send = useAction((v: any) => post('/admin/notifications/send', v), {});
  const [result, setResult] = useState<number | null>(null);
  return (
    <Card title={<Typography.Title level={4} style={{ margin: 0 }}>Send notification</Typography.Title>} style={{ maxWidth: 760 }}>
      <Form form={form} layout="vertical" initialValues={{ audience: { type: 'all' }, category: 'promotional', push: true, inApp: false }}
        onFinish={(v) => send.mutate(v, { onSuccess: (r: any) => { setResult(r.delivered); form.resetFields(['title', 'body']); } })}>
        <Form.Item name={['audience', 'type']} label="Audience">
          <Radio.Group options={[{ value: 'all', label: 'All students' }, { value: 'node', label: 'Target exam' }, { value: 'plan', label: 'Plan' }, { value: 'users', label: 'Specific students' }]} />
        </Form.Item>
        {audience === 'node' && <Form.Item name={['audience', 'nodeId']} label="Students preparing for" rules={[{ required: true }]}><RemoteSelect url="/admin/catalog/tree" /></Form.Item>}
        {audience === 'plan' && <Form.Item name={['audience', 'planCode']} label="Active subscribers of" rules={[{ required: true }]}><RemoteSelect url="/admin/plans" valueKey="code" /></Form.Item>}
        {audience === 'users' && <Form.Item name={['audience', 'userIds']} label="Students" rules={[{ required: true }]}><StudentSelect multiple /></Form.Item>}
        <Form.Item name="category" label="Category" help="Promotional and reminder messages respect each student's preferences; important ones always deliver.">
          <Select options={[{ value: 'promotional', label: 'Promotional (new packages, offers)' }, { value: 'reminder', label: 'Reminder' }, { value: 'important', label: 'Important (account / exam)' }]} />
        </Form.Item>
        <Form.Item name="title" label="Title" rules={[{ required: true, max: 120 }]}><Input /></Form.Item>
        <Form.Item name="body" label="Message" rules={[{ required: true, max: 500 }]}><Input.TextArea rows={3} /></Form.Item>
        <Form.Item name={['data', 'route']} label="Open screen on tap (optional)" help="e.g. /packages, /exams/<id>"><Input /></Form.Item>
        <Space size="large">
          <Form.Item name="push" label="Push notification" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item name="inApp" label="Save in in-app inbox" valuePropName="checked"><Switch /></Form.Item>
        </Space>
        {!inApp && <Alert type="info" showIcon style={{ marginBottom: 16 }} message="Push-only messages are not stored in the database." />}
        <Button type="primary" htmlType="submit" loading={send.isPending}>Send</Button>
        {result !== null && <Alert style={{ marginTop: 16 }} type="success" message={`Delivered to ${result} student(s)`} />}
      </Form>
    </Card>
  );
}

function TicketDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const { data } = useGet<any>(`/admin/support/tickets/${id}`);
  const [text, setText] = useState('');
  const reply = useAction(() => post(`/admin/support/tickets/${id}/reply`, { text }), { success: 'Reply sent', invalidate: ['/admin/support'] });
  const setStatus = useAction((status: string) => patch(`/admin/support/tickets/${id}`, { status }), { success: 'Updated', invalidate: ['/admin/support'] });
  return (
    <Drawer open onClose={onClose} width={Math.min(640, window.innerWidth)} title={data?.subject}
      extra={<Select value={data?.status} style={{ width: 140 }} onChange={(s) => setStatus.mutate(s)} options={['open', 'in_progress', 'resolved', 'closed'].map((v) => ({ value: v, label: v.replace('_', ' ') }))} />}>
      {data && <>
        <Typography.Paragraph type="secondary">{data.userId?.name} · {data.userId?.email} · {data.userId?.phone ?? ''} · <Tag>{data.category}</Tag>{data.orderRef && <> · Order <Typography.Text code copyable>{data.orderRef}</Typography.Text></>}</Typography.Paragraph>
        <List dataSource={data.messages} renderItem={(m: any) => (
          <List.Item style={{ justifyContent: m.author === 'admin' ? 'flex-end' : 'flex-start', border: 0 }}>
            <Card size="small" style={{ maxWidth: '80%', background: m.author === 'admin' ? 'rgba(55,48,163,0.08)' : undefined }}>
              <div style={{ whiteSpace: 'pre-wrap' }}>{m.text}</div>
              {(m.attachments ?? []).map((u: string) => (
                <a key={u} href={u.startsWith('/') ? API_URL.replace(/\/api\/v1$/, '') + u : u} target="_blank" rel="noreferrer" style={{ display: 'block', marginTop: 6 }}>View attachment</a>
              ))}
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>{m.author} · {fmtDate(m.at)}</Typography.Text>
            </Card>
          </List.Item>
        )} />
        <Input.TextArea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a reply…" />
        <Button type="primary" style={{ marginTop: 8 }} disabled={!text.trim()} loading={reply.isPending} onClick={() => reply.mutate(undefined, { onSuccess: () => setText('') })}>Reply</Button>
      </>}
    </Drawer>
  );
}

export function SupportPage() {
  const [filters, setFilters] = useState<Record<string, any>>({ status: 'open' });
  const [open, setOpen] = useState<string | null>(null);
  const { data, isLoading } = useGet<any>('/admin/support/tickets', { ...filters, limit: 50 });
  return (
    <Card title={<Typography.Title level={4} style={{ margin: 0 }}>Support tickets</Typography.Title>}>
      <Space style={{ marginBottom: 16 }} wrap>
        <Select value={filters.status} allowClear placeholder="Status" style={{ width: 140 }} onChange={(status) => setFilters({ ...filters, status })} options={['open', 'in_progress', 'resolved', 'closed'].map((v) => ({ value: v, label: v.replace('_', ' ') }))} />
        <Select allowClear placeholder="Category" style={{ width: 150 }} onChange={(category) => setFilters({ ...filters, category })} options={['complaint', 'feedback', 'payment', 'technical', 'content', 'other'].map((v) => ({ value: v, label: v }))} />
      </Space>
      <Table rowKey="_id" loading={isLoading} dataSource={data?.items ?? []} onRow={(t: any) => ({ onClick: () => setOpen(t._id), style: { cursor: 'pointer' } })} columns={[
        { title: 'Subject', dataIndex: 'subject' }, { title: 'Student', render: (_, t: any) => t.userId?.email }, { title: 'Category', dataIndex: 'category', render: (c) => <Tag>{c}</Tag> },
        { title: 'Status', dataIndex: 'status', render: (s) => <StatusTag s={s} /> }, { title: 'Updated', render: (_, t: any) => fmtDate(t.updatedAt) },
      ]} />
      {open && <TicketDrawer id={open} onClose={() => setOpen(null)} />}
    </Card>
  );
}

function PagesEditor() {
  const { data } = useGet<any[]>('/admin/cms/pages');
  const [slug, setSlug] = useState<string>('terms');
  const page = data?.find((p) => p.slug === slug);
  const save = useAction((v: any) => put(`/admin/cms/pages/${slug}`, v), { success: 'Page saved', invalidate: ['/admin/cms'] });
  return (
    <Card loading={!data}>
      <Row gutter={16}>
        <Col xs={24} md={6}>
          <List dataSource={data ?? []} renderItem={(p: any) => <List.Item style={{ cursor: 'pointer', fontWeight: p.slug === slug ? 600 : 400 }} onClick={() => setSlug(p.slug)}>{p.title}</List.Item>} />
          <Input.Search placeholder="new-page-slug" enterButton="Add" onSearch={(s) => s && setSlug(s.toLowerCase())} />
        </Col>
        <Col xs={24} md={18}>
          <Form layout="vertical" key={slug + (page?.updatedAt ?? '')} initialValues={page ?? { title: '', content: '' }} onFinish={(v) => save.mutate(v)}>
            <Form.Item name="title" label="Title" rules={[{ required: true }]}><Input /></Form.Item>
            <Form.Item name="content" label="Content (Markdown)"><Input.TextArea rows={18} /></Form.Item>
            <Space>
              <Button type="primary" htmlType="submit" loading={save.isPending}>Save /{slug}</Button>
              {(slug === 'privacy' || slug === 'terms') && <Button href={slug === 'privacy' ? '/privacy-policy' : '/terms-and-conditions'} target="_blank">View {slug === 'privacy' ? 'privacy policy' : 'terms'}</Button>}
            </Space>
          </Form>
        </Col>
      </Row>
    </Card>
  );
}

export function CmsPage() {
  return (
    <Tabs items={[
      {
        key: 'banners', label: 'Banners', children: (
          <ResourcePage cfg={{
            title: 'Banners', listUrl: '/admin/cms/banners', createUrl: '/admin/cms/banners', deleteUrl: (r: any) => `/admin/cms/banners/${r._id}`,
            columns: [
              { title: 'Banner', render: (_, b: any) => <Space><img src={b.imageUrl} alt="" style={{ height: 40, borderRadius: 6 }} />{b.title}</Space> },
              { title: 'Placement', dataIndex: 'placement' }, { title: 'Link', dataIndex: 'link' }, { title: 'Window', render: (_, b: any) => `${fmtDate(b.startsAt)} → ${fmtDate(b.endsAt)}` }, { title: 'Active', dataIndex: 'active', render: yesNo },
            ],
            fields: [
              { name: 'title', label: 'Title', required: true }, { name: 'imageUrl', label: 'Image', type: 'image', required: true }, { name: 'link', label: 'Link (deep link or URL)' },
              { name: 'placement', label: 'Placement', type: 'select', options: [{ value: 'home', label: 'Home' }, { value: 'packages', label: 'Packages' }, { value: 'discovery', label: 'Discovery' }] },
              { name: 'startsAt', label: 'Starts', type: 'date' }, { name: 'endsAt', label: 'Ends', type: 'date' }, { name: 'order', label: 'Order', type: 'number' }, { name: 'active', label: 'Active', type: 'switch' },
            ],
          }} />
        ),
      },
      {
        key: 'faqs', label: 'FAQs', children: (
          <ResourcePage cfg={{
            title: 'FAQs', listUrl: '/admin/cms/faqs', createUrl: '/admin/cms/faqs', deleteUrl: (r: any) => `/admin/cms/faqs/${r._id}`,
            columns: [{ title: 'Question', dataIndex: 'question' }, { title: 'Category', dataIndex: 'category' }, { title: 'Active', dataIndex: 'active', render: yesNo }],
            fields: [{ name: 'question', label: 'Question', required: true }, { name: 'answer', label: 'Answer', type: 'textarea', required: true }, { name: 'category', label: 'Category' }, { name: 'order', label: 'Order', type: 'number' }, { name: 'active', label: 'Active', type: 'switch' }],
          }} />
        ),
      },
      { key: 'pages', label: 'Pages (terms, privacy…)', children: <PagesEditor /> },
    ]} />
  );
}

export function FlashcardsPage() {
  return (
    <ResourcePage cfg={{
      title: 'Flashcard decks', description: 'Topic-wise revision cards (premium feature).', listUrl: '/admin/flashcards', createUrl: '/admin/flashcards',
      deleteUrl: (r: any) => `/admin/flashcards/${r._id}`, deleteLabel: 'Deactivate', drawerWidth: 760, toolbar: <DecksImport />,
      columns: [{ title: 'Deck', dataIndex: 'title' }, { title: 'Subject', render: (_, d: any) => d.subjectId?.name }, { title: 'Active', dataIndex: 'active', render: yesNo }],
      fields: [
        { name: 'title', label: 'Title', required: true }, { name: 'description', label: 'Description', type: 'textarea' },
        { name: 'nodeIds', label: 'Categories (empty = all)', type: 'remoteMulti', remote: { url: '/admin/catalog/tree' } },
        { name: 'subjectId', label: 'Subject', type: 'remote', remote: { url: '/admin/subjects' } },
        { name: 'cards', label: 'Cards', type: 'list', fields: [{ name: 'front', label: 'Front (formula / question)', type: 'textarea', required: true }, { name: 'back', label: 'Back (answer)', type: 'textarea', required: true }] },
        { name: 'active', label: 'Active', type: 'switch' },
      ],
      loadRow: (d: any) => api.get(`/admin/flashcards/${d._id}`).then((r) => r.data),
      toForm: (d: any) => ({ ...d, subjectId: d.subjectId?._id ?? d.subjectId }),
    }} />
  );
}
