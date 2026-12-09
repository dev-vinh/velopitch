import { useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  Building2,
  ChevronDown,
  Handshake,
  LogOut,
  MapPin,
  Plus,
  Shield,
  ShieldCheck,
  User,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { fetchNotificationsApi } from '../../lib/services';

export function PublicLayout() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, loginAsDemo, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications'],
    queryFn: fetchNotificationsApi,
    enabled: Boolean(user),
  });

  const unreadCount = notifications.filter((n) => !n.readAt).length;

  const isActive = (path: string) =>
    path === '/' ? pathname === '/' : pathname === path || pathname.startsWith(`${path}/`);

  const initials = user
    ? user.fullName
        .split(' ')
        .slice(-2)
        .map((w) => w[0])
        .join('')
        .toUpperCase()
    : '';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 h-14 sm:h-16 flex items-center justify-between gap-3">
          {/* Brand Logo */}
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-sm">
              <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" aria-hidden="true">
                <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm0 2a8 8 0 0 1 5.65 2.34l-1.93 1.4-2.5-1.16V4.11A7.94 7.94 0 0 1 12 4Zm-3.22.64v1.94l-2.5 1.16-1.93-1.4A8 8 0 0 1 8.78 4.64ZM4.25 10.1l2.15 1.56-.82 2.66-1.4.43A7.92 7.92 0 0 1 4.25 10.1ZM6.4 17.71l1.51-.46 2.31 1.68v1.89a8 8 0 0 1-3.82-3.11Zm7.38 3.11v-1.89l2.31-1.68 1.51.46a8 8 0 0 1-3.82 3.11ZM19.82 14.75l-1.4-.43-.82-2.66 2.15-1.56a7.92 7.92 0 0 1 .07 4.65ZM12 8.2l3.1 2.25-1.18 3.65H10.08L8.9 10.45Z" />
              </svg>
            </div>
            <div className="flex flex-col leading-none">
              <span className="font-extrabold text-base sm:text-lg tracking-tight text-slate-900">
                VeloPitch
              </span>
              <span className="text-[11px] font-medium text-emerald-700 mt-0.5">
                TP. Hồ Chí Minh
              </span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav aria-label="Điều hướng chính" className="hidden md:flex items-center gap-1">
            <Link
              to="/keo"
              className={`px-3 py-2 rounded-lg text-sm font-semibold transition-colors ${
                pathname === '/keo' || (pathname.startsWith('/keo/') && pathname !== '/keo/tao')
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              Tìm kèo
            </Link>
            <Link
              to="/san"
              className={`px-3 py-2 rounded-lg text-sm font-semibold transition-colors ${
                isActive('/san')
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              Sân bóng
            </Link>
            <Link
              to="/blog"
              className={`px-3 py-2 rounded-lg text-sm font-semibold transition-colors ${
                isActive('/blog')
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              Blog
            </Link>
            <Link
              to="/keo-cua-toi"
              className={`px-3 py-2 rounded-lg text-sm font-semibold transition-colors ${
                ['/keo-cua-toi', '/vi', '/doi-bong', '/tai-khoan'].includes(pathname)
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              Của tôi
            </Link>
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-2">
            <Link
              to="/keo/tao"
              className="hidden md:inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-sm font-semibold transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Tạo kèo</span>
            </Link>

            <Link
              to="/thong-bao"
              aria-label={`Thông báo${unreadCount > 0 ? `, ${unreadCount} chưa đọc` : ''}`}
              className="relative w-9 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center justify-center"
            >
              <Bell className="w-[18px] h-[18px]" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </Link>

            {user ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  className="inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50"
                >
                  <span className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center justify-center">
                    {initials}
                  </span>
                  <span className="hidden sm:block text-xs font-semibold text-slate-800 max-w-[110px] truncate">
                    {user.fullName}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>

                {menuOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
                    <div className="absolute right-0 mt-2 w-60 bg-white rounded-xl border border-slate-200 shadow-lg py-2 z-50 text-sm">
                      <div className="px-3.5 py-2 border-b border-slate-100">
                        <p className="font-bold text-slate-900 truncate">{user.fullName}</p>
                        <p className="text-xs text-slate-500 truncate">{user.email}</p>
                      </div>
                      <div className="py-1">
                        <Link
                          to="/keo-cua-toi"
                          onClick={() => setMenuOpen(false)}
                          className="flex items-center gap-2.5 px-3.5 py-2 hover:bg-slate-50 text-slate-700 font-medium"
                        >
                          <Handshake className="w-4 h-4 text-slate-400" /> Kèo của tôi
                        </Link>
                        <Link
                          to="/vi"
                          onClick={() => setMenuOpen(false)}
                          className="flex items-center gap-2.5 px-3.5 py-2 hover:bg-slate-50 text-slate-700 font-medium"
                        >
                          <Wallet className="w-4 h-4 text-slate-400" /> Ví VeloPitch
                        </Link>
                        <Link
                          to="/doi-bong"
                          onClick={() => setMenuOpen(false)}
                          className="flex items-center gap-2.5 px-3.5 py-2 hover:bg-slate-50 text-slate-700 font-medium"
                        >
                          <Shield className="w-4 h-4 text-slate-400" /> Đội bóng của tôi
                        </Link>
                        <Link
                          to="/tai-khoan"
                          onClick={() => setMenuOpen(false)}
                          className="flex items-center gap-2.5 px-3.5 py-2 hover:bg-slate-50 text-slate-700 font-medium"
                        >
                          <User className="w-4 h-4 text-slate-400" /> Hồ sơ tài khoản
                        </Link>
                      </div>
                      <div className="border-t border-slate-100 py-1">
                        <button
                          type="button"
                          onClick={() => {
                            loginAsDemo('OWNER');
                            setMenuOpen(false);
                            navigate('/chu-san');
                          }}
                          className="w-full flex items-center gap-2.5 px-3.5 py-2 hover:bg-emerald-50 text-emerald-700 font-semibold text-left"
                        >
                          <Building2 className="w-4 h-4" /> Kênh Chủ sân
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            loginAsDemo('ADMIN');
                            setMenuOpen(false);
                            navigate('/admin/chu-san');
                          }}
                          className="w-full flex items-center gap-2.5 px-3.5 py-2 hover:bg-slate-100 text-slate-800 font-semibold text-left"
                        >
                          <ShieldCheck className="w-4 h-4" /> Kênh Admin
                        </button>
                      </div>
                      <div className="border-t border-slate-100 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            logout();
                            setMenuOpen(false);
                            navigate('/');
                          }}
                          className="w-full flex items-center gap-2.5 px-3.5 py-2 hover:bg-red-50 text-red-600 font-semibold text-left"
                        >
                          <LogOut className="w-4 h-4" /> Đăng xuất
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <Link
                to="/dang-nhap"
                className="inline-flex items-center justify-center rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors"
              >
                Đăng nhập
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-5 pb-24 md:pb-10">
        <Outlet />
      </main>

      {/* Desktop Footer */}
      <footer className="hidden md:block bg-white border-t border-slate-200 mt-auto">
        <div className="max-w-6xl mx-auto px-4 py-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span className="font-bold text-slate-800">VeloPitch.vn</span>
            <span>· Nền tảng hẹn kèo & đặt sân bóng đá TP.HCM</span>
          </div>
          <div className="flex items-center gap-5">
            <Link to="/keo" className="hover:text-emerald-700">Tìm kèo</Link>
            <Link to="/san" className="hover:text-emerald-700">Sân bóng</Link>
            <Link to="/blog" className="hover:text-emerald-700">Blog phủi</Link>
            <button
              type="button"
              onClick={() => {
                loginAsDemo('OWNER');
                navigate('/chu-san');
              }}
              className="hover:text-emerald-700 font-medium"
            >
              Dành cho Chủ sân
            </button>
            <button
              type="button"
              onClick={() => {
                loginAsDemo('ADMIN');
                navigate('/admin/cau-hinh');
              }}
              className="hover:text-emerald-700 font-medium"
            >
              Quản trị
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Navigation Bar (4 items per convention.md Section 4) */}
      <nav
        aria-label="Điều hướng di động"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 px-2 py-1.5 grid grid-cols-4 items-center shadow-[0_-2px_10px_rgba(15,23,42,0.04)]"
      >
        <Link
          to="/keo"
          className={`flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold ${
            pathname === '/keo' || (pathname.startsWith('/keo/') && pathname !== '/keo/tao')
              ? 'text-emerald-600'
              : 'text-slate-500'
          }`}
        >
          <Handshake className="w-5 h-5" />
          <span>Tìm kèo</span>
        </Link>

        <Link
          to="/san"
          className={`flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold ${
            isActive('/san') ? 'text-emerald-600' : 'text-slate-500'
          }`}
        >
          <MapPin className="w-5 h-5" />
          <span>Sân bóng</span>
        </Link>

        <Link
          to="/keo/tao"
          className="flex flex-col items-center gap-0.5 py-0.5 text-[11px] font-semibold text-emerald-700"
        >
          <span className="inline-flex items-center justify-center w-10 h-7 rounded-full bg-emerald-600 text-white shadow-sm">
            <Plus className="w-5 h-5" />
          </span>
          <span>Tạo kèo</span>
        </Link>

        <Link
          to="/keo-cua-toi"
          className={`flex flex-col items-center gap-0.5 py-1 text-[11px] font-semibold ${
            ['/keo-cua-toi', '/vi', '/doi-bong', '/tai-khoan'].includes(pathname)
              ? 'text-emerald-600'
              : 'text-slate-500'
          }`}
        >
          <User className="w-5 h-5" />
          <span>Của tôi</span>
        </Link>
      </nav>
    </div>
  );
}
