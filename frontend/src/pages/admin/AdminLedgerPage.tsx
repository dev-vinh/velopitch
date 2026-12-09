import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Scale } from 'lucide-react';
import { fetchLedgerJournalsApi } from '../../lib/services';
import { formatDateTimeVn, formatVnd } from '../../lib/format';

export default function AdminLedgerPage() {
  const { data: journals = [], isLoading } = useQuery({
    queryKey: ['admin-ledger'],
    queryFn: fetchLedgerJournalsApi,
  });

  const totals = journals.reduce(
    (acc, j) => {
      j.lines.forEach((l) => {
        acc.debit += l.debit;
        acc.credit += l.credit;
      });
      return acc;
    },
    { debit: 0, credit: 0 },
  );

  const isBalanced = totals.debit === totals.credit;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Sổ cái ghi sổ kép (Nợ / Có)</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Mọi bút toán tiền cọc, hoàn tiền ví, bồi thường vắng mặt và doanh thu điểm đều đảm bảo Tổng Nợ = Tổng Có.
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold border ${
            isBalanced
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-red-50 text-red-800 border-red-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4" />
          {isBalanced ? 'Cân bằng Nợ = Có ✓' : 'Lệch cân đối!'}
        </span>
      </header>

      {/* Summary Balance Bar */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">Tổng phát sinh Nợ (Debit)</p>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums mt-1">
            {formatVnd(totals.debit)}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">Tổng phát sinh Có (Credit)</p>
          <p className="text-2xl font-extrabold text-emerald-700 tabular-nums mt-1">
            {formatVnd(totals.credit)}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
            <Scale className="w-4 h-4 text-emerald-600" /> Chênh lệch (Nợ - Có)
          </p>
          <p className="text-2xl font-extrabold text-emerald-700 tabular-nums mt-1">
            {formatVnd(totals.debit - totals.credit)}
          </p>
        </div>
      </section>

      {/* Journals Table */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="h-56 animate-pulse bg-slate-50" />
        ) : journals.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">Chưa có bút toán sổ cái nào.</div>
        ) : (
          <div className="divide-y divide-slate-200">
            {journals.map((j) => (
              <div key={j.id} className="p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800 font-mono text-xs font-bold">
                      {j.kind}
                    </span>
                    {j.matchCode && (
                      <span className="font-mono text-xs font-bold text-emerald-700">
                        #{j.matchCode}
                      </span>
                    )}
                    <span className="text-sm font-semibold text-slate-900">{j.description}</span>
                  </div>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {formatDateTimeVn(j.postedAt)}
                  </span>
                </div>

                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                        <th className="px-3.5 py-2 font-semibold">Tài khoản kế toán</th>
                        <th className="px-3.5 py-2 font-semibold">Nhóm</th>
                        <th className="px-3.5 py-2 font-semibold text-right">Nợ (Debit)</th>
                        <th className="px-3.5 py-2 font-semibold text-right">Có (Credit)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {j.lines.map((line) => (
                        <tr key={line.id}>
                          <td className="px-3.5 py-2 font-mono font-bold text-slate-800">
                            {line.accountCode}
                          </td>
                          <td className="px-3.5 py-2 text-slate-500">{line.accountType}</td>
                          <td className="px-3.5 py-2 text-right font-bold text-slate-900 tabular-nums">
                            {line.debit > 0 ? formatVnd(line.debit) : '—'}
                          </td>
                          <td className="px-3.5 py-2 text-right font-bold text-emerald-700 tabular-nums">
                            {line.credit > 0 ? formatVnd(line.credit) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
