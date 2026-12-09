import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  Clock,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import {
  createMatchApi,
  fetchFieldsApi,
  fetchSlotsApi,
  fetchTeamsApi,
} from '../lib/services';
import {
  formatDateVn,
  formatPitchType,
  formatTeamLevel,
  formatTimeRangeVn,
  formatVnd,
  formatWeekdayVn,
  HCMC_DISTRICTS,
  isSlotBookable,
  SPLIT_OPTIONS,
  VN_TZ,
} from '../lib/format';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { extractApiErrorMessage } from '../lib/api';
import { PriceBreakdownBox } from '../components/common/PriceBreakdownBox';
import { MatchCreatedByType, PitchType, SlotStatus } from '../types/domain';

function resolveInitialStep(initialSlotId: string, initialFieldId: string): number {
  if (initialSlotId) return 3;
  if (initialFieldId) return 2;
  return 1;
}

function getStepCircleClass(done: boolean, active: boolean): string {
  if (done) return 'bg-emerald-600 text-white';
  if (active) return 'bg-emerald-50 text-emerald-700 border-2 border-emerald-600';
  return 'bg-slate-100 text-slate-500';
}

function getSlotCardClass(selected: boolean, openAndValid: boolean): string {
  if (selected) return 'border-emerald-600 bg-emerald-50 ring-1 ring-emerald-600';
  if (openAndValid) return 'border-slate-200 bg-white hover:border-emerald-400';
  return 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed';
}

function getSlotStatusHint(status: SlotStatus, openAndValid: boolean, price: number): string {
  if (status !== SlotStatus.OPEN) return 'Slot không khả dụng';
  if (openAndValid) return `Cọc 15%: ${formatVnd(Math.round(price * 0.15))}`;
  return 'Không đặt được (còn ≤ 4 giờ)';
}

dayjs.extend(utc);
dayjs.extend(timezone);

const STEPS = [
  { num: 1, label: 'Loại sân & Cụm sân' },
  { num: 2, label: 'Chọn slot giờ' },
  { num: 3, label: 'Đội & Kiểu chia' },
  { num: 4, label: 'Xác nhận' },
];

