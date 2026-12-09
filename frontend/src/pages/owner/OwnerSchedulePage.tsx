import { FormEvent, type ReactNode, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import {
  AlertTriangle,
  Calendar,
  FileSpreadsheet,
  Lock,
  Plus,
  RefreshCw,
  Unlock,
  X,
} from 'lucide-react';
import {
  createMatchApi,
  createOwnerSlotApi,
  fetchOwnerFieldsApi,
  fetchOwnerPointsApi,
  fetchSlotsApi,
  toggleOwnerSlotStatusApi,
  triggerSheetSyncApi,
} from '../../lib/services';
import {
  canOwnerCreateMatch,
  formatDateVn,
  formatPitchType,
  formatTimeRangeVn,
  formatVnd,
  SPLIT_OPTIONS,
  VN_TZ,
} from '../../lib/format';
import { useToast } from '../../contexts/ToastContext';
import { extractApiErrorMessage } from '../../lib/api';
import { SlotStatusBadge } from '../../components/common/StatusBadge';
import { Modal } from '../../components/common/Modal';
import { MatchCreatedByType, SlotSource, SlotStatus, type Slot } from '../../types/domain';

dayjs.extend(utc);
dayjs.extend(timezone);

const SLOT_CELL_STYLES: Record<SlotStatus, string> = {
  [SlotStatus.OPEN]: 'bg-emerald-50 border-emerald-200 hover:border-emerald-500',
  [SlotStatus.HELD]: 'bg-amber-50 border-amber-200 hover:border-amber-500',
  [SlotStatus.CONFIRMED]: 'bg-blue-50 border-blue-200 hover:border-blue-500',
  [SlotStatus.CLOSED]: 'slot-closed-pattern border-slate-300 hover:border-slate-500',
};

function getSlotCellPlaceholder(status: SlotStatus): string {
  if (status === SlotStatus.OPEN) return 'Bấm để đăng kèo / đóng';
  if (status === SlotStatus.CLOSED) return 'Khung giờ đã đóng';
  return 'Xem chi tiết';
}

export default function OwnerSchedulePage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const defaultDate = useMemo(() => dayjs().tz(VN_TZ).add(1, 'day').format('YYYY-MM-DD'), []);
  const [selectedFieldId, setSelectedFieldId] = useState('');
  const [selectedDate, setSelectedDate] = useState(defaultDate);
  const [activeSlot, setActiveSlot] = useState<Slot | null>(null);

  // Create match from empty slot form inside right drawer
  const [postMatchMode, setPostMatchMode] = useState(false);
  const [splitA, setSplitA] = useState(5);
  const [splitB, setSplitB] = useState(5);
  const [matchNote, setMatchNote] = useState('');

  // Manual slot modal
  const [addSlotOpen, setAddSlotOpen] = useState(false);
  const [newPitchId, setNewPitchId] = useState('');
  const [newStartHour, setNewStartHour] = useState('17:00');
  const [newEndHour, setNewEndHour] = useState('18:00');
  const [newPrice, setNewPrice] = useState('900000');

  const { data: fields = [] } = useQuery({
    queryKey: ['owner-fields'],
    queryFn: fetchOwnerFieldsApi,
  });

  const { data: points } = useQuery({
    queryKey: ['owner-points'],
    queryFn: fetchOwnerPointsApi,
  });

  useEffect(() => {
    if (!selectedFieldId && fields.length > 0) {
      setSelectedFieldId(fields[0].id);
      if (fields[0].pitches.length > 0) {
        setNewPitchId(fields[0].pitches[0].id);
      }
    }
  }, [fields, selectedFieldId]);

  const activeField = fields.find((f) => f.id === selectedFieldId) ?? fields[0];

  const { data: slots = [], isLoading } = useQuery({
    queryKey: ['slots', { fieldId: activeField?.id, date: selectedDate }],
    queryFn: () => fetchSlotsApi({ fieldId: activeField?.id, date: selectedDate }),
    enabled: Boolean(activeField?.id),
  });

  const syncMutation = useMutation({
    mutationFn: triggerSheetSyncApi,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['slots'] });
      queryClient.invalidateQueries({ queryKey: ['owner-sheet'] });
      showToast('Đã đồng bộ dữ liệu lịch slot từ Google Sheet!');
    },
    onError: (err: unknown) => showToast(extractApiErrorMessage(err, 'Không thể đồng bộ Google Sheet.'), 'error'),
  });

  const toggleSlotMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: SlotStatus.OPEN | SlotStatus.CLOSED }) =>
      toggleOwnerSlotStatusApi(id, status),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['slots'] });
      setActiveSlot(updated);
      showToast(
        updated.status === SlotStatus.CLOSED ? 'Đã đóng slot thành công.' : 'Đã mở lại slot trống.',
      );
    },
    onError: (err: unknown) => showToast(extractApiErrorMessage(err, 'Không thể cập nhật slot.'), 'error'),
  });

  const postMatchMutation = useMutation({
    mutationFn: () =>
      createMatchApi({
        slotId: activeSlot!.id,
        splitA,
        splitB,
        note: matchNote || 'Chủ sân mở kèo từ slot trống',
        createdByType: MatchCreatedByType.OWNER,
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['slots'] });
      queryClient.invalidateQueries({ queryKey: ['matches'] });
      queryClient.invalidateQueries({ queryKey: ['owner-matches'] });
      queryClient.invalidateQueries({ queryKey: ['owner-points'] });
      setPostMatchMode(false);
      setActiveSlot(null);
      setMatchNote('');
      showToast(`Đã đăng kèo #${created.code} lên sàn tìm đối (tạm giữ 10 điểm)!`);
    },
    onError: (err: unknown) => showToast(extractApiErrorMessage(err, 'Không thể đăng kèo.'), 'error'),
  });

  const createSlotMutation = useMutation({
    mutationFn: () =>
      createOwnerSlotApi({
        fieldId: activeField!.id,
        pitchId: newPitchId || activeField!.pitches[0].id,
        startAt: dayjs.tz(`${selectedDate} ${newStartHour}`, 'YYYY-MM-DD HH:mm', VN_TZ).toISOString(),
        endAt: dayjs.tz(`${selectedDate} ${newEndHour}`, 'YYYY-MM-DD HH:mm', VN_TZ).toISOString(),
        price: Number(newPrice),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['slots'] });
      setAddSlotOpen(false);
      showToast('Đã thêm slot thủ công mới vào lưới lịch.');
    },
    onError: (err: unknown) => showToast(extractApiErrorMessage(err, 'Không thể thêm slot mới.'), 'error'),
  });

  // Extract unique sorted time rows (e.g. 17:00 – 18:00)
  const timeRows = useMemo(() => {
    const map = new Map<string, { startAt: string; endAt: string; label: string }>();
    slots.forEach((s) => {
      const label = formatTimeRangeVn(s.startAt, s.endAt);
      if (!map.has(label)) {
        map.set(label, { startAt: s.startAt, endAt: s.endAt, label });
      }
    });
    return Array.from(map.values()).sort(
      (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime(),
    );
  }, [slots]);

  const availablePoints = points?.availablePoints ?? 0;
  // Business rule Section 7: Disable "Đăng kèo từ slot trống" when availablePoints < 10
  const allowOwnerPostMatch = canOwnerCreateMatch(availablePoints, 10);

  function handleAddSlotSubmit(e: FormEvent) {
    e.preventDefault();
    if (!activeField) return;
    if (newEndHour <= newStartHour) {
      showToast('Giờ kết thúc phải sau giờ bắt đầu.', 'warning');
      return;
    }
    createSlotMutation.mutate();
  }

  let scheduleContent: ReactNode;
  if (isLoading) {
    scheduleContent = <div className="h-72 animate-pulse bg-slate-50" />;
  } else if (!activeField || timeRows.length === 0) {
    scheduleContent = (
      <div className="p-10 text-center space-y-3">
        <p className="font-bold text-slate-900">Chưa có slot nào cho ngày này</p>
        <p className="text-sm text-slate-600">
          Bấm &ldquo;+ Thêm slot&rdquo; để mở khung giờ thủ công hoặc chọn ngày khác / đồng bộ từ Google Sheet.
        </p>
      </div>
    );
  } else {
    scheduleContent = (
      <div className="overflow-x-auto">
        <table className="w-full border-collapse min-w-[760px]">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <th className="p-3.5 text-left font-bold w-36 border-r border-slate-200">
                Khung giờ
              </th>
              {activeField.pitches.map((pitch) => (
                <th key={pitch.id} className="p-3.5 text-left font-bold border-r last:border-r-0 border-slate-200">
                  <span className="text-slate-900 text-sm">{pitch.name}</span>
                  <span className="ml-1.5 text-xs font-semibold text-slate-500">
                    – {formatPitchType(pitch.pitchType)}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {timeRows.map((row) => (
              <tr key={row.label}>
                <td className="p-3.5 font-bold text-xs text-slate-800 bg-slate-50/70 border-r border-slate-200 tabular-nums whitespace-nowrap">
                  {row.label}
                </td>
                {activeField.pitches.map((pitch) => {
                  const slot = slots.find(
                    (s) => s.pitchId === pitch.id && formatTimeRangeVn(s.startAt, s.endAt) === row.label,
                  );
                  if (!slot) {
                    return (
                      <td
                        key={pitch.id}
                        className="p-2 border-r last:border-r-0 border-slate-200 bg-slate-50/30 text-center text-xs text-slate-400"
                      >
                        —
                      </td>
                    );
                  }

                  const cellStyle = SLOT_CELL_STYLES[slot.status];

                  return (
                    <td key={pitch.id} className="p-2 border-r last:border-r-0 border-slate-200 align-top">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSlot(slot);
                          setPostMatchMode(false);
                        }}
                        className={`w-full rounded-lg border p-2.5 text-left transition-all space-y-1.5 ${cellStyle}`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-xs text-slate-900 tabular-nums">
                            {formatVnd(slot.price)}
                          </span>
                          <SlotStatusBadge status={slot.status} />
                        </div>
                        {slot.matchLabel ? (
                          <p className="text-[11px] font-semibold text-slate-800 line-clamp-2 leading-snug">
                            {slot.matchLabel}
                          </p>
                        ) : (
                          <p className="text-[11px] text-slate-500">
                            {getSlotCellPlaceholder(slot.status)}
                          </p>
                        )}
                        {slot.source === SlotSource.SHEET && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500">
                            <FileSpreadsheet className="w-3 h-3" /> Sheet
                          </span>
                        )}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  const postMatchSubmitLabel = postMatchMutation.isPending ? 'Đang đăng...' : 'Xác nhận đăng kèo';

  return (
    <div className="space-y-5 relative">
      {/* Top Action Bar (Prompt 6.4) */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            Lưới lịch Slot & Đăng kèo
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Bấm vào ô slot trống để đóng khung giờ hoặc đăng kèo tìm đối trực tiếp.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activeField?.id ?? ''}
            onChange={(e) => setSelectedFieldId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
          >
            {fields.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>

          <div className="relative flex items-center">
            <Calendar className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm font-semibold text-slate-900 tabular-nums"
            />
          </div>

          <button
            type="button"
            onClick={() => setAddSlotOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-sm font-bold"
          >
            <Plus className="w-4 h-4" /> Thêm slot
          </button>

          <button
            type="button"
            disabled={syncMutation.isPending}
            onClick={() => syncMutation.mutate()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 px-3.5 py-2 text-sm font-semibold"
          >
            <RefreshCw className={`w-4 h-4 text-emerald-600 ${syncMutation.isPending ? 'animate-spin' : ''}`} />
            <span>Đồng bộ Sheet ngay</span>
          </button>
        </div>
      </header>

      {/* 4-Color Legend Bar per convention.md Section 3.3 & 6.4 */}
      <div className="bg-white rounded-xl border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-2 font-semibold text-slate-700">
            <span className="w-4 h-4 rounded bg-emerald-50 border border-emerald-300" /> Trống
          </span>
          <span className="inline-flex items-center gap-2 font-semibold text-slate-700">
            <span className="w-4 h-4 rounded bg-amber-50 border border-amber-300" /> Giữ chỗ
          </span>
          <span className="inline-flex items-center gap-2 font-semibold text-slate-700">
            <span className="w-4 h-4 rounded bg-blue-50 border border-blue-300" /> Đã xác nhận
          </span>
          <span className="inline-flex items-center gap-2 font-semibold text-slate-700">
            <span className="w-4 h-4 rounded slot-closed-pattern border border-slate-300" /> Đóng
          </span>
        </div>
        <span className="text-slate-500 tabular-nums">
          Đang xem ngày <strong>{formatDateVn(`${selectedDate}T12:00:00+07:00`)}</strong>
        </span>
      </div>

      {/* Interactive Schedule Grid (Sub-pitches x Time slots) */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {scheduleContent}
      </section>

      {/* Right Slide-Over Drawer when clicking a slot cell (Prompt 6.4) */}
      {activeSlot && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40" onClick={() => setActiveSlot(null)}>
          <aside
            className="w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col justify-between overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 space-y-5">
              <header className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-extrabold text-lg text-slate-900">
                      {activeSlot.pitchName} ({formatPitchType(activeSlot.pitchType)})
                    </h2>
                    <SlotStatusBadge status={activeSlot.status} />
                  </div>
                  <p className="text-xs text-slate-600 mt-1 tabular-nums">
                    {formatDateVn(activeSlot.startAt)} · {formatTimeRangeVn(activeSlot.startAt, activeSlot.endAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSlot(null)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </header>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-600">Giá sân khung giờ này</span>
                  <span className="font-bold text-slate-900 tabular-nums">{formatVnd(activeSlot.price)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Cọc mỗi đội (15%)</span>
                  <span className="font-bold text-emerald-700 tabular-nums">
                    {formatVnd(Math.round(activeSlot.price * 0.15))}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Nguồn dữ liệu</span>
                  <span className="font-semibold text-slate-800">
                    {activeSlot.source === SlotSource.SHEET
                      ? `Google Sheet (${activeSlot.sheetRowRef ?? ''})`
                      : 'Tạo thủ công'}
                  </span>
                </div>
              </div>

              {/* Actions when slot is OPEN */}
              {activeSlot.status === SlotStatus.OPEN && !activeSlot.matchCode && (
                <div className="space-y-4">
                  {!allowOwnerPostMatch && (
                    <div className="bg-amber-50 border border-amber-300 rounded-lg p-3 flex items-start gap-2.5 text-xs text-amber-950">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>
                        Điểm khả dụng hiện tại ({availablePoints} điểm) nhỏ hơn 10 điểm nên nút <strong>Đăng kèo từ slot trống</strong> bị khóa. Vui lòng{' '}
                        <Link to="/chu-san/diem" className="underline font-bold">
                          mua thêm điểm
                        </Link>
                        .
                      </span>
                    </div>
                  )}

                  {!postMatchMode ? (
                    <div className="space-y-2.5">
                      <button
                        type="button"
                        disabled={!allowOwnerPostMatch}
                        onClick={() => setPostMatchMode(true)}
                        className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white py-3 text-sm font-bold transition-colors"
                      >
                        Đăng kèo từ slot này (tạm giữ 10 điểm)
                      </button>

                      <button
                        type="button"
                        disabled={toggleSlotMutation.isPending}
                        onClick={() =>
                          toggleSlotMutation.mutate({ id: activeSlot.id, status: SlotStatus.CLOSED })
                        }
                        className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 py-2.5 text-sm font-semibold"
                      >
                        <Lock className="w-4 h-4" /> Đóng slot (Khách lẻ đã đặt ngoài)
                      </button>
                    </div>
                  ) : (
                    <div className="bg-emerald-50/50 border border-emerald-200 rounded-xl p-4 space-y-3.5">
                      <p className="font-bold text-sm text-emerald-950">
                        Thiết lập kèo chủ sân đăng
                      </p>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Kiểu chia mặc định
                        </label>
                        <select
                          value={`${splitA}-${splitB}`}
                          onChange={(e) => {
                            const [a, b] = e.target.value.split('-').map(Number);
                            setSplitA(a);
                            setSplitB(b);
                          }}
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold"
                        >
                          {SPLIT_OPTIONS.map((o) => (
                            <option key={o.label} value={o.label}>
                              Chia {o.label} ({o.description})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Ghi chú từ chủ sân
                        </label>
                        <textarea
                          rows={2}
                          value={matchNote}
                          onChange={(e) => setMatchNote(e.target.value)}
                          placeholder="VD: Giờ đẹp, tặng thùng nước suối cho hai đội..."
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setPostMatchMode(false)}
                          className="flex-1 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          disabled={postMatchMutation.isPending}
                          onClick={() => postMatchMutation.mutate()}
                          className="flex-1 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                        >
                          {postMatchSubmitLabel}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Slot has active match */}
              {activeSlot.matchCode && (
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 space-y-2.5">
                  <p className="text-xs font-bold text-blue-900">
                    Slot đang gắn với kèo #{activeSlot.matchCode}
                  </p>
                  <p className="text-sm font-semibold text-slate-900">{activeSlot.matchLabel}</p>
                  <Link
                    to="/chu-san/keo"
                    className="inline-flex items-center justify-center rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-bold"
                  >
                    Mở trong Kèo & Booking →
                  </Link>
                </div>
              )}

              {/* Slot is CLOSED */}
              {activeSlot.status === SlotStatus.CLOSED && (
                <button
                  type="button"
                  disabled={toggleSlotMutation.isPending}
                  onClick={() => toggleSlotMutation.mutate({ id: activeSlot.id, status: SlotStatus.OPEN })}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 text-sm font-bold"
                >
                  <Unlock className="w-4 h-4" /> Mở lại slot trống
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Add Manual Slot Modal */}
      <Modal
        open={addSlotOpen}
        onClose={() => setAddSlotOpen(false)}
        title="Thêm slot thủ công"
        subtitle={activeField ? `${activeField.name} · Ngày ${formatDateVn(`${selectedDate}T12:00:00+07:00`)}` : ''}
      >
        <form onSubmit={handleAddSlotSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Sân con</label>
            <select
              value={newPitchId}
              onChange={(e) => setNewPitchId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              {activeField?.pitches.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({formatPitchType(p.pitchType)})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Giờ bắt đầu</label>
              <input
                type="time"
                required
                value={newStartHour}
                onChange={(e) => setNewStartHour(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Giờ kết thúc</label>
              <input
                type="time"
                required
                value={newEndHour}
                onChange={(e) => setNewEndHour(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Giá tiền sân (VNĐ)</label>
            <input
              type="number"
              required
              min={100000}
              step={50000}
              value={newPrice}
              onChange={(e) => setNewPrice(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddSlotOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={createSlotMutation.isPending}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
            >
              Thêm slot vào lịch
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
