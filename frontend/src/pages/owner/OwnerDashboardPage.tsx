import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  Coins,
  FileSpreadsheet,
  Handshake,
  ReceiptText,
} from 'lucide-react';
import {
  fetchOwnerMatchesApi,
  fetchOwnerPointsApi,
  fetchOwnerSettlementsApi,
  fetchSheetConnectionApi,
} from '../../lib/services';
import {
  formatDateTimeVn,
  formatDateVn,
  formatTimeRangeVn,
  formatVnd,
  getNoShowWindowState,
} from '../../lib/format';
import { useAuth } from '../../contexts/AuthContext';
import { MatchStatusBadge } from '../../components/common/StatusBadge';
import {
  ApprovalStatus,
  MatchStatus,
  SettlementStatus,
  SheetConnectionStatus,
  UserRole,
  UserStatus,
} from '../../types/domain';

function getSheetStatusLabel(status?: SheetConnectionStatus): string {
  if (status === SheetConnectionStatus.ACTIVE) return 'Đang đồng bộ';
  if (status === SheetConnectionStatus.ERROR || status === SheetConnectionStatus.REVOKED) {
    return 'Lỗi đồng bộ';
  }
  return 'Chưa kết nối';
}

export default function OwnerDashboardPage() {
  const { user } = useAuth();
  const isApprovedOwner =
    user?.role === UserRole.OWNER &&
    user?.ownerApprovalStatus !== ApprovalStatus.PENDING &&
    user?.status !== UserStatus.PENDING;

  const { data: points } = useQuery({
    queryKey: ['owner-points'],
    queryFn: fetchOwnerPointsApi,
    enabled: isApprovedOwner,
  });
  const { data: matches = [] } = useQuery({
    queryKey: ['owner-matches'],
    queryFn: fetchOwnerMatchesApi,
    enabled: isApprovedOwner,
  });
  const { data: settlements = [] } = useQuery({
    queryKey: ['owner-settlements'],
    queryFn: fetchOwnerSettlementsApi,
    enabled: isApprovedOwner,
  });
  const { data: sheet } = useQuery({
    queryKey: ['owner-sheet'],
    queryFn: fetchSheetConnectionApi,
    enabled: isApprovedOwner,
  });

  const isPendingApproval =
    user?.ownerApprovalStatus === ApprovalStatus.PENDING || user?.status === UserStatus.PENDING;
  const availablePoints = points?.availablePoints ?? 0;
  const lowPoints = availablePoints < 30;

  const upcomingMatches = matches.filter(
    (m) =>
      (m.status === MatchStatus.CONFIRMED || m.status === MatchStatus.MATCHED) &&
      new Date(m.endAt).getTime() > Date.now(),
  );
  const needsNoShowConfirm = matches.filter(
    (m) => m.status === MatchStatus.CONFIRMED && getNoShowWindowState(m.endAt).active,
  );
  const pendingSettlementAmount = settlements
    .filter((s) => s.status === SettlementStatus.DRAFT)
    .reduce((sum, s) => sum + s.totalAmount, 0);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            Tổng quan chủ sân
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            {user?.businessName || user?.fullName || 'Cụm sân của bạn'} · Theo dõi điểm, lịch sân và tiền cọc đối soát.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/chu-san/lich"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-sm font-bold"
          >
            <CalendarDays className="w-4 h-4" /> Mở lưới lịch slot
          </Link>
        </div>
      </header>

      {/* Pending Admin Approval State Banner (per convention.md Section 5) */}
      {isPendingApproval && (
        <section className="bg-amber-50 border border-amber-300 rounded-xl p-5 flex items-start gap-3">
          <Clock className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="font-bold text-base text-amber-950">
              Hồ sơ Chủ sân đang chờ Admin phê duyệt
            </h2>
            <p className="text-sm text-amber-900 leading-relaxed">
              VeloPitch đang xác minh thông tin cơ sở <strong>{user?.businessName ?? 'của bạn'}</strong>. Sau khi được duyệt, bạn sẽ được tặng ngay 100 điểm miễn phí tháng đầu và mở toàn bộ tính năng đăng kèo, đồng bộ Google Sheet.
            </p>
          </div>
        </section>
      )}

      {/* Low Points Warning Banner (< 30 points) */}
      {points && lowPoints && (
        <section className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-sm text-amber-950">
              <p className="font-bold">
                Điểm khả dụng sắp hết ({availablePoints} điểm &lt; 30 điểm)
              </p>
              <p className="text-xs text-amber-900">
                Mỗi trận hoàn thành trừ 10 điểm. Hãy nạp thêm gói 100 điểm để không bị gián đoạn đăng kèo từ slot trống.
              </p>
            </div>
          </div>
          <Link
            to="/chu-san/diem"
            className="rounded-lg bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 text-xs font-bold shrink-0"
          >
            Mua thêm điểm ngay
          </Link>
        </section>
      )}

      {/* Urgent No-Show Window Banner */}
      {needsNoShowConfirm.length > 0 && (
        <section className="bg-red-50 border border-red-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Clock className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div className="text-sm text-red-950">
              <p className="font-bold">
                Có {needsNoShowConfirm.length} trận vừa kết thúc cần kiểm tra điểm danh (cửa sổ 20 phút)
              </p>
              <p className="text-xs text-red-800">
                Nếu có đội vắng mặt, hãy bấm Báo đội vắng ngay trước khi hết thời gian.
              </p>
            </div>
          </div>
          <Link
            to="/chu-san/keo"
            className="rounded-lg bg-red-600 hover:bg-red-700 text-white px-4 py-2 text-xs font-bold shrink-0"
          >
            Kiểm tra & Báo vắng
          </Link>
        </section>
      )}

      {/* 4 KPI Cards per convention.md Section 5 */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Link
          to="/chu-san/diem"
          className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:border-emerald-300 transition-colors space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Điểm khả dụng</span>
            <Coins className={`w-5 h-5 ${lowPoints ? 'text-amber-600' : 'text-emerald-600'}`} />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
            {availablePoints} điểm
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            Miễn phí: {points?.freePoints ?? 0} · Đã mua: {points?.paidPoints ?? 0} · Tạm giữ: {points?.reservedPoints ?? 0}
          </p>
        </Link>

        <Link
          to="/chu-san/keo"
          className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:border-emerald-300 transition-colors space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Trận sắp tới</span>
            <Handshake className="w-5 h-5 text-blue-600" />
          </div>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
            {upcomingMatches.length} trận
          </p>
          <p className="text-xs text-slate-500">
            {needsNoShowConfirm.length > 0
              ? `${needsNoShowConfirm.length} trận vừa kết thúc cần xác nhận`
              : 'Lịch đá đang vận hành ổn định'}
          </p>
        </Link>

        <Link
          to="/chu-san/doi-soat"
          className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:border-emerald-300 transition-colors space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Tiền cọc chờ đối soát</span>
            <ReceiptText className="w-5 h-5 text-emerald-600" />
          </div>
          <p className="text-2xl font-extrabold text-emerald-700 tabular-nums">
            {formatVnd(pendingSettlementAmount)}
          </p>
          <p className="text-xs text-slate-500">Chi trả định kỳ theo tuần / tháng</p>
        </Link>

        <Link
          to="/chu-san/google-sheet"
          className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm hover:border-emerald-300 transition-colors space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Trạng thái Google Sheet</span>
            <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
          </div>
          <p className="text-lg font-extrabold text-slate-900 flex items-center gap-1.5">
            {sheet?.status === SheetConnectionStatus.ACTIVE ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            ) : (
              <Clock className="w-5 h-5 text-slate-400" />
            )}
            <span>{getSheetStatusLabel(sheet?.status)}</span>
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            {sheet?.lastPullAt ? `Lần cuối: ${formatDateTimeVn(sheet.lastPullAt)}` : 'Chưa chạy đồng bộ'}
          </p>
        </Link>
      </section>

      {/* Upcoming Matches Table */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
          <h2 className="font-bold text-base text-slate-900">Kèo & Booking gần nhất tại sân</h2>
          <Link
            to="/chu-san/keo"
            className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline"
          >
            Xem tất cả <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <th className="px-4 py-3 font-semibold">Mã kèo</th>
                <th className="px-4 py-3 font-semibold">Sân & Thời gian</th>
                <th className="px-4 py-3 font-semibold">Hai đội</th>
                <th className="px-4 py-3 font-semibold">Tổng sân</th>
                <th className="px-4 py-3 font-semibold">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {matches.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">
                    Chưa có kèo hoặc booking nào tại cụm sân của bạn.
                  </td>
                </tr>
              ) : (
                matches.slice(0, 5).map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-slate-800">{m.code}</td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{m.pitchName}</p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {formatDateVn(m.startAt)} · {formatTimeRangeVn(m.startAt, m.endAt)}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {m.teamA?.name ?? 'Chờ đội A'} <strong>vs</strong> {m.teamB?.name ?? 'Đang tìm đối'}
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900 tabular-nums">
                      {formatVnd(m.totalPrice)}
                    </td>
                    <td className="px-4 py-3">
                      <MatchStatusBadge status={m.status} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
