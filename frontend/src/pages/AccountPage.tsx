import { FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { AlertTriangle, Ban, LogOut, ShieldCheck, User } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { extractApiErrorMessage } from '../lib/api';
import { formatUserRole } from '../lib/format';
import { updateProfileApi } from '../lib/services';
import { PlayerSubNav } from '../components/common/PlayerSubNav';
import { UserStatus } from '../types/domain';

export default function AccountPage() {
  const navigate = useNavigate();
  const { user, updateLocalUser, logout } = useAuth();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');

  useEffect(() => {
    if (user) {
      setFullName(user.fullName ?? '');
      setPhone(user.phone ?? '');
    }
  }, [user]);

  const saveProfileMutation = useMutation({
    mutationFn: () => updateProfileApi({ fullName: fullName.trim(), phone: phone.trim() }),
    onSuccess: (updated) => {
      updateLocalUser({ fullName: updated.fullName, phone: updated.phone });
      showToast('Đã cập nhật thông tin tài khoản!');
    },
    onError: (err: unknown) =>
      showToast(extractApiErrorMessage(err, 'Không thể cập nhật thông tin tài khoản.'), 'error'),
  });

  if (!user) {
    return (
      <div className="max-w-lg mx-auto bg-white rounded-xl border border-slate-200 p-6 text-center space-y-4">
        <p className="font-bold text-slate-900">Bạn chưa đăng nhập</p>
        <p className="text-sm text-slate-600">Vui lòng đăng nhập để xem và chỉnh sửa hồ sơ tài khoản.</p>
        <Link
          to="/dang-nhap"
          className="inline-flex px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
        >
          Đi tới Đăng nhập
        </Link>
      </div>
    );
  }

  function handleSave(e: FormEvent) {
    e.preventDefault();
    saveProfileMutation.mutate();
  }

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <PlayerSubNav />

      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">Hồ sơ tài khoản</h1>
        <p className="text-sm text-slate-600">
          Quản lý thông tin liên hệ hiển thị cho đối thủ sau khi chốt kèo.
        </p>
      </div>

      {/* Amber Discipline Warning Banner when consecutiveCancels === 2 (per convention.md Section 5) */}
      {user.consecutiveCancels === 2 && user.status !== UserStatus.LOCKED && (
        <section className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1 text-sm text-amber-950">
            <p className="font-bold">
              Cảnh báo kỷ luật: Bạn đã có 2 lần hủy kèo liên tiếp
            </p>
            <p className="text-xs leading-relaxed text-amber-900">
              Nếu tiếp tục hủy kèo hoặc vắng mặt ở lần thứ 3, tài khoản của bạn sẽ bị khóa tự động theo quy định bảo vệ cộng đồng VeloPitch. Hãy hoàn thành trận tiếp theo đúng hẹn để xóa mốc cảnh báo.
            </p>
          </div>
        </section>
      )}

      {/* Red Locked Account Banner */}
      {user.status === UserStatus.LOCKED && (
        <section className="bg-red-50 border border-red-300 rounded-xl p-4 flex items-start gap-3">
          <Ban className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div className="space-y-1 text-sm text-red-950">
            <p className="font-bold">Tài khoản đang bị khóa</p>
            <p className="text-xs text-red-900">
              Lý do: {user.lockedReason ?? 'Vi phạm chính sách hủy/vắng mặt lần thứ 3.'} Vui lòng liên hệ quản trị viên để được hỗ trợ mở khóa.
            </p>
          </div>
        </section>
      )}

      {/* Profile Card */}
      <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-5">
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-extrabold">
              <User className="w-6 h-6" />
            </div>
            <div>
              <p className="font-bold text-base text-slate-900">{user.fullName}</p>
              <p className="text-xs text-slate-500">{user.email}</p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-xs font-bold">
              {formatUserRole(user.role)}
            </span>
            <span className="text-[11px] text-slate-500 tabular-nums">
              Số lần hủy liên tiếp: <strong>{user.consecutiveCancels}/3</strong>
            </span>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Họ và tên</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Số điện thoại (đội trưởng)
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email đăng nhập</label>
            <input
              type="email"
              disabled
              value={user.email}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 px-4 py-2 text-sm font-semibold"
            >
              <LogOut className="w-4 h-4" /> Đăng xuất
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2 text-sm font-bold"
            >
              <ShieldCheck className="w-4 h-4" /> Lưu thay đổi
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
