import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Avatar, Breadcrumb, Button, Drawer, Dropdown, Grid, Layout, Menu, Tooltip, Typography, theme } from 'antd';
import {
  AppstoreOutlined, AuditOutlined, BankOutlined, BarChartOutlined, BellOutlined, BookOutlined, BulbOutlined, CalendarOutlined,
  ControlOutlined, CreditCardOutlined, CustomerServiceOutlined, DashboardOutlined, DatabaseOutlined, ExclamationCircleOutlined,
  ExperimentOutlined, FileDoneOutlined, GlobalOutlined, FileTextOutlined, FlagOutlined, FundOutlined, GiftOutlined, IdcardOutlined, LogoutOutlined,
  MenuFoldOutlined, MenuOutlined, MenuUnfoldOutlined, MoneyCollectOutlined, NotificationOutlined, PartitionOutlined,
  QuestionCircleOutlined, ReadOutlined, SafetyOutlined, ScheduleOutlined, SettingOutlined, ShareAltOutlined, ShopOutlined,
  ShoppingOutlined, SolutionOutlined, StarOutlined, TeamOutlined, ThunderboltOutlined, TransactionOutlined, TrophyOutlined,
  UserOutlined, UsergroupAddOutlined, WalletOutlined, CrownOutlined,
} from '@ant-design/icons';
import { useAuth } from '../auth/AuthContext';

interface NavLeaf { key: string; label: string; icon: ReactNode; perm: string; altPerm?: string }
interface NavItem { key: string; label: string; icon: ReactNode; perm?: string; section: string; children?: NavLeaf[] }

/** Every admin route, its permission and its sidebar section. Order here is sidebar order. */
export const NAV: NavItem[] = [
  { section: 'Overview', key: '/', label: 'Dashboard', icon: <DashboardOutlined />, perm: 'dashboard.view' },
  { section: 'Overview', key: '/reports', label: 'Reports', icon: <BarChartOutlined />, perm: 'reports.view' },
  { section: 'Manage', key: 'content', label: 'Content', icon: <AppstoreOutlined />, children: [
    { key: '/catalog', label: 'Categories', icon: <PartitionOutlined />, perm: 'catalog.manage' },
    { key: '/subjects', label: 'Subjects & Topics', icon: <BookOutlined />, perm: 'catalog.manage' },
    { key: '/questions', label: 'Question Bank', icon: <QuestionCircleOutlined />, perm: 'questions.manage' },
    { key: '/question-reports', label: 'Question reports', icon: <ExclamationCircleOutlined />, perm: 'questions.manage' },
    { key: '/current-affairs', label: 'Current affairs', icon: <GlobalOutlined />, perm: 'questions.manage' },
    { key: '/exams', label: 'Exams', icon: <FileDoneOutlined />, perm: 'exams.manage' },
    { key: '/flashcards', label: 'Flashcards', icon: <ReadOutlined />, perm: 'flashcards.manage' },
    { key: '/daily-practice', label: 'Practice & tournaments', icon: <CalendarOutlined />, perm: 'exams.manage', altPerm: 'leaderboards.manage' },
    { key: '/learning', label: 'Learning intelligence', icon: <BulbOutlined />, perm: 'exams.manage' },
    { key: '/opportunities', label: 'Exam opportunities', icon: <ScheduleOutlined />, perm: 'exams.manage' },
  ] },
  { section: 'Manage', key: 'monetisation', label: 'Monetisation', icon: <MoneyCollectOutlined />, children: [
    { key: '/packages', label: 'Packages', icon: <ShopOutlined />, perm: 'packages.manage' },
    { key: '/plans', label: 'Plans & Subscriptions', icon: <CrownOutlined />, perm: 'subscriptions.manage' },
    { key: '/features', label: 'Feature Flags', icon: <FlagOutlined />, perm: 'features.manage' },
    { key: '/experiments', label: 'Experiments', icon: <ExperimentOutlined />, perm: 'features.manage' },
    { key: '/orders', label: 'Payments', icon: <TransactionOutlined />, perm: 'payments.manage' },
    { key: '/mentors', label: 'Mentors', icon: <SolutionOutlined />, perm: 'mentors.manage' },
    { key: '/commerce', label: 'Audit & revenue', icon: <FundOutlined />, perm: 'payments.manage' },
    { key: '/ads', label: 'Advertisements', icon: <NotificationOutlined />, perm: 'ads.manage' },
  ] },
  { section: 'Manage', key: 'rewards', label: 'Coins & Rewards', icon: <GiftOutlined />, children: [
    { key: '/wallet', label: 'Wallet Ledger', icon: <WalletOutlined />, perm: 'wallet.manage' },
    { key: '/coins', label: 'Coin Rules', icon: <ControlOutlined />, perm: 'coins.manage' },
    { key: '/reward-store', label: 'Reward store', icon: <ShoppingOutlined />, perm: 'coins.manage' },
    { key: '/gift-cards', label: 'Gift Cards', icon: <CreditCardOutlined />, perm: 'giftcards.manage' },
    { key: '/leaderboards', label: 'Leaderboards', icon: <TrophyOutlined />, perm: 'leaderboards.manage' },
    { key: '/passport', label: 'Exam passport', icon: <IdcardOutlined />, perm: 'exams.manage' },
    { key: '/battles', label: 'Quiz battles', icon: <ThunderboltOutlined />, perm: 'leaderboards.manage' },
    { key: '/referrals', label: 'Referrals & Partners', icon: <ShareAltOutlined />, perm: 'referrals.manage' },
  ] },
  { section: 'Manage', key: '/cms', label: 'CMS', icon: <FileTextOutlined />, perm: 'cms.manage' },
  { section: 'People', key: '/students', label: 'Students', icon: <TeamOutlined />, perm: 'students.view' },
  { section: 'People', key: '/organizations', label: 'Coaching organizations', icon: <BankOutlined />, perm: 'organizations.manage' },
  { section: 'People', key: '/community', label: 'Study circles', icon: <UsergroupAddOutlined />, perm: 'community.manage' },
  { section: 'Engagement', key: '/notifications', label: 'Notifications', icon: <BellOutlined />, perm: 'notifications.manage' },
  { section: 'Engagement', key: '/support', label: 'Support', icon: <CustomerServiceOutlined />, perm: 'support.manage' },
  { section: 'Engagement', key: '/feedback', label: 'App feedback', icon: <StarOutlined />, perm: 'support.manage' },
  { section: 'System', key: 'admin', label: 'Administration', icon: <SafetyOutlined />, children: [
    { key: '/settings', label: 'Settings', icon: <SettingOutlined />, perm: 'settings.manage' },
    { key: '/masters', label: 'Master data', icon: <DatabaseOutlined />, perm: 'settings.manage' },
    { key: '/admins', label: 'Admins & Roles', icon: <UserOutlined />, perm: 'admins.manage' },
    { key: '/audit', label: 'Audit Log', icon: <AuditOutlined />, perm: 'admins.manage' },
  ] },
];

