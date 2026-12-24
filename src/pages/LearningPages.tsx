import { useEffect, useMemo, useState } from 'react';
import dayjs from 'dayjs';
import { Alert, App, Button, Col, Descriptions, Drawer, Dropdown, Form, Input, InputNumber, Modal, Popconfirm, Row, Segmented, Select, Space, Statistic, Switch, Table, Tabs, Tag, Tooltip, Typography } from 'antd';
import { AimOutlined, CheckCircleOutlined, CheckOutlined, EditOutlined, LinkOutlined, MoreOutlined, QuestionCircleOutlined, SendOutlined, StopOutlined, ToolOutlined } from '@ant-design/icons';
import { del, patch, post, put, useAction, useGet } from '../api/hooks';
import { ResourcePage } from '../components/ResourcePage';
import { StoriesImport } from '../components/SectionImports';
import { RemoteSelect } from '../components/FormFields';
import { SettingsForm } from '../components/SettingsForm';
import { useAuth } from '../auth/AuthContext';
import { fmtDate, StatusTag } from '../components/common';

const WEIGHTS: [string, string][] = [
  ['recentScores', 'Recent mock scores'], ['accuracy', 'Accuracy'], ['coverage', 'Syllabus coverage'], ['consistency', 'Consistency'],
  ['timeManagement', 'Time management'], ['difficulty', 'Difficulty performance'], ['retention', 'Retention (revision)'],
];
const toNumbers = (v: unknown[]) => (v ?? []).map(Number).filter((n) => Number.isInteger(n) && n > 0);

/** Outbox health, failed events, and the bounded backfill / recompute / replay tools for the concept-mastery worker. */
function IntelligenceOps() {
  const { data, isLoading, refetch } = useGet<any>('/admin/intelligence/status');
  const [cursor, setCursor] = useState<{ backfill?: string | null; recompute?: string | null }>({});
  const [attemptId, setAttemptId] = useState('');
  const [reason, setReason] = useState('');
  const inv = { invalidate: ['/admin/intelligence/status'] };
  const backfill = useAction((dryRun: boolean) => post('/admin/intelligence/backfill', { limit: 500, after: cursor.backfill ?? undefined, dryRun }), inv);
  const recompute = useAction(() => post('/admin/intelligence/recompute', { limit: 200, after: cursor.recompute ?? undefined }), { success: 'Recomputed', ...inv });
  const process = useAction(() => post('/admin/intelligence/process', {}), { success: 'Worker ran', ...inv });
  const retry = useAction((id: string) => post(`/admin/intelligence/events/${id}/retry`, {}), { success: 'Queued again', ...inv });
  const replay = useAction(() => post(`/admin/intelligence/attempts/${attemptId.trim()}/replay`, { reason: reason.trim() }), { success: 'Replay queued', ...inv });
  const e = data?.events ?? {};
  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Alert type="info" showIcon message="Every submitted attempt becomes a learning event. A background worker (every 30 s) turns events into evidence and concept mastery. Exam submission never waits for it." />
      <Row gutter={16}>
        <Col xs={12} md={4}><Statistic loading={isLoading} title="Pending" value={e.pending ?? 0} /></Col>
        <Col xs={12} md={4}><Statistic loading={isLoading} title="Processing" value={e.processing ?? 0} /></Col>
        <Col xs={12} md={4}><Statistic loading={isLoading} title="Done (retained)" value={e.done ?? 0} /></Col>
        <Col xs={12} md={4}><Statistic loading={isLoading} title="Failed" value={e.failed ?? 0} valueStyle={e.failed ? { color: '#DC2626' } : undefined} /></Col>
        <Col xs={12} md={4}><Statistic loading={isLoading} title="Evidence rows" value={data?.evidence ?? 0} /></Col>
        <Col xs={12} md={4}><Statistic loading={isLoading} title="Mastery rows" value={data?.mastery ?? 0} /></Col>
      </Row>
      <Descriptions size="small" column={{ xs: 1, md: 3 }} bordered>
        <Descriptions.Item label="Algorithm">{data?.algorithmVersion ?? '—'}</Descriptions.Item>
        <Descriptions.Item label="Oldest pending">{data?.oldestPendingAt ? fmtDate(data.oldestPendingAt) : 'None'}</Descriptions.Item>
        <Descriptions.Item label="Worker"><Space><Button size="small" onClick={() => process.mutate(undefined)} loading={process.isPending}>Run now</Button><Button size="small" onClick={() => refetch()}>Refresh</Button></Space></Descriptions.Item>
      </Descriptions>
      <Row gutter={16}>
        <Col xs={24} md={12}>
          <Descriptions title="Backfill from past attempts" size="small" column={1} bordered extra={<Typography.Text type="secondary">500 attempts per batch, safe to repeat</Typography.Text>}>
            <Descriptions.Item label="Next batch starts after">{cursor.backfill ?? 'the beginning'}</Descriptions.Item>
            <Descriptions.Item label="Last batch">{backfill.data ? `${backfill.data.scanned} scanned, ${backfill.data.enqueued} new${backfill.data.dryRun ? ' (dry run)' : ''}${backfill.data.next ? '' : ' · finished'}` : '—'}</Descriptions.Item>
            <Descriptions.Item label="Run">
              <Space wrap>
                <Button onClick={() => backfill.mutate(true)} loading={backfill.isPending}>Dry run</Button>
                <Popconfirm title="Queue the next batch of past attempts?" onConfirm={() => backfill.mutateAsync(false).then((r: any) => setCursor((c) => ({ ...c, backfill: r.next })))}>
                  <Button type="primary" loading={backfill.isPending}>Run next batch</Button>
                </Popconfirm>
                {cursor.backfill && <Button type="link" onClick={() => setCursor((c) => ({ ...c, backfill: undefined }))}>Start over</Button>}
              </Space>
            </Descriptions.Item>
          </Descriptions>
        </Col>
        <Col xs={24} md={12}>
          <Descriptions title="Recompute mastery" size="small" column={1} bordered extra={<Typography.Text type="secondary">After changing decay or weight settings</Typography.Text>}>
            <Descriptions.Item label="Next batch starts after">{cursor.recompute ?? 'the beginning'}</Descriptions.Item>
            <Descriptions.Item label="Run">
              <Popconfirm title="Recompute the next 200 students?" onConfirm={() => recompute.mutateAsync(undefined).then((r: any) => setCursor((c) => ({ ...c, recompute: r.next })))}>
                <Button loading={recompute.isPending}>Recompute next batch</Button>
              </Popconfirm>
            </Descriptions.Item>
          </Descriptions>
        </Col>
      </Row>
      <Descriptions title="Replay one attempt" size="small" column={1} bordered extra={<Typography.Text type="secondary">After a score or answer-key correction; the old evidence is replaced</Typography.Text>}>
        <Descriptions.Item label="Attempt">
          <Space wrap>
            <Input placeholder="Attempt id" value={attemptId} onChange={(ev) => setAttemptId(ev.target.value)} style={{ width: 240 }} aria-label="Attempt id" />
            <Input placeholder="Reason (kept in the event)" value={reason} onChange={(ev) => setReason(ev.target.value)} style={{ width: 280 }} maxLength={300} aria-label="Reason" />
            <Button disabled={!/^[a-f0-9]{24}$/i.test(attemptId.trim()) || !reason.trim()} loading={replay.isPending} onClick={() => replay.mutate(undefined)}>Replay</Button>
          </Space>
        </Descriptions.Item>
      </Descriptions>
      <Table size="small" rowKey="_id" loading={isLoading} dataSource={data?.failed ?? []} pagination={false} title={() => <Typography.Text strong>Failed events (latest 50)</Typography.Text>}
        locale={{ emptyText: 'No failed events' }}
        columns={[
          { title: 'Event', dataIndex: 'eventId', render: (v: string) => <code style={{ fontSize: 12 }}>{v}</code> },
          { title: 'Tries', dataIndex: 'tries', width: 70 },
          { title: 'Error', dataIndex: 'lastError', ellipsis: true },
          { title: 'Next retry', width: 170, render: (_, r: any) => fmtDate(r.nextRetryAt) },
          { title: '', width: 90, render: (_, r: any) => <Button size="small" loading={retry.isPending && retry.variables === r._id} onClick={() => retry.mutate(r._id)}>Retry</Button> },
        ]} />
    </Space>
  );
}

type SyllabusRow = { conceptId?: string; weight?: number; estimated?: boolean; source?: string | null };

/**
 * Syllabus weights per target (F10). Saved as a whole; every save is a new version. A weight is "official" only with a
 * source (notification, official pattern); everything else is shown to students as estimated.
 */
