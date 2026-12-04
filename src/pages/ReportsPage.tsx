import { useState } from 'react';
import { Alert, Button, Card, Col, DatePicker, Empty, Form, InputNumber, Progress, Row, Segmented, Select, Statistic, Switch, Table, Tabs, Tag, Typography, Space } from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import dayjs, { Dayjs } from 'dayjs';
import { useGet } from '../api/hooks';
import { RemoteSelect } from '../components/FormFields';
import { SeriesChart } from '../components/Charts';
import { inr } from '../components/common';
import { SettingsForm } from '../components/SettingsForm';

const STEP_LABELS: Record<string, string> = { registration: 'Registered', first_exam: 'First exam', second_exam: 'Second exam', package_viewed: 'Viewed a package', purchase: 'Purchased', subscription: 'Subscribed' };

function BusinessReports() {
  const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs().subtract(30, 'day'), dayjs()]);
  const params = { from: range[0].startOf('day').toISOString(), to: range[1].endOf('day').toISOString() };
  const { data: o, isLoading } = useGet<any>('/admin/reports/overview', params);
  const { data: funnel } = useGet<any[]>('/admin/reports/funnel', params);
  const { data: act } = useGet<any>('/admin/reports/activation', params);
  const [targetId, setTargetId] = useState<string>();
  const { data: vi } = useGet<any>(targetId ? '/admin/reports/verified-improvement' : null, { targetId, from: params.from });
  const { data: series } = useGet<any[]>('/admin/reports/series', params);
  const { data: top } = useGet<any[]>('/admin/reports/top-exams', params);
  const revenueSeries = (series ?? []).map((d) => ({ date: d.date, ...d.revenue }));

  const card = (title: string, value: any, suffix?: string) => <Col xs={12} md={8} xl={4}><Card loading={isLoading}><Statistic title={title} value={value} suffix={suffix} /></Card></Col>;
  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Space wrap style={{ justifyContent: 'space-between', width: '100%' }}>
        <Typography.Title level={3} style={{ margin: 0 }}>Business reports</Typography.Title>
        <DatePicker.RangePicker value={range} onChange={(v) => v?.[0] && v[1] && setRange([v[0], v[1]])} allowClear={false} />
      </Space>
      <Row gutter={[16, 16]}>
        {card('Total students', o?.students.total)}{card('New registrations', o?.students.new)}{card('DAU', o?.students.dau)}{card('MAU', o?.students.mau)}
        {card('Paid students', o?.students.paid)}{card('Free students', o?.students.free)}
        {card('Exams attempted', o?.attempts)}{card('Subscriptions sold', o?.sales.subscriptions)}{card('Packages sold', o?.sales.packages)}{card('Single exams sold', o?.sales.exams)}
        {card('Ad impressions', o?.ads.impressions)}{card('Rewarded ads watched', o?.ads.rewardedCompletions)}
        {card('Subscription revenue', inr(o?.revenue.subscriptionInr))}{card('Package revenue', inr(o?.revenue.packageInr))}{card('Exam revenue', inr(o?.revenue.examInr))}
        {card('Ad revenue (est.)', inr(o?.revenue.adsEstimatedInr))}{card('Total revenue', inr(o?.revenue.totalInr))}{card('Revenue / active student', inr(o?.revenue.revenuePerActiveStudentInr))}
        {card('Coins issued', o?.coins.issued)}{card('Coins redeemed', o?.coins.redeemed)}{card('Coins outstanding', o?.coins.outstanding)}
        {card('Retention D1', o?.retention.d1, '%')}{card('Retention D7', o?.retention.d7, '%')}{card('Retention D30', o?.retention.d30, '%')}
        {card('Activation (first test within 24h)', act?.enough ? act.rate : 'Too few students', act?.enough ? '%' : undefined)}
        {card('Subscription cancellation', o?.subscriptionCancellationRate, '%')}
      </Row>
      <Row gutter={[16, 16]}>
        <Col xs={24} xl={14}><Card title="Revenue by stream (₹)"><SeriesChart type="bar" stacked data={revenueSeries} keys={[{ key: 'subscription', label: 'Subscriptions' }, { key: 'package', label: 'Packages' }, { key: 'exam', label: 'Single exams' }]} /></Card></Col>
        <Col xs={24} xl={10}>
          <Card title="Conversion funnel (students registered in range)">
            {(funnel ?? []).map((s) => (
              <div key={s.step} style={{ marginBottom: 12 }}>
                <Space style={{ justifyContent: 'space-between', width: '100%' }}><span>{STEP_LABELS[s.step]}</span><span>{s.users} · {s.ofPrevious}% of previous</span></Space>
                <Progress percent={s.ofTotal} showInfo={false} />
              </div>
            ))}
          </Card>
        </Col>
        <Col xs={24} xl={12}><Card title="Coins issued by source"><Table size="small" pagination={false} rowKey="_id" dataSource={o?.coins.issuedByType ?? []} columns={[{ title: 'Type', dataIndex: '_id' }, { title: 'Coins', dataIndex: 'coins' }]} /></Card></Col>
        <Col xs={24} xl={12}>
          <Card title="Most attempted exams">
            <Table size="small" pagination={false} rowKey="_id" dataSource={top ?? []} columns={[{ title: 'Exam', render: (_, r: any) => r.exam?.title }, { title: 'Attempts', dataIndex: 'attempts' }, { title: 'Avg %', dataIndex: 'avgPercentage' }, { title: 'Rating', render: (_, r: any) => r.exam?.ratingAvg ?? '—' }]} />
          </Card>
        </Col>
        <Col xs={24} xl={12}>
          <Card title="Verified improvement" extra={<RemoteSelect url="/admin/catalog/tree" placeholder="Target exam" value={targetId} onChange={setTargetId} style={{ minWidth: 200 }} />}>
            {!targetId ? <Typography.Text type="secondary">Choose a target exam. Only students with an unseen, comparable follow-up paper in the range are counted.</Typography.Text>
              : vi && !vi.enough ? <Typography.Text type="secondary">{vi.comparable} comparable students: too few to show without identifying individuals.</Typography.Text>
              : <Space size="large"><Statistic title="Improved" value={vi?.improvedRate} suffix="%" /><Statistic title="Students compared" value={vi?.comparable} /><Statistic title="Median gain" value={vi?.medianGain} suffix="pts" /></Space>}
          </Card>
        </Col>
        <Col xs={24}><Card title="Engagement"><SeriesChart data={series ?? []} keys={[{ key: 'activeUsers', label: 'Active students' }, { key: 'attempts', label: 'Tests' }, { key: 'registrations', label: 'Registrations' }]} /></Card></Col>
      </Row>
    </Space>
  );
}

