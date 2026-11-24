import { useState } from 'react';
import { Alert, Button, Col, Descriptions, Drawer, Form, Input, InputNumber, Popconfirm, Row, Select, Space, Statistic, Switch, Table, Tabs, Tag, Typography } from 'antd';
import { del, patch, post, useAction, useGet } from '../api/hooks';
import { ResourcePage } from '../components/ResourcePage';
import { SettingsForm } from '../components/SettingsForm';
import { fmtDate, StatusTag } from '../components/common';

const WEIGHTS: [string, string][] = [
  ['recentScores', 'Recent mock scores'], ['accuracy', 'Accuracy'], ['coverage', 'Syllabus coverage'], ['consistency', 'Consistency'],
  ['timeManagement', 'Time management'], ['difficulty', 'Difficulty performance'], ['retention', 'Retention (revision)'],
];
const toNumbers = (v: unknown[]) => (v ?? []).map(Number).filter((n) => Number.isInteger(n) && n > 0);

/** Readiness index weights and the spaced-repetition schedule. */
export function LearningSettingsPage() {
  return (
    <Tabs items={[
      {
        key: 'readiness', label: 'Readiness index', children: (
          <SettingsForm settingKey="readiness" title="Readiness index weights" extra={<Typography.Text type="secondary">Must add up to 100. Shown to students as the methodology.</Typography.Text>}>
            <Row gutter={16}>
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
            </Row>
          </SettingsForm>
        ),
      },
    ]} />
  );
}

/** Quiz battles: recent battles and the matching/reward rules. */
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
  const [note, setNote] = useState('');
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
            title: 'Circle reports', listUrl: '/admin/circle-reports', params: { status: 'open' }, fields: [],
            description: <Input placeholder="Resolution note (optional, saved with your decision)" value={note} onChange={(e) => setNote(e.target.value)} style={{ maxWidth: 420 }} />,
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