export default function CreateMatchPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { showToast } = useToast();

  const initialFieldId = searchParams.get('fieldId') ?? '';
  const initialSlotId = searchParams.get('slotId') ?? '';
  const initialPitchType = (searchParams.get('pitchType') ?? PitchType.S7) as PitchType;

  const [step, setStep] = useState<number>(() => resolveInitialStep(initialSlotId, initialFieldId));
  const [pitchType, setPitchType] = useState<PitchType>(initialPitchType);
  const [districtFilter, setDistrictFilter] = useState('');
  const [fieldId, setFieldId] = useState(initialFieldId);

  const next7Days = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = dayjs().tz(VN_TZ).add(i, 'day');
      return {
        key: d.format('YYYY-MM-DD'),
        label: d.format('DD/MM'),
        weekday: i === 0 ? 'Hôm nay' : formatWeekdayVn(d.format('YYYY-MM-DD')),
      };
    });
  }, []);

  const [selectedDate, setSelectedDate] = useState(next7Days[1].key);
  const [slotId, setSlotId] = useState(initialSlotId);
  const [teamId, setTeamId] = useState('');
  const [splitA, setSplitA] = useState(5);
  const [splitB, setSplitB] = useState(5);
  const [note, setNote] = useState('');
  const [agreedPolicy, setAgreedPolicy] = useState(false);

  const { data: fields = [] } = useQuery({
    queryKey: ['fields', { district: districtFilter, pitchType }],
    queryFn: () =>
      fetchFieldsApi({
        district: districtFilter || undefined,
        pitchType,
      }),
  });

  const { data: allFieldSlots = [] } = useQuery({
    queryKey: ['slots', { fieldId }],
    queryFn: () => fetchSlotsApi({ fieldId: fieldId || undefined }),
    enabled: Boolean(fieldId),
  });

  const { data: teams = [] } = useQuery({
    queryKey: ['teams'],
    queryFn: fetchTeamsApi,
    enabled: Boolean(user),
  });

  useEffect(() => {
    if (!teamId && teams.length > 0) {
      setTeamId(teams[0].id);
    }
  }, [teams, teamId]);

  const selectedField = fields.find((f) => f.id === fieldId);
  const selectedSlot = allFieldSlots.find((s) => s.id === slotId);
  const selectedTeam = teams.find((t) => t.id === teamId);

  const slotsForSelectedDate = useMemo(() => {
    return allFieldSlots.filter((s) => {
      const dateKey = dayjs(s.startAt).tz(VN_TZ).format('YYYY-MM-DD');
      return dateKey === selectedDate && s.pitchType === pitchType;
    });
  }, [allFieldSlots, selectedDate, pitchType]);

  const createMutation = useMutation({
    mutationFn: () =>
      createMatchApi({
        slotId,
        teamId,
        splitA,
        splitB,
        note: note.trim() || undefined,
        createdByType: MatchCreatedByType.PLAYER,
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['matches'] });
      queryClient.invalidateQueries({ queryKey: ['my-matches'] });
      queryClient.invalidateQueries({ queryKey: ['slots'] });
      showToast(`Đã tạo kèo #${created.code} thành công!`);
      navigate(`/keo/${created.code}`);
    },
    onError: (err: unknown) => showToast(extractApiErrorMessage(err, 'Không thể tạo kèo.'), 'error'),
  });

  if (!user) {
    return (
      <div className="max-w-lg mx-auto bg-white rounded-xl border border-slate-200 p-6 text-center space-y-4 shadow-sm">
        <h1 className="text-xl font-extrabold text-slate-900">Đăng nhập để tạo kèo mới</h1>
        <p className="text-sm text-slate-600">
          Bạn cần tài khoản Người chơi và ít nhất 1 đội bóng để đăng kèo tìm đối trên VeloPitch.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <Link
            to="/dang-nhap"
            className="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
          >
            Đi tới Đăng nhập
          </Link>
          <Link
            to="/dang-ky"
            className="px-4 py-2.5 rounded-lg border border-emerald-600 text-emerald-700 hover:bg-emerald-50 text-sm font-bold"
          >
            Tạo tài khoản mới
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">Tạo kèo tìm đối</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Hoàn tất 4 bước để mở kèo minh bạch trên VeloPitch TP.HCM.
        </p>
      </div>

      {/* 4-step Stepper */}
      <ol className="bg-white rounded-xl border border-slate-200 p-3.5 sm:p-4 grid grid-cols-4 gap-2 shadow-sm">
        {STEPS.map((s) => {
          const done = step > s.num;
          const active = step === s.num;
          return (
            <li key={s.num} className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2 text-center sm:text-left">
              <span
                className={`w-7 h-7 rounded-full text-xs font-bold inline-flex items-center justify-center shrink-0 tabular-nums ${getStepCircleClass(done, active)}`}
              >
                {done ? <Check className="w-4 h-4" /> : s.num}
              </span>
              <span
                className={`text-[11px] sm:text-xs font-semibold leading-tight ${
                  active || done ? 'text-slate-900' : 'text-slate-400'
                }`}
              >
                {s.label}
              </span>
            </li>
          );
        })}
      </ol>

      {/* Step 1: Loại sân & Cụm sân */}
      {step === 1 && (
        <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-5">
          <div className="space-y-2">
            <label className="block text-sm font-bold text-slate-900">1. Chọn loại sân</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[PitchType.S5, PitchType.S7, PitchType.S11, PitchType.FUTSAL].map((pt) => (
                <button
                  key={pt}
                  type="button"
                  onClick={() => {
                    setPitchType(pt);
                    setFieldId('');
                    setSlotId('');
                  }}
                  className={`py-3 px-3 rounded-lg border text-sm font-bold transition-colors ${
                    pitchType === pt
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-emerald-300'
                  }`}
                >
                  {formatPitchType(pt)}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-sm font-bold text-slate-900">2. Chọn cụm sân TP.HCM</label>
              <select
                value={districtFilter}
                onChange={(e) => setDistrictFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold"
              >
                <option value="">Tất cả quận</option>
                {HCMC_DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            {fields.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 text-center">
                Chưa có cụm sân {formatPitchType(pitchType)} ở khu vực này.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {fields.map((field) => {
                  const selected = field.id === fieldId;
                  return (
                    <button
                      key={field.id}
                      type="button"
                      onClick={() => {
                        setFieldId(field.id);
                        setSlotId('');
                      }}
                      className={`p-3.5 rounded-xl border text-left transition-all ${
                        selected
                          ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600'
                          : 'border-slate-200 bg-white hover:border-emerald-300'
                      }`}
                    >
                      <p className="text-xs font-bold text-emerald-700 inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" /> {field.district}
                      </p>
                      <p className="font-bold text-sm text-slate-900 mt-0.5">{field.name}</p>
                      <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{field.address}</p>
                      <p className="text-xs font-semibold text-emerald-700 mt-2 tabular-nums">
                        {field.openSlots7Days} slot trống trong 7 ngày tới
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex justify-end pt-3 border-t border-slate-100">
            <button
              type="button"
              disabled={!fieldId}
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-5 py-2.5 text-sm font-bold"
            >
              <span>Tiếp tục chọn giờ</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* Step 2: Chọn slot giờ (còn > 4h) */}
      {step === 2 && (
        <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Chọn slot giờ tại {selectedField?.name ?? 'cụm sân'}
              </h2>
              <p className="text-xs text-slate-500">
                Chỉ hiển thị/cho phép chọn khung giờ còn &gt; 4 giờ trước giờ bóng lăn.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 text-xs font-bold">
              {formatPitchType(pitchType)}
            </span>
          </div>

          {/* Date strip */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {next7Days.map((d) => {
              const active = selectedDate === d.key;
              return (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => {
                    setSelectedDate(d.key);
                    setSlotId('');
                  }}
                  className={`px-3.5 py-2 rounded-lg border text-center min-w-[80px] shrink-0 ${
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

          {slotsForSelectedDate.length === 0 ? (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-6 text-center text-sm text-slate-600">
              Không có slot {formatPitchType(pitchType)} cho ngày này. Hãy chọn ngày khác phía trên.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {slotsForSelectedDate.map((slot) => {
                const openAndValid = slot.status === SlotStatus.OPEN && isSlotBookable(slot.startAt);
                const selected = slot.id === slotId;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    disabled={!openAndValid}
                    onClick={() => setSlotId(slot.id)}
                    className={`rounded-xl border p-3.5 text-left transition-all ${getSlotCardClass(selected, openAndValid)}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-slate-900">{slot.pitchName}</span>
                      <span className="text-xs font-bold text-emerald-700 tabular-nums">
                        {formatVnd(slot.price)}
                      </span>
                    </div>
                    <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-slate-700 tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-emerald-600" />
                      {formatTimeRangeVn(slot.startAt, slot.endAt)}
                    </p>
                    <p className="mt-1 text-[11px] font-medium">
                      {getSlotStatusHint(slot.status, openAndValid, slot.price)}
                    </p>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="w-4 h-4" /> Quay lại
            </button>
            <button
              type="button"
              disabled={!slotId}
              onClick={() => setStep(3)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-5 py-2.5 text-sm font-bold"
            >
              <span>Tiếp tục chọn đội</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* Step 3: Chọn đội & Kiểu chia */}
      {step === 3 && (
        <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm font-bold text-slate-900">Đội bóng của bạn</label>
              <Link to="/doi-bong" className="text-xs font-semibold text-emerald-700 hover:underline">
                + Quản lý đội bóng
              </Link>
            </div>
            {teams.length === 0 ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
                <span>Bạn chưa có đội bóng nào. Hãy tạo đội trước để đăng kèo.</span>
                <Link to="/doi-bong" className="font-bold text-emerald-700 underline">
                  Tạo đội bóng ngay →
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {teams.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTeamId(t.id)}
                    className={`p-3 rounded-xl border text-left ${
                      teamId === t.id
                        ? 'border-emerald-600 bg-emerald-50 ring-1 ring-emerald-600'
                        : 'border-slate-200 hover:border-emerald-300'
                    }`}
                  >
                    <p className="font-bold text-sm text-slate-900">{t.name}</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {t.district} · Trình độ {formatTeamLevel(t.level)}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <label className="text-sm font-bold text-slate-900">Chọn kiểu chia tiền sân</label>
            <div className="flex flex-wrap gap-2">
              {SPLIT_OPTIONS.map((opt) => {
                const active = splitA === opt.splitA && splitB === opt.splitB;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => {
                      setSplitA(opt.splitA);
                      setSplitB(opt.splitB);
                    }}
                    className={`px-4 py-2 rounded-lg border text-sm font-bold tabular-nums transition-colors ${
                      active
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-emerald-300'
                    }`}
                  >
                    Chia {opt.label}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-slate-500">
              {SPLIT_OPTIONS.find((o) => o.splitA === splitA && o.splitB === splitB)?.description}
            </p>
          </div>

          {selectedSlot && (
            <PriceBreakdownBox
              totalPrice={selectedSlot.price}
              splitA={splitA}
              splitB={splitB}
              teamALabel={`Đội của bạn (${selectedTeam?.name ?? 'Đội A'})`}
              teamBLabel="Đối thủ nhận kèo (Đội B)"
            />
          )}

          <div>
            <label className="block text-sm font-bold text-slate-900 mb-1.5">
              Ghi chú tìm đối (tối đa 200 ký tự)
            </label>
            <textarea
              rows={2}
              maxLength={200}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="VD: Trình độ trung bình - khá, đá vui vẻ không xoạc bóng, đội mặc áo đỏ..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
            />
            <p className="text-right text-[11px] text-slate-400 tabular-nums">{note.length}/200</p>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="w-4 h-4" /> Quay lại
            </button>
            <button
              type="button"
              disabled={!teamId || !selectedSlot}
              onClick={() => setStep(4)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-5 py-2.5 text-sm font-bold"
            >
              <span>Xem lại & Xác nhận</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* Step 4: Xác nhận + Checkbox chính sách */}
      {step === 4 && selectedSlot && (
        <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-5">
          <h2 className="text-base font-bold text-slate-900">Xác nhận thông tin kèo</h2>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-sm">
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">Cụm sân & Sân con</span>
              <span className="font-bold text-slate-900 text-right">
                {selectedSlot.fieldName} – {selectedSlot.pitchName} ({formatPitchType(selectedSlot.pitchType)})
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">Thời gian đá</span>
              <span className="font-bold text-slate-900 tabular-nums inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                {formatDateVn(selectedSlot.startAt)} · {formatTimeRangeVn(selectedSlot.startAt, selectedSlot.endAt)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-600">Đội của bạn</span>
              <span className="font-bold text-slate-900">{selectedTeam?.name}</span>
            </div>
            {note && (
              <div className="flex justify-between gap-2">
                <span className="text-slate-600">Ghi chú</span>
                <span className="text-slate-800 text-right">{note}</span>
              </div>
            )}
          </div>

          <PriceBreakdownBox
            totalPrice={selectedSlot.price}
            splitA={splitA}
            splitB={splitB}
            teamALabel={`Đội của bạn (${selectedTeam?.name ?? 'Đội A'})`}
            teamBLabel="Đối thủ nhận kèo (Đội B)"
          />

          <label className="flex items-start gap-3 p-4 rounded-xl bg-amber-50 border border-amber-200 cursor-pointer">
            <input
              type="checkbox"
              checked={agreedPolicy}
              onChange={(e) => setAgreedPolicy(e.target.checked)}
              className="mt-0.5 rounded border-amber-400 text-emerald-600 focus:ring-emerald-600"
            />
            <span className="text-xs sm:text-sm text-amber-950 leading-relaxed">
              Tôi đồng ý với <strong>Chính sách cọc 15% & hủy kèo</strong> của VeloPitch: khi có đối thủ nhận kèo, cả hai đội cần cọc trong vòng 15 phút; hủy hợp lệ trước giờ đá ≥ 4 giờ được hoàn 100% cọc; hủy muộn hoặc vắng mặt sẽ bị mất tiền cọc.
            </span>
          </label>

          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setStep(3)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="w-4 h-4" /> Chỉnh sửa
            </button>
            <button
              type="button"
              disabled={!agreedPolicy || createMutation.isPending}
              onClick={() => createMutation.mutate()}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-5 py-2.5 text-sm font-bold"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{createMutation.isPending ? 'Đang đăng kèo...' : 'Đăng kèo ngay'}</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
