import { type ReactNode, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Search } from 'lucide-react';
import { fetchMatchesApi } from '../../lib/services';
import {
  formatDateVn,
  formatPitchType,
  formatTimeRangeVn,
  formatVnd,
  HCMC_DISTRICTS,
} from '../../lib/format';
import { MatchStatusBadge, OwnerPostedBadge } from '../../components/common/StatusBadge';
import { FilterAll, MatchCreatedByType, MatchStatus } from '../../types/domain';

export default function AdminMatchesPage() {
  const [status, setStatus] = useState<MatchStatus | FilterAll>(FilterAll.ALL);
  const [district, setDistrict] = useState('');
  const [search, setSearch] = useState('');

  const { data: matches = [], isLoading } = useQuery({
    queryKey: ['admin-matches', { status, district, search }],
    queryFn: () =>
      fetchMatchesApi({
        status,
        district: district || undefined,
        search: search || undefined,
      }),
  });

  let matchesContent: ReactNode;
  if (isLoading) {
    matchesContent = <div className="h-56 animate-pulse bg-slate-50" />;
  } else if (matches.length === 0) {
    matchesContent = (
      <div className="p-10 text-center text-sm text-slate-500">Không có kèo nào phù hợp bộ lọc.</div>
    );
  } else {
    matchesContent = (
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
              <th className="px-4 py-3 font-semibold">Mã kèo</th>
              <th className="px-4 py-3 font-semibold">Cụm sân & Giờ đá</th>
              <th className="px-4 py-3 font-semibold">Đội A vs Đội B</th>
              <th className="px-4 py-3 font-semibold">Giá / Cọc</th>
              <th className="px-4 py-3 font-semibold">Trạng thái</th>
              <th className="px-4 py-3 font-semibold text-right">Xem</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {matches.map((m) => (
              <tr key={m.id} className="hover:bg-slate-50/70">
                <td className="px-4 py-3">
                  <span className="font-mono text-xs font-bold text-slate-900">{m.code}</span>
                  {m.createdByType === MatchCreatedByType.OWNER && (
                    <div className="mt-1">
                      <OwnerPostedBadge />
                    </div>
                  )}
                </td>
                <td className="px-4 py-3">
                  <p className="font-semibold text-slate-900">
                    {m.fieldName} – {m.pitchName} ({formatPitchType(m.pitchType)})
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {m.district} · {formatDateVn(m.startAt)} · {formatTimeRangeVn(m.startAt, m.endAt)}
                  </p>
                </td>
                <td className="px-4 py-3 text-xs text-slate-700">
                  <p>
                    <strong>{m.teamA?.name ?? '—'}</strong> vs{' '}
                    <strong>{m.teamB?.name ?? 'Chờ đối'}</strong>
                  </p>
                  <p className="text-slate-500">Chia {m.splitA}-{m.splitB}</p>
                </td>
                <td className="px-4 py-3 text-xs tabular-nums">
                  <p className="font-bold text-slate-900">{formatVnd(m.totalPrice)}</p>
                  <p className="text-emerald-700 font-semibold">Cọc {formatVnd(m.depositEach)}</p>
                </td>
                <td className="px-4 py-3">
                  <MatchStatusBadge status={m.status} />
                </td>
                <td className="px-4 py-3 text-right">
                  <Link
                    to={`/keo/${m.code}`}
                    className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline"
                  >
                    Chi tiết <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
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
        <h1 className="text-2xl font-extrabold text-slate-900">Quản lý toàn bộ Kèo</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Giám sát trạng thái ghép kèo, tiền cọc 15% và xử lý sự cố trận đấu trên toàn hệ thống.
        </p>
      </header>

      <section className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center gap-3 shadow-sm">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm mã kèo, tên sân hoặc tên đội..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm"
          />
        </div>

        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as MatchStatus | FilterAll)}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold"
        >
          <option value={FilterAll.ALL}>Tất cả trạng thái</option>
          <option value={MatchStatus.OPEN}>Đang tìm đối</option>
          <option value={MatchStatus.MATCHED}>Chờ cọc</option>
          <option value={MatchStatus.CONFIRMED}>Đã chốt kèo</option>
          <option value={MatchStatus.COMPLETED}>Đã đá xong</option>
          <option value={MatchStatus.NO_SHOW}>Có đội vắng mặt</option>
          <option value={MatchStatus.CANCELLED}>Đã hủy</option>
          <option value={MatchStatus.EXPIRED}>Hết hạn</option>
        </select>

        <select
          value={district}
          onChange={(e) => setDistrict(e.target.value)}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold"
        >
          <option value="">Tất cả quận</option>
          {HCMC_DISTRICTS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </section>

      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {matchesContent}
      </section>
    </div>
  );
}
