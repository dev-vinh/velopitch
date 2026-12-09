import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Bot, Copy, KeyRound, Plus, Trash2 } from 'lucide-react';
import { createMcpKeyApi, fetchMcpKeysApi, revokeMcpKeyApi } from '../../lib/services';
import { extractApiErrorMessage } from '../../lib/api';
import { formatDateTimeVn } from '../../lib/format';
import { useToast } from '../../contexts/ToastContext';
import { Modal } from '../../components/common/Modal';
import type { McpApiKey } from '../../types/domain';

export default function OwnerMcpPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [createOpen, setCreateOpen] = useState(false);
  const [label, setLabel] = useState('');
  const [newlyCreatedKey, setNewlyCreatedKey] = useState<McpApiKey | null>(null);

  const { data: keys = [], isLoading } = useQuery({
    queryKey: ['owner-mcp-keys'],
    queryFn: fetchMcpKeysApi,
  });

  const mcpEndpointUrl = `${window.location.origin}/mcp/chu-san`;

  const createMutation = useMutation({
    mutationFn: () => createMcpKeyApi(label),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['owner-mcp-keys'] });
      setNewlyCreatedKey(created);
      setCreateOpen(false);
      setLabel('');
      showToast('Đã tạo API Key mới! Hãy sao chép và lưu lại ngay.');
    },
    onError: (err: unknown) => showToast(extractApiErrorMessage(err, 'Không thể tạo API Key.'), 'error'),
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) => revokeMcpKeyApi(id),
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: ['owner-mcp-keys'] });
      if (newlyCreatedKey?.id === id) setNewlyCreatedKey(null);
      showToast('Đã thu hồi API Key thành công.');
    },
    onError: (err: unknown) => showToast(extractApiErrorMessage(err, 'Không thể thu hồi API Key.'), 'error'),
  });

  async function copyText(text: string, msg: string) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(msg);
    } catch {
      showToast('Không thể sao chép tự động.', 'warning');
    }
  }

  function handleCreateSubmit(e: FormEvent) {
    e.preventDefault();
    if (!label.trim()) return;
    createMutation.mutate();
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            Kết nối trợ lý AI Claude (MCP)
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Quản lý API key để Claude hỏi lịch slot trống, đăng kèo nhanh và kiểm tra đối soát qua connector chính thức.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 text-sm font-bold shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Tạo API Key mới</span>
        </button>
      </header>

      {/* Newly Generated One-Time Key Reveal Card */}
      {newlyCreatedKey?.plainKeyOnce && (
        <section className="bg-white rounded-xl border-2 border-emerald-600 p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                Mới tạo · Hiển thị 1 lần
              </span>
              <span className="font-bold text-slate-900">{newlyCreatedKey.label}</span>
            </div>
            <button
              type="button"
              onClick={() => revokeMutation.mutate(newlyCreatedKey.id)}
              className="rounded-lg bg-red-600 hover:bg-red-700 text-white px-3 py-1.5 text-xs font-bold"
            >
              Thu hồi key
            </button>
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 flex items-start gap-2.5 text-xs text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              Mã bí mật chỉ hiển thị <strong>một lần duy nhất</strong> ngay khi tạo. Vui lòng sao chép và lưu vào cấu hình Claude của bạn.
            </span>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3">
            <code className="font-mono text-sm font-bold text-slate-900 break-all">
              {newlyCreatedKey.plainKeyOnce}
            </code>
            <button
              type="button"
              onClick={() =>
                copyText(newlyCreatedKey.plainKeyOnce!, 'Đã sao chép API Key vào clipboard!')
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-800 shrink-0"
            >
              <Copy className="w-4 h-4" />
              <span>Sao chép Key</span>
            </button>
          </div>
        </section>
      )}

      {/* Existing Keys List */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-bold text-base text-slate-900 flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-emerald-600" />
            <span>Danh sách API Key của cụm sân</span>
          </h2>
        </div>

        {isLoading ? (
          <div className="h-32 animate-pulse bg-slate-50" />
        ) : keys.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Chưa có API Key nào. Hãy bấm &ldquo;Tạo API Key mới&rdquo; để kết nối Claude.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {keys.map((k) => {
              const revoked = Boolean(k.revokedAt);
              return (
                <div
                  key={k.id}
                  className="px-5 py-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">{k.label}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          revoked
                            ? 'bg-slate-200 text-slate-600'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {revoked ? 'Đã thu hồi' : 'Đang hoạt động'}
                      </span>
                    </div>
                    <p className="font-mono text-xs text-slate-600">{k.maskedKey}</p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      Tạo lúc {formatDateTimeVn(k.createdAt)}
                      {k.lastUsedAt ? ` · Dùng lần cuối: ${formatDateTimeVn(k.lastUsedAt)}` : ''}
                    </p>
                  </div>

                  {!revoked && (
                    <button
                      type="button"
                      disabled={revokeMutation.isPending}
                      onClick={() => revokeMutation.mutate(k.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 px-3 py-1.5 text-xs font-bold"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Thu hồi key
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3-Step Connector Guide (Matching Stitch /chu-san/mcp) */}
      <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
        <header className="border-b border-slate-100 pb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-base text-slate-900 flex items-center gap-2">
            <Bot className="w-5 h-5 text-emerald-600" />
            <span>Hướng dẫn thêm Connector vào Claude</span>
          </h2>
          <button
            type="button"
            onClick={() =>
              copyText(mcpEndpointUrl, 'Đã sao chép endpoint /mcp/chu-san!')
            }
            className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-lg"
          >
            <span>{mcpEndpointUrl}</span>
            <Copy className="w-3.5 h-3.5" />
          </button>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1.5">
            <span className="text-xs font-bold text-emerald-700">Bước 1</span>
            <h3 className="font-bold text-sm text-slate-900">Mở Settings &gt; Connectors</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Chọn thêm Custom MCP Connector trong ứng dụng Claude Desktop hoặc Claude Web.
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1.5">
            <span className="text-xs font-bold text-emerald-700">Bước 2</span>
            <h3 className="font-bold text-sm text-slate-900">Dán Endpoint /mcp/chu-san</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Sử dụng đường dẫn <code className="font-mono text-slate-800">{mcpEndpointUrl}</code> kèm Bearer API Key vừa tạo.
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1.5">
            <span className="text-xs font-bold text-emerald-700">Bước 3</span>
            <h3 className="font-bold text-sm text-slate-900">Ra lệnh bằng tiếng Việt</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Ví dụ: &ldquo;Đăng kèo Sân 3 tối nay 19h giá 1 triệu, chia 6-4.&rdquo; hoặc &ldquo;Kiểm tra đối soát tuần này.&rdquo;
            </p>
          </div>
        </div>
      </section>

      {/* Create Key Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Tạo Claude MCP API Key mới">
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Tên gợi nhớ cho thiết bị / trợ lý
            </label>
            <input
              type="text"
              required
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="VD: Claude Desktop – Quầy lễ tân sân"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
            >
              Tạo Key ngay
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