/** path → its label and parent group, for breadcrumbs and the tab title. */
const TRAIL = new Map<string, { label: string; group?: NavItem }>();
for (const n of NAV) {
  if (!n.children) TRAIL.set(n.key, { label: n.label });
  for (const c of n.children ?? []) TRAIL.set(c.key, { label: c.label, group: n });
}

const COLLAPSE_KEY = 'exvora.admin.navCollapsed';

export function AppLayout() {
  const { user, logout, can } = useAuth();
  const { pathname } = useLocation();
  const { token } = theme.useToken();
  const screens = Grid.useBreakpoint();
  const mobile = !screens.lg;
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1');
  const [drawer, setDrawer] = useState(false);
  const narrow = collapsed && !mobile;

  const selected = '/' + (pathname.split('/')[1] ?? '');
  const here = TRAIL.get(selected);
  const sub = pathname.split('/').length > 2 && selected !== '/' ? 'Details' : null; // e.g. /exams/:id

  useEffect(() => { document.title = `${here?.label ?? 'Admin'} · Exvora Admin`; }, [here?.label]);
  useEffect(() => setDrawer(false), [pathname]);

  const toggle = () => {
    if (mobile) return setDrawer(true);
    localStorage.setItem(COLLAPSE_KEY, collapsed ? '0' : '1');
    setCollapsed(!collapsed);
  };

  const items = useMemo(() => {
    const visible = NAV.map((n) => {
      if (!n.children) return can(n.perm!) ? { section: n.section, item: { key: n.key, icon: n.icon, label: <Link to={n.key}>{n.label}</Link> } } : null;
      const kids = n.children.filter((c) => can(c.perm) || (c.altPerm && can(c.altPerm))).map((c) => ({ key: c.key, icon: c.icon, label: <Link to={c.key}>{c.label}</Link> }));
      return kids.length ? { section: n.section, item: { key: n.key, icon: n.icon, label: n.label, children: kids } } : null;
    }).filter(Boolean) as { section: string; item: any }[];
    const sections = [...new Set(visible.map((v) => v.section))];
    // Collapsed rail has no room for section titles: separate the sections with dividers instead.
    return narrow
      ? sections.flatMap((s, i) => [...(i ? [{ type: 'divider' as const, key: `d-${s}` }] : []), ...visible.filter((v) => v.section === s).map((v) => v.item)])
      : sections.map((s) => ({ type: 'group' as const, key: `g-${s}`, label: s, children: visible.filter((v) => v.section === s).map((v) => v.item) }));
  }, [can, narrow]);

  const nav = (
    <>
      <Link to="/" className="ex-logo" aria-label="Exvora Admin home" style={{ color: token.colorText }}>
        <span className="ex-logo-mark"><TrophyOutlined /></span>
        {!narrow && <span><b>Exvora</b><small>Admin console</small></span>}
      </Link>
      <nav className="ex-nav" aria-label="Main">
        <Menu mode="inline" selectedKeys={[selected]} defaultOpenKeys={here?.group ? [here.group.key] : []} items={items} />
      </nav>
    </>
  );

  const crumbs = [
    ...(here?.group ? [{ title: here.group.label }] : []),
    ...(here ? [{ title: sub ? <Link to={selected}>{here.label}</Link> : <Typography.Text strong>{here.label}</Typography.Text> }] : []),
    ...(sub ? [{ title: <Typography.Text strong>{sub}</Typography.Text> }] : []),
  ];

  return (
    <Layout style={{ minHeight: '100vh', '--ex-line': token.colorBorderSecondary, '--ex-hover': token.colorFillTertiary } as CSSProperties}>
      {mobile ? (
        <Drawer placement="left" open={drawer} onClose={() => setDrawer(false)} size={280} closable={false}
          styles={{ body: { padding: 0 } }} classNames={{ body: 'ex-drawer-nav' }}>
          {nav}
        </Drawer>
      ) : (
        <Layout.Sider className="ex-sider" collapsible collapsed={collapsed} collapsedWidth={76} width={256} trigger={null}
          style={{ position: 'sticky', top: 0, height: '100vh' }}>
          {nav}
        </Layout.Sider>
      )}
      <Layout>
        <Layout.Header className="ex-header" style={{ background: `${token.colorBgLayout}D9`, borderBottom: `1px solid ${token.colorBorderSecondary}` }}>
          <Tooltip title={mobile ? 'Open menu' : collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            <Button type="text" onClick={toggle} aria-label="Toggle menu"
              icon={mobile ? <MenuOutlined /> : collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />} />
          </Tooltip>
          <Breadcrumb items={crumbs} style={{ flex: 1 }} />
          <Dropdown trigger={['click']} placement="bottomRight" menu={{ items: [
            { key: 'me', disabled: true, style: { cursor: 'default' }, label: (
              <div style={{ minWidth: 200, padding: '4px 0' }}>
                <Typography.Text strong style={{ display: 'block' }}>{user?.name}</Typography.Text>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>{user?.email}</Typography.Text>
              </div>
            ) },
            { type: 'divider' },
            { key: 'logout', icon: <LogoutOutlined />, label: 'Log out', danger: true, onClick: logout },
          ] }}>
            <div className="ex-user" role="button" tabIndex={0} aria-label="Account menu">
              <Avatar className="ex-avatar">{user?.name?.[0]?.toUpperCase() ?? 'A'}</Avatar>
              {screens.md && (
                <div style={{ lineHeight: 1.25 }}>
                  <Typography.Text strong style={{ display: 'block' }}>{user?.name}</Typography.Text>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>{user?.adminRoleId?.name ?? 'Admin'}</Typography.Text>
                </div>
              )}
            </div>
          </Dropdown>
        </Layout.Header>
        <Layout.Content className="ex-content">
          {/* keyed by section only, so a param change (/exams/new → /exams/:id) never remounts the page */}
          <div className="ex-page" key={selected}><Outlet /></div>
        </Layout.Content>
      </Layout>
    </Layout>
  );
}
