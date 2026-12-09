import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, ChevronRight } from 'lucide-react';
import { fetchNotificationsApi, markAllNotificationsReadApi } from '../lib/services';
import { formatDateTimeVn } from '../lib/format';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { PlayerSubNav } from '../components/common/PlayerSubNav';

export default function NotificationsPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { showToast } = useToast();

  const { data: notifications = [], isLoading } = useQuery({
    queryKey: ['notifications'],
    queryFn: fetchNotificationsApi,
    enabled: Boolean(user),
  });

  const markAllMutation = useMutation({
    mutationFn: markAllNotificationsReadApi,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      showToast('Đã đánh dấu tất cả thông báo là đã đọc.');
    },
  });

  if (!user) {
    return (
      <div className="max-w-lg mx-auto bg-white rounded-xl border border-slate-200 p-6 text-center space-y-4">
        <h1 className="text-xl font-extrabold text-slate-900">Thông báo</h1>
        <p className="text-sm text-slate-600">Đăng nhập để xem thông báo ghép kèo, cọc và hoàn tiền.</p>
        <Link to="/dang-nhap" className="inline-flex px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold">
          Đăng nhập
        </Link>
      </div>
    );
  }

  const unreadCount = notifications.filter((n) => !n.readAt).length;

  let notificationsContent;
  if (isLoading) {
    notificationsContent = <div className="h-40 rounded-xl bg-white border border-slate-200 animate-pulse" />;
  } else if (notifications.length === 0) {
    notificationsContent = (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
        Chưa có thông báo nào.
      </div>
    );
  } else {
    notificationsContent = (
      <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 shadow-sm overflow-hidden">
        {notifications.map((n) => {
          const unread = !n.readAt;
          const inner = (
            <div
              className={`p-4 flex items-start justify-between gap-3 transition-colors ${
                unread ? 'bg-emerald-50/40 hover:bg-emerald-50/70' : 'hover:bg-slate-50'
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                    unread ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  <Bell className="w-4 h-4" />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <p className="font-bold text-sm text-slate-900">{n.title}</p>
                    {unread && <span className="w-2 h-2 rounded-full bg-red-600 shrink-0" />}
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{n.body}</p>
                  <p className="text-[11px] text-slate-400 tabular-nums">
                    {formatDateTimeVn(n.createdAt)}
                  </p>
                </div>
              </div>
              {n.link && <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />}
            </div>
          );

          return n.link ? (
            <Link key={n.id} to={n.link} className="block">
              {inner}
            </Link>
          ) : (
            <div key={n.id}>{inner}</div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <PlayerSubNav />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">Thông báo</h1>
          <p className="text-sm text-slate-600 tabular-nums">
            {unreadCount > 0 ? `Bạn có ${unreadCount} thông báo chưa đọc.` : 'Tất cả thông báo đã được đọc.'}
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            disabled={markAllMutation.isPending}
            onClick={() => markAllMutation.mutate()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700"
          >
            <CheckCheck className="w-4 h-4 text-emerald-600" />
            Đánh dấu tất cả đã đọc
          </button>
        )}
      </div>

      {notificationsContent}
    </div>
  );
}
