import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Coins, Gift, Lock, QrCode, ShoppingBag } from 'lucide-react';
import { buyOwnerPointsApi, fetchOwnerPointsApi } from '../../lib/services';
import { formatDateTimeVn, formatVnd } from '../../lib/format';
import { useToast } from '../../contexts/ToastContext';
import { Modal } from '../../components/common/Modal';
import type { PointTxType } from '../../types/domain';

const TX_TYPE_META: Record<PointTxType, { label: string; className: string }> = {
  MONTHLY_GRANT: { label: 'Cấp miễn phí tháng', className: 'bg-emerald-100 text-emerald-800' },
  PURCHASE: { label: 'Mua gói điểm', className: 'bg-blue-100 text-blue-800' },
  RESERVE: { label: 'Tạm giữ đăng kèo', className: 'bg-amber-100 text-amber-800' },
  RELEASE: { label: 'Hoàn điểm tạm giữ', className: 'bg-emerald-50 text-emerald-700' },
  CHARGE: { label: 'Trừ điểm trận xong', className: 'bg-slate-200 text-slate-800' },
  ADJUST: { label: 'Điều chỉnh Admin', className: 'bg-indigo-100 text-indigo-800' },
};

export default function OwnerPointsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [buyingPkgId, setBuyingPkgId] = useState<string | null>(null);

  const { data: points, isLoading } = useQuery({
    queryKey: ['owner-points'],
    queryFn: fetchOwnerPointsApi,
  });

  const purchaseMutation = useMutation({
    mutationFn: (pkgId: string) => buyOwnerPointsApi(pkgId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['owner-points'] });
      setBuyingPkgId(null);
      showToast('Đã xác nhận thanh toán VietQR và cộng điểm vào tài khoản!');
    },
  });

  if (isLoading || !points) {
    return <div className="h-72 rounded-xl bg-white border border-slate-200 animate-pulse" />;
  }

  const selectedPkg = points.packages.find((p) => p.id === buyingPkgId);

  return (
    <div className="space-y-6 max-w-5xl">
      <header>
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
          Quản lý Điểm & Mua gói
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Hệ thống tặng 100 điểm miễn phí đầu mỗi tháng và trừ 10 điểm khi hoàn thành mỗi trận đấu.
        </p>
      </header>

      {points.availablePoints < 30 && (
        <section className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex items-start gap-3 text-sm text-amber-950">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Cảnh báo: Điểm khả dụng dưới 30 điểm</p>
            <p className="text-xs text-amber-900 mt-0.5">
              Khi điểm khả dụng nhỏ hơn 10 điểm, nút Đăng kèo từ slot trống sẽ tạm khóa. Vui lòng mua thêm gói bên dưới.
            </p>
          </div>
        </section>
      )}

      {/* 3 Clearly Separated Point Numbers per convention.md Section 5 */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Điểm miễn phí tháng {points.freeResetMonth}
            </span>
            <Gift className="w-5 h-5 text-emerald-600" />
          </div>
          <p className="text-3xl font-extrabold text-emerald-700 tabular-nums">
            {points.freePoints} <span className="text-sm font-bold text-slate-500">điểm</span>
          </p>
          <p className="text-xs text-slate-500">Ưu tiên trừ trước, reset ngày 01 hàng tháng</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Điểm đã mua</span>
            <Coins className="w-5 h-5 text-blue-600" />
          </div>
          <p className="text-3xl font-extrabold text-slate-900 tabular-nums">
            {points.paidPoints} <span className="text-sm font-bold text-slate-500">điểm</span>
          </p>
          <p className="text-xs text-slate-500">Không hết hạn, bảo lưu cộng dồn qua các tháng</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Đang tạm giữ</span>
            <Lock className="w-5 h-5 text-amber-600" />
          </div>
          <p className="text-3xl font-extrabold text-amber-700 tabular-nums">
            {points.reservedPoints} <span className="text-sm font-bold text-slate-500">điểm</span>
          </p>
          <p className="text-xs text-slate-500">Tạm giữ cho các kèo chủ sân đang mở / chờ đá</p>
        </div>
      </section>

      {/* Buy Point Packages via VietQR */}
      <section className="space-y-3">
        <h2 className="font-bold text-base text-slate-900 flex items-center gap-2">
          <ShoppingBag className="w-5 h-5 text-emerald-600" />
          <span>Mua gói điểm qua VietQR</span>
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {points.packages.map((pkg) => (
            <div
              key={pkg.id}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between gap-4 hover:border-emerald-300 transition-colors"
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-extrabold text-lg text-slate-900">{pkg.name}</h3>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-xs font-bold tabular-nums">
                    +{pkg.points} điểm
                  </span>
                </div>
                <p className="text-2xl font-extrabold text-emerald-700 tabular-nums">
                  {formatVnd(pkg.price)}
                </p>
                <p className="text-xs text-slate-500 tabular-nums">
                  Tương đương {formatVnd(Math.round(pkg.price / (pkg.points / 10)))} / trận đấu thành công
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBuyingPkgId(pkg.id)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 text-sm font-bold"
              >
                <QrCode className="w-4 h-4" />
                <span>Mua ngay qua VietQR</span>
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Point History Table */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="font-bold text-base text-slate-900">Lịch sử biến động điểm</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <th className="px-4 py-3 font-semibold">Thời gian</th>
                <th className="px-4 py-3 font-semibold">Loại giao dịch</th>
                <th className="px-4 py-3 font-semibold">Ghi chú</th>
                <th className="px-4 py-3 font-semibold text-right">Điểm</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {points.transactions.map((tx) => {
                const meta = TX_TYPE_META[tx.type];
                const positive = tx.points > 0;
                return (
                  <tr key={tx.id}>
                    <td className="px-4 py-3 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateTimeVn(tx.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${meta.className}`}>
                        {meta.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-800">{tx.note}</td>
                    <td
                      className={`px-4 py-3 text-right font-bold tabular-nums ${
                        positive ? 'text-emerald-700' : 'text-slate-900'
                      }`}
                    >
                      {positive ? '+' : ''}
                      {tx.points}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* VietQR Purchase Modal */}
      <Modal
        open={Boolean(selectedPkg)}
        onClose={() => setBuyingPkgId(null)}
        title={`Thanh toán VietQR · ${selectedPkg?.name ?? ''}`}
        subtitle="Điểm sẽ được cộng tự động sau tối đa 60 giây khi chuyển khoản đúng nội dung"
      >
        {selectedPkg && (
          <div className="space-y-4">
            <div className="flex flex-col items-center gap-2 py-2">
              <div className="w-44 h-44 rounded-xl border-2 border-slate-200 bg-slate-50 flex flex-col items-center justify-center gap-2">
                <QrCode className="w-16 h-16 text-slate-800" />
                <span className="text-xs font-bold text-emerald-700">VietQR · Mua điểm Chủ sân</span>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">Số tiền thanh toán</span>
                <span className="font-extrabold text-emerald-700 tabular-nums">
                  {formatVnd(selectedPkg.price)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Nội dung chuyển khoản</span>
                <span className="font-mono font-bold text-slate-900">
                  DIEM {selectedPkg.points} PHUNHUAN
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBuyingPkgId(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={purchaseMutation.isPending}
                onClick={() => purchaseMutation.mutate(selectedPkg.id)}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
              >
                {purchaseMutation.isPending ? 'Đang xác nhận...' : 'Xác nhận đã chuyển (Demo)'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
