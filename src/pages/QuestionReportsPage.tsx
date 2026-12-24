import { useState } from 'react';
import { Button, Card, Col, Form, InputNumber, Popover, Row, Segmented, Select, Space, Statistic, Switch, Tag, Typography } from 'antd';
import { useNavigate } from 'react-router-dom';
import { ResourcePage } from '../components/ResourcePage';
import { fmtDate } from '../components/common';
import { post, useAction, useGet } from '../api/hooks';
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
const REV_COLOR: Record<string, string> = { proposed: 'blue', applying: 'orange', applied: 'green', cancelled: 'default' };

function RevisionPreview({ id }: { id: string }) {
  const { data, isLoading } = useGet<any>(`/admin/evaluation-revisions/${id}/preview`);
  if (isLoading) return <Typography.Text type="secondary">Checking…</Typography.Text>;
  return <Typography.Text>{data?.affected} official results contain this question; {data?.changed} would change ({data?.improved} up, {data?.worsened} down). Nothing is written until you apply.</Typography.Text>;
}

/**
 * Re-scoring (F09), allowed only when the correction policy says so. One person proposes, another applies. Students see a revised result next
 * to their official one; official results, ranks and coins never change.
 */
function Rescoring() {
  const inv = { invalidate: ['/admin/evaluation-revisions'] };
  const apply = useAction((id: string) => post(`/admin/evaluation-revisions/${id}/apply`, {}), { success: 'Applied; affected students notified', ...inv });
  const cancel = useAction((id: string) => post(`/admin/evaluation-revisions/${id}/cancel`, {}), { success: 'Cancelled', ...inv });
  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <ResourcePage cfg={{
        title: 'Re-scoring',
        description: 'Fix how one question was scored after results are out. A different person must apply what you propose. Official results, ranks and coins stay as they were; students get a revised result beside them, with your reason.',
        listUrl: '/admin/evaluation-revisions',
        createLabel: 'Propose re-score',
        columns: [
          { title: 'Question', render: (_, r: any) => <Typography.Text code>{String(r.questionId).slice(-6)}</Typography.Text>, width: 110 },
          { title: 'Change', render: (_, r: any) => (r.action === 'credit_all' ? 'Credit everyone' : `New key: ${r.numericalAnswer ? r.numericalAnswer.value : (r.correctOptions ?? []).join(', ')}`) },
          { title: 'Reason', dataIndex: 'reason' },
          { title: 'Status', width: 210, render: (_, r: any) => <Space direction="vertical" size={0}><Tag color={REV_COLOR[r.status]}>{r.status}</Tag><Typography.Text type="secondary" style={{ fontSize: 12 }}>by {r.proposedBy?.name ?? '—'}{r.appliedBy ? ` · applied by ${r.appliedBy.name}` : ''}{r.stats ? ` · ${r.stats.created} students` : ''}</Typography.Text></Space> },
        ],
        rowActions: (r: any) => (
          <Space>
            <Popover trigger="click" content={<div style={{ maxWidth: 320 }}><RevisionPreview id={r._id} /></div>}><Button size="small">Preview</Button></Popover>
            {['proposed', 'applying'].includes(r.status) && <Button size="small" type="primary" onClick={() => apply.mutate(r._id)}>Apply</Button>}
            {r.status === 'proposed' && <Button size="small" danger onClick={() => cancel.mutate(r._id)}>Cancel</Button>}
          </Space>
        ),
        toForm: (r: any) => ({ ...r, value: r.numericalAnswer?.value, tolerance: r.numericalAnswer?.tolerance }),
        toPayload: (v: any) => ({
          questionId: v.questionId, action: v.action, reason: v.reason,
          ...(v.action === 'new_key' ? (v.value !== undefined && v.value !== null ? { numericalAnswer: { value: v.value, tolerance: v.tolerance ?? 0 } } : { correctOptions: v.correctOptions ?? [] }) : {}),
        }),
        fields: [
          { name: 'questionId', label: 'Question id', required: true, help: 'Copy from the question list. Only finished exam attempts that contain it are looked at.' },
          { name: 'action', label: 'Change', type: 'select', required: true, options: [{ value: 'new_key', label: 'Correct the key' }, { value: 'credit_all', label: 'Give everyone full marks for it' }] },
          { name: 'correctOptions', label: 'Corrected option keys (choice questions)', type: 'multiselect', options: ['A', 'B', 'C', 'D', 'E'].map((k) => ({ value: k, label: k })) },
          { name: 'value', label: 'Corrected numerical answer (numerical questions)', type: 'number', span: 'half' },
          { name: 'tolerance', label: 'Tolerance', type: 'number', span: 'half' },
          { name: 'reason', label: 'Reason students will see (at least 10 characters)', type: 'textarea', required: true },
        ],
      }} />
      <SettingsForm settingKey="corrections" title="Correction policy">
        <Row gutter={16}>
          <Col xs={24} md={8}><Form.Item name="mode" label="Past results"><Select options={[{ value: 'off', label: 'Never re-scored (fix the question bank only)' }, { value: 'revision_only', label: 'Revised result beside the official one' }]} /></Form.Item></Col>
          <Col xs={12} md={5}><Form.Item name="requireSeparateApprover" label="Another person applies" valuePropName="checked"><Switch /></Form.Item></Col>
          <Col xs={12} md={5}><Form.Item name="notifyStudents" label="Notify affected students" valuePropName="checked"><Switch /></Form.Item></Col>
          <Col xs={12} md={6}><Form.Item name="maxAttempts" label="Most attempts per run"><InputNumber min={1} max={200000} style={{ width: '100%' }} /></Form.Item></Col>
        </Row>
        <Typography.Text type="secondary">Ranks, coins and leaderboards are not recalculated in either mode; that needs a separate approved policy.</Typography.Text>
      </SettingsForm>
    </Space>
  );
}

