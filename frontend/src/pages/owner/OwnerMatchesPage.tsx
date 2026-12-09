import { type ReactNode, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertOctagon, CheckCircle2, Clock } from 'lucide-react';
import {
  confirmMatchCompletedApi,
  fetchOwnerMatchesApi,
  reportOwnerNoShowApi,
} from '../../lib/services';
import { extractApiErrorMessage } from '../../lib/api';
import {
  formatDateVn,
  formatPitchType,
  formatTimeRangeVn,
  formatVnd,
  getNoShowWindowState,
} from '../../lib/format';
import { useToast } from '../../contexts/ToastContext';
import { MatchStatusBadge } from '../../components/common/StatusBadge';
import { CountdownTimer, CountdownVariant } from '../../components/common/CountdownTimer';
import { Modal } from '../../components/common/Modal';
import { MatchStatus, OwnerReportSide, type Match } from '../../types/domain';

enum OwnerMatchTab {
  UPCOMING = 'UPCOMING',
  JUST_ENDED = 'JUST_ENDED',
  COMPLETED = 'COMPLETED',
  CANCELLED_OR_NOSHOW = 'CANCELLED_OR_NOSHOW',
}

const OWNER_REPORT_LABELS: Record<OwnerReportSide, string> = {
  [OwnerReportSide.A]: 'Đội A',
  [OwnerReportSide.B]: 'Đội B',
  [OwnerReportSide.BOTH]: 'Cả hai đội',
};

function getTabBadgeClass(isSelected: boolean, key: OwnerMatchTab, count: number): string {
  if (isSelected) return 'bg-emerald-700 text-white';
  if (key === OwnerMatchTab.JUST_ENDED && count > 0) return 'bg-red-100 text-red-700';
  return 'bg-slate-100 text-slate-600';
}

