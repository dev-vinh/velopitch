import { type ReactNode, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, X } from 'lucide-react';
import { fetchAdminWithdrawalsApi, handleAdminWithdrawalApi } from '../../lib/services';
import { extractApiErrorMessage } from '../../lib/api';
import { formatDateTimeVn, formatVnd } from '../../lib/format';
import { useToast } from '../../contexts/ToastContext';
import { WithdrawalStatusBadge } from '../../components/common/StatusBadge';
import { Modal } from '../../components/common/Modal';
import { WithdrawalStatus, type WithdrawalRequest } from '../../types/domain';

type WithdrawalAction = WithdrawalStatus.PAID | WithdrawalStatus.REJECTED;

export default function AdminWithdrawalsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [actionTarget, setActionTarget] = useState<{
    req: WithdrawalRequest;
    action: WithdrawalAction;
  } | null>(null);
  const [note, setNote] = useState('');

  const { data: withdrawals = [], isLoading } = useQuery({
    queryKey: ['admin-withdrawals'],
    queryFn: fetchAdminWithdrawalsApi,
  });

  const handleMutation = useMutation({
    mutationFn: () =>
      handleAdminWithdrawalApi(
        actionTarget!.req.id,
        actionTarget!.action,
        note.trim() ||
          (actionTarget!.action === WithdrawalStatus.PAID
            ? 'Đã chuyển khoản thành công'
            : 'Thông tin STK không khớp'),
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-withdrawals'] });
      queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
      const isPaid = actionTarget?.action === WithdrawalStatus.PAID;
      showToast(
        isPaid
          ? 'Đã đánh dấu chuyển khoản rút tiền thành công!'
          : 'Đã từ chối yêu cầu rút tiền và hoàn số dư về ví người chơi.',
        isPaid ? 'success' : 'warning',
      );
      setActionTarget(null);
      setNote('');
    },
    onError: (err: unknown) => showToast(extractApiErrorMessage(err, 'Không thể xử lý yêu cầu rút tiền.'), 'error'),
  });

  let withdrawalsContent: ReactNode;
  if (isLoading) {
    withdrawalsContent = <div className="h-48 animate-pulse bg-slate-50" />;
  } else if (withdrawals.length === 0) {
    withdrawalsContent = (
      <div className="p-10 text-center text-sm text-slate-500">Chưa có yêu cầu rút tiền nào.</div>
    );
  } else {
    withdrawalsContent = (
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
              <th className="px-4 py-3.5 font-semibold">Người dùng</th>
              <th className="px-4 py-3.5 font-semibold">Thông tin ngân hàng</th>
              <th className="px-4 py-3.5 font-semibold">Số tiền</th>
              <th className="px-4 py-3.5 font-semibold">Ngày yêu cầu</th>
              <th className="px-4 py-3.5 font-semibold">Trạng thái</th>
              <th className="px-4 py-3.5 font-semibold text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {withdrawals.map((w) => {
              const handledLabel = w.handledAt ? formatDateTimeVn(w.handledAt) : 'Hoàn tất';
              return (
                <tr key={w.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3.5">
                    <p className="font-bold text-slate-900">{w.userName}</p>
                    <p className="text-xs text-slate-500">{w.userEmail}</p>
                  </td>
                  <td className="px-4 py-3.5">
                    <p className="font-mono text-xs font-semibold text-slate-800">{w.bankInfo}</p>
                    {w.note && <p className="text-xs text-slate-500 mt-0.5">Ghi chú: {w.note}</p>}
                  </td>
                  <td className="px-4 py-3.5 font-extrabold text-emerald-700 tabular-nums">
                    {formatVnd(w.amount)}
                  </td>
                  <td className="px-4 py-3.5 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                    {formatDateTimeVn(w.createdAt)}
                  </td>
                  <td className="px-4 py-3.5">
                    <WithdrawalStatusBadge status={w.status} />
                  </td>
                  <td className="px-4 py-3.5 text-right whitespace-nowrap">
                    {w.status === WithdrawalStatus.REQUESTED ? (
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setActionTarget({ req: w, action: WithdrawalStatus.PAID });
                            setNote('');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold"
                        >
                          <Check className="w-3.5 h-3.5" /> Đã chuyển
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActionTarget({ req: w, action: WithdrawalStatus.REJECTED });
                            setNote('');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 px-3 py-1.5 text-xs font-bold"
                        >
                          <X className="w-3.5 h-3.5" /> Từ chối
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">{handledLabel}</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  const isPaidAction = actionTarget?.action === WithdrawalStatus.PAID;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-extrabold text-slate-900">Yêu cầu rút tiền từ Ví</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Đối chiếu số dư, chuyển khoản thủ công về tài khoản ngân hàng người dùng và cập nhật mã giao dịch.
        </p>
      </header>

      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {withdrawalsContent}
      </section>

      <Modal
        open={Boolean(actionTarget)}
        onClose={() => setActionTarget(null)}
        title={isPaidAction ? 'Xác nhận đã chuyển khoản rút tiền' : 'Từ chối yêu cầu rút tiền'}
        subtitle={
          actionTarget
            ? `${actionTarget.req.userName} · ${formatVnd(actionTarget.req.amount)}`
            : ''
        }
      >
        <div className="space-y-4">
          <p className="font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg p-3 text-slate-800">
            {actionTarget?.req.bankInfo}
          </p>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {isPaidAction ? 'Mã UNC / Ghi chú chuyển khoản' : 'Lý do từ chối'}
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                isPaidAction
                  ? 'VD: Đã chuyển VCB · Mã GD FT263440012'
                  : 'VD: Tên chủ tài khoản không trùng khớp'
              }
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setActionTarget(null)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={handleMutation.isPending}
              onClick={() => handleMutation.mutate()}
              className={`px-4 py-2 rounded-lg text-white text-sm font-bold ${
                isPaidAction
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-red-600 hover:bg-red-700'
              }`}
            >
              Xác nhận
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
