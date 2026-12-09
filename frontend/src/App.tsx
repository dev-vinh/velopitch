import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { PublicLayout } from './components/layouts/PublicLayout';
import { OwnerLayout } from './components/layouts/OwnerLayout';
import { AdminLayout } from './components/layouts/AdminLayout';

// Public, Auth & Player (eager/core mobile bundle)
import HomePage from './pages/HomePage';
import MatchesPage from './pages/MatchesPage';
import MatchDetailPage from './pages/MatchDetailPage';
import FieldsPage from './pages/FieldsPage';
import FieldDetailPage from './pages/FieldDetailPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import CreateMatchPage from './pages/CreateMatchPage';
import MyMatchesPage from './pages/MyMatchesPage';
import DepositPage from './pages/DepositPage';
import TeamsPage from './pages/TeamsPage';
import WalletPage from './pages/WalletPage';
import AccountPage from './pages/AccountPage';
import NotificationsPage from './pages/NotificationsPage';
import BlogListPage from './pages/BlogListPage';
import BlogDetailPage from './pages/BlogDetailPage';

// Owner Portal (lazy-loaded chunk)
const OwnerDashboardPage = lazy(() => import('./pages/owner/OwnerDashboardPage'));
const OwnerFieldsPage = lazy(() => import('./pages/owner/OwnerFieldsPage'));
const OwnerSchedulePage = lazy(() => import('./pages/owner/OwnerSchedulePage'));
const OwnerMatchesPage = lazy(() => import('./pages/owner/OwnerMatchesPage'));
const OwnerSheetSyncPage = lazy(() => import('./pages/owner/OwnerSheetSyncPage'));
const OwnerPointsPage = lazy(() => import('./pages/owner/OwnerPointsPage'));
const OwnerSettlementPage = lazy(() => import('./pages/owner/OwnerSettlementPage'));
const OwnerMcpPage = lazy(() => import('./pages/owner/OwnerMcpPage'));

// Admin Portal (lazy-loaded chunk)
const AdminOwnersPage = lazy(() => import('./pages/admin/AdminOwnersPage'));
const AdminSettingsPage = lazy(() => import('./pages/admin/AdminSettingsPage'));
const AdminMatchesPage = lazy(() => import('./pages/admin/AdminMatchesPage'));
const AdminSuspiciousTxPage = lazy(() => import('./pages/admin/AdminSuspiciousTxPage'));
const AdminLedgerPage = lazy(() => import('./pages/admin/AdminLedgerPage'));
const AdminWithdrawalsPage = lazy(() => import('./pages/admin/AdminWithdrawalsPage'));
const AdminUsersPage = lazy(() => import('./pages/admin/AdminUsersPage'));
const AdminBlogPage = lazy(() => import('./pages/admin/AdminBlogPage'));
const AdminAuditLogPage = lazy(() => import('./pages/admin/AdminAuditLogPage'));

function PageFallback() {
  return (
    <div className="py-12 flex items-center justify-center">
      <div className="h-8 w-8 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin" />
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        {/* Public + Player Shell */}
        <Route element={<PublicLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/keo" element={<MatchesPage />} />
          <Route path="/keo/tao" element={<CreateMatchPage />} />
          <Route path="/keo/:code" element={<MatchDetailPage />} />
          <Route path="/keo/:code/coc" element={<DepositPage />} />
          <Route path="/san" element={<FieldsPage />} />
          <Route path="/san/:id" element={<FieldDetailPage />} />
          <Route path="/dang-nhap" element={<LoginPage />} />
          <Route path="/dang-ky" element={<RegisterPage />} />
          <Route path="/keo-cua-toi" element={<MyMatchesPage />} />
          <Route path="/doi-bong" element={<TeamsPage />} />
          <Route path="/vi" element={<WalletPage />} />
          <Route path="/tai-khoan" element={<AccountPage />} />
          <Route path="/thong-bao" element={<NotificationsPage />} />
          <Route path="/blog" element={<BlogListPage />} />
          <Route path="/blog/:slug" element={<BlogDetailPage />} />
        </Route>

        {/* Owner Portal Shell */}
        <Route path="/chu-san" element={<OwnerLayout />}>
          <Route index element={<OwnerDashboardPage />} />
          <Route path="san" element={<OwnerFieldsPage />} />
          <Route path="lich" element={<OwnerSchedulePage />} />
          <Route path="keo" element={<OwnerMatchesPage />} />
          <Route path="google-sheet" element={<OwnerSheetSyncPage />} />
          <Route path="diem" element={<OwnerPointsPage />} />
          <Route path="doi-soat" element={<OwnerSettlementPage />} />
          <Route path="mcp" element={<OwnerMcpPage />} />
        </Route>

        {/* Admin Portal Shell */}
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<Navigate to="/admin/chu-san" replace />} />
          <Route path="chu-san" element={<AdminOwnersPage />} />
          <Route path="cau-hinh" element={<AdminSettingsPage />} />
          <Route path="keo" element={<AdminMatchesPage />} />
          <Route path="giao-dich" element={<AdminSuspiciousTxPage />} />
          <Route path="so-cai" element={<AdminLedgerPage />} />
          <Route path="rut-tien" element={<AdminWithdrawalsPage />} />
          <Route path="nguoi-dung" element={<AdminUsersPage />} />
          <Route path="blog" element={<AdminBlogPage />} />
          <Route path="nhat-ky" element={<AdminAuditLogPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
