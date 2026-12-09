import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, Unlock } from 'lucide-react';
import { fetchAdminUsersApi, toggleAdminUserLockApi } from '../../lib/services';
import { extractApiErrorMessage } from '../../lib/api';
import { useToast } from '../../contexts/ToastContext';
import { Modal } from '../../components/common/Modal';
import type { UserRole, UserStatus, UserSummary } from '../../types/domain';

export default function AdminUsersPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [roleFilter, setRoleFilter] = useState<UserRole | ''>('');
  const [statusFilter, setStatusFilter] = useState<UserStatus | ''>('');
  const [lockTarget, setLockTarget] = useState<UserSummary | null>(null);
  const [lockReason, setLockReason] = useState('');

  const { data: users = [], isLoading } = useQuery({
    queryKey: ['admin-users', { role: roleFilter, status: statusFilter }],
    queryFn: () =>
      fetchAdminUsersApi({
        role: roleFilter || undefined,
        status: statusFilter || undefined,
      }),
  });

  const toggleLockMutation = useMutation({
    mutationFn: ({ userId, lock, reason }: { userId: string; lock: boolean; reason?: string }) =>
      toggleAdminUserLockApi(userId, lock, reason),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
      setLockTarget(null);
      setLockReason('');
      showToast(
        vars.lock ? 'Đã khóa tài khoản người dùng.' : 'Đã mở khóa tài khoản và reset bộ đếm hủy.',
        vars.lock ? 'warning' : 'success',
      );
    },
    onError: (err: unknown) => showToast(extractApiErrorMessage(err, 'Không thể cập nhật trạng thái tài khoản.'), 'error'),
  });

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-extrabold text-slate-900">Quản lý Người dùng</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Theo dõi số lần hủy liên tiếp, khóa hoặc mở khóa tài khoản vi phạm chính sách.
        </p>
      </header>

      <section className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center gap-3 shadow-sm">
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as UserRole | '')}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold"
        >
          <option value="">Tất cả vai trò</option>
          <option value="PLAYER">Người chơi</option>
          <option value="OWNER">Chủ sân</option>
          <option value="ADMIN">Admin</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as UserStatus | '')}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold"
        >
          <option value="">Tất cả trạng thái</option>
          <option value="ACTIVE">Đang hoạt động</option>
          <option value="PENDING">Chờ duyệt</option>
          <option value="LOCKED">Đã khóa</option>
        </select>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="h-48 animate-pulse bg-slate-50" />
        ) : users.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">Không có người dùng nào phù hợp bộ lọc.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <th className="px-4 py-3.5 font-semibold">Người dùng</th>
                  <th className="px-4 py-3.5 font-semibold">Vai trò</th>
                  <th className="px-4 py-3.5 font-semibold">Hủy liên tiếp</th>
                  <th className="px-4 py-3.5 font-semibold">Trạng thái</th>
                  <th className="px-4 py-3.5 font-semibold text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <p className="font-bold text-slate-900">{u.fullName}</p>
                      <p className="text-xs text-slate-500">
                        {u.email} {u.phone ? `· ${u.phone}` : ''}
                      </p>
                      {u.lockedReason && (
                        <p className="text-xs text-red-600 mt-0.5">Lý do khóa: {u.lockedReason}</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
                        {u.role === 'PLAYER' ? 'Người chơi' : u.role === 'OWNER' ? 'Chủ sân' : 'Admin'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 tabular-nums">
                      <span
                        className={`font-bold ${
                          u.consecutiveCancels >= 3
                            ? 'text-red-600'
                            : u.consecutiveCancels === 2
                              ? 'text-amber-600'
                              : 'text-slate-700'
                        }`}
                      >
                        {u.consecutiveCancels} / 3
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          u.status === 'ACTIVE'
                            ? 'bg-emerald-100 text-emerald-800'
                            : u.status === 'PENDING'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {u.status === 'ACTIVE'
                          ? 'Hoạt động'
                          : u.status === 'PENDING'
                            ? 'Chờ duyệt'
                            : 'Bị khóa'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      {u.role !== 'ADMIN' && (
                        u.status === 'LOCKED' ? (
                          <button
                            type="button"
                            disabled={toggleLockMutation.isPending}
                            onClick={() => toggleLockMutation.mutate({ userId: u.id, lock: false })}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold"
                          >
                            <Unlock className="w-3.5 h-3.5" /> Mở khóa
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setLockTarget(u);
                              setLockReason('');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 px-3 py-1.5 text-xs font-bold"
                          >
                            <Lock className="w-3.5 h-3.5" /> Khóa tài khoản
                          </button>
                        )
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal
        open={Boolean(lockTarget)}
        onClose={() => setLockTarget(null)}
        title="Khóa tài khoản người dùng"
        subtitle={lockTarget ? `${lockTarget.fullName} (${lockTarget.email})` : ''}
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Lý do khóa <span className="text-red-600">*</span>
            </label>
            <textarea
              rows={3}
              value={lockReason}
              onChange={(e) => setLockReason(e.target.value)}
              placeholder="VD: Vi phạm gian lận cọc hoặc hủy kèo liên tiếp..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setLockTarget(null)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={!lockReason.trim() || toggleLockMutation.isPending}
              onClick={() =>
                lockTarget &&
                toggleLockMutation.mutate({
                  userId: lockTarget.id,
                  lock: true,
                  reason: lockReason.trim(),
                })
              }
              className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-sm font-bold"
            >
              Xác nhận khóa
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
