import { Card, Col, Row, Typography } from 'antd';
import { BookOutlined, ClockCircleOutlined, CustomerServiceOutlined, FileDoneOutlined, RiseOutlined, TeamOutlined, ThunderboltOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { useGet } from '../api/hooks';
import { useAuth } from '../auth/AuthContext';
import { SeriesChart } from '../components/Charts';
import { inr, StatCard } from '../components/common';
import { brand } from '../theme';

export function DashboardPage() {
  const { user, can } = useAuth();
  const { data, isLoading } = useGet<any>('/admin/dashboard');
  const series = (data?.series ?? []).map((d: any) => ({ ...d, revenue: d.revenue.subscription + d.revenue.package + d.revenue.exam }));
  const today = [
    { label: 'Students', value: data?.students, icon: <TeamOutlined />, tone: brand.indigo },
    { label: 'Active today', value: data?.dau, icon: <ThunderboltOutlined />, tone: brand.teal },
    { label: 'Tests today', value: data?.attemptsToday, icon: <FileDoneOutlined />, tone: brand.violet },
    { label: 'Revenue today', value: inr(data?.revenueTodayInr), icon: <RiseOutlined />, tone: brand.success },
  ];
  // Tiles that point at a queue link to it when the admin can open that page.
  const queues = [
    { label: 'Published exams', value: data?.publishedExams, icon: <BookOutlined />, tone: brand.blue, to: can('exams.manage') ? '/exams' : undefined },
    { label: 'Open tickets', value: data?.openTickets, icon: <CustomerServiceOutlined />, tone: brand.amber, to: can('support.manage') ? '/support' : undefined },
    { label: 'Pending payments', value: data?.pendingOrders, icon: <ClockCircleOutlined />, tone: brand.rose, to: can('payments.manage') ? '/orders' : undefined },
  ];
  return (
    <>
      <div style={{ marginBottom: 20 }}>
        <Typography.Title level={3} style={{ margin: 0 }}>Welcome back{user?.name ? `, ${user.name.split(' ')[0]}` : ''}</Typography.Title>
        <Typography.Text type="secondary">Here's how Exvora is doing today · {dayjs().format('dddd, D MMMM')}</Typography.Text>
      </div>
      <Row gutter={[16, 16]}>
        {today.map((s) => <Col key={s.label} xs={12} lg={6}><StatCard {...s} loading={isLoading} /></Col>)}
        {queues.map((s) => <Col key={s.label} xs={24} sm={8}><StatCard {...s} loading={isLoading} /></Col>)}
        <Col xs={24} xl={12}>
          <Card title="Registrations & active students" extra={<Typography.Text type="secondary">Last 14 days</Typography.Text>} loading={isLoading}>
            <SeriesChart data={series} keys={[{ key: 'activeUsers', label: 'Active' }, { key: 'registrations', label: 'New' }]} />
          </Card>
        </Col>
        <Col xs={24} xl={12}>
          <Card title="Revenue (₹) & tests" extra={<Typography.Text type="secondary">Last 14 days</Typography.Text>} loading={isLoading}>
            <SeriesChart type="bar" data={series} keys={[{ key: 'revenue', label: 'Revenue' }, { key: 'attempts', label: 'Tests' }]} />
          </Card>
        </Col>
      </Row>
    </>
  );
}
