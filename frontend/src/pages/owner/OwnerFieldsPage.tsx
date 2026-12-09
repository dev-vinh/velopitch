import { FormEvent, type ReactNode, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, CalendarDays, MapPin, Phone, Plus } from 'lucide-react';
import {
  addOwnerPitchApi,
  createOwnerFieldApi,
  fetchOwnerFieldsApi,
} from '../../lib/services';
import { extractApiErrorMessage } from '../../lib/api';
import { HCMC_DISTRICTS } from '../../lib/format';
import { useToast } from '../../contexts/ToastContext';
import { PitchTypeBadge } from '../../components/common/StatusBadge';
import { Modal } from '../../components/common/Modal';
import { PitchType, type Field } from '../../types/domain';

export default function OwnerFieldsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [createFieldOpen, setCreateFieldOpen] = useState(false);
  const [fieldName, setFieldName] = useState('');
  const [district, setDistrict] = useState<string>('Phú Nhuận');
  const [address, setAddress] = useState('');
  const [phonePublic, setPhonePublic] = useState('');
  const [description, setDescription] = useState('');

  const [pitchModalField, setPitchModalField] = useState<Field | null>(null);
  const [pitchName, setPitchName] = useState('');
  const [pitchType, setPitchType] = useState<PitchType>(PitchType.S7);

  const { data: fields = [], isLoading } = useQuery({
    queryKey: ['owner-fields'],
    queryFn: fetchOwnerFieldsApi,
  });

  const createFieldMutation = useMutation({
    mutationFn: () =>
      createOwnerFieldApi({
        name: fieldName,
        district,
        address,
        phonePublic: phonePublic || undefined,
        description: description || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['owner-fields'] });
      queryClient.invalidateQueries({ queryKey: ['fields'] });
      setCreateFieldOpen(false);
      setFieldName('');
      setAddress('');
      setPhonePublic('');
      setDescription('');
      showToast('Đã thêm cụm sân mới thành công!');
    },
    onError: (err: unknown) => showToast(extractApiErrorMessage(err, 'Không thể tạo cụm sân.'), 'error'),
  });

  const addPitchMutation = useMutation({
    mutationFn: () => addOwnerPitchApi(pitchModalField!.id, { name: pitchName, pitchType }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['owner-fields'] });
      setPitchModalField(null);
      setPitchName('');
      showToast('Đã thêm sân con mới!');
    },
    onError: (err: unknown) => showToast(extractApiErrorMessage(err, 'Không thể thêm sân con.'), 'error'),
  });

  function handleCreateField(e: FormEvent) {
    e.preventDefault();
    if (!fieldName.trim() || !address.trim()) return;
    createFieldMutation.mutate();
  }

  function handleAddPitch(e: FormEvent) {
    e.preventDefault();
    if (!pitchName.trim() || !pitchModalField) return;
    addPitchMutation.mutate();
  }

  let fieldsContent: ReactNode;
  if (isLoading) {
    fieldsContent = <div className="h-56 rounded-xl bg-white border border-slate-200 animate-pulse" />;
  } else if (fields.length === 0) {
    fieldsContent = (
      <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-3">
        <p className="font-bold text-slate-900">Bạn chưa khai báo cụm sân nào</p>
        <p className="text-sm text-slate-600">Hãy thêm cụm sân và sân con để bắt đầu mở slot trống.</p>
        <button
          type="button"
          onClick={() => setCreateFieldOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-sm font-bold"
        >
          <Plus className="w-4 h-4" /> Thêm cụm sân đầu tiên
        </button>
      </div>
    );
  } else {
    fieldsContent = (
      <div className="space-y-4">
        {fields.map((field) => (
          <section
            key={field.id}
            className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <Building2 className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-bold text-lg text-slate-900">{field.name}</h2>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-semibold">
                      Đang hoạt động
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    {field.address} ({field.district})
                  </p>
                  {field.phonePublic && (
                    <p className="text-xs text-slate-600 flex items-center gap-1.5 tabular-nums">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      Hotline: {field.phonePublic}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPitchModalField(field)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 hover:bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700"
                >
                  <Plus className="w-3.5 h-3.5" /> Thêm sân con
                </button>
                <Link
                  to="/chu-san/lich"
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-bold"
                >
                  <CalendarDays className="w-3.5 h-3.5" /> Xem lịch slot
                </Link>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-3">
                Danh sách sân con ({field.pitches.length})
              </p>
              {field.pitches.length === 0 ? (
                <p className="text-xs text-slate-500">Chưa có sân con nào. Hãy bấm &ldquo;Thêm sân con&rdquo;.</p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {field.pitches.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3 flex items-center justify-between gap-2"
                    >
                      <span className="font-bold text-sm text-slate-900">{p.name}</span>
                      <PitchTypeBadge type={p.pitchType} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            Quản lý Cụm sân & Sân con
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Khai báo cụm sân và danh sách sân con (Sân 5, Sân 7, Sân 11, Futsal) để mở lưới lịch slot.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateFieldOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 text-sm font-bold"
        >
          <Plus className="w-4 h-4" /> Thêm cụm sân
        </button>
      </header>

      {fieldsContent}

      {/* Create Field Modal */}
      <Modal open={createFieldOpen} onClose={() => setCreateFieldOpen(false)} title="Thêm cụm sân mới">
        <form onSubmit={handleCreateField} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tên cụm sân</label>
            <input
              type="text"
              required
              value={fieldName}
              onChange={(e) => setFieldName(e.target.value)}
              placeholder="VD: Cụm sân Bình Thạnh Sport"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Quận / TP</label>
              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                {HCMC_DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">SĐT hotline sân</label>
              <input
                type="tel"
                value={phonePublic}
                onChange={(e) => setPhonePublic(e.target.value)}
                placeholder="0912 345 678"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Địa chỉ đầy đủ</label>
            <input
              type="text"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Số nhà, tên đường, phường, quận, TP.HCM"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Mô tả mặt cỏ / tiện ích</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateFieldOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={createFieldMutation.isPending}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
            >
              Lưu cụm sân
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Sub-Pitch Modal */}
      <Modal
        open={Boolean(pitchModalField)}
        onClose={() => setPitchModalField(null)}
        title={`Thêm sân con · ${pitchModalField?.name ?? ''}`}
      >
        <form onSubmit={handleAddPitch} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tên sân con</label>
            <input
              type="text"
              required
              value={pitchName}
              onChange={(e) => setPitchName(e.target.value)}
              placeholder="VD: Sân 5"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Loại sân</label>
            <select
              value={pitchType}
              onChange={(e) => setPitchType(e.target.value as PitchType)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              <option value={PitchType.S5}>Sân 5</option>
              <option value={PitchType.S7}>Sân 7</option>
              <option value={PitchType.S11}>Sân 11</option>
              <option value={PitchType.FUTSAL}>Futsal</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPitchModalField(null)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={addPitchMutation.isPending}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
            >
              Thêm sân con
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
