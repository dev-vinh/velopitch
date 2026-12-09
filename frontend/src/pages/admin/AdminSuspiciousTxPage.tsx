import type { ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import {
  fetchSuspiciousPaymentsApi,
  resolveSuspiciousPaymentApi,
} from '../../lib/services';
import { extractApiErrorMessage } from '../../lib/api';
import { formatDateTimeVn, formatVnd } from '../../lib/format';
import { useToast } from '../../contexts/ToastContext';
import { PaymentStatusBadge } from '../../components/common/StatusBadge';
import { PaymentPurpose, PaymentRequestStatus } from '../../types/domain';

export default function AdminSuspiciousTxPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const { data: payments = [], isLoading } = useQuery({
    queryKey: ['admin-suspicious'],
    queryFn: fetchSuspiciousPaymentsApi,
  });

  const resolveMutation = useMutation({
    mutationFn: ({
      id,
      status,
    }: {
      id: string;
      status: PaymentRequestStatus.PAID | PaymentRequestStatus.FAILED;
    }) => resolveSuspiciousPaymentApi(id, status),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['admin-suspicious'] });
      queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
      showToast(
        vars.status === PaymentRequestStatus.PAID
          ? 'Đã xác nhận đối soát thủ công giao dịch thành công!'
          : 'Đã đánh dấu giao dịch lỗi / từ chối.',
        vars.status === PaymentRequestStatus.PAID ? 'success' : 'warning',
      );
    },
    onError: (err: unknown) => showToast(extractApiErrorMessage(err, 'Không thể xử lý giao dịch nghi vấn.'), 'error'),
  });

  let paymentsContent: ReactNode;
  if (isLoading) {
    paymentsContent = <div className="h-48 animate-pulse bg-slate-50" />;
  } else if (payments.length === 0) {
    paymentsContent = (
      <div className="p-10 text-center text-sm text-slate-500">
        Không có giao dịch nghi vấn nào.
      </div>
    );
  } else {
    paymentsContent = (
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
              <th className="px-4 py-3.5 font-semibold">Mã đơn / Thời gian</th>
              <th className="px-4 py-3.5 font-semibold">Người chuyển & Mục đích</th>
              <th className="px-4 py-3.5 font-semibold">Yêu cầu vs Thực nhận</th>
              <th className="px-4 py-3.5 font-semibold">Lý do cảnh báo</th>
              <th className="px-4 py-3.5 font-semibold">Trạng thái</th>
              <th className="px-4 py-3.5 font-semibold text-right">Xử lý</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {payments.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50/70">
                <td className="px-4 py-3.5">
                  <p className="font-mono text-xs font-bold text-slate-900">{p.gatewayOrderCode}</p>
                  <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                    {formatDateTimeVn(p.createdAt)} · {p.gateway}
                  </p>
                </td>
                <td className="px-4 py-3.5">
                  <p className="font-semibold text-slate-900">{p.userName}</p>
                  <p className="text-xs text-slate-500">
                    {p.purpose === PaymentPurpose.DEPOSIT ? `Cọc kèo #${p.matchCode}` : 'Mua gói điểm'}
                  </p>
                  <p className="font-mono text-[11px] text-slate-600 mt-0.5">
                    ND: {p.transferNote}
                  </p>
                </td>
                <td className="px-4 py-3.5 text-xs tabular-nums">
                  <p className="text-slate-500">
                    Yêu cầu: <strong className="text-slate-900">{formatVnd(p.expectedAmount)}</strong>
                  </p>
                  <p
                    className={`font-bold mt-0.5 ${
                      p.receivedAmount !== p.expectedAmount ? 'text-red-600' : 'text-emerald-700'
                    }`}
                  >
                    Thực nhận: {formatVnd(p.receivedAmount)}
                  </p>
                </td>
                <td className="px-4 py-3.5 text-xs text-red-800 max-w-xs">
                  <div className="flex items-start gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <span>{p.reason}</span>
                  </div>
                </td>
                <td className="px-4 py-3.5">
                  <PaymentStatusBadge status={p.status} />
                </td>
                <td className="px-4 py-3.5 text-right whitespace-nowrap">
                  {p.status === PaymentRequestStatus.SUSPICIOUS ? (
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        disabled={resolveMutation.isPending}
                        onClick={() =>
                          resolveMutation.mutate({ id: p.id, status: PaymentRequestStatus.PAID })
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Khớp thủ công
                      </button>
                      <button
                        type="button"
                        disabled={resolveMutation.isPending}
                        onClick={() =>
                          resolveMutation.mutate({ id: p.id, status: PaymentRequestStatus.FAILED })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 px-3 py-1.5 text-xs font-bold"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Đánh dấu lỗi
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs text-slate-400">Đã xử lý</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-extrabold text-slate-900">Giao dịch nghi vấn (SUSPICIOUS)</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Các giao dịch chuyển khoản sai số tiền hoặc sửa nội dung cần đối soát thủ công từ webhook PayOS.
        </p>
      </header>

      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {paymentsContent}
      </section>
    </div>
  );
}