const fmtSec = (s?: number) => (s == null ? '—' : `${Math.floor(s / 60)}m ${s % 60}s`);
const num = (n?: number) => (n ?? 0).toLocaleString('en-IN');

/** Firebase Analytics (GA4) usage, read by the backend through the GA4 Data API. */
function AppUsageReport() {
  const [days, setDays] = useState(28);
  const { data: a, isLoading, error, refetch, isFetching } = useGet<any>('/admin/reports/app-analytics', { days });
  const card = (title: string, value: any, extra?: React.ReactNode) => (
    <Col xs={12} md={8} xl={6}><Card loading={isLoading}><Statistic title={title} value={value} />{extra}</Card></Col>
  );
  const bar = (rows: any[], key: string, label: string) => {
    const max = Math.max(1, ...rows.map((r) => r[key]));
    return rows.map((r) => (
      <div key={r.name} style={{ marginBottom: 8 }}>
        <Space style={{ justifyContent: 'space-between', width: '100%' }}><span>{r.name}</span><span>{num(r[key])} {label}</span></Space>
        <Progress percent={Math.round((r[key] / max) * 100)} showInfo={false} size="small" />
      </div>
    ));
  };

  if (a && !a.configured) {
    return (
      <Alert type="info" showIcon message="Connect Firebase Analytics to see app usage here"
        description={<ol style={{ margin: 0, paddingLeft: 18 }}>
          <li>Find the GA4 property ID: Firebase › Project settings › Integrations › Google Analytics (or GA4 Admin › Property settings).</li>
          <li>In GA4 Admin › Property access management, add the service-account email from your Firebase key file as a <b>Viewer</b>.</li>
          <li>Set in <code>backend/.env</code>: {a.missing.map((m: string) => <Tag key={m}>{m}</Tag>)} then restart the backend.</li>
          <li>Events appear within minutes for real-time, and within 24–48 hours in reports.</li>
        </ol>} />
    );
  }
  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Space wrap style={{ justifyContent: 'space-between', width: '100%' }}>
        <Space>
          <Segmented value={days} onChange={(v) => setDays(v as number)} options={[{ label: 'Today', value: 1 }, { label: '7 days', value: 7 }, { label: '28 days', value: 28 }, { label: '90 days', value: 90 }]} />
          <Button icon={<ReloadOutlined />} loading={isFetching} onClick={() => refetch()}>Refresh</Button>
        </Space>
        {a?.generatedAt && <Typography.Text type="secondary">Source: Firebase Analytics · updated {new Date(a.generatedAt).toLocaleTimeString()} (cached 10 min)</Typography.Text>}
      </Space>
      {error ? <Alert type="error" showIcon message="Could not load Firebase Analytics" description={(error as any)?.response?.data?.message ?? String(error)} /> : null}
      <Row gutter={[16, 16]}>
        {card('Active users right now', a?.realtimeActiveUsers, <Tag color="green" style={{ marginTop: 8 }}>last 30 min</Tag>)}
        {card('Active users', num(a?.totals.activeUsers))}{card('New users', num(a?.totals.newUsers))}{card('Sessions', num(a?.totals.sessions))}
        {card('Screen views', num(a?.totals.screenPageViews))}{card('Events', num(a?.totals.eventCount))}
        {card('Engagement rate', a ? `${a.totals.engagementRate}%` : '—')}{card('Avg. session', fmtSec(a?.totals.averageSessionDuration))}
      </Row>
      <Card title="Daily users">
        {a?.daily?.length ? <SeriesChart data={a.daily} keys={[{ key: 'activeUsers', label: 'Active users' }, { key: 'newUsers', label: 'New users' }, { key: 'sessions', label: 'Sessions' }]} /> : <Empty description="No data yet" />}
      </Card>
      <Row gutter={[16, 16]}>
        <Col xs={24} xl={12}>
          <Card title="Top screens">
            <Table rowKey="name" size="small" pagination={false} loading={isLoading} dataSource={a?.screens ?? []}
              columns={[{ title: 'Screen', dataIndex: 'name' }, { title: 'Views', dataIndex: 'views', align: 'right', render: num }, { title: 'Users', dataIndex: 'users', align: 'right', render: num }]} />
          </Card>
        </Col>
        <Col xs={24} xl={12}>
          <Card title="Top events">
            <Table rowKey="name" size="small" pagination={{ pageSize: 10 }} loading={isLoading} dataSource={a?.events ?? []}
              columns={[{ title: 'Event', dataIndex: 'name', render: (v: string) => <code>{v}</code> }, { title: 'Count', dataIndex: 'count', align: 'right', render: num }, { title: 'Users', dataIndex: 'users', align: 'right', render: num }]} />
          </Card>
        </Col>
      </Row>
      <Row gutter={[16, 16]}>
        <Col xs={24} md={8}><Card title="Platforms" loading={isLoading}>{bar(a?.platforms ?? [], 'users', 'users')}</Card></Col>
        <Col xs={24} md={8}><Card title="Top states / regions" loading={isLoading}>{bar(a?.regions ?? [], 'users', 'users')}</Card></Col>
        <Col xs={24} md={8}><Card title="App versions" loading={isLoading}>{bar(a?.versions ?? [], 'users', 'users')}</Card></Col>
      </Row>
    </Space>
  );
}

