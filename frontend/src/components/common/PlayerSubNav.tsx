import { Link, useLocation } from 'react-router-dom';
import { Bell, CalendarCheck2, Shield, User, Wallet } from 'lucide-react';

const LINKS = [
  { to: '/keo-cua-toi', label: 'Kèo của tôi', icon: CalendarCheck2 },
  { to: '/vi', label: 'Ví VeloPitch', icon: Wallet },
  { to: '/doi-bong', label: 'Đội bóng', icon: Shield },
  { to: '/tai-khoan', label: 'Tài khoản', icon: User },
  { to: '/thong-bao', label: 'Thông báo', icon: Bell },
];

export function PlayerSubNav() {
  const { pathname } = useLocation();
  return (
    <nav
      aria-label="Khu vực cá nhân"
      className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
    >
      {LINKS.map(({ to, label, icon: Icon }) => {
        const active = pathname === to;
        return (
          <Link
            key={to}
            to={to}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors ${
              active
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
