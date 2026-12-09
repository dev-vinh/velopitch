import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Calendar,
  Clock,
  Flame,
  MapPin,
  Search,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { fetchFieldsApi, fetchMatchesApi } from '../lib/services';
import { formatPitchType, formatVnd, HCMC_DISTRICTS } from '../lib/format';
import { MatchCard } from '../components/common/MatchCard';
import type { PitchType } from '../types/domain';

export default function HomePage() {
  const navigate = useNavigate();
  const [district, setDistrict] = useState('');
  const [pitchType, setPitchType] = useState<PitchType | ''>('');
  const [date, setDate] = useState('');

  const { data: openMatches = [], isLoading: loadingMatches } = useQuery({
    queryKey: ['matches', { status: 'OPEN' }],
    queryFn: () => fetchMatchesApi({ status: 'OPEN' }),
  });

  const { data: fields = [], isLoading: loadingFields } = useQuery({
    queryKey: ['fields', 'featured'],
    queryFn: () => fetchFieldsApi(),
  });

  const hotMatches = openMatches.slice(0, 6);
  const featuredFields = fields.slice(0, 4);

  function handleQuickSearch(e: FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (district) params.set('district', district);
    if (pitchType) params.set('pitchType', pitchType);
    if (date) params.set('date', date);
    const qs = params.toString();
    navigate(qs ? `/keo?${qs}` : '/keo');
  }

  return (
    <div className="space-y-8">
      {/* Hero + Quick Search */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="bg-emerald-600 px-5 py-6 sm:px-8 sm:py-8 text-white">
          <div className="max-w-2xl space-y-2.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-700/80 text-emerald-50 text-xs font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              Cọc 15% minh bạch qua VietQR · Hoàn tiền tự động
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
              Hẹn kèo & Đặt sân bóng đá nhanh tại TP.HCM
            </h1>
            <p className="text-sm sm:text-base text-emerald-50/95">
              Nhìn 3 giây biết ngay sân nào, giờ nào, tiền cọc và phần trả tại sân bao nhiêu. Không lo bùng kèo phút chót.
            </p>
          </div>
        </div>

        {/* Quick Search Form */}
        <form
          onSubmit={handleQuickSearch}
          className="p-4 sm:p-6 bg-white grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Quận / Thành phố
            </label>
            <select
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
            >
              <option value="">Tất cả khu vực TP.HCM</option>
              {HCMC_DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Loại sân</label>
            <select
              value={pitchType}
              onChange={(e) => setPitchType(e.target.value as PitchType | '')}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-900 focus:bg-white focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
            >
              <option value="">Tất cả (Sân 5, 7, 11, Futsal)</option>
              <option value="S5">Sân 5</option>
              <option value="S7">Sân 7</option>
              <option value="S11">Sân 11</option>
              <option value="FUTSAL">Futsal</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Ngày đá</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-900 tabular-nums focus:bg-white focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
            />
          </div>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 text-sm font-bold transition-colors"
          >
            <Search className="w-4 h-4" />
            <span>Tìm kèo ngay</span>
          </button>
        </form>
      </section>

      {/* Value Props Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
          <div>
            <p className="font-bold text-sm text-slate-900">Cọc 15% hai chiều</p>
            <p className="text-xs text-slate-600 mt-0.5">
              Quét VietQR hoặc trả bằng Ví trong 15 phút. Đối thủ không cọc tự hoàn 100%.
            </p>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <p className="font-bold text-sm text-slate-900">Hủy miễn phí trước 4 giờ</p>
            <p className="text-xs text-slate-600 mt-0.5">
              Kế hoạch đổi đột xuất? Hủy trước giờ đá ≥ 4 giờ được hoàn 100% tiền cọc về ví.
            </p>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <p className="font-bold text-sm text-slate-900">Lịch sân thực tế từ chủ sân</p>
            <p className="text-xs text-slate-600 mt-0.5">
              Đồng bộ slot trống trực tiếp với chủ sân, hạn chế tối đa tình trạng trùng giờ.
            </p>
          </div>
        </div>
      </section>

      {/* Hot Weekend Matches (max 6 cards per convention.md) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Flame className="w-5 h-5 text-amber-600" />
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              Kèo hot đang tìm đối
            </h2>
          </div>
          <Link
            to="/keo"
            className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 hover:text-emerald-800"
          >
            <span>Xem tất cả</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {loadingMatches ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-52 rounded-xl bg-white border border-slate-200 animate-pulse" />
            ))}
          </div>
        ) : hotMatches.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-3">
            <p className="font-bold text-slate-900">Hiện chưa có kèo nào đang tìm đối</p>
            <p className="text-sm text-slate-600">Hãy là đội đầu tiên mở kèo mới trên VeloPitch.</p>
            <Link
              to="/keo/tao"
              className="inline-flex px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
            >
              Tạo kèo ngay
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {hotMatches.map((match) => (
              <MatchCard key={match.id} match={match} />
            ))}
          </div>
        )}
      </section>

      {/* Featured Fields */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
            Cụm sân nổi bật tại TP.HCM
          </h2>
          <Link
            to="/san"
            className="inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 hover:text-emerald-800"
          >
            <span>Xem danh sách sân</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {loadingFields ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />
            ))}
          </div>
        ) : featuredFields.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">
            Chưa có cụm sân nào được kích hoạt trên hệ thống.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {featuredFields.map((field) => {
              const pitchTypes = Array.from(new Set(field.pitches.map((p) => p.pitchType)));
              return (
                <Link
                  key={field.id}
                  to={`/san/${field.id}`}
                  className="group bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm hover:border-emerald-300 transition-colors flex flex-col"
                >
                  <div className="relative h-36 bg-slate-200 overflow-hidden">
                    {field.images[0] ? (
                      <img
                        src={field.images[0]}
                        alt={field.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs">
                        Ảnh sân bóng
                      </div>
                    )}
                    <span className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-emerald-50/95 text-emerald-800 text-[11px] font-bold shadow-sm tabular-nums">
                      {field.openSlots7Days} slot trống 7 ngày
                    </span>
                  </div>
                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" />
                        {field.district}
                      </p>
                      <h3 className="font-bold text-sm text-slate-900 mt-0.5 line-clamp-1">
                        {field.name}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{field.address}</p>
                    </div>
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1">
                        {pitchTypes.map((pt) => (
                          <span
                            key={pt}
                            className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold"
                          >
                            {formatPitchType(pt)}
                          </span>
                        ))}
                      </div>
                      {field.minPrice && (
                        <span className="text-xs font-bold text-slate-900 tabular-nums shrink-0">
                          Từ {formatVnd(field.minPrice)}
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
