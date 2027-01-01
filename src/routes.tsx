import { ReactElement } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Result, Spin } from 'antd';
import { useAuth } from './auth/AuthContext';
import { AppLayout } from './layout/AppLayout';
import { LoginPage } from './pages/LoginPage';
import { PublicPage } from './pages/PublicPage';

const PUBLIC_PAGES: Record<string, string> = { '/privacy-policy': 'privacy', '/terms-and-conditions': 'terms' };
import { DashboardPage } from './pages/DashboardPage';
import { CatalogPage, SubjectsPage } from './pages/CatalogPages';
import { QuestionsPage } from './pages/QuestionsPage';
import { QuestionReportsPage } from './pages/QuestionReportsPage';
import { OpportunitiesPage } from './pages/OpportunitiesPage';
import { OrganizationsPage } from './pages/OrganizationsPage';
import { ExperimentsPage } from './pages/ExperimentsPage';
import { ExamsPage, ExamBuilderPage } from './pages/ExamPages';
import { SchedulePage } from './pages/SchedulePage';
import { MentorsPage } from './pages/MentorsPage';
import { CommercePage } from './pages/CommercePage';
import { PackagesPage, PlansPage, FeaturesPage, OrdersPage, AdsPage } from './pages/MonetisationPages';
import { WalletPage, CoinsPage, GiftCardsPage, LeaderboardsPage, ReferralsPage, RewardStorePage } from './pages/RewardPages';
import { StudentsPage } from './pages/StudentsPage';
import { FeedbackPage } from './pages/FeedbackPage';
import { NotificationsPage, SupportPage, CmsPage, FlashcardsPage } from './pages/EngagementPages';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage, AdminsPage, AuditPage, MastersPage } from './pages/AdminPages';
import { LearningSettingsPage, BattlesPage, CommunityPage, PassportPage, CurrentAffairsPage } from './pages/LearningPages';

function Guard({ perm, children }: { perm?: string; children: ReactElement }) {
  const { can } = useAuth();
  return !perm || can(perm) ? children : <Result status="403" title="You don't have access to this page" subTitle="Your admin role does not include this section. Ask a super admin if you need it." />;
}

export function AppRoutes() {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();
  const publicSlug = PUBLIC_PAGES[pathname.replace(/\/$/, '')];
  if (publicSlug) return <PublicPage slug={publicSlug} />; // open to everyone, before the login gate
  if (loading) return <Spin fullscreen />;
  if (!user) return <Routes><Route path="*" element={<LoginPage />} /></Routes>;
  const g = (perm: string, el: ReactElement) => <Guard perm={perm}>{el}</Guard>;
  return (
    <Routes>
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route element={<AppLayout />}>
        <Route index element={g('dashboard.view', <DashboardPage />)} />
        <Route path="catalog" element={g('catalog.manage', <CatalogPage />)} />
        <Route path="subjects" element={g('catalog.manage', <SubjectsPage />)} />
        <Route path="questions" element={g('questions.manage', <QuestionsPage />)} />
        <Route path="question-reports" element={g('questions.manage', <QuestionReportsPage />)} />
        <Route path="exams" element={g('exams.manage', <ExamsPage />)} />
        <Route path="exams/:id" element={g('exams.manage', <ExamBuilderPage />)} />
        <Route path="flashcards" element={g('flashcards.manage', <FlashcardsPage />)} />
        <Route path="daily-practice" element={<SchedulePage />} />
        <Route path="learning" element={g('exams.manage', <LearningSettingsPage />)} />
        <Route path="experiments" element={g('features.manage', <ExperimentsPage />)} />
        <Route path="opportunities" element={g('exams.manage', <OpportunitiesPage />)} />
        <Route path="passport" element={g('exams.manage', <PassportPage />)} />
        <Route path="current-affairs" element={g('questions.manage', <CurrentAffairsPage />)} />
        <Route path="battles" element={g('leaderboards.manage', <BattlesPage />)} />
        <Route path="organizations" element={g('organizations.manage', <OrganizationsPage />)} />
        <Route path="community" element={g('community.manage', <CommunityPage />)} />
        <Route path="packages" element={g('packages.manage', <PackagesPage />)} />
        <Route path="plans" element={g('subscriptions.manage', <PlansPage />)} />
        <Route path="features" element={g('features.manage', <FeaturesPage />)} />
        <Route path="orders" element={g('payments.manage', <OrdersPage />)} />
        <Route path="mentors" element={g('mentors.manage', <MentorsPage />)} />
        <Route path="commerce" element={g('payments.manage', <CommercePage />)} />
        <Route path="ads" element={g('ads.manage', <AdsPage />)} />
        <Route path="wallet" element={g('wallet.manage', <WalletPage />)} />
        <Route path="coins" element={g('coins.manage', <CoinsPage />)} />
        <Route path="reward-store" element={g('coins.manage', <RewardStorePage />)} />
        <Route path="gift-cards" element={g('giftcards.manage', <GiftCardsPage />)} />
        <Route path="leaderboards" element={g('leaderboards.manage', <LeaderboardsPage />)} />
        <Route path="referrals" element={g('referrals.manage', <ReferralsPage />)} />
        <Route path="students" element={g('students.view', <StudentsPage />)} />
        <Route path="notifications" element={g('notifications.manage', <NotificationsPage />)} />
        <Route path="support" element={g('support.manage', <SupportPage />)} />
        <Route path="feedback" element={g('support.manage', <FeedbackPage />)} />
        <Route path="reports" element={g('reports.view', <ReportsPage />)} />
        <Route path="cms" element={g('cms.manage', <CmsPage />)} />
        <Route path="settings" element={g('settings.manage', <SettingsPage />)} />
        <Route path="masters" element={g('settings.manage', <MastersPage />)} />
        <Route path="admins" element={g('admins.manage', <AdminsPage />)} />
        <Route path="audit" element={g('admins.manage', <AuditPage />)} />
        <Route path="*" element={<Result status="404" title="Page not found" subTitle="This address does not match any page in the admin console. Use the sidebar to find what you need." />} />
      </Route>
    </Routes>
  );
}
