import { Card, Col, Row, Statistic, Typography } from 'antd';
import { useGet } from '../api/hooks';
import { SeriesChart } from '../components/Charts';
import { inr } from '../components/common';

export function DashboardPage() {
  const { data, isLoading } = useGet<any>('/admin/dashboard');
  const series = (data?.series ?? []).map((d: any) => ({ ...d, revenue: d.revenue.subscription + d.revenue.package + d.revenue.exam }));
  const stats = [
    ['Students', data?.students], ['Active today', data?.dau], ['Tests today', data?.attemptsToday], ['Revenue today', inr(data?.revenueTodayInr)],
    ['Published exams', data?.publishedExams], ['Open tickets', data?.openTickets], ['Pending payments', data?.pendingOrders],
  ];
  return (
    <>
      <Typography.Title level={3}>Dashboard</Typography.Title>
      <Row gutter={[16, 16]}>
        {stats.map(([t, v]) => (
          <Col key={t as string} xs={12} md={8} xl={6} xxl={3}><Card loading={isLoading}><Statistic title={t as string} value={v as any} /></Card></Col>
        ))}
        <Col xs={24} xl={12}><Card title="Registrations & active students (14 days)"><SeriesChart data={series} keys={[{ key: 'activeUsers', label: 'Active' }, { key: 'registrations', label: 'New' }]} /></Card></Col>
        <Col xs={24} xl={12}><Card title="Revenue (₹) & tests"><SeriesChart type="bar" data={series} keys={[{ key: 'revenue', label: 'Revenue' }, { key: 'attempts', label: 'Tests' }]} /></Card></Col>
      </Row>
    </>
  );
}
