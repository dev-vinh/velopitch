import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Plus, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { fetchMatchesApi } from '../lib/services';
import { HCMC_DISTRICTS, SPLIT_OPTIONS } from '../lib/format';
import { MatchCard } from '../components/common/MatchCard';
import { Modal } from '../components/common/Modal';
import { MatchDatePreset, MatchStatus, PitchType, TimeSlotFilter } from '../types/domain';

export default function MatchesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [filterOpen, setFilterOpen] = useState(false);

  const district = searchParams.get('district') ?? '';
  const pitchType = (searchParams.get('pitchType') ?? '') as PitchType | '';
  const date = searchParams.get('date') ?? '';
  const timeSlot = (searchParams.get('timeSlot') ?? '') as '' | TimeSlotFilter;
  const maxPrice = searchParams.get('maxPrice') ?? '';
  const split = searchParams.get('split') ?? '';
  const [search, setSearch] = useState('');

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (!value) next.delete(key);
    else next.set(key, value);
    setSearchParams(next, { replace: true });
  };

  const resetFilters = () => {
    setSearchParams({}, { replace: true });
    setSearch('');
  };

  const activeFilterCount = useMemo(() => {
    return [district, pitchType, date, timeSlot, maxPrice, split].filter(Boolean).length;
  }, [district, pitchType, date, timeSlot, maxPrice, split]);

  const { data: matches = [], isLoading } = useQuery({
    queryKey: ['matches', { district, pitchType, date, timeSlot, maxPrice, split, search, status: MatchStatus.OPEN }],
    queryFn: () =>
      fetchMatchesApi({
        district: district || undefined,
        pitchType: pitchType || undefined,
        date: date || undefined,
        timeSlot: timeSlot || undefined,
        maxPrice: maxPrice ? Number(maxPrice) : undefined,
        split: split || undefined,
        search: search || undefined,
        status: MatchStatus.OPEN,
      }),
  });

  const quickChips: { label: string; active: boolean; onClick: () => void }[] = [
    { label: 'Quận 7', active: district === 'Quận 7', onClick: () => updateParam('district', district === 'Quận 7' ? '' : 'Quận 7') },
    { label: 'Thủ Đức', active: district === 'Thủ Đức', onClick: () => updateParam('district', district === 'Thủ Đức' ? '' : 'Thủ Đức') },
    { label: 'Phú Nhuận', active: district === 'Phú Nhuận', onClick: () => updateParam('district', district === 'Phú Nhuận' ? '' : 'Phú Nhuận') },
    { label: 'Sân 5', active: pitchType === PitchType.S5, onClick: () => updateParam('pitchType', pitchType === PitchType.S5 ? '' : PitchType.S5) },
    { label: 'Sân 7', active: pitchType === PitchType.S7, onClick: () => updateParam('pitchType', pitchType === PitchType.S7 ? '' : PitchType.S7) },
    { label: 'Futsal', active: pitchType === PitchType.FUTSAL, onClick: () => updateParam('pitchType', pitchType === PitchType.FUTSAL ? '' : PitchType.FUTSAL) },
    {
      label: 'Hôm nay',
      active: date === MatchDatePreset.TODAY,
      onClick: () => updateParam('date', date === MatchDatePreset.TODAY ? '' : MatchDatePreset.TODAY),
    },
    {
      label: 'Ngày mai',
      active: date === MatchDatePreset.TOMORROW,
      onClick: () =>
        updateParam('date', date === MatchDatePreset.TOMORROW ? '' : MatchDatePreset.TOMORROW),
    },
    { label: 'Chia 5-5', active: split === '5-5', onClick: () => updateParam('split', split === '5-5' ? '' : '5-5') },
    { label: 'Chia 6-4', active: split === '6-4', onClick: () => updateParam('split', split === '6-4' ? '' : '6-4') },
  ];

  let matchesContent;
  if (isLoading) {
    matchesContent = (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-52 rounded-xl bg-white border border-slate-200 animate-pulse" />
        ))}
      </div>
    );
  } else if (matches.length === 0) {
    matchesContent = (
      <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-3">
        <p className="font-bold text-slate-900">Chưa tìm thấy kèo phù hợp bộ lọc này</p>
        <p className="text-sm text-slate-600">
          Thử mở rộng khu vực hoặc tự tạo kèo mới theo khung giờ bạn muốn.
        </p>
        <div className="flex items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={resetFilters}
            className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Đặt lại bộ lọc
          </button>
          <Link
            to="/keo/tao"
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
          >
            Tạo kèo ngay
          </Link>
        </div>
      </div>
    );
  } else {
    matchesContent = (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {matches.map((match) => (
          <MatchCard key={match.id} match={match} />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            Danh sách kèo tìm đối
          </h1>
          <p className="text-sm text-slate-600">
            Chọn kèo phù hợp tại TP.HCM · Cọc 15% minh bạch, xác nhận tự động qua VietQR
          </p>
        </div>

        <Link
          to="/keo/tao"
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 text-sm font-semibold transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>Tạo kèo mới</span>
        </Link>
      </div>

      {/* Filter Bar & Scrollable Chips */}
      <section className="bg-white rounded-xl border border-slate-200 p-3.5 sm:p-4 space-y-3 shadow-sm">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên sân, quận, mã kèo hoặc tên đội..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
            />
          </div>

          <button
            type="button"
            onClick={() => setFilterOpen(true)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-sm font-semibold shrink-0 ${
              activeFilterCount > 0
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>Bộ lọc</span>
            {activeFilterCount > 0 && (
              <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-emerald-600 text-white text-xs tabular-nums">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Horizontal Scrollable Quick Chips */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {quickChips.map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={chip.onClick}
              aria-pressed={chip.active}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors ${
                chip.active
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/50'
              }`}
            >
              {chip.label}
            </button>
          ))}
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold text-red-600 bg-red-50 border border-red-200 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3 h-3" /> Xóa lọc
            </button>
          )}
        </div>
      </section>

      {/* Result Count */}
      <div className="flex items-center justify-between text-xs text-slate-600">
        <span className="tabular-nums font-medium">
          Tìm thấy <strong className="text-slate-900">{matches.length}</strong> kèo đang mở
        </span>
      </div>

      {/* Match Cards Grid */}
      {matchesContent}

      {/* Advanced Filter Modal */}
      <Modal
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="Bộ lọc tìm kèo chi tiết"
        subtitle="Lọc theo khu vực TP.HCM, loại sân, khung giờ, giá tối đa và kiểu chia"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Quận / TP</label>
              <select
                value={district}
                onChange={(e) => updateParam('district', e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">Tất cả khu vực</option>
                {HCMC_DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Loại sân</label>
              <select
                value={pitchType}
                onChange={(e) => updateParam('pitchType', e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">Tất cả</option>
                <option value={PitchType.S5}>Sân 5</option>
                <option value={PitchType.S7}>Sân 7</option>
                <option value={PitchType.S11}>Sân 11</option>
                <option value={PitchType.FUTSAL}>Futsal</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ngày cụ thể</label>
              <input
                type="date"
                value={
                  date !== MatchDatePreset.TODAY &&
                  date !== MatchDatePreset.TOMORROW &&
                  date !== MatchDatePreset.WEEKEND
                    ? date
                    : ''
                }
                onChange={(e) => updateParam('date', e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Khung giờ</label>
              <select
                value={timeSlot}
                onChange={(e) => updateParam('timeSlot', e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">Tất cả khung giờ</option>
                <option value={TimeSlotFilter.MORNING}>Sáng (06:00 – 12:00)</option>
                <option value={TimeSlotFilter.AFTERNOON}>Chiều (12:00 – 18:00)</option>
                <option value={TimeSlotFilter.EVENING}>Tối (18:00 – 22:00)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Giá sân tối đa (VNĐ)
              </label>
              <select
                value={maxPrice}
                onChange={(e) => updateParam('maxPrice', e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
              >
                <option value="">Không giới hạn</option>
                <option value="600000">Dưới 600.000đ</option>
                <option value="800000">Dưới 800.000đ</option>
                <option value="1000000">Dưới 1.000.000đ</option>
                <option value="1500000">Dưới 1.500.000đ</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kiểu chia</label>
              <select
                value={split}
                onChange={(e) => updateParam('split', e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">Tất cả kiểu chia</option>
                {SPLIT_OPTIONS.map((opt) => (
                  <option key={opt.label} value={opt.label}>
                    Chia {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={resetFilters}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Xóa bộ lọc
            </button>
            <button
              type="button"
              onClick={() => setFilterOpen(false)}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
            >
              Áp dụng ({matches.length} kèo)
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
