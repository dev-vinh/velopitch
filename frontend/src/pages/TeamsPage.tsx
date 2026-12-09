import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, Plus, Shield, Trash2, UserPlus, Users } from 'lucide-react';
import { addTeamMemberApi, createTeamApi, deactivateTeamApi, fetchTeamsApi } from '../lib/services';
import { extractApiErrorMessage } from '../lib/api';
import { formatTeamLevel, HCMC_DISTRICTS } from '../lib/format';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { PlayerSubNav } from '../components/common/PlayerSubNav';
import { Modal } from '../components/common/Modal';
import type { Team, TeamLevel } from '../types/domain';

export default function TeamsPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [district, setDistrict] = useState<string>('Thủ Đức');
  const [level, setLevel] = useState<TeamLevel>('KHA');

  const [memberModalTeam, setMemberModalTeam] = useState<Team | null>(null);
  const [memberName, setMemberName] = useState('');
  const [memberPhone, setMemberPhone] = useState('');
  const [memberJersey, setMemberJersey] = useState('');

  const { data: teams = [], isLoading } = useQuery({
    queryKey: ['teams'],
    queryFn: fetchTeamsApi,
    enabled: Boolean(user),
  });

  const createTeamMutation = useMutation({
    mutationFn: () => createTeamApi({ name, district, level }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teams'] });
      setCreateOpen(false);
      setName('');
      showToast('Đã tạo đội bóng mới thành công!');
    },
    onError: (err: unknown) => showToast(extractApiErrorMessage(err, 'Không thể tạo đội bóng.'), 'error'),
  });

  const addMemberMutation = useMutation({
    mutationFn: () =>
      addTeamMemberApi(memberModalTeam!.id, {
        fullName: memberName,
        phone: memberPhone || undefined,
        jerseyNo: memberJersey ? Number(memberJersey) : undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teams'] });
      setMemberModalTeam(null);
      setMemberName('');
      setMemberPhone('');
      setMemberJersey('');
      showToast('Đã thêm thành viên vào đội bóng.');
    },
    onError: (err: unknown) => showToast(extractApiErrorMessage(err, 'Không thể thêm thành viên.'), 'error'),
  });

  const deactivateMutation = useMutation({
    mutationFn: (teamId: string) => deactivateTeamApi(teamId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['teams'] });
      showToast('Đã tắt đội bóng thành công.');
    },
    onError: (err: unknown) => showToast(extractApiErrorMessage(err, 'Không thể tắt đội bóng.'), 'error'),
  });

  if (!user) {
    return (
      <div className="max-w-lg mx-auto bg-white rounded-xl border border-slate-200 p-6 text-center space-y-4">
        <h1 className="text-xl font-extrabold text-slate-900">Đội bóng của tôi</h1>
        <p className="text-sm text-slate-600">Đăng nhập để tạo và quản lý danh sách đội bóng của bạn.</p>
        <Link to="/dang-nhap" className="inline-flex px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold">
          Đăng nhập
        </Link>
      </div>
    );
  }

  function handleCreateSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    createTeamMutation.mutate();
  }

  function handleAddMemberSubmit(e: FormEvent) {
    e.preventDefault();
    if (!memberName.trim() || !memberModalTeam) return;
    addMemberMutation.mutate();
  }

  return (
    <div className="space-y-5">
      <PlayerSubNav />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">Đội bóng của tôi</h1>
          <p className="text-sm text-slate-600">
            Quản lý danh sách đội và thành viên để tạo/nhận kèo nhanh chỉ trong 1 chạm.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-sm font-bold"
        >
          <Plus className="w-4 h-4" /> Tạo đội mới
        </button>
      </div>

      {isLoading ? (
        <div className="h-48 rounded-xl bg-white border border-slate-200 animate-pulse" />
      ) : teams.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-3">
          <p className="font-bold text-slate-900">Bạn chưa có đội bóng nào</p>
          <p className="text-sm text-slate-600">Hãy tạo đội bóng đầu tiên để bắt đầu tạo kèo và nhận kèo.</p>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-sm font-bold"
          >
            <Plus className="w-4 h-4" /> Tạo đội mới
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {teams.map((team) => (
            <section
              key={team.id}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                    <Shield className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="font-bold text-base text-slate-900">{team.name}</h2>
                    <p className="text-xs text-slate-600 flex items-center gap-2 mt-0.5">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        {team.district}
                      </span>
                      <span>·</span>
                      <span className="font-semibold text-emerald-700">
                        Trình độ {formatTeamLevel(team.level)}
                      </span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setMemberModalTeam(team)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> Thêm cầu thủ
                  </button>
                  <button
                    type="button"
                    disabled={deactivateMutation.isPending}
                    onClick={() => deactivateMutation.mutate(team.id)}
                    aria-label="Tắt đội bóng"
                    title="Tắt đội bóng"
                    className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 p-1.5 text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-3 space-y-2">
                <p className="text-xs font-bold text-slate-600 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-slate-400" />
                  Thành viên ({team.members.length})
                </p>
                <ul className="divide-y divide-slate-100 text-xs">
                  {team.members.map((m) => (
                    <li key={m.id} className="py-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-700 font-bold inline-flex items-center justify-center tabular-nums">
                          {m.jerseyNo ?? '#'}
                        </span>
                        <span className="font-semibold text-slate-800">{m.fullName}</span>
                      </div>
                      <span className="text-slate-500 tabular-nums">{m.phone ?? '—'}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Create Team Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Tạo đội bóng mới">
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tên đội bóng</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VD: FC Quận 7 Warriors"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Khu vực chính</label>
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Trình độ</label>
              <select
                value={level}
                onChange={(e) => setLevel(e.target.value as TeamLevel)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="VUI">Đá vui</option>
                <option value="TRUNG_BINH">Trung bình</option>
                <option value="KHA">Khá</option>
                <option value="MANH">Mạnh</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={createTeamMutation.isPending}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
            >
              Lưu đội bóng
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Member Modal */}
      <Modal
        open={Boolean(memberModalTeam)}
        onClose={() => setMemberModalTeam(null)}
        title={`Thêm thành viên · ${memberModalTeam?.name ?? ''}`}
      >
        <form onSubmit={handleAddMemberSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Họ tên cầu thủ</label>
            <input
              type="text"
              required
              value={memberName}
              onChange={(e) => setMemberName(e.target.value)}
              placeholder="Trần Văn Nam"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Số điện thoại</label>
              <input
                type="tel"
                value={memberPhone}
                onChange={(e) => setMemberPhone(e.target.value)}
                placeholder="0909 123 456"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Số áo</label>
              <input
                type="number"
                min={1}
                max={99}
                value={memberJersey}
                onChange={(e) => setMemberJersey(e.target.value)}
                placeholder="10"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setMemberModalTeam(null)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={addMemberMutation.isPending}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
            >
              Thêm vào đội
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
