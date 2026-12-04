import { useState } from 'react';
import { Button, Card, Col, Form, InputNumber, Popover, Row, Segmented, Space, Statistic, Switch, Tag, Typography } from 'antd';
import { useNavigate } from 'react-router-dom';
import { ResourcePage } from '../components/ResourcePage';
import { fmtDate } from '../components/common';
import { useGet } from '../api/hooks';
import { SettingsForm } from '../components/SettingsForm';

const STATUS_COLOR: Record<string, string> = { open: 'orange', triaged: 'blue', resolved: 'green', rejected: 'default' };
const CATEGORIES = [['wrong_key', 'Wrong answer key'], ['ambiguous', 'Ambiguous'], ['outdated', 'Outdated'], ['translation', 'Translation'], ['formatting', 'Formatting']];
const label = (k: string) => CATEGORIES.find(([c]) => c === k)?.[1] ?? k;

function Impact({ id }: { id: string }) {
  const { data, isLoading } = useGet<any>(`/admin/question-reports/${id}/impact`);
  return isLoading ? <span>Counting…</span> : <span>{data?.attempts ?? 0} finished attempts ({data?.rankedAttempts ?? 0} ranked) by {data?.students ?? 0} students include this question. They are not re-scored automatically.</span>;
}

/**
 * Question issue reports (F09): triage, reply, close. A "corrected" outcome needs the question edited first (Question Bank)
 * and, by default, a reviewer other than its last editor. Closing a correction answers every open report of the same kind.
 */
export function QuestionReportsPage() {
  const [status, setStatus] = useState<string>('open');
  const nav = useNavigate();
  const { data: sum } = useGet<any>('/admin/question-reports/summary');
  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
    {sum && (
      <Card title="Last 30 days">
        <Space size="large" wrap>
          <Statistic title="Reports" value={sum.total} />
          <Statistic title="Closed" value={sum.closed} />
          <Statistic title="Median time to close" value={sum.medianHoursToClose ?? '—'} suffix={sum.medianHoursToClose == null ? '' : 'h'} />
          <Statistic title={`Closed within ${sum.withinHours}h`} value={sum.closedWithinTargetRate ?? '—'} suffix={sum.closedWithinTargetRate == null ? '' : '%'} />
          <Statistic title="Oldest still open" value={sum.oldestOpenHours ?? '—'} suffix={sum.oldestOpenHours == null ? '' : 'h'} />
          <Space size={[4, 4]} wrap>{Object.entries(sum.byCategory ?? {}).map(([k, n]) => <Tag key={k}>{k.replace('_', ' ')}: {String(n)}</Tag>)}</Space>
        </Space>
      </Card>
    )}
    <ResourcePage cfg={{
      title: 'Question reports',
      description: 'Problems students reported in questions they answered. Reply is shown to the student; the note stays internal.',
      listUrl: '/admin/question-reports',
      params: status === 'all' ? {} : { status },
      updateUrl: (r: any) => `/admin/question-reports/${r._id}`,
      toolbar: <Segmented value={status} onChange={(v) => setStatus(String(v))} options={[{ value: 'open', label: 'Open' }, { value: 'triaged', label: 'Triaged' }, { value: 'resolved', label: 'Resolved' }, { value: 'rejected', label: 'Rejected' }, { value: 'all', label: 'All' }]} />,
      columns: [
        { title: 'Reported', width: 150, render: (_, r: any) => fmtDate(r.createdAt) },
        { title: 'Question', render: (_, r: any) => <Space direction="vertical" size={0}><Typography.Text>{r.question || '—'}</Typography.Text><Typography.Text type="secondary" style={{ fontSize: 12 }}>v{r.questionVersion} reported · now v{r.currentVersion ?? '?'}{r.openReportsOnQuestion > 1 ? ` · ${r.openReportsOnQuestion} open reports` : ''}</Typography.Text></Space> },
        { title: 'Problem', width: 170, render: (_, r: any) => <Space direction="vertical" size={0}><Tag>{label(r.category)}</Tag>{r.description ? <Typography.Text type="secondary" style={{ fontSize: 12 }}>{r.description}</Typography.Text> : null}</Space> },
        { title: 'Student', width: 120, render: (_, r: any) => r.userId?.name ?? '—' },
        { title: 'Status', width: 140, render: (_, r: any) => <Space direction="vertical" size={0}><Tag color={STATUS_COLOR[r.status]}>{r.status}</Tag>{r.outcome ? <Typography.Text type="secondary" style={{ fontSize: 12 }}>{r.outcome.replace('_', ' ')} · {r.reviewerId?.name ?? ''}</Typography.Text> : null}</Space> },
      ],
      rowActions: (r: any) => (
        <Space>
          <Button size="small" onClick={() => nav(`/questions?edit=${r.questionId}`)}>Open question</Button>
          <Popover trigger="click" content={<div style={{ maxWidth: 320 }}><Impact id={r._id} /></div>}><Button size="small">Impact</Button></Popover>
        </Space>
      ),
      toForm: (r: any) => ({ status: r.status === 'open' ? 'triaged' : r.status, outcome: r.outcome, response: r.response, note: r.note }),
      fields: [
        { name: 'status', label: 'Status', type: 'select', required: true, options: [{ value: 'triaged', label: 'Triaged (looking into it)' }, { value: 'resolved', label: 'Resolved' }, { value: 'rejected', label: 'Rejected' }] },
        { name: 'outcome', label: 'Outcome (when resolved)', type: 'select', options: [{ value: 'corrected', label: 'Corrected: question edited' }, { value: 'clarified', label: 'Clarified: explanation improved' }, { value: 'no_change', label: 'No change needed' }], help: '"Corrected" needs the question to be edited first, and another reviewer to approve your own edit.' },
        { name: 'response', label: 'Reply to the student', type: 'textarea', help: 'Required to resolve or reject. Sent as an in-app notification.' },
        { name: 'note', label: 'Internal note', type: 'textarea' },
      ],
    }} />
    <SettingsForm settingKey="reports" title="Report rules">
      <Row gutter={16}>
        <Col xs={12} md={6}><Form.Item name="dailyLimit" label="Reports per student per day"><InputNumber min={1} max={100} style={{ width: '100%' }} /></Form.Item></Col>
        <Col xs={12} md={10}><Form.Item name="requireSeparateReviewer" label="A correction must be approved by someone other than its editor" valuePropName="checked"><Switch /></Form.Item></Col>
      </Row>
    </SettingsForm>
    </Space>
  );
}
