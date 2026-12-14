import { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Avatar, Button, Dropdown, Grid, Layout, Menu, Space, Typography } from 'antd';
import {
  ExperimentOutlined, ThunderboltOutlined, UsergroupAddOutlined,
  AppstoreOutlined, CalendarOutlined, DatabaseOutlined, AuditOutlined, BankOutlined, BellOutlined, BookOutlined, CrownOutlined, DashboardOutlined, FileTextOutlined,
  FlagOutlined, GiftOutlined, LogoutOutlined, MenuOutlined, NotificationOutlined, PartitionOutlined, QuestionCircleOutlined,
  SettingOutlined, ShopOutlined, TeamOutlined, TrophyOutlined, UserOutlined, WalletOutlined, BarChartOutlined, CustomerServiceOutlined,
  ReadOutlined, ShareAltOutlined, SafetyOutlined, StarOutlined,
} from '@ant-design/icons';
import { useAuth } from '../auth/AuthContext';

export const NAV = [
  { key: '/', label: 'Dashboard', icon: <DashboardOutlined />, perm: 'dashboard.view' },
  { key: 'content', label: 'Content', icon: <AppstoreOutlined />, children: [
    { key: '/catalog', label: 'Categories', icon: <PartitionOutlined />, perm: 'catalog.manage' },
    { key: '/subjects', label: 'Subjects & Topics', icon: <BookOutlined />, perm: 'catalog.manage' },
    { key: '/questions', label: 'Question Bank', icon: <QuestionCircleOutlined />, perm: 'questions.manage' },
    { key: '/question-reports', label: 'Question reports', icon: <QuestionCircleOutlined />, perm: 'questions.manage' },
    { key: '/exams', label: 'Exams', icon: <FileTextOutlined />, perm: 'exams.manage' },
    { key: '/flashcards', label: 'Flashcards', icon: <ReadOutlined />, perm: 'flashcards.manage' },
    { key: '/daily-practice', label: 'Daily practice', icon: <CalendarOutlined />, perm: 'exams.manage' },
    { key: '/learning', label: 'Learning intelligence', icon: <ExperimentOutlined />, perm: 'exams.manage' },
    { key: '/opportunities', label: 'Exam opportunities', icon: <CalendarOutlined />, perm: 'exams.manage' },
  ] },
  { key: 'monetisation', label: 'Monetisation', icon: <ShopOutlined />, children: [
    { key: '/packages', label: 'Packages', icon: <ShopOutlined />, perm: 'packages.manage' },
    { key: '/plans', label: 'Plans & Subscriptions', icon: <CrownOutlined />, perm: 'subscriptions.manage' },
    { key: '/features', label: 'Feature Flags', icon: <FlagOutlined />, perm: 'features.manage' },
    { key: '/experiments', label: 'Experiments', icon: <ExperimentOutlined />, perm: 'features.manage' },
    { key: '/orders', label: 'Payments', icon: <BankOutlined />, perm: 'payments.manage' },
    { key: '/mentors', label: 'Mentors', icon: <TeamOutlined />, perm: 'mentors.manage' },
    { key: '/commerce', label: 'Audit & revenue', icon: <AuditOutlined />, perm: 'payments.manage' },
    { key: '/ads', label: 'Advertisements', icon: <NotificationOutlined />, perm: 'ads.manage' },
  ] },
  { key: 'rewards', label: 'Coins & Rewards', icon: <WalletOutlined />, children: [
    { key: '/wallet', label: 'Wallet Ledger', icon: <WalletOutlined />, perm: 'wallet.manage' },
    { key: '/coins', label: 'Coin Rules', icon: <WalletOutlined />, perm: 'coins.manage' },
    { key: '/reward-store', label: 'Reward store', icon: <GiftOutlined />, perm: 'coins.manage' },
    { key: '/gift-cards', label: 'Gift Cards', icon: <GiftOutlined />, perm: 'giftcards.manage' },
    { key: '/leaderboards', label: 'Leaderboards', icon: <TrophyOutlined />, perm: 'leaderboards.manage' },
    { key: '/passport', label: 'Exam passport', icon: <TrophyOutlined />, perm: 'exams.manage' },
    { key: '/battles', label: 'Quiz battles', icon: <ThunderboltOutlined />, perm: 'leaderboards.manage' },
    { key: '/referrals', label: 'Referrals & Partners', icon: <ShareAltOutlined />, perm: 'referrals.manage' },
  ] },
  { key: '/students', label: 'Students', icon: <TeamOutlined />, perm: 'students.view' },
  { key: '/notifications', label: 'Notifications', icon: <BellOutlined />, perm: 'notifications.manage' },
  { key: '/support', label: 'Support', icon: <CustomerServiceOutlined />, perm: 'support.manage' },
  { key: '/feedback', label: 'App feedback', icon: <StarOutlined />, perm: 'support.manage' },
  { key: '/organizations', label: 'Coaching organizations', icon: <TeamOutlined />, perm: 'organizations.manage' },
  { key: '/community', label: 'Study circles', icon: <UsergroupAddOutlined />, perm: 'community.manage' },
  { key: '/reports', label: 'Reports', icon: <BarChartOutlined />, perm: 'reports.view' },
  { key: '/cms', label: 'CMS', icon: <FileTextOutlined />, perm: 'cms.manage' },
  { key: 'admin', label: 'Administration', icon: <SafetyOutlined />, children: [
    { key: '/settings', label: 'Settings', icon: <SettingOutlined />, perm: 'settings.manage' },
    { key: '/masters', label: 'Master data', icon: <DatabaseOutlined />, perm: 'settings.manage' },
    { key: '/admins', label: 'Admins & Roles', icon: <UserOutlined />, perm: 'admins.manage' },
    { key: '/audit', label: 'Audit Log', icon: <AuditOutlined />, perm: 'admins.manage' },
  ] },
];

