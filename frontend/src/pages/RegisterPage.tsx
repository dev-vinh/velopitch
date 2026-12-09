import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, Info, User } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { extractApiErrorMessage } from '../lib/api';
import { UserRole } from '../types/domain';

type RegisterRole = UserRole.PLAYER | UserRole.OWNER;

export default function RegisterPage() {
  const navigate = useNavigate();
  const { register } = useAuth();
  const { showToast } = useToast();

  const [role, setRole] = useState<RegisterRole>(UserRole.PLAYER);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [address, setAddress] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Mật khẩu cần tối thiểu 8 ký tự.');
      return;
    }
    if (role === UserRole.OWNER && (!businessName.trim() || !address.trim())) {
      setError('Chủ sân cần điền đầy đủ Tên cơ sở và Địa chỉ.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await register({
        email,
        password,
        fullName,
        phone,
        role,
        businessName: role === UserRole.OWNER ? businessName : undefined,
        address: role === UserRole.OWNER ? address : undefined,
      });
      if (user.role === UserRole.OWNER) {
        showToast('Đăng ký Chủ sân thành công! Hồ sơ đang chờ Admin phê duyệt.', 'info');
        navigate('/chu-san');
      } else {
        showToast('Đăng ký tài khoản Người chơi thành công!');
        navigate('/keo');
      }
    } catch (err: unknown) {
      setError(extractApiErrorMessage(err, 'Đăng ký thất bại, vui lòng kiểm tra lại thông tin.'));
    } finally {
      setSubmitting(false);
    }
  }

  let submitLabel = 'Đăng ký Người chơi';
  if (submitting) {
    submitLabel = 'Đang tạo tài khoản...';
  } else if (role === UserRole.OWNER) {
    submitLabel = 'Gửi đăng ký Chủ sân';
  }

  return (
    <div className="max-w-lg mx-auto py-4">
      <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5">
        <div className="space-y-1">
          <h1 className="text-xl font-extrabold text-slate-900">Tạo tài khoản VeloPitch</h1>
          <p className="text-sm text-slate-600">
            Chọn vai trò phù hợp để bắt đầu tìm đối hoặc quản lý lịch cụm sân của bạn.
          </p>
        </div>

        {/* Role Tabs: Người chơi / Chủ sân (per convention.md Section 5) */}
        <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
          <button
            type="button"
            onClick={() => setRole(UserRole.PLAYER)}
            className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-bold transition-all ${
              role === UserRole.PLAYER
                ? 'bg-white text-emerald-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <User className="w-4 h-4" />
            <span>Người chơi</span>
          </button>
          <button
            type="button"
            onClick={() => setRole(UserRole.OWNER)}
            className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-bold transition-all ${
              role === UserRole.OWNER
                ? 'bg-white text-emerald-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Chủ sân</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Họ và tên <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nguyễn Minh Hoàng"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Số điện thoại <span className="text-red-600">*</span>
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0908 456 789"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Email <span className="text-red-600">*</span>
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ban@example.com"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Mật khẩu (tối thiểu 8 ký tự) <span className="text-red-600">*</span>
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
            />
          </div>

          {/* Extra fields when OWNER role selected */}
          {role === UserRole.OWNER && (
            <div className="space-y-3 pt-2 border-t border-slate-200">
              <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 flex items-start gap-2.5 text-xs text-emerald-900">
                <Info className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <span>
                  Tài khoản Chủ sân sẽ được Admin xác minh trong vòng 24 giờ và nhận ngay <strong>100 điểm miễn phí</strong> mỗi tháng.
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tên cơ sở / Cụm sân <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="VD: Cụm sân Phú Nhuận Arena"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Địa chỉ cụm sân (TP.HCM) <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="VD: 128 Hoàng Văn Thụ, Phường 9, Phú Nhuận, TP.HCM"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                />
              </div>
            </div>
          )}

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white py-2.5 text-sm font-bold transition-colors"
          >
            {submitLabel}
          </button>
        </form>

        <p className="text-center text-sm text-slate-600">
          Đã có tài khoản?{' '}
          <Link to="/dang-nhap" className="font-bold text-emerald-700 hover:underline">
            Đăng nhập
          </Link>
        </p>
      </section>
    </div>
  );
}