export default function OwnerMatchesPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [tab, setTab] = useState<OwnerMatchTab>(OwnerMatchTab.JUST_ENDED);
  const [reportTarget, setReportTarget] = useState<Match | null>(null);
  const [absentSide, setAbsentSide] = useState<OwnerReportSide>(OwnerReportSide.A);

  const { data: matches = [], isLoading } = useQuery({
    queryKey: ['owner-matches'],
    queryFn: fetchOwnerMatchesApi,
  });

  const reportMutation = useMutation({
    mutationFn: ({ code, side }: { code: string; side: OwnerReportSide }) =>
      reportOwnerNoShowApi(code, side),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['owner-matches'] });
      queryClient.invalidateQueries({ queryKey: ['matches'] });
      setReportTarget(null);
      showToast('Đã ghi nhận báo cáo đội vắng mặt và tự động xử lý tiền cọc.');
    },
    onError: (err: unknown) => showToast(extractApiErrorMessage(err, 'Không thể gửi báo vắng.'), 'error'),
  });

  const completeMutation = useMutation({
    mutationFn: (code: string) => confirmMatchCompletedApi(code),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['owner-matches'] });
      showToast('Đã xác nhận trận đấu hoàn thành đủ hai đội!');
    },
    onError: (err: unknown) => showToast(extractApiErrorMessage(err, 'Không thể xác nhận hoàn thành.'), 'error'),
  });

  const nowMs = Date.now();
  const buckets: Record<OwnerMatchTab, Match[]> = {
    [OwnerMatchTab.UPCOMING]: matches.filter(
      (m) =>
        (m.status === MatchStatus.OPEN ||
          m.status === MatchStatus.MATCHED ||
          m.status === MatchStatus.CONFIRMED) &&
        new Date(m.endAt).getTime() > nowMs,
    ),
    [OwnerMatchTab.JUST_ENDED]: matches.filter(
      (m) => m.status === MatchStatus.CONFIRMED && getNoShowWindowState(m.endAt, nowMs).active,
    ),
    [OwnerMatchTab.COMPLETED]: matches.filter((m) => m.status === MatchStatus.COMPLETED),
    [OwnerMatchTab.CANCELLED_OR_NOSHOW]: matches.filter((m) =>
      [MatchStatus.CANCELLED, MatchStatus.NO_SHOW, MatchStatus.EXPIRED].includes(m.status),
    ),
  };

  const currentList = buckets[tab];

  let matchesContent: ReactNode;
  if (isLoading) {
    matchesContent = <div className="h-44 rounded-xl bg-white border border-slate-200 animate-pulse" />;
  } else if (currentList.length === 0) {
    matchesContent = (
      <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
        Không có trận đấu nào trong mục này.
      </div>
    );
  } else {
    matchesContent = (
      <div className="space-y-4">
        {currentList.map((match) => {
          const noShowWindow = getNoShowWindowState(match.endAt);
          // Business rule Section 7: Báo đội vắng ONLY enabled inside exact 20-min window after endAt
          const canReportNoShow = match.status === MatchStatus.CONFIRMED && noShowWindow.active;

          return (
            <article
              key={match.id}
              className={`bg-white rounded-xl border p-5 shadow-sm space-y-4 ${
                canReportNoShow ? 'border-2 border-red-500' : 'border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {canReportNoShow ? (
                    <CountdownTimer
                      targetAt={noShowWindow.deadlineIso}
                      serverTime={match.serverTime}
                      prefix="Còn"
                      suffix="để báo vắng"
                      variant={CountdownVariant.DANGER}
                    />
                  ) : (
                    <MatchStatusBadge status={match.status} />
                  )}
                  {match.ownerReport && (
                    <span className="px-2.5 py-0.5 rounded-full bg-red-100 text-red-800 text-xs font-bold">
                      Đã báo vắng: {OWNER_REPORT_LABELS[match.ownerReport]}
                    </span>
                  )}
                </div>
                <span className="font-mono text-xs font-bold text-slate-500">
                  Mã {match.code}
                </span>
              </div>

              <div>
                <h2 className="font-bold text-base sm:text-lg text-slate-900">
                  {match.pitchName} ({formatPitchType(match.pitchType)}) ·{' '}
                  <span className="tabular-nums">
                    {formatTimeRangeVn(match.startAt, match.endAt)} · {formatDateVn(match.startAt)}
                  </span>
                </h2>
                <p className="text-sm text-slate-700 mt-1">
                  <strong>{match.teamA?.name ?? 'Chờ đội A'}</strong> (Đội A) vs{' '}
                  <strong>{match.teamB?.name ?? 'Chờ đội B'}</strong> (Đội B)
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 grid grid-cols-3 gap-3 text-xs">
                <div>
                  <p className="text-slate-500">Tổng giá sân</p>
                  <p className="font-bold text-slate-900 tabular-nums mt-0.5">
                    {formatVnd(match.totalPrice)}
                  </p>
                </div>
                <div className="border-l border-slate-200 pl-3">
                  <p className="text-slate-500">Tổng cọc giữ chỗ</p>
                  <p className="font-bold text-emerald-700 tabular-nums mt-0.5">
                    {formatVnd(match.depositEach * 2)}
                  </p>
                </div>
                <div className="border-l border-slate-200 pl-3">
                  <p className="text-slate-500">Kiểu chia</p>
                  <p className="font-bold text-slate-900 tabular-nums mt-0.5">
                    Chia {match.splitA}-{match.splitB}
                  </p>
                </div>
              </div>

              {canReportNoShow && (
                <footer className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2.5">
                  <button
                    type="button"
                    disabled={completeMutation.isPending}
                    onClick={() => completeMutation.mutate(match.code)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 px-4 py-2.5 text-sm font-semibold"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Xác nhận đã đá đủ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReportTarget(match);
                      setAbsentSide(OwnerReportSide.A);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white px-4 py-2.5 text-sm font-bold"
                  >
                    <AlertOctagon className="w-4 h-4" />
                    <span>Báo đội vắng mặt</span>
                  </button>
                </footer>
              )}

              {match.status === MatchStatus.CONFIRMED && !canReportNoShow && (
                <p className="text-xs text-slate-500 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  Nút Báo đội vắng sẽ tự động mở trong 20 phút ngay sau giờ kết thúc trận.
                </p>
              )}
            </article>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
          Quản lý Kèo & Báo đội vắng
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Theo dõi các trận sắp đá và bấm Báo đội vắng mặt trong đúng cửa sổ 20 phút sau khi hết giờ.
        </p>
      </header>

      {/* 4 Filter Tabs per Prompt 6.5 */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        {(
          [
            { key: OwnerMatchTab.UPCOMING, label: 'Sắp đá', count: buckets[OwnerMatchTab.UPCOMING].length },
            {
              key: OwnerMatchTab.JUST_ENDED,
              label: 'Vừa kết thúc (Cần xác nhận)',
              count: buckets[OwnerMatchTab.JUST_ENDED].length,
            },
            {
              key: OwnerMatchTab.COMPLETED,
              label: 'Đã hoàn thành',
              count: buckets[OwnerMatchTab.COMPLETED].length,
            },
            {
              key: OwnerMatchTab.CANCELLED_OR_NOSHOW,
              label: 'Đã hủy / Vắng mặt',
              count: buckets[OwnerMatchTab.CANCELLED_OR_NOSHOW].length,
            },
          ] as { key: OwnerMatchTab; label: string; count: number }[]
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold border transition-colors ${
              tab === item.key
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <span>{item.label}</span>
            <span
              className={`px-1.5 py-0.2 rounded-full text-xs tabular-nums ${getTabBadgeClass(
                tab === item.key,
                item.key,
                item.count,
              )}`}
            >
              {item.count}
            </span>
          </button>
        ))}
      </div>

      {matchesContent}

      {/* No-Show Confirmation Modal (Prompt 6.5) */}
      <Modal
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        title="Xác nhận đội vắng mặt"
        subtitle={reportTarget ? `Mã kèo ${reportTarget.code} · ${reportTarget.pitchName}` : ''}
      >
        {reportTarget && (
          <div className="space-y-4">
            <div className="space-y-2.5">
              {(
                [
                  {
                    value: OwnerReportSide.A,
                    label: `Đội A vắng mặt (${reportTarget.teamA?.name ?? 'Đội A'})`,
                  },
                  {
                    value: OwnerReportSide.B,
                    label: `Đội B vắng mặt (${reportTarget.teamB?.name ?? 'Đội B'})`,
                  },
                  {
                    value: OwnerReportSide.BOTH,
                    label: 'Cả hai đội cùng vắng mặt',
                  },
                ]
              ).map((opt) => (
                <label
                  key={opt.value}
                  className={`flex items-center gap-3 p-3.5 rounded-lg border cursor-pointer transition-colors ${
                    absentSide === opt.value
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-800'
                  }`}
                >
                  <input
                    type="radio"
                    name="noshow_side"
                    checked={absentSide === opt.value}
                    onChange={() => setAbsentSide(opt.value)}
                    className="text-emerald-600 focus:ring-emerald-600"
                  />
                  <span className="text-sm font-bold">{opt.label}</span>
                </label>
              ))}
            </div>

            <div className="bg-red-50 border border-red-200 rounded-lg p-3.5 text-xs text-red-900 leading-relaxed">
              {absentSide === OwnerReportSide.BOTH ? (
                <>
                  Cả hai đội vắng mặt sẽ bị mất tiền cọc (tổng{' '}
                  <strong className="tabular-nums">{formatVnd(reportTarget.depositEach * 2)}</strong>) và ghi nhận 1 lần vi phạm kỷ luật.
                </>
              ) : (
                <>
                  Đội vắng mặt sẽ bị trừ tiền cọc{' '}
                  <strong className="tabular-nums">{formatVnd(reportTarget.depositEach)}</strong> và tính 1 lần vi phạm. Đội có mặt được hoàn 100% cọc về Ví VeloPitch ngay lập tức theo cấu hình chia cọc phạt hiện tại.
                </>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={reportMutation.isPending}
                onClick={() =>
                  reportMutation.mutate({ code: reportTarget.code, side: absentSide })
                }
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-bold"
              >
                {reportMutation.isPending ? 'Đang gửi...' : 'Xác nhận vắng mặt'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
