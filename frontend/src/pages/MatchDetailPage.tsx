import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  Phone,
  ShieldAlert,
  Users,
} from 'lucide-react';
import {
  cancelMatchApi,
  fetchMatchByCodeApi,
  fetchTeamsApi,
  joinMatchApi,
} from '../lib/services';
import {
  canCancelMatch,
  formatDateVn,
  formatTeamLevel,
  formatTimeRangeVn,
  formatVnd,
} from '../lib/format';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { extractApiErrorMessage } from '../lib/api';
import {
  MatchStatusBadge,
  OwnerPostedBadge,
  PitchTypeBadge,
} from '../components/common/StatusBadge';
import { PriceBreakdownBox } from '../components/common/PriceBreakdownBox';
import { CountdownTimer } from '../components/common/CountdownTimer';
import { Modal } from '../components/common/Modal';

export default function MatchDetailPage() {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  const { data: match, isLoading } = useQuery({
    queryKey: ['match', code],
    queryFn: () => fetchMatchByCodeApi(code),
  });

  const { data: teams = [] } = useQuery({
    queryKey: ['teams'],
    queryFn: fetchTeamsApi,
    enabled: Boolean(user),
  });

  const effectiveTeamId = selectedTeamId || teams[0]?.id || '';

  const joinMutation = useMutation({
    mutationFn: () => joinMatchApi(code, effectiveTeamId),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['match', code] });
      queryClient.invalidateQueries({ queryKey: ['matches'] });
      showToast('Nhận kèo thành công! Vui lòng hoàn tất cọc 15% trong 15 phút.');
      if (updated.status === 'MATCHED') {
        navigate(`/keo/${updated.code}/coc`);
      }
    },
    onError: (err: unknown) => showToast(extractApiErrorMessage(err, 'Không thể nhận kèo.'), 'error'),
  });

  const cancelMutation = useMutation({
    mutationFn: () => cancelMatchApi(code, cancelReason || 'Đội bận đột xuất'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['match', code] });
      queryClient.invalidateQueries({ queryKey: ['my-matches'] });
      queryClient.invalidateQueries({ queryKey: ['wallet'] });
      setCancelModalOpen(false);
      showToast('Đã hủy kèo thành công. Tiền cọc (nếu có) đã được hoàn về ví.');
    },
    onError: (err: unknown) => showToast(extractApiErrorMessage(err, 'Không thể hủy kèo.'), 'error'),
  });

  if (isLoading) {
    return <div className="h-72 rounded-xl bg-white border border-slate-200 animate-pulse" />;
  }

  if (!match) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-3">
        <p className="font-bold text-slate-900">Không tìm thấy kèo #{code}</p>
        <Link
          to="/keo"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold"
        >
          Quay lại danh sách kèo
        </Link>
      </div>
    );
  }

  const isParticipant =
    Boolean(user) &&
    (match.teamA?.ownerUserId === user?.id ||
      match.teamB?.ownerUserId === user?.id ||
      match.createdByUserId === user?.id);

  const isConfirmed = match.status === 'CONFIRMED';
  const showCancelButton =
    isParticipant &&
    (match.status === 'OPEN' || match.status === 'CONFIRMED') &&
    canCancelMatch(match.startAt);

  const opponent =
    user && match.teamA?.ownerUserId === user.id ? match.teamB : match.teamA;

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Back breadcrumb */}
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/keo"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Danh sách kèo</span>
        </Link>
        <span className="font-mono text-xs font-bold text-slate-600 bg-white border border-slate-200 px-2.5 py-1 rounded-lg">
          Mã kèo: {match.code}
        </span>
      </div>

      {/* Match Header Card */}
      <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <PitchTypeBadge type={match.pitchType} />
            <MatchStatusBadge status={match.status} />
            {match.createdByType === 'OWNER' && <OwnerPostedBadge />}
          </div>
          {match.status === 'MATCHED' && match.payDeadlineAt && (
            <CountdownTimer
              targetAt={match.payDeadlineAt}
              serverTime={match.serverTime}
              prefix="Còn"
              suffix="để cọc"
              variant="warning"
            />
          )}
        </div>

        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            {match.fieldName} – {match.pitchName}
          </h1>
          <div className="mt-2 space-y-1.5 text-sm text-slate-600">
            <p className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <span>{match.fieldAddress}</span>
            </p>
            <p className="flex items-center gap-2 font-semibold text-slate-900 tabular-nums">
              <Calendar className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                {formatDateVn(match.startAt)} · {formatTimeRangeVn(match.startAt, match.endAt)}
              </span>
            </p>
          </div>
        </div>

        {match.note && (
          <div className="bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 text-sm text-slate-700">
            <span className="font-semibold text-slate-900">Ghi chú: </span>
            {match.note}
          </div>
        )}
      </section>

      {/* Confirmed Opponent Contact Card (ONLY when CONFIRMED per convention.md) */}
      {isConfirmed && opponent && (
        <section className="bg-blue-50 border border-blue-200 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-blue-800 font-bold text-sm">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Đã chốt kèo – Thông tin liên hệ đối thủ</span>
            </div>
            <p className="text-sm text-slate-800">
              Đội trưởng <strong>{opponent.captainName}</strong> ({opponent.name})
            </p>
            <p className="font-mono text-base font-bold text-blue-900 tabular-nums">
              {opponent.captainPhone}
            </p>
          </div>
          <a
            href={`tel:${opponent.captainPhone.replace(/\s+/g, '')}`}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 text-sm font-semibold shrink-0"
          >
            <Phone className="w-4 h-4" />
            <span>Gọi đối thủ</span>
          </a>
        </section>
      )}

      {/* Teams Lineup */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Đội A</span>
            {match.depositA && (
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                  match.depositA.status === 'PAID'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {match.depositA.status === 'PAID' ? 'Đã cọc ✓' : 'Chờ cọc'}
              </span>
            )}
          </div>
          {match.teamA ? (
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <p className="font-bold text-slate-900">{match.teamA.name}</p>
                <p className="text-xs text-slate-600">
                  {match.teamA.district} · Trình độ {formatTeamLevel(match.teamA.level)}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500 italic">Đang chờ đội đầu tiên nhận kèo chủ sân</p>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Đội B</span>
            {match.depositB && (
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                  match.depositB.status === 'PAID'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {match.depositB.status === 'PAID' ? 'Đã cọc ✓' : 'Chờ cọc'}
              </span>
            )}
          </div>
          {match.teamB ? (
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-800 flex items-center justify-center font-bold">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <p className="font-bold text-slate-900">{match.teamB.name}</p>
                <p className="text-xs text-slate-600">
                  {match.teamB.district} · Trình độ {formatTeamLevel(match.teamB.level)}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-emerald-700 font-medium">
              Đang tìm đối thủ nhận kèo này
            </p>
          )}
        </div>
      </section>

      {/* Transparent Financial Breakdown */}
      <PriceBreakdownBox
        totalPrice={match.totalPrice}
        splitA={match.splitA}
        splitB={match.splitB}
        teamALabel={match.teamA ? `Đội A (${match.teamA.name})` : 'Đội A'}
        teamBLabel={match.teamB ? `Đội B (${match.teamB.name})` : 'Đội B (Bạn)'}
      />

      {/* Cancellation Policy Summary (>= 4h) */}
      <section className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div className="text-xs sm:text-sm text-amber-900 space-y-1">
          <p className="font-bold">Chính sách cọc & hủy kèo VeloPitch</p>
          <ul className="list-disc pl-4 space-y-0.5 text-amber-900/90">
            <li>
              Sau khi nhận kèo, hai đội có <strong>15 phút</strong> để cọc{' '}
              <strong className="tabular-nums">{formatVnd(match.depositEach)}</strong> (15% giá sân).
            </li>
            <li>
              Hủy trước giờ đá <strong>≥ 4 giờ</strong> được hoàn 100% tiền cọc về ví VeloPitch.
            </li>
            <li>
              Hủy sát giờ (&lt; 4 giờ) hoặc vắng mặt sẽ bị mất tiền cọc và tính 1 lần vi phạm kỷ luật.
            </li>
          </ul>
        </div>
      </section>

      {/* Primary Action Area */}
      <section className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4">
        {match.status === 'OPEN' && !isParticipant && (
          <div className="space-y-3">
            {user ? (
              teams.length === 0 ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-sm text-slate-600">
                    Bạn chưa có đội bóng nào. Tạo đội bóng trước để nhận kèo này.
                  </p>
                  <Link
                    to="/doi-bong"
                    className="inline-flex items-center justify-center rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 text-sm font-bold shrink-0"
                  >
                    Tạo đội bóng ngay
                  </Link>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Chọn đội của bạn để nhận kèo
                    </label>
                    <select
                      value={effectiveTeamId}
                      onChange={(e) => setSelectedTeamId(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-medium"
                    >
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.district} · {formatTeamLevel(t.level)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    disabled={!effectiveTeamId || joinMutation.isPending}
                    onClick={() => joinMutation.mutate()}
                    className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white py-3 text-sm font-bold transition-colors"
                  >
                    {joinMutation.isPending
                      ? 'Đang ghép kèo...'
                      : `Nhận kèo ngay · Cọc ${formatVnd(match.depositEach)}`}
                  </button>
                </>
              )
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-sm text-slate-600">
                  Đăng nhập tài khoản Người chơi để nhận kèo và tiến hành cọc 15%.
                </p>
                <Link
                  to="/dang-nhap"
                  className="inline-flex items-center justify-center rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 text-sm font-bold shrink-0"
                >
                  Đăng nhập để nhận kèo
                </Link>
              </div>
            )}
          </div>
        )}

        {match.status === 'MATCHED' && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm text-amber-800 font-semibold">
              <Clock className="w-4 h-4 shrink-0" />
              <span>Kèo đang chờ hai đội hoàn tất tiền cọc 15%</span>
            </div>
            <Link
              to={`/keo/${match.code}/coc`}
              className="inline-flex items-center justify-center rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 text-sm font-bold shrink-0"
            >
              Vào màn hình cọc QR ({formatVnd(match.depositEach)})
            </Link>
          </div>
        )}

        {showCancelButton && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <p className="text-xs text-slate-600">
              Còn ≥ 4 giờ trước giờ đá: bạn có thể hủy kèo hợp lệ và nhận hoàn 100% cọc.
            </p>
            <button
              type="button"
              onClick={() => setCancelModalOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 px-4 py-2 text-sm font-semibold shrink-0"
            >
              <AlertTriangle className="w-4 h-4" />
              <span>Hủy kèo</span>
            </button>
          </div>
        )}

        {isParticipant && match.status === 'CONFIRMED' && !canCancelMatch(match.startAt) && (
          <p className="text-xs text-slate-500">
            Đã quá hạn hủy miễn phí (&lt; 4 giờ trước giờ bóng lăn). Nút hủy kèo đã khóa theo chính sách.
          </p>
        )}
      </section>

      {/* Cancel Confirmation Modal */}
      <Modal
        open={cancelModalOpen}
        onClose={() => setCancelModalOpen(false)}
        title="Xác nhận hủy kèo"
        subtitle={`Mã kèo ${match.code} · ${match.fieldName}`}
      >
        <div className="space-y-4">
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900">
            Bạn đang hủy trước giờ đá ≥ 4 giờ nên tiền cọc sẽ được hoàn 100% về Ví VeloPitch. Lưu ý: hủy liên tiếp 3 lần sẽ bị khóa tài khoản tự động.
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Lý do hủy kèo
            </label>
            <textarea
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Ví dụ: Đội thiếu người đột xuất..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCancelModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700"
            >
              Quay lại
            </button>
            <button
              type="button"
              disabled={cancelMutation.isPending}
              onClick={() => cancelMutation.mutate()}
              className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
            >
              {cancelMutation.isPending ? 'Đang hủy...' : 'Xác nhận hủy kèo'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
