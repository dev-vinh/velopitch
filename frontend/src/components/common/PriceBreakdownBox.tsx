import { calculatePriceBreakdown, formatVnd } from '../../lib/format';

interface PriceBreakdownBoxProps {
  totalPrice: number;
  splitA: number;
  splitB: number;
  depositPercent?: number;
  teamALabel?: string;
  teamBLabel?: string;
}

export function PriceBreakdownBox({
  totalPrice,
  splitA,
  splitB,
  depositPercent = 15,
  teamALabel = 'Đội A (Tạo kèo)',
  teamBLabel = 'Đội B (Nhận kèo)',
}: Readonly<PriceBreakdownBoxProps>) {
  const b = calculatePriceBreakdown(totalPrice, splitA, splitB, depositPercent);

  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
      <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
        <span className="text-sm font-bold text-slate-900">Bảng chia tiền sân minh bạch</span>
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold tabular-nums">
          Chia {b.splitLabel}
        </span>
      </div>

      <div className="p-4 space-y-3 text-sm">
        <div className="flex items-center justify-between">
          <span className="text-slate-600">Tổng giá sân</span>
          <span className="font-bold text-slate-900 tabular-nums">{formatVnd(b.totalPrice)}</span>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-slate-600">Cọc mỗi đội qua VeloPitch ({depositPercent}%)</span>
          <span className="font-bold text-emerald-700 tabular-nums">{formatVnd(b.depositEach)}</span>
        </div>

        <div className="border-t border-slate-100 pt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="bg-slate-50 rounded-lg p-3 border border-slate-200/70">
            <p className="text-xs font-semibold text-slate-600">{teamALabel}</p>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-xs text-slate-500">Tổng phần ({splitA}0%)</span>
              <span className="font-semibold text-slate-900 tabular-nums">{formatVnd(b.teamATotal)}</span>
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-xs text-slate-500">Trả thêm tại sân</span>
              <span className="font-bold text-slate-900 tabular-nums">{formatVnd(b.teamAOnSite)}</span>
            </div>
          </div>

          <div className="bg-emerald-50/50 rounded-lg p-3 border border-emerald-200/70">
            <p className="text-xs font-semibold text-emerald-900">{teamBLabel}</p>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-xs text-slate-600">Tổng phần ({splitB}0%)</span>
              <span className="font-semibold text-slate-900 tabular-nums">{formatVnd(b.teamBTotal)}</span>
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-xs text-slate-600">Trả thêm tại sân</span>
              <span className="font-bold text-emerald-700 tabular-nums">{formatVnd(b.teamBOnSite)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