export function AppLayout() {
  const { user, logout, can } = useAuth();
  const { pathname } = useLocation();
  const screens = Grid.useBreakpoint();
  const [collapsed, setCollapsed] = useState(false);
  const mobile = !screens.lg;

  const items = NAV.map((n) => {
    if (!n.children) return can(n.perm!) ? { key: n.key, icon: n.icon, label: <Link to={n.key}>{n.label}</Link> } : null;
    const kids = n.children.filter((c) => can(c.perm)).map((c) => ({ key: c.key, icon: c.icon, label: <Link to={c.key}>{c.label}</Link> }));
    return kids.length ? { key: n.key, icon: n.icon, label: n.label, children: kids } : null;
  }).filter(Boolean) as any[];
  const selected = '/' + (pathname.split('/')[1] ?? '');

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Layout.Sider collapsible collapsed={mobile ? true : collapsed} onCollapse={setCollapsed} collapsedWidth={mobile ? 0 : 80} width={240} trigger={null}
        breakpoint="lg" style={{ position: 'sticky', top: 0, height: '100vh', overflow: 'auto' }}>
        <div style={{ padding: 20, color: '#fff', fontWeight: 700, fontSize: 20, letterSpacing: 0.5 }}>{collapsed && !mobile ? 'Ex' : 'Exvora Admin'}</div>
        <Menu theme="dark" mode="inline" selectedKeys={[selected]} items={items} />
      </Layout.Sider>
      <Layout>
        <Layout.Header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingInline: 16 }}>
          <Button type="text" icon={<MenuOutlined />} onClick={() => setCollapsed(!collapsed)} aria-label="Toggle menu" />
          <Dropdown menu={{ items: [{ key: 'logout', icon: <LogoutOutlined />, label: 'Log out', onClick: logout }] }}>
            <Space style={{ cursor: 'pointer' }}>
              <Avatar style={{ background: '#7C3AED' }}>{user?.name?.[0] ?? 'A'}</Avatar>
              {screens.md && <Space direction="vertical" size={0} style={{ lineHeight: 1.2 }}><Typography.Text strong>{user?.name}</Typography.Text><Typography.Text type="secondary" style={{ fontSize: 12 }}>{user?.adminRoleId?.name}</Typography.Text></Space>}
            </Space>
          </Dropdown>
        </Layout.Header>
        <Layout.Content style={{ padding: mobile ? 8 : 16 }}>
          <Outlet />
        </Layout.Content>
      </Layout>
    </Layout>
  );
}
