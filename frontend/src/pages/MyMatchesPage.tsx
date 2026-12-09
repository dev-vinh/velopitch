import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Calendar, MapPin, Phone, Plus } from 'lucide-react';
import { cancelMatchApi, fetchMyMatchesApi } from '../lib/services';
import {
  canCancelMatch,
  formatDateVn,
  formatTimeRangeVn,
  formatVnd,
} from '../lib/format';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { extractApiErrorMessage } from '../lib/api';
import { PlayerSubNav } from '../components/common/PlayerSubNav';
import { MatchStatusBadge, PitchTypeBadge } from '../components/common/StatusBadge';
import { CountdownTimer, CountdownVariant } from '../components/common/CountdownTimer';
import { Modal } from '../components/common/Modal';
import { MatchStatus, type Match } from '../types/domain';

enum MyTab {
  OPEN = 'OPEN',
  MATCHED = 'MATCHED',
  CONFIRMED = 'CONFIRMED',
  HISTORY = 'HISTORY',
}

export default function MyMatchesPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<MyTab>(MyTab.MATCHED);
  const [cancelTarget, setCancelTarget] = useState<Match | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const { data: matches = [], isLoading } = useQuery({
    queryKey: ['my-matches', user?.id],
    queryFn: fetchMyMatchesApi,
    enabled: Boolean(user),
  });

  const cancelMutation = useMutation({
    mutationFn: (code: string) => cancelMatchApi(code, cancelReason || 'Đội bận đột xuất'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-matches'] });
      queryClient.invalidateQueries({ queryKey: ['wallet'] });
      setCancelTarget(null);
      setCancelReason('');
      showToast('Đã hủy kèo thành công. Tiền cọc đã hoàn về Ví VeloPitch.');
    },
    onError: (err: unknown) => showToast(extractApiErrorMessage(err, 'Không thể hủy kèo.'), 'error'),
  });

  if (!user) {
    return (
      <div className="max-w-lg mx-auto bg-white rounded-xl border border-slate-200 p-6 text-center space-y-4">
        <h1 className="text-xl font-extrabold text-slate-900">Kèo của tôi</h1>
        <p className="text-sm text-slate-600">
          Đăng nhập để quản lý kèo chờ cọc, kèo đã chốt, ví tiền và đội bóng của bạn.
        </p>
        <div className="flex justify-center gap-2.5">
          <Link
            to="/dang-nhap"
            className="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
          >
            Đăng nhập
          </Link>
          <Link
            to="/dang-ky"
            className="px-4 py-2.5 rounded-lg border border-emerald-600 text-emerald-700 hover:bg-emerald-50 text-sm font-bold"
          >
            Đăng ký tài khoản
          </Link>
        </div>
      </div>
    );
  }

  const buckets: Record<MyTab, Match[]> = {
    [MyTab.OPEN]: matches.filter((m) => m.status === MatchStatus.OPEN),
    [MyTab.MATCHED]: matches.filter((m) => m.status === MatchStatus.MATCHED),
    [MyTab.CONFIRMED]: matches.filter((m) => m.status === MatchStatus.CONFIRMED),
    [MyTab.HISTORY]: matches.filter((m) =>
      [MatchStatus.COMPLETED, MatchStatus.NO_SHOW, MatchStatus.CANCELLED, MatchStatus.EXPIRED].includes(m.status),
    ),
  };

  const currentList = buckets[tab];

  let listContent;
  if (isLoading) {
    listContent = (
      <div className="space-y-3">
        {[1, 2].map((i) => (
          <div key={i} className="h-40 rounded-xl bg-white border border-slate-200 animate-pulse" />
        ))}
      </div>
    );
  } else if (currentList.length === 0) {
    listContent = (
      <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-2">
        <p className="font-bold text-slate-900">Chưa có kèo nào trong mục này</p>
        <p className="text-sm text-slate-600">
          Hãy tìm kèo đang mở hoặc tự tạo kèo mới phù hợp lịch của đội bạn.
        </p>
      </div>
    );
  } else {
    listContent = (
      <div className="space-y-3.5">
        {currentList.map((match) => {
          const opponent =
            match.teamA?.ownerUserId === user.id ? match.teamB : match.teamA;
          const allowCancel =
            (match.status === MatchStatus.CONFIRMED || match.status === MatchStatus.OPEN) &&
            canCancelMatch(match.startAt);

          return (
            <article
              key={match.id}
              className={`bg-white rounded-xl border p-4 sm:p-5 shadow-sm space-y-3.5 ${
                match.status === MatchStatus.MATCHED ? 'border-amber-300' : 'border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <PitchTypeBadge type={match.pitchType} />
                  <MatchStatusBadge status={match.status} />
                  <span className="font-mono text-xs font-semibold text-slate-500">
                    #{match.code}
                  </span>
                </div>
                {match.status === MatchStatus.MATCHED && match.payDeadlineAt && (
                  <CountdownTimer
                    targetAt={match.payDeadlineAt}
                    serverTime={match.serverTime}
                    prefix="Còn"
                    suffix="để cọc"
                    variant={CountdownVariant.WARNING}
                  />
                )}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <Link
                    to={`/keo/${match.code}`}
                    className="font-bold text-base text-slate-900 hover:text-emerald-700"
                  >
                    {match.fieldName} – {match.pitchName}
                  </Link>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      {match.district}
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-800 tabular-nums">
                      <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                      {formatDateVn(match.startAt)} · {formatTimeRangeVn(match.startAt, match.endAt)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    {match.teamA?.name ?? 'Chờ đội A'} <strong>vs</strong>{' '}
                    {match.teamB?.name ?? 'Đang tìm đối'} · Chia {match.splitA}-{match.splitB} · Cọc{' '}
                    <strong className="text-emerald-700 tabular-nums">
                      {formatVnd(match.depositEach)}
                    </strong>
                  </p>
                </div>

                {/* Action Buttons by Tab/Status */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {match.status === MatchStatus.MATCHED && (
                    <Link
                      to={`/keo/${match.code}/coc`}
                      className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs sm:text-sm font-bold"
                    >
                      Cọc ngay ({formatVnd(match.depositEach)})
                    </Link>
                  )}

                  {match.status === MatchStatus.CONFIRMED && opponent && (
                    <a
                      href={`tel:${opponent.captainPhone.replace(/\s+/g, '')}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-800 px-3 py-2 text-xs font-bold tabular-nums"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      {opponent.captainPhone}
                    </a>
                  )}

                  {/* Business rule Section 7: Cancel button ONLY shown if >= 4h before startAt */}
                  {allowCancel && (
                    <button
                      type="button"
                      onClick={() => setCancelTarget(match)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 px-3 py-2 text-xs font-semibold"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Hủy kèo
                    </button>
                  )}

                  <Link
                    to={`/keo/${match.code}`}
                    className="rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-3 py-2 text-xs font-semibold"
                  >
                    Chi tiết
                  </Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PlayerSubNav />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">Kèo của tôi</h1>
          <p className="text-sm text-slate-600">
            Theo dõi trạng thái cọc, liên hệ đối thủ và lịch sử các trận đã đá.
          </p>
        </div>
        <Link
          to="/keo/tao"
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-sm font-semibold"
        >
          <Plus className="w-4 h-4" /> Tạo kèo mới
        </Link>
      </div>

      {/* 4 Status Tabs per convention.md Section 5 */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar border-b border-slate-200 pb-3">
        {(
          [
            { key: MyTab.OPEN, label: 'Đang tìm đối', count: buckets[MyTab.OPEN].length },
            { key: MyTab.MATCHED, label: 'Chờ cọc', count: buckets[MyTab.MATCHED].length },
            { key: MyTab.CONFIRMED, label: 'Đã chốt', count: buckets[MyTab.CONFIRMED].length },
            { key: MyTab.HISTORY, label: 'Lịch sử', count: buckets[MyTab.HISTORY].length },
          ] as { key: MyTab; label: string; count: number }[]
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap border transition-colors ${
              tab === item.key
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <span>{item.label}</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-xs tabular-nums ${
                tab === item.key ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {item.count}
            </span>
          </button>
        ))}
      </div>

      {/* List */}
      {listContent}

      {/* Cancel Modal */}
      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Hủy kèo hợp lệ (trước ≥ 4 giờ)"
        subtitle={cancelTarget ? `Mã kèo ${cancelTarget.code} · ${cancelTarget.fieldName}` : ''}
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600 bg-amber-50 border border-amber-200 rounded-lg p-3">
            Tiền cọc sẽ được hoàn 100% về Ví VeloPitch. Lưu ý không hủy liên tiếp quá 2 lần để tránh bị khóa tài khoản tự động.
          </p>
          <textarea
            rows={3}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Nhập lý do hủy kèo..."
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCancelTarget(null)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700"
            >
              Đóng
            </button>
            <button
              type="button"
              disabled={cancelMutation.isPending}
              onClick={() => cancelTarget && cancelMutation.mutate(cancelTarget.code)}
              className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
            >
              {cancelMutation.isPending ? 'Đang xử lý...' : 'Xác nhận hủy'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
