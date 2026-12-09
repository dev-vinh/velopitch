import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, MapPin, Phone, X } from 'lucide-react';
import {
  approveAdminOwnerApi,
  fetchAdminOwnersApi,
  rejectAdminOwnerApi,
} from '../../lib/services';
import { extractApiErrorMessage } from '../../lib/api';
import { formatDateTimeVn } from '../../lib/format';
import { useToast } from '../../contexts/ToastContext';
import { ApprovalStatusBadge } from '../../components/common/StatusBadge';
import { Modal } from '../../components/common/Modal';
import type { ApprovalStatus, OwnerProfileApplication } from '../../types/domain';

export default function AdminOwnersPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [statusTab, setStatusTab] = useState<ApprovalStatus>('PENDING');
  const [rejectTarget, setRejectTarget] = useState<OwnerProfileApplication | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const { data: owners = [], isLoading } = useQuery({
    queryKey: ['admin-owners', statusTab],
    queryFn: () => fetchAdminOwnersApi(statusTab),
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => approveAdminOwnerApi(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-owners'] });
      queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
      showToast('Đã phê duyệt chủ sân và cấp 100 điểm miễn phí tháng đầu!');
    },
    onError: (err: unknown) => showToast(extractApiErrorMessage(err, 'Không thể phê duyệt chủ sân.'), 'error'),
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => rejectAdminOwnerApi(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-owners'] });
      queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
      setRejectTarget(null);
      setRejectReason('');
      showToast('Đã từ chối hồ sơ chủ sân.', 'warning');
    },
    onError: (err: unknown) => showToast(extractApiErrorMessage(err, 'Không thể từ chối hồ sơ chủ sân.'), 'error'),
  });

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-extrabold text-slate-900">Duyệt hồ sơ Chủ sân</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Xác minh thông tin cơ sở sân bóng tại TP.HCM trước khi mở quyền đăng kèo và đồng bộ Google Sheet.
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { key: 'PENDING', label: 'Chờ duyệt' },
            { key: 'APPROVED', label: 'Đã duyệt' },
            { key: 'REJECTED', label: 'Đã từ chối' },
          ] as { key: ApprovalStatus; label: string }[]
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setStatusTab(t.key)}
            className={`px-4 py-2 rounded-full text-xs font-bold border transition-colors ${
              statusTab === t.key
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="h-48 animate-pulse bg-slate-50" />
        ) : owners.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Không có hồ sơ chủ sân nào ở trạng thái này.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <th className="px-4 py-3.5 font-semibold">Tên cơ sở & Địa chỉ</th>
                  <th className="px-4 py-3.5 font-semibold">Người đại diện</th>
                  <th className="px-4 py-3.5 font-semibold">Ngày gửi</th>
                  <th className="px-4 py-3.5 font-semibold">Trạng thái</th>
                  <th className="px-4 py-3.5 font-semibold text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {owners.map((o) => (
                  <tr key={o.userId} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <p className="font-bold text-slate-900">{o.businessName}</p>
                      <p className="text-xs text-slate-600 flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        {o.address}
                      </p>
                      {o.rejectReason && (
                        <p className="text-xs text-red-600 mt-1">Lý do từ chối: {o.rejectReason}</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-slate-900">{o.fullName}</p>
                      <p className="text-xs text-slate-500">{o.email}</p>
                      <p className="text-xs text-slate-500 inline-flex items-center gap-1 tabular-nums">
                        <Phone className="w-3 h-3" /> {o.phone}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateTimeVn(o.createdAt)}
                    </td>
                    <td className="px-4 py-3.5">
                      <ApprovalStatusBadge status={o.approvalStatus} />
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      {o.approvalStatus === 'PENDING' ? (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={approveMutation.isPending}
                            onClick={() => approveMutation.mutate(o.userId)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold"
                          >
                            <Check className="w-3.5 h-3.5" /> Duyệt
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRejectTarget(o);
                              setRejectReason('');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 px-3 py-1.5 text-xs font-bold"
                          >
                            <X className="w-3.5 h-3.5" /> Từ chối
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
        )}
      </section>

      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Từ chối hồ sơ Chủ sân"
        subtitle={rejectTarget?.businessName}
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Lý do từ chối <span className="text-red-600">*</span>
            </label>
            <textarea
              rows={3}
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="VD: Địa chỉ cụm sân chưa rõ ràng hoặc không liên hệ được SĐT xác minh..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejectTarget(null)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={!rejectReason.trim() || rejectMutation.isPending}
              onClick={() =>
                rejectTarget &&
                rejectMutation.mutate({ id: rejectTarget.userId, reason: rejectReason.trim() })
              }
              className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-sm font-bold"
            >
              Xác nhận từ chối
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
