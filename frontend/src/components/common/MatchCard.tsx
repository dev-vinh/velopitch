import { Link } from 'react-router-dom';
import { Calendar, MapPin, Shield, Users } from 'lucide-react';
import { MatchCreatedByType, MatchStatus, type Match } from '../../types/domain';
import {
  formatDateVn,
  formatTeamLevel,
  formatTimeRangeVn,
  formatVnd,
} from '../../lib/format';
import { MatchStatusBadge, OwnerPostedBadge, PitchTypeBadge } from './StatusBadge';

interface MatchCardProps {
  match: Match;
  ctaLabel?: string;
}

function getDefaultActionLabel(status: MatchStatus): string {
  if (status === MatchStatus.OPEN) return 'Xem & Nhận kèo';
  if (status === MatchStatus.MATCHED) return 'Xem & Cọc ngay';
  return 'Xem chi tiết';
}

export function MatchCard({ match, ctaLabel }: Readonly<MatchCardProps>) {
  const actionText = ctaLabel ?? getDefaultActionLabel(match.status);

  return (
    <article className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm hover:border-emerald-300 transition-colors flex flex-col gap-3">
      {/* Top badges row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <PitchTypeBadge type={match.pitchType} />
          <MatchStatusBadge status={match.status} />
          {match.createdByType === MatchCreatedByType.OWNER && <OwnerPostedBadge />}
        </div>
        <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums">
          #{match.code}
        </span>
      </div>

      {/* Pitch & Time (3-second decision focus) */}
      <div className="space-y-1">
        <Link
          to={`/keo/${match.code}`}
          className="block font-bold text-base text-slate-900 hover:text-emerald-700 leading-snug"
        >
          {match.fieldName} – {match.pitchName}
        </Link>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            {match.district}
          </span>
          <span className="inline-flex items-center gap-1 tabular-nums font-medium text-slate-700">
            <Calendar className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            {formatDateVn(match.startAt)} · {formatTimeRangeVn(match.startAt, match.endAt)}
          </span>
        </div>
      </div>

      {/* Financial strip */}
      <div className="bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2.5 grid grid-cols-3 gap-2 text-xs">
        <div className="flex flex-col">
          <span className="text-slate-500">Tổng sân</span>
          <span className="font-bold text-slate-900 tabular-nums mt-0.5">
            {formatVnd(match.totalPrice)}
          </span>
        </div>
        <div className="flex flex-col border-l border-slate-200 pl-2.5">
          <span className="text-slate-500">Kiểu chia</span>
          <span className="font-bold text-slate-900 tabular-nums mt-0.5">
            Chia {match.splitA}-{match.splitB}
          </span>
        </div>
        <div className="flex flex-col border-l border-slate-200 pl-2.5">
          <span className="text-slate-500">Cọc (15%)</span>
          <span className="font-bold text-emerald-700 tabular-nums mt-0.5">
            {formatVnd(match.depositEach)}
          </span>
        </div>
      </div>

      {/* Footer: Team + CTA */}
      <div className="flex items-center justify-between gap-3 pt-1 border-t border-slate-100">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            {match.teamA ? <Users className="w-3.5 h-3.5" /> : <Shield className="w-3.5 h-3.5" />}
          </div>
          <div className="min-w-0">
            {match.teamA ? (
              <>
                <p className="text-xs font-semibold text-slate-900 truncate">{match.teamA.name}</p>
                <p className="text-[11px] text-slate-500 truncate">
                  Trình độ {formatTeamLevel(match.teamA.level)}
                </p>
              </>
            ) : (
              <>
                <p className="text-xs font-semibold text-slate-900 truncate">Kèo mở từ chủ sân</p>
                <p className="text-[11px] text-slate-500 truncate">Chờ đội nhận slot</p>
              </>
            )}
          </div>
        </div>

        <Link
          to={match.status === MatchStatus.MATCHED ? `/keo/${match.code}/coc` : `/keo/${match.code}`}
          className="shrink-0 inline-flex items-center justify-center rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap"
        >
          {actionText}
        </Link>
      </div>
    </article>
  );
}
