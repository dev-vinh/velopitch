import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Calendar, MapPin, Phone, Search } from 'lucide-react';
import { fetchFieldsApi } from '../lib/services';
import { formatPitchType, formatVnd, HCMC_DISTRICTS } from '../lib/format';
import { PitchType } from '../types/domain';

export default function FieldsPage() {
  const [district, setDistrict] = useState('');
  const [pitchType, setPitchType] = useState<PitchType | ''>('');
  const [search, setSearch] = useState('');

  const { data: fields = [], isLoading, isError } = useQuery({
    queryKey: ['fields', { district, pitchType, search }],
    queryFn: () =>
      fetchFieldsApi({
        district: district || undefined,
        pitchType: pitchType || undefined,
        search: search || undefined,
      }),
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
          Danh sách cụm sân bóng đá TP.HCM
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Xem lịch slot trống 7 ngày tới và bấm đặt giờ tạo kèo trực tiếp
        </p>
      </div>

      {/* Filters */}
      <section className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên sân, đường..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm focus:bg-white focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
            />
          </div>
          <select
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium focus:bg-white focus:border-emerald-600 focus:outline-none"
          >
            <option value="">Tất cả Quận / TP</option>
            {HCMC_DISTRICTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <select
            value={pitchType}
            onChange={(e) => setPitchType(e.target.value as PitchType | '')}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium focus:bg-white focus:border-emerald-600 focus:outline-none"
          >
            <option value="">Tất cả loại sân</option>
            <option value={PitchType.S5}>Sân 5</option>
            <option value={PitchType.S7}>Sân 7</option>
            <option value={PitchType.S11}>Sân 11</option>
            <option value={PitchType.FUTSAL}>Futsal</option>
          </select>
        </div>
      </section>

      {isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-72 rounded-xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
      )}

      {isError && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">
          Không tải được danh sách cụm sân. Vui lòng thử lại.
        </div>
      )}

      {!isLoading && fields.length === 0 && (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-2">
          <p className="font-bold text-slate-900">Không có cụm sân nào phù hợp bộ lọc</p>
          <p className="text-sm text-slate-600">Hãy chọn khu vực hoặc loại sân khác.</p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {fields.map((field) => {
          const pitchTypes = Array.from(new Set(field.pitches.map((p) => p.pitchType)));
          return (
            <article
              key={field.id}
              className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm hover:border-emerald-300 transition-colors flex flex-col"
            >
              <Link to={`/san/${field.id}`} className="relative h-44 bg-slate-200 block overflow-hidden">
                {field.images[0] ? (
                  <img
                    src={field.images[0]}
                    alt={field.name}
                    className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs">
                    Chưa có ảnh sân
                  </div>
                )}
                <span className="absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50/95 text-emerald-800 text-xs font-bold shadow-sm tabular-nums">
                  <Calendar className="w-3.5 h-3.5" />
                  {field.openSlots7Days} slot trống 7 ngày
                </span>
              </Link>

              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-emerald-700 inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      {field.district}
                    </span>
                    {field.phonePublic && (
                      <span className="text-xs text-slate-500 inline-flex items-center gap-1 tabular-nums">
                        <Phone className="w-3 h-3" />
                        {field.phonePublic}
                      </span>
                    )}
                  </div>
                  <Link
                    to={`/san/${field.id}`}
                    className="block font-bold text-base text-slate-900 hover:text-emerald-700"
                  >
                    {field.name}
                  </Link>
                  <p className="text-xs text-slate-600 line-clamp-2">{field.address}</p>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {pitchTypes.map((pt) => (
                      <span
                        key={pt}
                        className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold"
                      >
                        {formatPitchType(pt)}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] text-slate-500">Giá tham khảo / giờ</p>
                    <p className="text-sm font-bold text-slate-900 tabular-nums">
                      {field.minPrice && field.maxPrice
                        ? `${formatVnd(field.minPrice)} – ${formatVnd(field.maxPrice)}`
                        : 'Liên hệ chủ sân'}
                    </p>
                  </div>
                  <Link
                    to={`/san/${field.id}`}
                    className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-semibold whitespace-nowrap"
                  >
                    Xem lịch & Đặt kèo
                  </Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