export function QuestionReportsPage() {
  const [status, setStatus] = useState<string>('open');
  const [source, setSource] = useState<string>('all');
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
      description: 'Reports from submitted tests and from the question feed. Your reply goes to the student; the note stays internal.',
      listUrl: '/admin/question-reports',
      createUrl: '', // staff review reports, they do not file them
      params: { ...(status === 'all' ? {} : { status }), ...(source === 'all' ? {} : { source }) },
      updateUrl: (r: any) => `/admin/question-reports/${r._id}`,
      toolbar: (
        <Space wrap>
          <Segmented value={status} onChange={(v) => setStatus(String(v))} options={[{ value: 'open', label: 'Open' }, { value: 'triaged', label: 'Triaged' }, { value: 'resolved', label: 'Resolved' }, { value: 'rejected', label: 'Rejected' }, { value: 'all', label: 'All' }]} />
          <Segmented value={source} onChange={(v) => setSource(String(v))} options={[{ value: 'all', label: 'All sources' }, { value: 'attempt', label: 'From tests' }, { value: 'feed', label: 'From question feed' }]} />
        </Space>
      ),
      columns: [
        { title: 'Reported', width: 150, render: (_, r: any) => fmtDate(r.createdAt) },
        { title: 'Question', render: (_, r: any) => <Space direction="vertical" size={0}><Typography.Text>{r.question || '—'}</Typography.Text><Typography.Text type="secondary" style={{ fontSize: 12 }}>v{r.questionVersion} reported · now v{r.currentVersion ?? '?'}{r.openReportsOnQuestion > 1 ? ` · ${r.openReportsOnQuestion} open reports` : ''}</Typography.Text></Space> },
        { title: 'Problem', width: 170, render: (_, r: any) => <Space direction="vertical" size={0}><Tag>{label(r.category)}</Tag>{r.description ? <Typography.Text type="secondary" style={{ fontSize: 12 }}>{r.description}</Typography.Text> : null}</Space> },
        { title: 'Student', width: 130, render: (_, r: any) => <Space direction="vertical" size={0}><span>{r.userId?.name ?? '—'}</span><Tag color={r.source === 'feed' ? 'purple' : 'default'} style={{ marginTop: 2 }}>{r.source === 'feed' ? 'Question feed' : 'Test'}</Tag></Space> },
        { title: 'Status', width: 140, render: (_, r: any) => <Space direction="vertical" size={0}><Tag color={STATUS_COLOR[r.status]}>{r.status}</Tag>{r.outcome ? <Typography.Text type="secondary" style={{ fontSize: 12 }}>{r.outcome.replace('_', ' ')} · {r.reviewerId?.name ?? ''}</Typography.Text> : null}</Space> },
      ],
      rowActions: (r: any) => (
        <Space>
          <Button size="small" onClick={() => nav(`/questions?edit=${r.questionId}`)}>Open question</Button>
          <Popover trigger="click" content={<div style={{ maxWidth: 320 }}><Impact id={r._id} /></div>}><Button size="small">Impact</Button></Popover>
        </Space>
      ),
      itemName: 'report',
      formHeader: (r: any) => (
        <Card size="small" style={{ marginBottom: 16 }}>
          <Typography.Paragraph strong style={{ marginBottom: 4 }}>{r.question || '—'}</Typography.Paragraph>
          <Tag>{label(r.category)}</Tag> <Typography.Text type="secondary">{r.userId?.name ?? ''}</Typography.Text>
          {r.description ? <Typography.Paragraph style={{ margin: '8px 0 0' }}>“{r.description}”</Typography.Paragraph> : <Typography.Text type="secondary"> No details given.</Typography.Text>}
        </Card>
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
    <Rescoring />
    </Space>
  );
}
