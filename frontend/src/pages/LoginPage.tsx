import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, ShieldCheck, User } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';

export default function LoginPage() {
  const navigate = useNavigate();
  const { login, loginAsDemo } = useAuth();
  const { showToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await login(email, password);
      showToast(`Chào mừng trở lại, ${user.fullName}!`);
      if (user.role === 'OWNER') navigate('/chu-san');
      else if (user.role === 'ADMIN') navigate('/admin/chu-san');
      else navigate('/keo');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Email hoặc mật khẩu chưa chính xác.';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  }

  function quickDemo(role: 'PLAYER' | 'OWNER' | 'ADMIN') {
    const u = loginAsDemo(role);
    showToast(`Đang trải nghiệm vai trò ${role === 'PLAYER' ? 'Người chơi' : role === 'OWNER' ? 'Chủ sân' : 'Admin'} (${u.fullName})`, 'info');
    if (role === 'OWNER') navigate('/chu-san');
    else if (role === 'ADMIN') navigate('/admin/chu-san');
    else navigate('/keo');
  }

  return (
    <div className="max-w-md mx-auto py-4 space-y-5">
      <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5">
        <div className="space-y-1">
          <h1 className="text-xl font-extrabold text-slate-900">Đăng nhập VeloPitch</h1>
          <p className="text-sm text-slate-600">
            Vào hẹn kèo, theo dõi tiền cọc và quản lý lịch sân tại TP.HCM.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
              placeholder="ban@example.com"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Mật khẩu</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
              placeholder="Nhập mật khẩu"
            />
          </div>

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
            {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
          </button>
        </form>

        <p className="text-center text-sm text-slate-600">
          Chưa có tài khoản?{' '}
          <Link to="/dang-ky" className="font-bold text-emerald-700 hover:underline">
            Đăng ký ngay
          </Link>
        </p>
      </section>

      {/* Quick Demo Role Switcher for FE review */}
      <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Đăng nhập nhanh (Chế độ xem thử UI)
          </p>
          <p className="text-xs text-slate-600 mt-0.5">
            Chọn vai trò để trải nghiệm đầy đủ các màn hình Người chơi, Chủ sân hoặc Admin.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => quickDemo('PLAYER')}
            className="flex flex-col items-center gap-1.5 p-3 rounded-lg border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/60 transition-colors"
          >
            <User className="w-5 h-5 text-emerald-600" />
            <span className="text-xs font-bold text-slate-900">Người chơi</span>
          </button>
          <button
            type="button"
            onClick={() => quickDemo('OWNER')}
            className="flex flex-col items-center gap-1.5 p-3 rounded-lg border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/60 transition-colors"
          >
            <Building2 className="w-5 h-5 text-emerald-600" />
            <span className="text-xs font-bold text-slate-900">Chủ sân</span>
          </button>
          <button
            type="button"
            onClick={() => quickDemo('ADMIN')}
            className="flex flex-col items-center gap-1.5 p-3 rounded-lg border border-slate-200 hover:border-slate-900 hover:bg-slate-100 transition-colors"
          >
            <ShieldCheck className="w-5 h-5 text-slate-800" />
            <span className="text-xs font-bold text-slate-900">Admin</span>
          </button>
        </div>
      </section>
    </div>
  );
}
