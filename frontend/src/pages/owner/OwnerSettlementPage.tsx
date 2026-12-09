import { type ReactNode, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, ChevronDown, ChevronUp, Clock, ReceiptText } from 'lucide-react';
import { fetchOwnerSettlementsApi } from '../../lib/services';
import { formatDateTimeVn, formatDateVn, formatVnd } from '../../lib/format';
import { FilterAll, SettlementPeriodType, SettlementStatus } from '../../types/domain';

export default function OwnerSettlementPage() {
  const [periodType, setPeriodType] = useState<FilterAll | SettlementPeriodType>(FilterAll.ALL);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const { data: settlements = [], isLoading } = useQuery({
    queryKey: ['owner-settlements'],
    queryFn: fetchOwnerSettlementsApi,
  });

  const filtered =
    periodType === FilterAll.ALL
      ? settlements
      : settlements.filter((s) => s.periodType === periodType);

  const totalPaid = settlements
    .filter((s) => s.status === SettlementStatus.PAID)
    .reduce((sum, s) => sum + s.totalAmount, 0);
  const totalPending = settlements
    .filter((s) => s.status === SettlementStatus.DRAFT)
    .reduce((sum, s) => sum + s.totalAmount, 0);

  let settlementsContent: ReactNode;
  if (isLoading) {
    settlementsContent = <div className="h-56 rounded-xl bg-white border border-slate-200 animate-pulse" />;
  } else if (filtered.length === 0) {
    settlementsContent = (
      <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
        Chưa có kỳ đối soát tiền cọc nào. Dữ liệu sẽ tự động xuất hiện sau khi các trận đấu hoàn thành.
      </div>
    );
  } else {
    settlementsContent = (
      <div className="space-y-4">
        {filtered.map((s) => {
          const open = expandedId === s.id;
          return (
            <section
              key={s.id}
              className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setExpandedId(open ? null : s.id)}
                className="w-full p-5 flex flex-wrap items-center justify-between gap-4 text-left hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                    <ReceiptText className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold text-base text-slate-900 tabular-nums">
                        Kỳ {formatDateVn(`${s.periodStart}T12:00:00+07:00`)} –{' '}
                        {formatDateVn(`${s.periodEnd}T12:00:00+07:00`)}
                      </p>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          s.status === SettlementStatus.PAID
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {s.status === SettlementStatus.PAID ? 'Đã chi trả' : 'Chờ chi trả'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {s.note}
                      {s.paidAt ? ` · Chi trả lúc ${formatDateTimeVn(s.paidAt)}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-lg font-extrabold text-slate-900 tabular-nums">
                    {formatVnd(s.totalAmount)}
                  </span>
                  {open ? (
                    <ChevronUp className="w-5 h-5 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-slate-400" />
                  )}
                </div>
              </button>

              {open && (
                <div className="border-t border-slate-200 overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                        <th className="px-4 py-3 font-semibold">Mã kèo</th>
                        <th className="px-4 py-3 font-semibold">Sân & Ngày đá</th>
                        <th className="px-4 py-3 font-semibold">Trận đấu</th>
                        <th className="px-4 py-3 font-semibold">Khoản mục</th>
                        <th className="px-4 py-3 font-semibold text-right">Số tiền</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {s.items.map((item) => (
                        <tr key={item.id}>
                          <td className="px-4 py-3 font-mono text-xs font-bold text-slate-800">
                            {item.matchCode}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-700">
                            <p className="font-semibold text-slate-900">{item.pitchName}</p>
                            <p className="text-slate-500 tabular-nums">{formatDateTimeVn(item.playedAt)}</p>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-700">{item.teamsLabel}</td>
                          <td className="px-4 py-3 text-xs text-slate-600">{item.typeLabel}</td>
                          <td className="px-4 py-3 text-right font-bold text-emerald-700 tabular-nums">
                            {formatVnd(item.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            Báo cáo đối soát tiền cọc
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Theo dõi chi tiết từng trận đã thu cọc qua VeloPitch và trạng thái chi trả theo kỳ.
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-lg p-1 text-xs font-semibold">
          {(
            [
              { key: FilterAll.ALL, label: 'Tất cả' },
              { key: SettlementPeriodType.WEEKLY, label: 'Theo tuần' },
              { key: SettlementPeriodType.MONTHLY, label: 'Theo tháng' },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setPeriodType(t.key)}
              className={`px-3 py-1.5 rounded-md ${
                periodType === t.key ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      {/* Summary Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-1">
          <p className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-amber-600" /> Chờ đối soát / Chưa chi trả
          </p>
          <p className="text-2xl font-extrabold text-amber-700 tabular-nums">
            {formatVnd(totalPending)}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-1">
          <p className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Đã chi trả về tài khoản chủ sân
          </p>
          <p className="text-2xl font-extrabold text-emerald-700 tabular-nums">
            {formatVnd(totalPaid)}
          </p>
        </div>
      </section>

      {/* Settlement Periods List */}
      {settlementsContent}
    </div>
  );
}
