import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import { ArrowLeft, Calendar, CheckCircle2, Clock, MapPin, Phone } from 'lucide-react';
import { fetchFieldByIdApi, fetchSlotsApi } from '../lib/services';
import {
  formatDateVn,
  formatPitchType,
  formatTimeRangeVn,
  formatVnd,
  formatWeekdayVn,
  isSlotBookable,
  VN_TZ,
} from '../lib/format';
import { PitchTypeBadge } from '../components/common/StatusBadge';

dayjs.extend(utc);
dayjs.extend(timezone);

export default function FieldDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();

  const next7Days = useMemo(() => {
    return Array.from({ length: 7 }, (_, idx) => {
      const d = dayjs().tz(VN_TZ).add(idx, 'day');
      return {
        key: d.format('YYYY-MM-DD'),
        label: d.format('DD/MM'),
        weekday: idx === 0 ? 'Hôm nay' : formatWeekdayVn(d.format('YYYY-MM-DD')),
      };
    });
  }, []);

  const [selectedDate, setSelectedDate] = useState(next7Days[1]?.key ?? next7Days[0].key);
  const [activeImage, setActiveImage] = useState(0);

  const { data: field, isLoading } = useQuery({
    queryKey: ['field', id],
    queryFn: () => fetchFieldByIdApi(id),
  });

  const { data: slots = [], isLoading: loadingSlots } = useQuery({
    queryKey: ['slots', { fieldId: id, date: selectedDate }],
    queryFn: () => fetchSlotsApi({ fieldId: id, date: selectedDate }),
    enabled: Boolean(id),
  });

  if (isLoading) {
    return <div className="h-80 rounded-xl bg-white border border-slate-200 animate-pulse" />;
  }

  if (!field) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-3">
        <p className="font-bold text-slate-900">Không tìm thấy thông tin cụm sân</p>
        <Link
          to="/san"
          className="inline-flex px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold"
        >
          Về danh sách sân
        </Link>
      </div>
    );
  }

  const images = field.images.length > 0 ? field.images : [];

  return (
    <div className="space-y-6">
      <Link
        to="/san"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Danh sách cụm sân</span>
      </Link>

      {/* Gallery + Info */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 space-y-2.5">
          <div className="h-64 sm:h-80 rounded-xl overflow-hidden bg-slate-200 border border-slate-200">
            {images[activeImage] ? (
              <img
                src={images[activeImage]}
                alt={field.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-slate-400 text-sm">
                Chưa có hình ảnh sân
              </div>
            )}
          </div>
          {images.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {images.map((img, idx) => (
                <button
                  key={img}
                  type="button"
                  onClick={() => setActiveImage(idx)}
                  className={`w-20 h-14 rounded-lg overflow-hidden border-2 shrink-0 ${
                    idx === activeImage ? 'border-emerald-600' : 'border-transparent opacity-75'
                  }`}
                >
                  <img src={img} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-xs font-bold">
                {field.district}
              </span>
              {Array.from(new Set(field.pitches.map((p) => p.pitchType))).map((pt) => (
                <PitchTypeBadge key={pt} type={pt} />
              ))}
            </div>

            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">{field.name}</h1>

            <div className="space-y-1.5 text-sm text-slate-600">
              <p className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                <span>{field.address}</span>
              </p>
              {field.phonePublic && (
                <p className="flex items-center gap-2 tabular-nums">
                  <Phone className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="font-semibold text-slate-800">{field.phonePublic}</span>
                </p>
              )}
            </div>

            {field.description && (
              <p className="text-sm text-slate-600 leading-relaxed">{field.description}</p>
            )}

            {field.amenities && field.amenities.length > 0 && (
              <div className="pt-2">
                <p className="text-xs font-bold text-slate-700 mb-2">Tiện ích tại sân</p>
                <div className="flex flex-wrap gap-2">
                  {field.amenities.map((a) => (
                    <span
                      key={a}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      {a}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-xs text-emerald-900">
            Bấm vào bất kỳ ô giờ <strong>Trống</strong> nào bên dưới (còn &gt; 4 giờ trước giờ đá) để đi thẳng tới bước <strong>Tạo kèo</strong>.
          </div>
        </div>
      </section>

      {/* Date Picker & Slots */}
      <section className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-emerald-600" />
            <span>Chọn ngày & khung giờ trống</span>
          </h2>
          <span className="text-xs text-slate-500 tabular-nums">
            Ngày đang xem: <strong>{formatDateVn(`${selectedDate}T12:00:00+07:00`)}</strong>
          </span>
        </div>

        {/* 7-day strip */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {next7Days.map((d) => {
            const active = selectedDate === d.key;
            return (
              <button
                key={d.key}
                type="button"
                onClick={() => setSelectedDate(d.key)}
                className={`px-3.5 py-2 rounded-lg border text-center min-w-[82px] shrink-0 transition-colors ${
                  active
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-emerald-300'
                }`}
              >
                <p className={`text-[11px] font-semibold ${active ? 'text-emerald-100' : 'text-slate-500'}`}>
                  {d.weekday}
                </p>
                <p className="text-sm font-bold tabular-nums">{d.label}</p>
              </button>
            );
          })}
        </div>

        {/* Pitch-grouped slots */}
        {loadingSlots ? (
          <div className="h-32 rounded-lg bg-slate-100 animate-pulse" />
        ) : (
          <div className="space-y-4">
            {field.pitches.map((pitch) => {
              const pitchSlots = slots.filter((s) => s.pitchId === pitch.id);
              return (
                <div key={pitch.id} className="border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-slate-900">{pitch.name}</h3>
                      <PitchTypeBadge type={pitch.pitchType} />
                    </div>
                    <span className="text-xs text-slate-500">
                      {formatPitchType(pitch.pitchType)}
                    </span>
                  </div>

                  {pitchSlots.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Chưa mở lịch slot cho ngày này. Thử chọn ngày kế tiếp.
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
                      {pitchSlots.map((slot) => {
                        const openAndBookable = slot.status === 'OPEN' && isSlotBookable(slot.startAt);
                        return (
                          <button
                            key={slot.id}
                            type="button"
                            disabled={!openAndBookable}
                            onClick={() =>
                              navigate(`/keo/tao?fieldId=${field.id}&slotId=${slot.id}&pitchType=${pitch.pitchType}`)
                            }
                            className={`rounded-lg border p-3 text-left transition-all ${
                              openAndBookable
                                ? 'bg-emerald-50 border-emerald-200 hover:border-emerald-600 hover:shadow-sm cursor-pointer'
                                : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                            }`}
                          >
                            <div className="flex items-center gap-1 text-xs font-bold tabular-nums text-slate-900">
                              <Clock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>{formatTimeRangeVn(slot.startAt, slot.endAt)}</span>
                            </div>
                            <p className="mt-1 text-xs font-bold text-emerald-700 tabular-nums">
                              {formatVnd(slot.price)}
                            </p>
                            <p className="mt-0.5 text-[11px] font-medium">
                              {slot.status !== 'OPEN'
                                ? slot.status === 'CONFIRMED'
                                  ? 'Đã đặt'
                                  : slot.status === 'HELD'
                                    ? 'Đang giữ chỗ'
                                    : 'Đã đóng'
                                : openAndBookable
                                  ? 'Còn trống → Tạo kèo'
                                  : 'Sát giờ (<4h)'}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
