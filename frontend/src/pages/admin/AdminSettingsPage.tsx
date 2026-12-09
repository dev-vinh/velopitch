import { FormEvent, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Info, Save } from 'lucide-react';
import { fetchSystemSettingsApi, updateSystemSettingsApi } from '../../lib/services';
import { extractApiErrorMessage } from '../../lib/api';
import { useToast } from '../../contexts/ToastContext';
import type { SystemSettingsMap } from '../../types/domain';

export default function AdminSettingsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const { data: settings, isLoading } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: fetchSystemSettingsApi,
  });

  const [form, setForm] = useState<SystemSettingsMap | null>(null);

  useEffect(() => {
    if (settings) setForm(settings);
  }, [settings]);

  const saveMutation = useMutation({
    mutationFn: (next: SystemSettingsMap) => updateSystemSettingsApi(next),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-settings'] });
      queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
      showToast('Đã lưu cấu hình nghiệp vụ và ghi nhận vào Audit Log!');
    },
    onError: (err: unknown) => showToast(extractApiErrorMessage(err, 'Không thể lưu cấu hình hệ thống.'), 'error'),
  });

  if (isLoading || !form) {
    return <div className="h-96 rounded-xl bg-white border border-slate-200 animate-pulse" />;
  }

  const setField = (key: keyof SystemSettingsMap, value: string) => {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    saveMutation.mutate(form);
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-5xl space-y-6 pb-20">
      <header>
        <h1 className="text-2xl font-extrabold text-slate-900">Cấu hình nghiệp vụ hệ thống</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Quản lý tham số tiền cọc, thời hạn hủy kèo, chia cọc phạt và điểm chủ sân áp dụng trên toàn hệ thống VeloPitch.
        </p>
      </header>

      {/* Card 1: Cọc & Thời gian */}
      <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5">
        <div className="border-b border-slate-100 pb-3">
          <h2 className="font-bold text-lg text-slate-900">Cọc & Thời gian</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Thiết lập tỷ lệ cọc bắt buộc, thời gian giữ chỗ QR và mốc hủy kèo hợp lệ.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <label className="space-y-1.5 block">
            <span className="text-xs font-bold text-slate-800">Tỷ lệ cọc mỗi đội (%)</span>
            <input
              type="number"
              min={1}
              max={50}
              value={form['deposit.percent']}
              onChange={(e) => setField('deposit.percent', e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
            />
            <span className="text-xs text-slate-500 block">Áp dụng trên tổng tiền sân của mỗi kèo.</span>
          </label>

          <label className="space-y-1.5 block">
            <span className="text-xs font-bold text-slate-800">Cửa sổ thanh toán cọc (phút)</span>
            <input
              type="number"
              min={5}
              max={60}
              value={form['match.pay_window_minutes']}
              onChange={(e) => setField('match.pay_window_minutes', e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
            />
            <span className="text-xs text-slate-500 block">
              Quá 15 phút chưa đủ 2 đội cọc, tiền tự động hoàn về ví.
            </span>
          </label>

          <label className="space-y-1.5 block">
            <span className="text-xs font-bold text-slate-800">Hạn hủy trước giờ đá (giờ)</span>
            <input
              type="number"
              min={1}
              max={24}
              value={form['match.cancel_cutoff_hours']}
              onChange={(e) => setField('match.cancel_cutoff_hours', e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
            />
            <span className="text-xs text-slate-500 block">
              Hủy trước mốc này được hoàn 100% cọc; sau mốc này mất cọc.
            </span>
          </label>

          <label className="space-y-1.5 block">
            <span className="text-xs font-bold text-slate-800">Cửa sổ báo đội vắng (phút)</span>
            <input
              type="number"
              min={5}
              max={120}
              value={form['match.noshow_report_minutes']}
              onChange={(e) => setField('match.noshow_report_minutes', e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
            />
            <span className="text-xs text-slate-500 block">
              Khoảng thời gian sau khi kết thúc trận để chủ sân bấm Báo đội vắng.
            </span>
          </label>
        </div>
      </section>

      {/* Card 2: Kỷ luật & Chia cọc phạt */}
      <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5">
        <div className="border-b border-slate-100 pb-3">
          <h2 className="font-bold text-lg text-slate-900">Kỷ luật & Chia cọc phạt</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Ngưỡng cảnh báo, khóa tài khoản khi hủy liên tiếp và tỷ lệ phân bổ cọc phạt khi có 1 đội vắng.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <label className="space-y-1.5 block">
            <span className="text-xs font-bold text-slate-800">Cảnh báo hủy lần</span>
            <input
              type="number"
              min={1}
              max={10}
              value={form['cancel.warn_at']}
              onChange={(e) => setField('cancel.warn_at', e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
            />
            <span className="text-xs text-slate-500 block">
              Hiện cảnh báo cam trên hồ sơ người chơi.
            </span>
          </label>

          <label className="space-y-1.5 block">
            <span className="text-xs font-bold text-slate-800">Khóa tài khoản lần</span>
            <input
              type="number"
              min={2}
              max={10}
              value={form['cancel.lock_at']}
              onChange={(e) => setField('cancel.lock_at', e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
            />
            <span className="text-xs text-slate-500 block">
              Tự động khóa khi hủy muộn hoặc vắng mặt lần 3.
            </span>
          </label>

          <label className="space-y-1.5 block">
            <span className="text-xs font-bold text-slate-800">Chia cọc phạt cho chủ sân (%)</span>
            <input
              type="number"
              min={0}
              max={100}
              value={form['penalty.owner_share_percent']}
              onChange={(e) => setField('penalty.owner_share_percent', e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
            />
            <span className="font-mono text-xs text-slate-500 block">
              penalty.owner_share_percent (0 = 100% cho đội đến)
            </span>
          </label>
        </div>
      </section>

      {/* Card 3: Điểm chủ sân */}
      <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5">
        <div className="border-b border-slate-100 pb-3">
          <h2 className="font-bold text-lg text-slate-900">Điểm chủ sân & Đồng bộ</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Hạn mức điểm miễn phí hàng tháng, điểm trừ mỗi trận và gói nạp điểm mặc định.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <label className="space-y-1.5 block">
            <span className="text-xs font-bold text-slate-800">Điểm miễn phí mỗi tháng</span>
            <input
              type="number"
              min={0}
              value={form['points.free_monthly']}
              onChange={(e) => setField('points.free_monthly', e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
            />
            <span className="text-xs text-slate-500 block">Cấp mới vào ngày 01 hàng tháng.</span>
          </label>

          <label className="space-y-1.5 block">
            <span className="text-xs font-bold text-slate-800">Điểm trừ mỗi trận</span>
            <input
              type="number"
              min={1}
              value={form['points.per_match']}
              onChange={(e) => setField('points.per_match', e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
            />
            <span className="text-xs text-slate-500 block">Khóa nút đăng kèo khi điểm &lt; 10.</span>
          </label>

          <label className="space-y-1.5 block">
            <span className="text-xs font-bold text-slate-800">Giá gói mặc định 100 điểm (VNĐ)</span>
            <input
              type="number"
              min={50000}
              step={10000}
              value={form['points.default_package_price'] ?? '200000'}
              onChange={(e) => setField('points.default_package_price', e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
            />
            <span className="text-xs text-slate-500 block">Mặc định: 100 điểm = 200.000đ.</span>
          </label>
        </div>
      </section>

      {/* Sticky Bottom Save Bar (Prompt 6.6) */}
      <footer className="sticky bottom-4 z-20 bg-white border border-slate-200 rounded-xl shadow-lg px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Info className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Mọi thay đổi có hiệu lực ngay và được ghi vào Audit Log.</span>
        </div>
        <button
          type="submit"
          disabled={saveMutation.isPending}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white px-5 py-2.5 text-sm font-bold shrink-0"
        >
          <Save className="w-4 h-4" />
          <span>{saveMutation.isPending ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
        </button>
      </footer>
    </form>
  );
}
