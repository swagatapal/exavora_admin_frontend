import { useState } from 'react';
import { Card, Col, DatePicker, Progress, Row, Statistic, Table, Typography, Space } from 'antd';
import dayjs, { Dayjs } from 'dayjs';
import { useGet } from '../api/hooks';
import { SeriesChart } from '../components/Charts';
import { inr } from '../components/common';

const STEP_LABELS: Record<string, string> = { registration: 'Registered', first_exam: 'First exam', second_exam: 'Second exam', package_viewed: 'Viewed a package', purchase: 'Purchased', subscription: 'Subscribed' };

export function ReportsPage() {
  const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs().subtract(30, 'day'), dayjs()]);
  const params = { from: range[0].startOf('day').toISOString(), to: range[1].endOf('day').toISOString() };
  const { data: o, isLoading } = useGet<any>('/admin/reports/overview', params);
  const { data: funnel } = useGet<any[]>('/admin/reports/funnel', params);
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
        <Col xs={24}><Card title="Engagement"><SeriesChart data={series ?? []} keys={[{ key: 'activeUsers', label: 'Active students' }, { key: 'attempts', label: 'Tests' }, { key: 'registrations', label: 'Registrations' }]} /></Card></Col>
      </Row>
    </Space>
  );
}
