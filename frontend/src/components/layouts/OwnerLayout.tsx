import { useState } from 'react';
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Bot,
  Building2,
  CalendarDays,
  Coins,
  FileSpreadsheet,
  Handshake,
  LayoutDashboard,
  LogOut,
  Menu,
  ReceiptText,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { fetchOwnerPointsApi } from '../../lib/services';
import { ApprovalStatus, UserRole } from '../../types/domain';

function getOwnerApprovalLabel(status?: ApprovalStatus): string {
  if (status === ApprovalStatus.PENDING) return 'Chờ Admin duyệt';
  if (status === ApprovalStatus.REJECTED) return 'Hồ sơ bị từ chối';
  return 'Đã duyệt hoạt động';
}

const OWNER_NAV = [
  { to: '/chu-san', label: 'Tổng quan', icon: LayoutDashboard, exact: true },
  { to: '/chu-san/san', label: 'Sân của tôi', icon: Building2 },
  { to: '/chu-san/lich', label: 'Lịch slot', icon: CalendarDays },
  { to: '/chu-san/keo', label: 'Kèo & Booking', icon: Handshake },
  { to: '/chu-san/google-sheet', label: 'Google Sheet', icon: FileSpreadsheet },
  { to: '/chu-san/diem', label: 'Điểm', icon: Coins, showPoints: true },
  { to: '/chu-san/doi-soat', label: 'Đối soát', icon: ReceiptText },
  { to: '/chu-san/mcp', label: 'Kết nối Claude', icon: Bot },
];

export function OwnerLayout() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, isLoading, logout } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const isOwner = user?.role === UserRole.OWNER;

  const { data: points } = useQuery({
    queryKey: ['owner-points'],
    queryFn: fetchOwnerPointsApi,
    enabled: isOwner && user?.ownerApprovalStatus !== ApprovalStatus.PENDING,
  });

  if (isLoading) {
    return <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">Đang xác thực...</div>;
  }

  if (!user || !isOwner) {
    return <Navigate to="/dang-nhap" replace />;
  }

  const availablePoints = points?.availablePoints ?? 0;
  const lowPoints = Boolean(points) && availablePoints < 30;
  const ownerDisplayName = user.businessName || user.fullName;
  const ownerInitials = ownerDisplayName
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  const renderNav = (onSelect?: () => void) => (
    <div className="flex flex-col justify-between h-full">
      <div className="space-y-6">
        <div className="flex items-center gap-2.5 px-2">
          <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div className="leading-tight">
            <p className="font-extrabold text-base text-slate-900">VeloPitch</p>
            <p className="text-xs font-semibold text-emerald-700">Chủ sân</p>
          </div>
        </div>

        <nav aria-label="Menu chủ sân" className="flex flex-col gap-1">
          {OWNER_NAV.map(({ to, label, icon: Icon, exact, showPoints }) => {
            const active = exact ? pathname === to : pathname.startsWith(to);
            return (
              <Link
                key={to}
                to={to}
                onClick={onSelect}
                className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  <span>{label}</span>
                </span>
                {showPoints && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-bold tabular-nums ${
                      lowPoints
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {availablePoints} điểm
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-slate-200 pt-4 space-y-2">
        <div className="flex items-center gap-2.5 px-2">
          <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center text-xs font-bold shrink-0">
            {ownerInitials}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 truncate">
              {ownerDisplayName}
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              {getOwnerApprovalLabel(user.ownerApprovalStatus)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 pt-1">
          <Link
            to="/"
            onClick={onSelect}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Trang người chơi
          </Link>
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/dang-nhap');
            }}
            aria-label="Đăng xuất"
            className="p-2 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 bg-white border-r border-slate-200 p-4 sticky top-0 h-screen">
        {renderNav()}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setDrawerOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full p-4 shadow-xl z-10">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Đóng menu"
              className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
            {renderNav(() => setDrawerOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Top Bar */}
        <header className="lg:hidden sticky top-0 z-30 bg-white border-b border-slate-200 px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Mở menu chủ sân"
              className="p-2 -ml-2 rounded-lg text-slate-700 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-extrabold text-sm text-slate-900">VeloPitch Chủ sân</span>
          </div>
          <Link
            to="/chu-san/diem"
            className={`px-2.5 py-1 rounded-full text-xs font-bold tabular-nums ${
              lowPoints ? 'bg-amber-100 text-amber-800' : 'bg-emerald-50 text-emerald-700'
            }`}
          >
            {availablePoints} điểm
          </Link>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