/**
 * Product events (F26): in-app interactions from students who opted in. A sample, not a census; money, plans and learning results come
 * from the Business tab (trusted server records). Student counts below the minimum group size are hidden.
 */
function ProductEvents() {
  const [days, setDays] = useState(30);
  const { data, isLoading } = useGet<any>('/admin/reports/client-events', { days });
  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Alert type="info" showIcon message="Opt-in sample" description="Only students who switched on product analytics in Privacy are counted, so these numbers describe them, not everyone. Nothing is collected while collection is off." />
      <Card title="Events by name" loading={isLoading} extra={<Segmented value={days} onChange={(v) => setDays(Number(v))} options={[{ value: 7, label: '7 days' }, { value: 30, label: '30 days' }, { value: 90, label: '90 days' }]} />}>
        <Typography.Paragraph type="secondary">Collection is {data?.enabled ? 'on' : 'off'}. Consenting students: {data?.consentingStudents ?? 'too few to show'}.</Typography.Paragraph>
        <Table size="small" rowKey="name" pagination={false} dataSource={data?.events ?? []} columns={[
          { title: 'Event', dataIndex: 'name' },
          { title: 'Times', dataIndex: 'events', width: 100 },
          { title: 'Students', width: 140, render: (_: unknown, r: any) => (r.studentsHidden ? <Tag>hidden (small group)</Tag> : r.students ?? '—') },
        ]} />
      </Card>
      <SettingsForm settingKey="analytics" title="Collection rules">
        <Row gutter={16}>
          <Col xs={24} md={6}><Form.Item name="enabled" label="Collect events" valuePropName="checked"><Switch /></Form.Item></Col>
          <Col xs={12} md={6}><Form.Item name="retentionDays" label="Keep for (days)"><InputNumber min={1} max={730} style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={12} md={6}><Form.Item name="maxPropsKeys" label="Most properties per event"><InputNumber min={0} max={20} style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={12} md={6}><Form.Item name="minCohort" label="Smallest group to show"><InputNumber min={2} max={100} style={{ width: '100%' }} /></Form.Item></Col>
          <Col xs={24}><Form.Item name="allowedEvents" label="Allowed event names (anything else is refused)"><Select mode="tags" tokenSeparators={[',', ' ']} /></Form.Item></Col>
        </Row>
        <Typography.Text type="secondary">Property names that look personal (email, phone, name, answer, message…) are always refused. Students can switch collection off at any time.</Typography.Text>
      </SettingsForm>
    </Space>
  );
}

export function ReportsPage() {
  return <Tabs destroyOnHidden items={[{ key: 'business', label: 'Business', children: <BusinessReports /> }, { key: 'app', label: 'App usage (Firebase)', children: <AppUsageReport /> }, { key: 'events', label: 'Product events', children: <ProductEvents /> }]} />;
}
