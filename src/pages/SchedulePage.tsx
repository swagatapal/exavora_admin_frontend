import { useState } from 'react';
import { App, Button, Drawer, Form, FormInstance, Result, Tabs, Tag } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import dayjs, { Dayjs } from 'dayjs';
import { api, errorMessage } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { fmtDate } from '../components/common';
import { ResourcePage } from '../components/ResourcePage';
import { ExamBuilderPage } from './ExamBuilder';

type Kind = 'daily' | 'tournament';
const EXAM_DEFAULTS: Record<Kind, Record<string, any>> = {
  daily: { examType: 'practice', mode: 'practice', visibility: 'daily_practice' },
  tournament: { visibility: 'tournament' },
};
const EXAMS = { url: '/admin/exams', labelKey: 'title', params: { status: 'published', limit: 200 } };

/** Daily practice and tournaments: both scheduled on a calendar, with exams built without leaving the page. */
export function SchedulePage() {
  const { can } = useAuth();
  const { message } = App.useApp();
  const [builder, setBuilder] = useState<{ kind: Kind; form: FormInstance; examId?: string } | null>(null);

  /** Closing the builder picks the new exam in the form underneath, if it was published. */
  const closeBuilder = async () => {
    const b = builder!;
    setBuilder(null);
    if (!b.examId) return;
    try {
      const { data } = await api.get(`/admin/exams/${b.examId}`);
      if (data.status !== 'published') return void message.warning(`"${data.title}" is saved as a draft, so it was not selected. Publish it from Exams, then pick it here.`);
      if (b.kind === 'daily') {
        b.form.setFieldsValue({ examId: b.examId, title: b.form.getFieldValue('title') || data.title });
      } else {
        b.form.setFieldValue('examIds', [...(b.form.getFieldValue('examIds') ?? []), b.examId]);
      }
    } catch (e) {
      message.error(errorMessage(e));
    }
  };

  const newExam = (kind: Kind) => (form: FormInstance) => can('exams.manage') && (
    <Form.Item>
      <Button block type="dashed" icon={<PlusOutlined />} onClick={() => setBuilder({ kind, form })}>Create a new exam</Button>
    </Form.Item>
  );

  const daily = (
    <ResourcePage cfg={{
      title: 'Daily practice challenges', itemName: 'challenge',
      description: 'Click a date to schedule. Shown on students’ home screens. A category reaches every exam inside it; leave categories empty for everyone. Every-day challenges are only in the table.',
      listUrl: '/admin/daily-practice', drawerWidth: 640, permission: 'exams.manage', createLabel: 'New challenge',
      formExtra: newExam('daily'),
      calendar: { covers: (d: any, day: Dayjs) => d.date === day.format('YYYY-MM-DD'), label: (d: any) => (d.active ? d.title : `${d.title} (off)`), newValues: (day) => ({ date: day, active: true }) },
      columns: [
        { title: 'Title', dataIndex: 'title' },
        { title: 'Test', render: (_, d: any) => d.examId?.title ?? '—' },
        { title: 'Categories', render: (_, d: any) => (d.nodeIds?.length ? d.nodeIds.map((n: any) => <Tag key={n._id}>{n.name}</Tag>) : <Tag color="green">Everyone</Tag>) },
        { title: 'Date', render: (_, d: any) => d.date ?? <Tag color="blue">Every day</Tag> },
        { title: 'Coins', dataIndex: 'coins' },
        { title: 'Active', render: (_, d: any) => (d.active ? <Tag color="green">yes</Tag> : <Tag>no</Tag>) },
      ],
      fields: [
        { name: 'title', label: 'Title', required: true },
        { name: 'description', label: 'Description', type: 'textarea' },
        { name: 'examId', label: 'Test', type: 'remote', required: true, help: 'Any published test works. To keep it out of Explore, search and Home, set the test to "Only in Daily practice" (and Free).', remote: EXAMS },
        { name: 'nodeIds', label: 'Categories (empty = everyone)', type: 'remoteMulti', remote: { url: '/admin/catalog/tree' } },
        { name: 'date', label: 'Date (empty = every day)', type: 'day', span: 'half' },
        { name: 'coins', label: 'Coins on completion', type: 'number', min: 0, span: 'half' },
        { name: 'order', label: 'Order', type: 'number', span: 'half' },
        { name: 'active', label: 'Active', type: 'switch', span: 'half' },
      ],
      toForm: (d: any) => ({ ...d, examId: d.examId?._id ?? d.examId, nodeIds: (d.nodeIds ?? []).map((n: any) => n._id ?? n) }),
    }} />
  );

  const tournaments = (
    <ResourcePage cfg={{
      title: 'Tournaments', description: 'Click a date to schedule a tournament starting that day.',
      listUrl: '/admin/competitions', createUrl: '/admin/competitions', deleteUrl: (r: any) => `/admin/competitions/${r._id}`, deleteLabel: 'Deactivate', drawerWidth: 640, createLabel: 'New tournament',
      newValues: { rewards: [], active: true },
      formExtra: newExam('tournament'),
      calendar: {
        covers: (c: any, day: Dayjs) => !day.isBefore(dayjs(c.startAt), 'day') && !day.isAfter(dayjs(c.endAt), 'day'),
        label: (c: any) => (c.active === false ? `${c.title} (off)` : c.title),
        newValues: (day) => ({ startAt: day.startOf('day'), endAt: day.endOf('day') }),
      },
      columns: [
        { title: 'Title', dataIndex: 'title' }, { title: 'Starts', render: (_, c: any) => fmtDate(c.startAt) }, { title: 'Ends', render: (_, c: any) => fmtDate(c.endAt) },
        { title: 'Exams', render: (_, c: any) => c.examIds.length }, { title: 'Rewards', render: (_, c: any) => c.rewards.map((r: any) => `#${r.rankFrom}-${r.rankTo}: ${r.coins}`).join(', ') },
        { title: 'Settled', render: (_, c: any) => (c.settledAt ? fmtDate(c.settledAt) : <Tag>pending</Tag>) },
      ],
      fields: [
        { name: 'title', label: 'Title', required: true }, { name: 'description', label: 'Description', type: 'textarea' },
        { name: 'nodeId', label: 'Category', type: 'remote', remote: { url: '/admin/catalog/tree' } },
        { name: 'examIds', label: 'Exams', type: 'remoteMulti', required: true, help: 'Only a first attempt submitted inside the window is ranked, so use new tests. Set them to "Only in tournaments" to hide them elsewhere until the start.', remote: EXAMS },
        { name: 'startAt', label: 'Starts', type: 'date', required: true }, { name: 'endAt', label: 'Ends', type: 'date', required: true },
        { name: 'rewards', label: 'Rewards', type: 'list', fields: [{ name: 'rankFrom', label: 'From', type: 'number', required: true, min: 1 }, { name: 'rankTo', label: 'To', type: 'number', required: true, min: 1 }, { name: 'coins', label: 'Coins', type: 'number', required: true, min: 0 }] },
        { name: 'active', label: 'Active', type: 'switch' },
      ],
    }} />
  );

  const tabs = [
    ...(can('exams.manage') ? [{ key: 'daily', label: 'Daily practice', children: daily }] : []),
    ...(can('leaderboards.manage') ? [{ key: 'tournaments', label: 'Tournaments', children: tournaments }] : []),
  ];
  if (!tabs.length) return <Result status="403" title="You don't have access to this page" />;

  return (
    <>
      <Tabs items={tabs} />
      {/* outside the ResourcePage form: a nested antd form would submit the outer one too */}
      <Drawer title="Create exam" width="90%" open={!!builder} onClose={closeBuilder} destroyOnHidden zIndex={1001}>
        {builder && <ExamBuilderPage embed={{ id: builder.examId, defaults: EXAM_DEFAULTS[builder.kind], onSaved: (examId) => setBuilder((b) => b && { ...b, examId }) }} />}
      </Drawer>
    </>
  );
}