function SyllabusEditor() {
  const [target, setTarget] = useState<string | undefined>();
  const { data, isLoading } = useGet<any>(target ? `/admin/syllabus/${target}` : null);
  const { data: subjects } = useGet<any[]>('/admin/subjects');
  const { data: tree } = useGet<any[]>('/admin/catalog/tree');
  // only exam targets can carry a syllabus; categories above them would never reach a student's map
  const targetOptions = useMemo(() => {
    const out: { label: string; value: string }[] = [];
    const walk = (list: any[], prefix = '') => list.forEach((n) => { if (n.kind === 'exam_target') out.push({ label: prefix + n.name, value: n._id }); walk(n.children ?? [], `${prefix}${n.name} › `); });
    walk(Array.isArray(tree) ? tree : []);
    return out;
  }, [tree]);
  const [rows, setRows] = useState<SyllabusRow[]>([]);
  useEffect(() => setRows(data?.concepts ?? []), [data]);
  const topicOptions = useMemo(() => (subjects ?? []).flatMap((s: any) => s.topics.map((t: any) => ({ label: `${s.name} › ${t.name}`, value: t._id }))), [subjects]);
  const total = rows.reduce((n, r) => n + (r.weight ?? 0), 0);
  const save = useAction(() => put(`/admin/syllabus/${target}`, { concepts: rows.filter((r) => r.conceptId && r.weight) }), { success: 'Syllabus saved as a new version', invalidate: [`/admin/syllabus/${target}`] });
  const set = (i: number, patchRow: SyllabusRow) => setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...patchRow } : r)));
  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Alert type="info" showIcon message="Students see the concept map as exactly this syllabus, with coverage weighted by these numbers. Concepts without enough evidence count as unknown, never as 0 %. Prerequisites (which concept to learn first) are set per topic under Content › Subjects & topics." />
      <Space wrap>
        <Typography.Text strong>Target exam</Typography.Text>
        <Select showSearch optionFilterProp="label" options={targetOptions} value={target} onChange={setTarget} placeholder="Choose an exam target" style={{ width: 320 }} aria-label="Target exam" />
        {data && <Tag>version {data.version}</Tag>}
        {target && <Tag color={Math.abs(total - 100) < 0.01 ? 'green' : 'orange'}>total weight {Math.round(total * 10) / 10}</Tag>}
      </Space>
      {target && (
        <Table<SyllabusRow> size="small" loading={isLoading} pagination={false} rowKey={(_, i) => String(i)} dataSource={rows}
          locale={{ emptyText: 'No syllabus yet. Add the concepts of this exam.' }}
          columns={[
            { title: 'Concept', render: (_, r, i) => <Select showSearch optionFilterProp="label" style={{ width: 320 }} value={r.conceptId} options={topicOptions} onChange={(v) => set(i, { conceptId: v })} aria-label="Concept" /> },
            { title: 'Weight', width: 120, render: (_, r, i) => <InputNumber min={0.1} max={100} value={r.weight} onChange={(v) => set(i, { weight: v ?? undefined })} aria-label="Weight" /> },
            { title: 'Official', width: 90, render: (_, r, i) => <Switch checked={r.estimated === false} onChange={(v) => set(i, { estimated: !v })} aria-label="Official weight" /> },
            { title: 'Source (required for official)', render: (_, r, i) => <Input value={r.source ?? ''} maxLength={300} status={r.estimated === false && !r.source?.trim() ? 'error' : undefined} onChange={(e) => set(i, { source: e.target.value })} placeholder="e.g. official notification, year" aria-label="Source" /> },
            { title: '', width: 60, render: (_, __, i) => <Button size="small" danger onClick={() => setRows((rs) => rs.filter((_, k) => k !== i))}>Remove</Button> },
          ]} />
      )}
      {target && (
        <Space>
          <Button onClick={() => setRows((rs) => [...rs, { estimated: true }])}>Add concept</Button>
          <Popconfirm title="Save as a new syllabus version?" onConfirm={() => save.mutateAsync(undefined)}><Button type="primary" loading={save.isPending}>Save</Button></Popconfirm>
        </Space>
      )}
    </Space>
  );
}

/** Learning intelligence: concept mastery rules and operations, readiness index weights and the spaced-repetition schedule. */
function FriendStats() {
  const { data } = useGet<any>('/admin/challenges/stats');
  if (!data) return null;
  return (
    <Row gutter={16}>
      <Col xs={12} md={4}><Statistic title={`Challenges (${data.month})`} value={data.challenges} /></Col>
      <Col xs={12} md={5}><Statistic title="Friends who joined from an invite" value={data.invitedPlayers} /></Col>
      <Col xs={12} md={5}><Statistic title="…and signed up" value={data.signedUp} /></Col>
      <Col xs={12} md={5}><Statistic title="Invites rewarded" value={data.rewardedInvites} /></Col>
      <Col xs={12} md={5}><Statistic title="Reward budget used" value={data.coinsSpent} suffix={data.budget ? `/ ${data.budget}` : '(rewards off)'} /></Col>
    </Row>
  );
}

