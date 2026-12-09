import { useState } from 'react';
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  FileText,
  Handshake,
  History,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  fetchAdminOwnersApi,
  fetchAdminWithdrawalsApi,
  fetchSuspiciousPaymentsApi,
} from '../../lib/services';
import { ApprovalStatus, PaymentRequestStatus, UserRole, WithdrawalStatus } from '../../types/domain';

export function AdminLayout() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, isLoading, logout } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const isAdmin = user?.role === UserRole.ADMIN;

  const { data: pendingOwners = [] } = useQuery({
    queryKey: ['admin-owners', ApprovalStatus.PENDING],
    queryFn: () => fetchAdminOwnersApi(ApprovalStatus.PENDING),
    enabled: isAdmin,
  });
  const { data: suspicious = [] } = useQuery({
    queryKey: ['admin-suspicious'],
    queryFn: fetchSuspiciousPaymentsApi,
    enabled: isAdmin,
  });
  const { data: withdrawals = [] } = useQuery({
    queryKey: ['admin-withdrawals'],
    queryFn: fetchAdminWithdrawalsApi,
    enabled: isAdmin,
  });

  if (isLoading) {
    return <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">Đang xác thực...</div>;
  }

  if (!user || !isAdmin) {
    return <Navigate to="/dang-nhap" replace />;
  }

  const adminInitials = user.fullName
    .split(/\s+/)
    .slice(-2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  const pendingSuspicious = suspicious.filter((s) => s.status === PaymentRequestStatus.SUSPICIOUS).length;
  const pendingWithdrawals = withdrawals.filter((w) => w.status === WithdrawalStatus.REQUESTED).length;

  const navItems = [
    { to: '/admin/chu-san', label: 'Duyệt chủ sân', icon: UserCheck, badge: pendingOwners.length },
    { to: '/admin/cau-hinh', label: 'Cấu hình', icon: Settings },
    { to: '/admin/keo', label: 'Kèo', icon: Handshake },
    { to: '/admin/giao-dich', label: 'Giao dịch nghi vấn', icon: AlertTriangle, badge: pendingSuspicious },
    { to: '/admin/so-cai', label: 'Sổ cái', icon: BookOpen },
    { to: '/admin/rut-tien', label: 'Yêu cầu rút tiền', icon: Wallet, badge: pendingWithdrawals },
    { to: '/admin/nguoi-dung', label: 'Người dùng', icon: Users },
    { to: '/admin/blog', label: 'Blog', icon: FileText },
    { to: '/admin/nhat-ky', label: 'Audit log', icon: History },
  ];

  const renderSidebar = (onSelect?: () => void) => (
    <div className="flex flex-col justify-between h-full">
      <div className="space-y-6">
        <div className="flex items-center gap-2.5 px-2">
          <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="leading-tight">
            <p className="font-extrabold text-base text-white">VeloPitch</p>
            <p className="text-xs font-medium text-slate-400">Quản trị hệ thống</p>
          </div>
        </div>

        <nav aria-label="Menu quản trị" className="flex flex-col gap-1">
          {navItems.map(({ to, label, icon: Icon, badge }) => {
            const active = pathname === to || pathname.startsWith(`${to}/`);
            return (
              <Link
                key={to}
                to={to}
                onClick={onSelect}
                className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  <span className="truncate">{label}</span>
                </span>
                {badge !== undefined && badge > 0 && (
                  <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-red-600 text-white text-xs font-bold inline-flex items-center justify-center tabular-nums">
                    {badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-slate-800 pt-4 space-y-2">
        <div className="flex items-center gap-2.5 px-2">
          <div className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
            {adminInitials}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-white truncate">
              {user.fullName}
            </p>
            <p className="text-[11px] text-slate-400 truncate">
              {user.email}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 pt-1">
          <Link
            to="/"
            onClick={onSelect}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Về trang chủ
          </Link>
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/dang-nhap');
            }}
            aria-label="Đăng xuất"
            className="p-2 rounded-lg text-slate-400 hover:bg-red-950 hover:text-red-400"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Dark Slate Sidebar (#0F172A) */}
      <aside className="hidden lg:flex w-64 shrink-0 bg-slate-900 text-slate-50 p-4 sticky top-0 h-screen">
        {renderSidebar()}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setDrawerOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-slate-900 text-slate-50 h-full p-4 shadow-xl z-10">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Đóng menu"
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
            {renderSidebar(() => setDrawerOpen(false))}
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="lg:hidden sticky top-0 z-30 bg-slate-900 text-white px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Mở menu quản trị"
              className="p-2 -ml-2 rounded-lg hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-extrabold text-sm">VeloPitch Admin</span>
          </div>
          {pendingOwners.length > 0 && (
            <Link
              to="/admin/chu-san"
              className="px-2.5 py-1 rounded-full bg-red-600 text-white text-xs font-bold tabular-nums"
            >
              {pendingOwners.length} chờ duyệt
            </Link>
          )}
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