export function LearningSettingsPage() {
  return (
    <Tabs tabPosition="left" items={[
      {
        key: 'mastery', label: 'Concept mastery', children: (
          <SettingsForm settingKey="intelligence" title="Mastery rules (algorithm m1)" extra={<Typography.Text type="secondary">Score = (weighted correct + 2) / (weighted answers + 4). Thresholds apply immediately; weights need a recompute.</Typography.Text>}>
            <Row gutter={16}>
              <Col xs={12} md={6}><Form.Item name="minItems" label="Min. questions before any verdict" help="Below this: insufficient evidence"><InputNumber min={1} max={100} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="practicingScore" label="Practising from score"><InputNumber min={0.05} max={1} step={0.05} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="masteredScore" label="Mastered from score"><InputNumber min={0.05} max={1} step={0.05} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="masteredItems" label="Mastered needs questions"><InputNumber min={1} max={500} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="delayedCheckDays" label="Delayed check (days)" help="A correct answer this long after the first one"><InputNumber min={0} max={60} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="revisionAfterDays" label="Needs revision after (days idle)"><InputNumber min={1} max={365} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="halfLifeDays" label="Evidence half-life (days)" help="Needs recompute"><InputNumber min={1} max={3650} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="repeatWeight" label="Weight of a repeated question" help="Needs recompute"><InputNumber min={0.05} max={1} step={0.05} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="maxWeightPerQuestion" label="Max weight per question" help="Needs recompute"><InputNumber min={1} max={10} step={0.5} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="practiceSize" label="Questions per concept practice"><InputNumber min={3} max={50} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="eventRetentionDays" label="Keep processed events (days)"><InputNumber min={7} max={3650} style={{ width: '100%' }} /></Form.Item></Col>
            </Row>
          </SettingsForm>
        ),
      },
      { key: 'ops', label: 'Mastery operations', children: <IntelligenceOps /> },
      { key: 'syllabus', label: 'Syllabus weights', children: <SyllabusEditor /> },
      {
        key: 'tutor', label: 'AI tutor', children: (
          <Space direction="vertical" size="large" style={{ width: '100%' }}>
            <SettingsForm settingKey="tutor" title="AI tutor" extra={<Typography.Text type="secondary">Off switch: Feature flags › AI tutor. A plan can override the allowance with limit "tutorMessages" (-1 = unlimited).</Typography.Text>}>
              <Row gutter={16}>
                <Col xs={12} md={6}><Form.Item name="defaultMonthlyMessages" label="Messages per student per month"><InputNumber min={0} max={10000} style={{ width: '100%' }} /></Form.Item></Col>
                <Col xs={12} md={6}><Form.Item name="maxHistory" label="Earlier turns sent with each message"><InputNumber min={0} max={12} style={{ width: '100%' }} /></Form.Item></Col>
              </Row>
            </SettingsForm>
            <ResourcePage cfg={{
              title: 'Reported tutor replies', description: 'Replies students flagged as wrong or unhelpful. Check the question and fix its explanation or answer key if needed.',
              listUrl: '/admin/tutor/reports', fields: [],
              columns: [
                { title: 'When', width: 160, render: (_, m: any) => fmtDate(m.createdAt) },
                { title: 'Student asked', render: (_, m: any) => <Typography.Paragraph ellipsis={{ rows: 2 }} style={{ margin: 0 }}>{m.text}</Typography.Paragraph> },
                { title: 'Tutor replied', render: (_, m: any) => <Typography.Paragraph ellipsis={{ rows: 3, expandable: true }} style={{ margin: 0 }}>{m.reply}</Typography.Paragraph> },
                { title: 'Report', render: (_, m: any) => m.reportReason },
                { title: 'Question ID', width: 200, render: (_, m: any) => <Typography.Text copyable code>{m.questionId}</Typography.Text> },
                { title: 'Mode · prompt', width: 120, render: (_, m: any) => `${m.mode} · ${m.promptVersion}` },
              ],
            }} />
          </Space>
        ),
      },
      {
        key: 'adaptive', label: 'Adaptive practice', children: (
          <SettingsForm settingKey="adaptive" title="Adaptive practice (policy a1)" extra={<Typography.Text type="secondary">The server picks each next question: harder after a run of right answers, easier (then a prerequisite) after a run of wrong ones.</Typography.Text>}>
            <Row gutter={16}>
              <Col xs={12} md={4}><Form.Item name="upAfter" label="Right in a row to go harder"><InputNumber min={1} max={5} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="downAfter" label="Wrong in a row to go easier"><InputNumber min={1} max={5} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="startLevel" label="Start level (no history)"><Select options={['easy', 'medium', 'hard'].map((v) => ({ value: v, label: v }))} /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="defaultQuestions" label="Questions per session"><InputNumber min={5} max={20} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="maxQuestions" label="Most a student can ask for"><InputNumber min={5} max={50} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="levels" label="Difficulty levels students may get" rules={[{ required: true }]}><Select mode="multiple" options={['easy', 'medium', 'hard'].map((v) => ({ value: v, label: v }))} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="allowRepeats" label="Reuse questions the student has already answered" valuePropName="checked" tooltip="Off: a session ends when only seen questions are left"><Switch /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="minutesPerQuestion" label="Minutes per question (time-budget sessions)"><InputNumber min={0.25} max={10} step={0.25} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="revisionEvery" label="Due-revision question every N (0 = off)" tooltip="Needs the revision calendar feature"><InputNumber min={0} max={20} style={{ width: '100%' }} /></Form.Item></Col>
            </Row>
          </SettingsForm>
        ),
      },
      {
        key: 'feed', label: 'Question feed', children: (
          <SettingsForm settingKey="feed" title="Question feed" extra={<Typography.Text type="secondary">Off switch: Feature flags › Question feed. Ads between questions: Monetisation › Ads › Question feed.</Typography.Text>}>
            <Typography.Paragraph type="secondary">
              Who sees the correct answer and explanation after answering: the plans that include the feature <b>Question feed answers</b> (Monetisation › Plans; seeded into Premium).
              Everyone else sees only right or wrong, with a prompt naming those plans. Turn its "plan-gated" off to show answers to everyone; switch it off to show them to no one (no prompt then).
            </Typography.Paragraph>
            <Row gutter={16}>
              <Col xs={24} md={12}><Form.Item name="skipPaidTests" label="Keep questions from paid and premium tests out" valuePropName="checked" tooltip="Questions listed in any paid or premium test. Rule-based papers pick questions at start, so they cannot be protected this way."><Switch /></Form.Item></Col>
              <Col xs={24} md={12}><Form.Item name="skipUnreleasedTests" label="Keep questions from tests not held yet out" valuePropName="checked" tooltip="Draft tests, tests scheduled in the future, and tests whose results are not out yet."><Switch /></Form.Item></Col>
            </Row>
          </SettingsForm>
        ),
      },
      {
        key: 'comeback', label: 'Comeback mode', children: (
          <SettingsForm settingKey="comeback" title="Comeback mode" extra={<Typography.Text type="secondary">Shown in the app only (no push). Never changes streaks, coins or finished work.</Typography.Text>}>
            <Row gutter={16}>
              <Col xs={12} md={6}><Form.Item name="inactivityDays" label="Offer after (days away)"><InputNumber min={2} max={90} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="cooldownDays" label={'"Not now" hides it for (days)'}><InputNumber min={1} max={90} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="restartDays" label="Restart length (study days)"><InputNumber min={1} max={7} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="spreadDays" label="Overflow spread window (days)"><InputNumber min={1} max={30} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={24} md={8}><Form.Item name="minutesOptions" label="Minutes per day options" normalize={toNumbers} rules={[{ required: true }]}><Select mode="tags" tokenSeparators={[',', ' ']} placeholder="10, 20, 30" /></Form.Item></Col>
            </Row>
          </SettingsForm>
        ),
      },
      {
        key: 'missions', label: 'Daily mission', children: (
          <SettingsForm settingKey="missions" title="Daily mission" extra={<Typography.Text type="secondary">Rule-based: tasks are ranked by weight and added while they fit the student's time after breaks.</Typography.Text>}>
            <Row gutter={16}>
              <Col xs={24} md={8}><Form.Item name="durations" label="Time options shown to students (minutes)" normalize={toNumbers} rules={[{ required: true }]}><Select mode="tags" tokenSeparators={[',', ' ']} placeholder="5, 15, 30, 60" /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="minMinutes" label="Min minutes"><InputNumber min={5} max={60} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="maxMinutes" label="Max minutes"><InputNumber min={15} max={600} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="maxTasks" label="Tasks per day (1-5)"><InputNumber min={1} max={5} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="minutesPerQuestion" label="Minutes per question"><InputNumber min={0.25} max={10} step={0.25} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="breakEvery" label="A break every (minutes, 0 = none)"><InputNumber min={0} max={120} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="breakMinutes" label="Break length (minutes)"><InputNumber min={0} max={30} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="examSoonDays" label="Mocks first within (days of exam)"><InputNumber min={0} max={365} style={{ width: '100%' }} /></Form.Item></Col>
            </Row>
            <Typography.Text strong>Task weights (higher is picked first)</Typography.Text>
            <Row gutter={16} style={{ marginTop: 8 }}>
              {[['starter', 'Starter test (new students)'], ['revision', 'Due revision'], ['recovery', 'Recovery task'], ['concept', 'Weak concept practice'], ['test', 'Practice test']].map(([k, label]) => (
                <Col xs={12} md={4} key={k}><Form.Item name={['weights', k]} label={label}><InputNumber min={0} max={100} style={{ width: '100%' }} /></Form.Item></Col>
              ))}
            </Row>
          </SettingsForm>
        ),
      },
      {
        key: 'recovery', label: 'Marks leakage & recovery', children: (
          <SettingsForm settingKey="recovery" title="Marks leakage and recovery programmes" extra={<Typography.Text type="secondary">Lost marks per question = maximum − awarded, counted once. A student's own reason always wins.</Typography.Text>}>
            <Row gutter={16}>
              <Col xs={24} md={8}><Form.Item name="allowedDays" label="Programme lengths students can pick (days)" normalize={toNumbers} rules={[{ required: true }]}><Select mode="tags" tokenSeparators={[',', ' ']} placeholder="3, 5, 7" /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="defaultDays" label="Default length" help="Used by older app versions"><InputNumber min={3} max={14} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="minComparableItems" label="Unseen questions to verify a topic" help="Below this: not enough evidence"><InputNumber min={1} max={50} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="timeOutShare" label="Blank = time pressure after using" help="Share of the paper time, e.g. 0.95"><InputNumber min={0.5} max={1} step={0.01} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={24} md={10}>
                <Form.Item name="fallbackReason" label="Reason for an unexplained wrong answer" help="Unknown is recommended: no diagnosis without evidence. Concept keeps the old behaviour.">
                  <Select options={[{ value: 'unknown', label: 'Unknown (recommended)' }, { value: 'concept', label: 'Concept gap (pre-2.0)' }]} />
                </Form.Item>
              </Col>
            </Row>
            <Typography.Text strong>Effort per reason (next steps are ranked by marks ÷ effort)</Typography.Text>
            <Row gutter={16} style={{ marginTop: 8 }}>
              {['concept', 'calculation', 'misread', 'time_pressure', 'guess', 'question_selection', 'unknown'].map((k) => (
                <Col xs={12} md={6} key={k}><Form.Item name={['effort', k]} label={k.replace('_', ' ')}><InputNumber min={0.5} max={10} step={0.5} style={{ width: '100%' }} /></Form.Item></Col>
              ))}
            </Row>
          </SettingsForm>
        ),
      },
      {
        key: 'drills', label: 'Strategy drills', children: (
          <SettingsForm settingKey="drills" title="Strategy drills" extra={<Typography.Text type="secondary">Timed, unranked, no pausing. The analysis labels every "could have" figure as an estimate.</Typography.Text>}>
            <Row gutter={16}>
              <Col xs={12} md={4}><Form.Item name="questions" label="Questions"><InputNumber min={5} max={100} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="minutes" label="Minutes"><InputNumber min={3} max={120} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="positive" label="Marks per right answer"><InputNumber min={0.25} max={10} step={0.25} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="negative" label="Marks off per wrong answer"><InputNumber min={0} max={10} step={0.25} style={{ width: '100%' }} /></Form.Item></Col>
            </Row>
            <Typography.Text strong>Difficulty mix (%, adds up to 100)</Typography.Text>
            <Row gutter={16} style={{ marginTop: 8 }}>
              {['easy', 'medium', 'hard'].map((k) => <Col xs={8} md={4} key={k}><Form.Item name={['mix', k]} label={k}><InputNumber min={0} max={100} style={{ width: '100%' }} /></Form.Item></Col>)}
            </Row>
            <Form.Item noStyle shouldUpdate>{({ getFieldValue }) => {
              const total = ['easy', 'medium', 'hard'].reduce((n, k) => n + (getFieldValue(['mix', k]) ?? 0), 0);
              return <Typography.Text type={total === 100 ? 'success' : 'danger'}>Total {total}%{total === 100 ? '' : ' - must be 100 to save'}</Typography.Text>;
            }}</Form.Item>
          </SettingsForm>
        ),
      },
      {
        key: 'related', label: 'Related exams', children: (
          <SettingsForm settingKey="multiExam" title="Related exams" extra={<Typography.Text type="secondary">Built from the syllabus weights: only targets that share mapped concepts appear. Eligibility is never inferred; students are told to check official criteria.</Typography.Text>}>
            <Row gutter={16}>
              <Col xs={12} md={6}><Form.Item name="hoursPerConcept" label="Study hours per concept (estimate)"><InputNumber min={0.5} max={100} step={0.5} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="maxResults" label="Exams shown at most"><InputNumber min={1} max={50} style={{ width: '100%' }} /></Form.Item></Col>
            </Row>
          </SettingsForm>
        ),
      },
      {
        key: 'strategy', label: 'Strategy simulator', children: (
          <SettingsForm settingKey="strategy" title="Exam strategy simulator" extra={<Typography.Text type="secondary">Section marks come from each test's own sections. Results are hypothetical and never affect ranks or coins.</Typography.Text>}>
            <Row gutter={16}>
              <Col xs={12} md={6}><Form.Item name="accuracyBand" label="Score range: accuracy ± (points)" help="Low/high estimate around the planned accuracy"><InputNumber min={0} max={50} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="maxSaved" label="Saved plans per student"><InputNumber min={1} max={500} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={24} md={12}><Form.Item name="excludedExams" label="Tests without the simulator" help="Pick tests whose marking is too unusual to simulate. Their sections and marks are edited on the test itself (Content → Exams)."><RemoteSelect url="/admin/exams" labelKey="title" multiple placeholder="None: every published test is supported" /></Form.Item></Col>
            </Row>
          </SettingsForm>
        ),
      },
      {
        key: 'readiness', label: 'Readiness index', children: (
          <SettingsForm settingKey="readiness" title="Readiness index weights" extra={<Typography.Text type="secondary">Must add up to 100. Shown to students as the methodology.</Typography.Text>}>
            <Row gutter={16}>
              <Col xs={24} md={8}>
                <Form.Item name="methodology" label="Methodology" help="v2: five components; missing data is left out (never filled) and the index is withheld when evidence is thin. Readings are kept per methodology.">
                  <Select options={[{ value: 'v1', label: 'v1 (seven components)' }, { value: 'v2', label: 'v2 (recommended)' }]} />
                </Form.Item>
              </Col>
              <Col xs={12} md={4}><Form.Item name="minTests" label="v2: tests needed"><InputNumber min={1} max={20} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="minWeightPct" label="v2: weight with data (%)"><InputNumber min={20} max={100} style={{ width: '100%' }} /></Form.Item></Col>
            </Row>
            <Typography.Text strong>v2 weights (must add up to 100)</Typography.Text>
            <Row gutter={16} style={{ marginTop: 8 }}>
              {[['recentScores', 'Recent scores'], ['accuracy', 'Accuracy'], ['timeManagement', 'Time management'], ['coverage', 'Syllabus coverage'], ['retention', 'Retention']].map(([k, label]) => (
                <Col xs={12} md={4} key={k}><Form.Item name={['v2Weights', k]} label={label}><InputNumber min={0} max={100} addonAfter="%" style={{ width: '100%' }} /></Form.Item></Col>
              ))}
            </Row>
            <Typography.Text strong>v1 weights</Typography.Text>
            <Row gutter={16} style={{ marginTop: 8 }}>
              {WEIGHTS.map(([k, label]) => (
                <Col xs={12} md={6} key={k}><Form.Item name={['weights', k]} label={label} rules={[{ required: true }]}><InputNumber min={0} max={100} addonAfter="%" style={{ width: '100%' }} /></Form.Item></Col>
              ))}
            </Row>
          </SettingsForm>
        ),
      },
      {
        key: 'revision', label: 'Revision calendar', children: (
          <SettingsForm settingKey="revision" title="Spaced repetition" extra={<Typography.Text type="secondary">A wrong answer returns after the first interval; each correct review moves it to the next. Passing the last one = mastered.</Typography.Text>}>
            <Form.Item name="intervalsDays" label="Review intervals (days, increasing)" normalize={toNumbers} rules={[{ required: true }]}>
              <Select mode="tags" tokenSeparators={[',', ' ']} placeholder="1, 3, 7, 15, 30" />
            </Form.Item>
            <Row gutter={16}>
              <Col xs={12} md={6}><Form.Item name="sessionSize" label="Questions per revision session"><InputNumber min={5} max={50} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="dailyReminder" label="08:00 IST reminder push" valuePropName="checked"><Switch /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="maxSnoozeDays" label="Students can snooze up to (days)"><InputNumber min={1} max={30} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="clampToExamDate" label="Bring reviews before the exam date" valuePropName="checked" help="A review due after the student's exam is moved to the day before"><Switch /></Form.Item></Col>
            </Row>
          </SettingsForm>
        ),
      },
    ]} />
  );
}

/** Quiz battles: recent battles and the matching/reward rules. */
/** Current affairs is a content workflow (review, sources, linked questions), so it lives under Content, guarded like its API (questions.manage). */
export function CurrentAffairsPage() {
  return (<Space direction="vertical" size="large" style={{ width: '100%' }} className="ex-ca">
          <CurrentAffairsAdmin />
          <SettingsForm settingKey="currentAffairs" title="Allowed sources" extra={<Typography.Text type="secondary">Stories cite one of these domains (sub-domains included). Write the story in your own words; never paste a full article.</Typography.Text>}>
            <Form.Item name="allowedDomains" label="Allowed source domains"><Select mode="tags" tokenSeparators={[',', ' ']} /></Form.Item>
          </SettingsForm>
        </Space>);
}

export function BattlesPage() {
  const { data } = useGet<any>('/admin/battles', { limit: 1 });
  const stat = (s: string) => data?.last7Days?.find((x: any) => x._id === s)?.n ?? 0;
  return (
    <Tabs items={[
      {
        key: 'list', label: 'Battles', children: (<>
          <Row gutter={16} style={{ marginBottom: 16 }}>
            <Col xs={12} md={6}><Statistic title="Finished (7 days)" value={stat('finished')} /></Col>
            <Col xs={12} md={6}><Statistic title="Cancelled (7 days)" value={stat('cancelled')} /></Col>
            <Col xs={12} md={6}><Statistic title="Live now" value={stat('active') + stat('waiting')} /></Col>
            <Col xs={12} md={6}><Statistic title="Against the bot (7 days)" value={(data?.last7Days ?? []).reduce((n: number, x: any) => n + x.bot, 0)} /></Col>
          </Row>
          <ResourcePage cfg={{
            title: 'Battles', listUrl: '/admin/battles', fields: [],
            columns: [
              { title: 'When', render: (_, b: any) => fmtDate(b.createdAt) },
              { title: 'Type', render: (_, b: any) => <Tag color={b.kind === 'ranked' ? 'blue' : 'purple'}>{b.kind}</Tag> },
              { title: 'Status', render: (_, b: any) => <StatusTag s={b.status} /> },
              { title: 'Players', render: (_, b: any) => b.players.map((p: any, i: number) => <Tag key={i} color={b.winnerIndex === i ? 'gold' : undefined}>{p.name} · {p.rating}{p.bot ? ' (bot)' : ''} · {p.correct ?? 0}✓</Tag>) },
              { title: 'Result', render: (_, b: any) => (b.status !== 'finished' ? '—' : b.winnerIndex === -1 ? 'Draw' : `${b.players[b.winnerIndex]?.name} won`) },
            ],
          }} />
        </>),
      },
      {
        key: 'settings', label: 'Rules & rewards', children: (
          <SettingsForm settingKey="battles" title="Battle rules" extra={<Typography.Text type="secondary">Correct answers decide, then fewer wrong, then time. Friend battles are unrated and pay nothing.</Typography.Text>}>
            <Row gutter={16}>
              <Col xs={12} md={6}><Form.Item name="questionCount" label="Questions per battle"><InputNumber min={5} max={20} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="secondsPerQuestion" label="Seconds per question"><InputNumber min={10} max={120} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="kFactor" label="Rating K-factor"><InputNumber min={8} max={64} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="botAfterSec" label="Bot joins after (s, 0 = never)"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="winCoins" label="Coins per win"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="dailyRewardLimit" label="Rewarded wins per day" help="Keeps battles from rewarding endless play."><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
            </Row>
          </SettingsForm>
        ),
      },
      {
        key: 'friends', label: 'Friend challenges', children: (<Space direction="vertical" size="large" style={{ width: '100%' }}>
          <SettingsForm settingKey="friendChallenges" title="Friend challenge rules" extra={<Typography.Text type="secondary">Private, unranked, no coins or stakes. Solutions open when a challenge ends.</Typography.Text>}>
            <Row gutter={16}>
              <Col xs={12} md={4}><Form.Item name="questions" label="Questions"><InputNumber min={5} max={50} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="minutes" label="Minutes"><InputNumber min={3} max={120} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="defaultExpiryHours" label="Default length (hours)"><InputNumber min={1} max={720} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="maxExpiryHours" label="Longest (hours)"><InputNumber min={1} max={720} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="maxParticipants" label="Players at most"><InputNumber min={2} max={50} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="maxActivePerUser" label="Open per student"><InputNumber min={1} max={20} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="guestPlay" label="Guests can play before signing up" valuePropName="checked"><Switch /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="maxGuestsPerChallenge" label="Guests per challenge" help="Invite limit for people without an account"><InputNumber min={0} max={20} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={24} md={16}><Form.Item name="storeUrl" label="App download link (https)" help="Shown on the web page when a friend does not have the app yet"><Input placeholder="https://play.google.com/store/apps/details?id=…" /></Form.Item></Col>
            </Row>
            <Typography.Title level={5}>Invite rewards (off while the budget is 0)</Typography.Title>
            <Typography.Paragraph type="secondary">Coins are paid once per friend, only after the friend has signed up, verified their email and answered the challenge. Never to the creator themselves.</Typography.Paragraph>
            <Row gutter={16}>
              <Col xs={12} md={4}><Form.Item name="inviterCoins" label="Coins to the inviter"><InputNumber min={0} max={1000} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="inviteeCoins" label="Coins to the friend"><InputNumber min={0} max={1000} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="monthlyBudgetCoins" label="Monthly budget (coins)"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="maxRewardsPerInviterPerMonth" label="Rewards per inviter / month"><InputNumber min={0} max={100} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="minAnswered" label="Questions the friend must answer"><InputNumber min={1} max={50} style={{ width: '100%' }} /></Form.Item></Col>
            </Row>
          </SettingsForm>
          <FriendStats />
          <ResourcePage cfg={{
            title: 'Challenge templates', itemName: 'template', listUrl: '/admin/challenge-templates', createUrl: '/admin/challenge-templates', updateUrl: (t: any) => `/admin/challenge-templates/${t._id}`, updateMethod: 'patch',
            deleteUrl: (t: any) => `/admin/challenge-templates/${t._id}`, permission: 'leaderboards.manage', drawerWidth: 640, createLabel: 'New template',
            description: 'A fixed, checked set of 5–50 published questions students can start a challenge from. Only questions that are still published are used.',
            newValues: { active: true },
            fields: [
              { name: 'title', label: 'Title', required: true },
              { name: 'subjectId', label: 'Subject', type: 'remote', required: true, remote: { url: '/admin/subjects' }, hideOnEdit: true, help: 'Every question must belong to this subject' },
              { name: 'questionIds', label: 'Questions', type: 'questions', required: true },
              { name: 'active', label: 'Offered to students', type: 'switch' },
            ],
            toForm: (t: any) => ({ ...t, subjectId: t.subjectId?._id ?? t.subjectId }),
            toPayload: (v: any, editing: any) => (editing ? { title: v.title, questionIds: v.questionIds, active: v.active } : v),
            columns: [
              { title: 'Title', dataIndex: 'title' },
              { title: 'Subject', render: (_: any, t: any) => t.subjectId?.name ?? '—' },
              { title: 'Questions', width: 100, render: (_: any, t: any) => t.questionIds?.length ?? 0 },
              { title: 'Status', width: 100, render: (_: any, t: any) => <StatusTag s={t.active ? 'active' : 'hidden'} /> },
            ],
          }} />
          <ResourcePage cfg={{
            title: 'Reported challenges', listUrl: '/admin/challenges', params: { reported: true }, fields: [],
            columns: [
              { title: 'Created', width: 150, render: (_, c: any) => fmtDate(c.createdAt) },
              { title: 'Challenge', render: (_, c: any) => <Space direction="vertical" size={0}><Typography.Text>{c.title}</Typography.Text><Typography.Text type="secondary" style={{ fontSize: 12 }}>by {c.creatorId?.name ?? '—'} · {c.participants} players</Typography.Text></Space> },
              { title: 'Reports', render: (_, c: any) => <Space direction="vertical" size={0}>{(c.reports ?? []).map((r: any, i: number) => <Typography.Text key={i} style={{ fontSize: 12 }}>{r.userId?.name ?? 'Student'}: {r.reason}</Typography.Text>)}</Space> },
              { title: 'Status', width: 100, render: (_, c: any) => <StatusTag s={c.status} /> },
            ],
            rowActions: (c: any) => c.status === 'active' ? <Popconfirm title="Close this challenge? Nobody can join; results stay." onConfirm={() => post(`/admin/challenges/${c._id}/close`, {}).then(() => window.location.reload())}><Button size="small" danger>Close</Button></Popconfirm> : null,
          }} />
        </Space>),
      },
      {
        key: 'seasons', label: 'Seasons', children: (<Space direction="vertical" size="large" style={{ width: '100%' }}>
          <SeasonsAdmin />
          <SettingsForm settingKey="leagues" title="League rules" extra={<Typography.Text type="secondary">Rating = average % on the first attempt of each season paper. Students are unranked until they finish the minimum papers. No rewards are attached.</Typography.Text>}>
            <Row gutter={16}>
              <Col xs={12} md={6}><Form.Item name="minPapers" label="Papers to leave provisional"><InputNumber min={1} max={20} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="size" label="Standings shown"><InputNumber min={10} max={200} style={{ width: '100%' }} /></Form.Item></Col>
            </Row>
            <Form.List name="divisions">
              {(fields, { add, remove }) => (<>
                {fields.map((f) => (
                  <Space key={f.key} align="baseline">
                    <Form.Item name={[f.name, 'key']} label="Key" rules={[{ required: true }]}><Input style={{ width: 120 }} /></Form.Item>
                    <Form.Item name={[f.name, 'name']} label="Name" rules={[{ required: true }]}><Input style={{ width: 160 }} /></Form.Item>
                    <Form.Item name={[f.name, 'minRating']} label="Rating floor (0-100)" rules={[{ required: true }]}><InputNumber min={0} max={100} /></Form.Item>
                    <Button onClick={() => remove(f.name)}>Remove</Button>
                  </Space>
                ))}
                <Button onClick={() => add({ key: '', name: '', minRating: 0 })}>Add division</Button>
              </>)}
            </Form.List>
          </SettingsForm>
        </Space>),
      },
      {
        key: 'cards', label: 'Achievement cards', children: (
          <SettingsForm settingKey="achievementCards" title="Achievement card rules" extra={<Typography.Text type="secondary">Cards appear only with enough finished tests. Students share by choice, anonymous by default. The app link is optional and carries only this campaign code.</Typography.Text>}>
            <Row gutter={16}>
              <Col xs={24} md={12}><Form.Item name="kinds" label="Card types"><Select mode="multiple" options={[['monthly_improvement', 'Monthly improvement'], ['personal_best', 'Personal best'], ['streak', 'Days-in-a-row (app opens)']].map(([value, label]) => ({ value, label }))} /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="minTestsPerMonth" label="Tests per month needed"><InputNumber min={2} max={30} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="minAttemptsForBest" label="Attempts for a best"><InputNumber min={2} max={20} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="minStreak" label="Days in a row needed"><InputNumber min={2} max={365} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={24} md={12}><Form.Item name="appLink" label="App link (https)"><Input /></Form.Item></Col>
              <Col xs={24} md={12}><Form.Item name="campaignCode" label="Campaign code"><Input /></Form.Item></Col>
            </Row>
          </SettingsForm>
        ),
      },
      {
        key: 'book', label: 'Revision book', children: (
          <SettingsForm settingKey="revisionBook" title="Revision book rules" extra={<Typography.Text type="secondary">Books are built from the student's own wrong answers on published questions, with the current explanation. No AI text, no PDF. A book is marked outdated when a source question is corrected.</Typography.Text>}>
            <Row gutter={16}>
              <Col xs={12} md={4}><Form.Item name="monthlyLimit" label="Books per student per month" tooltip="0 stops every student from making new books"><InputNumber min={0} max={100} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="maxChaptersFull" label="Chapters, full edition"><InputNumber min={1} max={60} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="maxChaptersExamEve" label="Chapters, exam-eve"><InputNumber min={1} max={30} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="maxItemsPerChapter" label="Questions per chapter"><InputNumber min={1} max={30} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="examEveExplanationChars" label="Exam-eve explanation length"><InputNumber min={60} max={2000} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={4}><Form.Item name="expiryDays" label="Book lasts (days)"><InputNumber min={1} max={730} style={{ width: '100%' }} /></Form.Item></Col>
            </Row>
          </SettingsForm>
        ),
      },
      {
        key: 'passport', label: 'Exam passport', children: <PassportAdmin />,
      },
      {
        key: 'offline', label: 'Offline study', children: <OfflineAdmin />,
      },
    ]} />
  );
}

function CircleDrawer({ circle, onClose }: { circle: any; onClose: () => void }) {
  const remove = useAction(({ userId, ban }: { userId: string; ban: boolean }) => del(`/admin/circles/${circle._id}/members/${userId}?ban=${ban}`), { success: 'Done', invalidate: ['/admin/circles'] });
  return (
    <Drawer open={!!circle} onClose={onClose} width={640} title={circle?.name} destroyOnHidden>
      {circle && (<>
        <Descriptions column={1} size="small" bordered items={[
          { key: 't', label: 'Target exam', children: circle.nodeId?.name },
          { key: 'p', label: 'Privacy', children: circle.privacy },
          { key: 'g', label: 'Daily goal', children: `${circle.goal?.value} ${circle.goal?.type}` },
          { key: 'd', label: 'Description', children: circle.description || '—' },
          { key: 'w', label: 'Weekly goal', children: circle.weeklyGoal?.target ? `${circle.weeklyGoal.target} ${circle.weeklyGoal.type}` : '—' },
          { key: 'b', label: 'Blocked students', children: circle.blocked?.length ?? 0 },
          { key: 'c', label: 'Invite code', children: <Typography.Text code>{circle.inviteCode}</Typography.Text> },
        ]} />
        <Typography.Title level={5} style={{ marginTop: 16 }}>Members</Typography.Title>
        <Table rowKey={(m: any) => m.userId?._id} size="small" pagination={false} dataSource={circle.members}
          columns={[
            { title: 'Student', render: (_, m: any) => <>{m.userId?.name} <Typography.Text type="secondary">{m.userId?.email}</Typography.Text></> },
            { title: 'Role', render: (_, m: any) => <Tag>{m.role}</Tag> },
            { title: 'Joined', render: (_, m: any) => fmtDate(m.joinedAt) },
            {
              title: '', render: (_, m: any) => (
                <Space>
                  <Popconfirm title="Remove from this circle?" onConfirm={() => remove.mutate({ userId: m.userId?._id, ban: false })}><Button size="small">Remove</Button></Popconfirm>
                  <Popconfirm title="Remove and ban from all circles?" onConfirm={() => remove.mutate({ userId: m.userId?._id, ban: true })}><Button size="small" danger>Ban</Button></Popconfirm>
                </Space>
              ),
            },
          ]} />
      </>)}
    </Drawer>
  );
}

/** Study circles moderation: circles, reports and safety settings. */
export function CommunityPage() {
  const [open, setOpen] = useState<any>(null);
  const status = useAction(({ id, s }: { id: string; s: string }) => patch(`/admin/circles/${id}`, { status: s }), { success: 'Circle updated', invalidate: ['/admin/circles'] });
  const resolve = useAction(({ id, s, resolution }: { id: string; s: string; resolution?: string }) => patch(`/admin/circle-reports/${id}`, { status: s, resolution }), { success: 'Report updated', invalidate: ['/admin/circle-reports', '/admin/circles'] });
  const unban = useAction((userId: string) => post(`/admin/circles/unban/${userId}`), { success: 'Student can use circles again', invalidate: ['/admin/circle-reports'] });
  // act on the reported student and close the report in one step
  const act = useAction(async ({ r, kind }: { r: any; kind: 'remove' | 'ban' | 'suspend' }) => {
    if (kind === 'suspend') await patch(`/admin/circles/${r.circleId._id}`, { status: 'suspended' });
    else await del(`/admin/circles/${r.circleId._id}/members/${r.targetUserId._id}?ban=${kind === 'ban'}`);
    return patch(`/admin/circle-reports/${r._id}`, { status: 'resolved', resolution: `${kind === 'ban' ? 'Banned from circles' : kind === 'remove' ? 'Removed from the circle' : 'Circle suspended'}${note ? `: ${note}` : ''}` });
  }, { success: 'Done and report resolved', invalidate: ['/admin/circle-reports', '/admin/circles'] });
  const [note, setNote] = useState('');
  const [rstatus, setRstatus] = useState('open');
  return (<>
    <Tabs items={[
      {
        key: 'circles', label: 'Study circles', children: (
          <ResourcePage cfg={{
            title: 'Study circles', listUrl: '/admin/circles', fields: [],
            columns: [
              { title: 'Name', render: (_, c: any) => <a onClick={() => setOpen(c)}>{c.name}</a> },
              { title: 'Target', render: (_, c: any) => c.nodeId?.name },
              { title: 'Members', render: (_, c: any) => c.members.length },
              { title: 'Privacy', dataIndex: 'privacy' },
              { title: 'Status', render: (_, c: any) => <StatusTag s={c.status} /> },
              { title: 'Open reports', render: (_, c: any) => (c.openReports ? <Tag color="red">{c.openReports}</Tag> : 0) },
              { title: 'Created', render: (_, c: any) => fmtDate(c.createdAt) },
            ],
            rowActions: (c: any) => c.status === 'archived' ? null : c.status === 'suspended'
              ? <Button size="small" onClick={() => status.mutate({ id: c._id, s: 'active' })}>Restore</Button>
              : <Popconfirm title="Suspend this circle? Members lose access until restored." onConfirm={() => status.mutate({ id: c._id, s: 'suspended' })}><Button size="small" danger>Suspend</Button></Popconfirm>,
          }} />
        ),
      },
      {
        key: 'reports', label: 'Reports', children: (
          <ResourcePage cfg={{
            title: 'Circle reports', listUrl: '/admin/circle-reports', params: { status: rstatus }, fields: [],
            description: <Space wrap><Select value={rstatus} onChange={setRstatus} style={{ width: 140 }} options={[{ value: 'open', label: 'Open' }, { value: 'resolved', label: 'Resolved' }, { value: 'dismissed', label: 'Dismissed' }]} /><Input placeholder="Resolution note (optional, saved with your decision)" value={note} onChange={(e) => setNote(e.target.value)} style={{ width: 420 }} /></Space>,
            columns: [
              { title: 'When', render: (_, r: any) => fmtDate(r.createdAt) },
              { title: 'Circle', render: (_, r: any) => <>{r.circleId?.name} <StatusTag s={r.circleId?.status} /></> },
              { title: 'Reason', render: (_, r: any) => <Tag color="orange">{r.reason.replace(/_/g, ' ')}</Tag> },
              { title: 'Reported student', render: (_, r: any) => (r.targetUserId ? <>{r.targetUserId.name}{r.targetUserId.circleBanned && <Tag color="red">banned</Tag>}</> : 'The circle') },
              { title: 'By', render: (_, r: any) => r.reporterId?.name },
              { title: 'Details', dataIndex: 'details' },
              { title: 'Status', render: (_, r: any) => <StatusTag s={r.status} /> },
            ],
            rowActions: (r: any) => (
              <Space>
                {r.status === 'open' && <Button size="small" type="primary" onClick={() => resolve.mutate({ id: r._id, s: 'resolved', resolution: note || undefined })}>Resolve</Button>}
                {r.status === 'open' && <Button size="small" onClick={() => resolve.mutate({ id: r._id, s: 'dismissed', resolution: note || undefined })}>Dismiss</Button>}
                {r.status === 'open' && r.targetUserId && !r.targetUserId.circleBanned && <>
                  <Popconfirm title="Remove this student from the circle and resolve?" onConfirm={() => act.mutate({ r, kind: 'remove' })}><Button size="small">Remove</Button></Popconfirm>
                  <Popconfirm title="Ban this student from all circles and resolve?" onConfirm={() => act.mutate({ r, kind: 'ban' })}><Button size="small" danger>Ban</Button></Popconfirm>
                </>}
                {r.status === 'open' && r.circleId?.status === 'active' && <Popconfirm title="Suspend the whole circle and resolve? Members lose access until restored." onConfirm={() => act.mutate({ r, kind: 'suspend' })}><Button size="small" danger>Suspend circle</Button></Popconfirm>}
                {r.targetUserId?.circleBanned && <Button size="small" onClick={() => unban.mutate(r.targetUserId._id)}>Unban</Button>}
              </Space>
            ),
          }} />
        ),
      },
      {
        key: 'settings', label: 'Safety & limits', children: (<>
          <Alert type="info" showIcon style={{ marginBottom: 16 }} message="Circles have no free-text chat: members only send preset cheers. Names and descriptions are checked against the word list below." />
          <SettingsForm settingKey="circles" title="Circle limits">
            <Row gutter={16}>
              <Col xs={12} md={6}><Form.Item name="maxMembers" label="Max members per circle"><InputNumber min={2} max={50} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="maxCirclesPerUser" label="Circles per student"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
              <Col xs={12} md={6}><Form.Item name="cheersPerDay" label="Cheers per student per day"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
            </Row>
            <Form.Item name="blockedWords" label="Blocked words (names and descriptions)"><Select mode="tags" tokenSeparators={[',']} placeholder="Type a word and press Enter" /></Form.Item>
          </SettingsForm>
        </>),
      },
    ]} />
    <CircleDrawer circle={open} onClose={() => setOpen(null)} />
  </>);
}

/** Seasons (F04): a window over papers an admin lists as equivalent for one target exam. Draft → active → closed (standings frozen once). */
function SeasonsAdmin() {
  const inv = { invalidate: ['/admin/seasons'] };
  const publish = useAction((id: string) => post(`/admin/seasons/${id}/publish`, {}), { success: 'Season is live', ...inv });
  const close = useAction((id: string) => post(`/admin/seasons/${id}/close`, {}), { success: 'Season closed; standings frozen', ...inv });
  return (
    <ResourcePage cfg={{
      title: 'Seasons',
      description: 'Only the papers listed here count, so scores are comparable. Papers and dates are locked once a season is live.',
      listUrl: '/admin/seasons', createLabel: 'New season',
      columns: [
        { title: 'Season', render: (_, r: any) => <Space direction="vertical" size={0}><Typography.Text strong>{r.name}</Typography.Text><Typography.Text type="secondary" style={{ fontSize: 12 }}>{r.targetId?.name ?? '—'} · {r.examIds?.length ?? 0} papers</Typography.Text></Space> },
        { title: 'Window', render: (_, r: any) => `${fmtDate(r.startsAt)} → ${fmtDate(r.endsAt)}` },
        { title: 'Status', width: 110, render: (_, r: any) => <Tag color={r.status === 'active' ? 'green' : r.status === 'closed' ? 'default' : 'blue'}>{r.status}</Tag> },
      ],
      rowActions: (r: any) => (
        <Space>
          {r.status === 'draft' && <Button size="small" type="primary" onClick={() => publish.mutate(r._id)}>Publish</Button>}
          {r.status === 'active' && <Popconfirm title="Close and freeze the standings?" onConfirm={() => close.mutate(r._id)}><Button size="small" danger>Close</Button></Popconfirm>}
        </Space>
      ),
      toForm: (r: any) => ({ ...r, targetId: r.targetId?._id ?? r.targetId, startsAt: r.startsAt ? dayjs(r.startsAt) : undefined, endsAt: r.endsAt ? dayjs(r.endsAt) : undefined }),
      toPayload: (v: any) => ({ name: v.name, targetId: v.targetId, examIds: v.examIds ?? [], startsAt: v.startsAt?.toISOString(), endsAt: v.endsAt?.toISOString() }),
      fields: [
        { name: 'name', label: 'Name', required: true, placeholder: 'CTET winter season' },
        { name: 'targetId', label: 'Target exam', type: 'remote', required: true, remote: { url: '/admin/catalog/tree' } },
        { name: 'examIds', label: 'Equivalent papers that count', type: 'remoteMulti', remote: { url: '/admin/exams', labelKey: 'title' } },
        { name: 'startsAt', label: 'Starts', type: 'date', required: true, span: 'half' },
        { name: 'endsAt', label: 'Ends', type: 'date', required: true, span: 'half' },
      ],
    }} />
  );
}

/** Offline study (F16): which flashcard decks may be downloaded, and the device and expiry rules. Switching a deck off revokes it on every device at the next online check. */
function OfflineAdmin() {
  const [revoking, setRevoking] = useState<any>(null);
  const [reason, setReason] = useState('');
  const inv = { invalidate: ['/admin/offline/bundles'] };
  const turnOn = useAction((id: string) => patch(`/admin/offline/bundles/${id}`, { active: true }), { success: 'Offered offline again', ...inv });
  const turnOff = useAction(({ id, reason }: { id: string; reason: string }) => patch(`/admin/offline/bundles/${id}`, { active: false, reason }), { success: 'Revoked; devices remove it when next online', ...inv });
  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <ResourcePage cfg={{
        title: 'Decks offered offline',
        description: 'Only flashcard decks. Ranked tests and answer-key practice are never offered offline. Students need the Flashcards feature and the Offline study flag.',
        listUrl: '/admin/offline/bundles', createLabel: 'Offer a deck',
        columns: [
          { title: 'Deck', render: (_, r: any) => r.deckId?.title ?? '—' },
          { title: 'Status', render: (_, r: any) => <Tag color={r.active ? 'green' : 'red'}>{r.active ? 'offered' : 'revoked'}</Tag> },
          { title: 'Reason', dataIndex: 'revokedReason' },
        ],
        rowActions: (r: any) => (r.active ? <Button size="small" danger onClick={() => { setReason(''); setRevoking(r); }}>Revoke</Button> : <Button size="small" onClick={() => turnOn.mutate(r._id)}>Offer again</Button>),
        fields: [{ name: 'deckId', label: 'Flashcard deck', type: 'remote', required: true, remote: { url: '/admin/flashcards', labelKey: 'title' } }],
        toPayload: (v: any) => ({ deckId: v.deckId }),
      }} />
      <Modal open={!!revoking} title="Revoke this deck offline?" okText="Revoke" okButtonProps={{ danger: true, disabled: reason.trim().length < 5 }}
        onOk={() => { turnOff.mutate({ id: revoking._id, reason }); setRevoking(null); }} onCancel={() => setRevoking(null)}>
        <Typography.Paragraph type="secondary">Devices delete it the next time they are online. Progress already synced is kept.</Typography.Paragraph>
        <Input.TextArea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason, e.g. deck content corrected" />
      </Modal>
      <SettingsForm settingKey="offline" title="Offline rules">
        <Row gutter={16}>
          <Col xs={12} md={6}><Form.Item name="tokenTtlHours" label="Offline allowance (hours)"><InputNumber min={1} max={720} style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={12} md={6}><Form.Item name="graceHours" label="Grace after it ends (hours)"><InputNumber min={0} max={168} style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={12} md={4}><Form.Item name="maxDevices" label="Devices per student"><InputNumber min={1} max={10} style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={12} md={4}><Form.Item name="maxBundles" label="Decks per student"><InputNumber min={1} max={100} style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={12} md={4}><Form.Item name="chunkSize" label="Cards per download step"><InputNumber min={1} max={200} style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={12} md={4}><Form.Item name="maxEventsPerSync" label="Events per sync"><InputNumber min={1} max={1000} style={{ width: '100%' }} /></Form.Item></Col>
        </Row>
        <Typography.Text type="secondary">Downloaded material cannot be fully protected from copying. Offline study never earns coins and is never ranked.</Typography.Text>
      </SettingsForm>
    </Space>
  );
}

/** Examination passport (F14): rules that issue credentials from a student's own results, the issued list, and revocation after a correction. */
export const PassportPage = () => <PassportAdmin />;
function PassportAdmin() {
  const [revoking, setRevoking] = useState<any>(null);
  const [reason, setReason] = useState('');
  const { data: issued } = useGet<any>('/admin/passport/achievements', { limit: 50 });
  const revoke = useAction(({ id, reason }: { id: string; reason: string }) => post(`/admin/passport/achievements/${id}/revoke`, { reason }), { success: 'Credential revoked', invalidate: ['/admin/passport/achievements'] });
  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <ResourcePage cfg={{
        title: 'Credential rules',
        description: 'A student receives the credential when their own submitted, published result on this exam reaches the percentage. Only the wording and the active switch change after creation.',
        listUrl: '/admin/passport/definitions', createLabel: 'New rule', newValues: { active: true, kind: 'assessment_score' },
        columns: [
          { title: 'Credential', render: (_, r: any) => <Space direction="vertical" size={0}><Typography.Text strong>{r.title}</Typography.Text><code style={{ fontSize: 12 }}>{r.key}</code></Space> },
          { title: 'Rule', render: (_, r: any) => (r.kind === 'mastery_milestone' ? `${r.rule?.masteredConcepts}+ concepts mastered` : `${r.rule?.examId?.title ?? 'exam'} ≥ ${r.rule?.minPercentage}%`) },
          { title: 'Active', dataIndex: 'active', render: (v: boolean) => <Tag color={v ? 'green' : 'default'}>{v ? 'active' : 'off'}</Tag> },
        ],
        toForm: (r: any) => ({ ...r, examId: r.rule?.examId?._id, minPercentage: r.rule?.minPercentage, masteredConcepts: r.rule?.masteredConcepts }),
        toPayload: (v: any, editing: any) => (editing ? { title: v.title, description: v.description, active: v.active } : { key: v.key, title: v.title, description: v.description, active: v.active ?? true, kind: v.kind ?? 'assessment_score', rule: v.kind === 'mastery_milestone' ? { masteredConcepts: v.masteredConcepts } : { examId: v.examId, minPercentage: v.minPercentage } }),
        fields: [
          { name: 'key', label: 'Key', required: true, hideOnEdit: true, help: 'lowercase, e.g. ctet_mock1_60' },
          { name: 'title', label: 'Title', required: true }, { name: 'description', label: 'Description', type: 'textarea' },
          { name: 'kind', label: 'Credential type', type: 'select', hideOnEdit: true, help: 'Exam score: needs an exam and a minimum %. Mastery milestone: needs a number of concepts the student has mastered. Leave the other fields empty.', options: [{ label: 'Exam score', value: 'assessment_score' }, { label: 'Mastery milestone', value: 'mastery_milestone' }] },
          { name: 'examId', label: 'Exam (exam score only)', type: 'remote', remote: { url: '/admin/exams', labelKey: 'title' }, hideOnEdit: true, span: 'half' },
          { name: 'minPercentage', label: 'Minimum % (exam score only)', type: 'number', min: 1, hideOnEdit: true, span: 'half' },
          { name: 'masteredConcepts', label: 'Concepts mastered (milestone only)', type: 'number', min: 1, hideOnEdit: true, span: 'half' },
          { name: 'active', label: 'Issuing', type: 'switch' },
        ],
      }} />
      <Table size="small" rowKey="_id" title={() => <Typography.Text strong>Issued credentials</Typography.Text>} dataSource={issued?.items ?? []} pagination={false} columns={[
        { title: 'Student', render: (_, r: any) => r.userId?.name ?? '—' }, { title: 'Credential', dataIndex: 'title' },
        { title: 'Result', render: (_, r: any) => `${r.evidence?.percentage}%` }, { title: 'Issued', render: (_, r: any) => fmtDate(r.createdAt) },
        { title: 'Status', render: (_, r: any) => <Space direction="vertical" size={0}><Tag color={r.status === 'valid' ? 'green' : 'red'}>{r.status}</Tag>{r.revokedReason && <Typography.Text type="secondary" style={{ fontSize: 12 }}>{r.revokedReason}</Typography.Text>}</Space> },
        { title: '', render: (_, r: any) => r.status === 'valid' && <Button size="small" danger onClick={() => { setReason(''); setRevoking(r); }}>Revoke</Button> },
      ]} />
      <Modal open={!!revoking} title="Revoke this credential?" okText="Revoke" okButtonProps={{ danger: true, disabled: reason.trim().length < 5 }}
        onOk={() => { revoke.mutate({ id: revoking._id, reason }); setRevoking(null); }} onCancel={() => setRevoking(null)}>
        <Typography.Paragraph type="secondary">Shared links stay open but show this credential as revoked, without the result. The student can claim again and is reissued only if they still qualify.</Typography.Paragraph>
        <Input.TextArea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason, e.g. paper key corrected" />
      </Modal>
      <SettingsForm settingKey="passport" title="Sharing rules">
        <Row gutter={16}>
          <Col xs={12} md={6}><Form.Item name="defaultShareDays" label="Default link life (days)"><InputNumber min={1} max={365} style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={12} md={6}><Form.Item name="maxShareDays" label="Longest link life (days)"><InputNumber min={1} max={365} style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={24} md={12}><Form.Item name="verifyBaseUrl" label="Public verification page (https, optional)" extra="Leave empty to use the built-in page on this server (open in any browser, never indexed by search engines). Set it only if you host your own page that reads /verify/:token."><Input /></Form.Item></Col>
        </Row>
        <Typography.Text type="secondary">Public links show only the chosen credentials, never email, phone, birth date or rank; the first name only if the student chose it.</Typography.Text>
      </SettingsForm>
    </Space>
  );
}

const CA_COLOR: Record<string, string> = { draft: 'default', reviewed: 'blue', published: 'green', withdrawn: 'red' };

/** Current affairs (F17) editorial queue: draft → reviewed by another person → published. Live stories change only through a public correction. */
function CurrentAffairsAdmin() {
  const { user } = useAuth();
  const { modal } = App.useApp();
  const [status, setStatus] = useState('all');
  const inv = { invalidate: ['/admin/current-affairs'] };
  const review = useAction((id: string) => post(`/admin/current-affairs/${id}/review`, {}), { success: 'Reviewed', ...inv });
  const publish = useAction((id: string) => post(`/admin/current-affairs/${id}/publish`, {}), { success: 'Published', ...inv });
  const withdraw = useAction((id: string) => post(`/admin/current-affairs/${id}/withdraw`, {}), { success: 'Withdrawn', ...inv });
  const correct = useAction(({ id, note }: { id: string; note: string }) => post(`/admin/current-affairs/${id}/correct`, { note }), { success: 'Correction published; linked questions pulled', ...inv });
  const [fixing, setFixing] = useState<any>(null);
  const [note, setNote] = useState('');
  const confirmWithdraw = (r: any) => modal.confirm({
    title: `Withdraw "${r.title}"?`, content: 'Students stop seeing it. To bring it back later, edit it: it returns to draft and needs a fresh review before publishing.',
    okText: 'Withdraw', okButtonProps: { danger: true }, onOk: () => withdraw.mutateAsync(r._id),
  });
  return (
    <>
      <ResourcePage cfg={{
        title: 'Current affairs stories', itemName: 'story',
        description: 'Facts, background and commentary are kept apart. Link only reviewed, published questions. A second person must review before publishing.',
        listUrl: '/admin/current-affairs', createLabel: 'New story', drawerWidth: 720,
        params: status === 'all' ? {} : { status },
        toolbar: <Space wrap><Segmented value={status} onChange={(v) => setStatus(String(v))} options={['all', 'draft', 'reviewed', 'published', 'withdrawn'].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }))} /><StoriesImport /></Space>,
        columns: [
          { title: 'Story', render: (_, r: any) => {
            const targets: any[] = r.targetIds ?? [];
            const q = r.questionIds?.length ?? 0;
            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 280 }}>
                <Typography.Text strong>{r.title}</Typography.Text>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>{r.sourceName}{r.sourcePublishedAt ? ` · ${dayjs(r.sourcePublishedAt).format('D MMM YYYY')}` : ''}</Typography.Text>
                <Space size={4} wrap>
                  {r.topic && <Tag style={{ marginInlineEnd: 0 }}>{r.topic}</Tag>}
                  {targets.slice(0, 2).map((t) => <Tag key={t._id ?? t} icon={<AimOutlined />} style={{ marginInlineEnd: 0 }}>{t.name ?? 'Target'}</Tag>)}
                  {targets.length > 2 && <Tooltip title={targets.slice(2).map((t) => t.name).join(', ')}><Tag style={{ marginInlineEnd: 0 }}>+{targets.length - 2}</Tag></Tooltip>}
                  <Tag color={q ? 'processing' : undefined} icon={<QuestionCircleOutlined />} style={{ marginInlineEnd: 0 }}>{q ? `${q} question${q === 1 ? '' : 's'}` : 'Read only'}</Tag>
                </Space>
              </div>
            );
          } },
          { title: 'Status', width: 220, render: (_, r: any) => {
            const fixes: any[] = r.corrections ?? [];
            return (
              <div className="ex-meta">
                <Space size={6} wrap>
                  <Tag className="ex-status" color={CA_COLOR[r.status]} style={{ marginInlineEnd: 0 }}>{r.status}</Tag>
                  {fixes.length > 0 && <Tooltip title={`Latest: ${fixes[fixes.length - 1]?.note ?? '—'}`}><Tag color="warning" style={{ marginInlineEnd: 0 }}>{fixes.length} correction{fixes.length === 1 ? '' : 's'}</Tag></Tooltip>}
                </Space>
                {r.updatedBy?.name && <span><EditOutlined />Edited by {r.updatedBy.name}</span>}
                {r.reviewedBy?.name && <span><CheckCircleOutlined />Reviewed by {r.reviewedBy.name}</span>}
              </div>
            );
          } },
        ],
        rowActions: (r: any) => {
          const own = r.updatedBy?._id === user?._id && !user?.permissions.includes('*');
          const more = [
            ...(r.status === 'published' ? [{ key: 'correct', icon: <ToolOutlined />, label: 'Publish a correction', onClick: () => { setNote(''); setFixing(r); } }] : []),
            ...(r.status !== 'withdrawn' ? [{ key: 'withdraw', icon: <StopOutlined />, label: 'Withdraw', danger: true, onClick: () => confirmWithdraw(r) }] : []),
          ];
          return (
            <Space>
              <Tooltip title="Open source" placement="bottom"><Button size="small" icon={<LinkOutlined />} href={r.sourceUrl} target="_blank" rel="noreferrer noopener" aria-label="Open source" /></Tooltip>
              {r.status === 'draft' && <Button size="small" icon={<CheckOutlined />} disabled={own} title={own ? 'Another person must review your edit' : undefined} onClick={() => review.mutate(r._id)}>Review</Button>}
              {r.status === 'reviewed' && <Button size="small" type="primary" icon={<SendOutlined />} onClick={() => publish.mutate(r._id)}>Publish</Button>}
              {more.length > 0 && (
                <Dropdown trigger={['click']} menu={{ items: more }}>
                  <Tooltip title="More actions" placement="bottom"><Button size="small" icon={<MoreOutlined />} aria-label="More actions" /></Tooltip>
                </Dropdown>
              )}
            </Space>
          );
        },
        toForm: (r: any) => ({ ...r, targetIds: (r.targetIds ?? []).map((t: any) => t._id ?? t), questionIds: (r.questionIds ?? []).map(String), sourcePublishedAt: r.sourcePublishedAt ? dayjs(r.sourcePublishedAt) : undefined }),
        toPayload: (v: any) => ({
          title: v.title, facts: v.facts, background: v.background || undefined, commentary: v.commentary || undefined, titleHi: v.titleHi || undefined, factsHi: v.factsHi || undefined,
          sourceUrl: v.sourceUrl, sourceName: v.sourceName, sourcePublishedAt: v.sourcePublishedAt, topic: v.topic || undefined, targetIds: v.targetIds ?? [], questionIds: v.questionIds ?? [],
        }),
        fields: [
          { name: 'title', label: 'Headline (your own words)', required: true },
          { name: 'facts', label: 'What happened (facts only)', type: 'textarea', required: true },
          { name: 'background', label: 'Background for the exam', type: 'textarea' },
          { name: 'commentary', label: 'Commentary (shown as opinion)', type: 'textarea' },
          { name: 'titleHi', label: 'Headline (Hindi)', span: 'half' },
          { name: 'factsHi', label: 'Facts (Hindi)', type: 'textarea', span: 'half' },
          { name: 'sourceName', label: 'Source', required: true, span: 'half' },
          { name: 'sourcePublishedAt', label: 'Source published on', type: 'day', required: true, span: 'half' },
          { name: 'sourceUrl', label: 'Source link', required: true, help: 'https on an allowed domain (Allowed sources below).' },
          { name: 'topic', label: 'Topic', span: 'half' },
          { name: 'targetIds', label: 'Target exams', type: 'remoteMulti', remote: { url: '/admin/catalog/tree' }, span: 'half' },
          { name: 'questionIds', label: 'Practice questions', type: 'questions', help: 'Search published, reviewed questions by their text. Students get a quiz from these. Leave empty for a read-only story.' },
        ],
      }} />
      <Modal open={!!fixing} title={`Correct "${fixing?.title}"?`} okText="Publish correction" okButtonProps={{ danger: true, disabled: !note.trim() }}
        onOk={() => { correct.mutate({ id: fixing._id, note }); setFixing(null); }} onCancel={() => setFixing(null)}>
        <Typography.Paragraph type="secondary">The story goes back to draft, the correction is recorded, and its linked questions leave the bank until re-reviewed.</Typography.Paragraph>
        <Input.TextArea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What was wrong" />
      </Modal>
    </>
  );
}
