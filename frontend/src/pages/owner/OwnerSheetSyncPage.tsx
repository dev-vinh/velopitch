import { FormEvent, type ReactNode, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Link2,
  RefreshCw,
} from 'lucide-react';
import {
  fetchSheetConnectionApi,
  fetchSheetOAuthUrlApi,
  triggerSheetSyncApi,
  updateSheetConnectionApi,
} from '../../lib/services';
import { extractApiErrorMessage } from '../../lib/api';
import { formatDateTimeVn } from '../../lib/format';
import { useToast } from '../../contexts/ToastContext';
import { SheetConnectionStatus } from '../../types/domain';

function renderConnectionStatusBadge(status: SheetConnectionStatus): ReactNode {
  if (status === SheetConnectionStatus.ACTIVE) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
        <CheckCircle2 className="w-3.5 h-3.5" /> Đã kết nối
      </span>
    );
  }
  if (status === SheetConnectionStatus.ERROR || status === SheetConnectionStatus.REVOKED) {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-100 text-red-800 text-xs font-bold">
        <AlertCircle className="w-3.5 h-3.5" />
        {status === SheetConnectionStatus.REVOKED ? 'Hết hạn OAuth' : 'Lỗi đồng bộ'}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-bold">
      Chưa kết nối
    </span>
  );
}

const CSV_TEMPLATE_10_COLS = [
  'Ngay,GioBatDau,GioKetThuc,TenSanCon,LoaiSan,GiaSan,TrangThai,MaKeoVeloPitch,TenDoiA,GhiChu',
  '12/12/2026,18:00,19:00,Sân 1,S5,650000,TRONG,,,Khung giờ vàng',
  '12/12/2026,19:00,20:00,Sân 3,S7,1000000,TRONG,,,Mặt cỏ mới',
  '12/12/2026,20:00,21:00,Sân 4,S7,1000000,DONG,,,Khách cố định tuần',
].join('\n');

export default function OwnerSheetSyncPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const { data: conn, isLoading } = useQuery({
    queryKey: ['owner-sheet'],
    queryFn: fetchSheetConnectionApi,
  });

  const [spreadsheetUrl, setSpreadsheetUrl] = useState('');
  const [tabName, setTabName] = useState('');

  useEffect(() => {
    if (conn) {
      setSpreadsheetUrl(conn.spreadsheetUrl);
      setTabName(conn.tabName);
    }
  }, [conn]);

  const saveMutation = useMutation({
    mutationFn: () =>
      updateSheetConnectionApi({
        fieldId: conn?.fieldId || undefined,
        spreadsheetUrl,
        tabName: tabName.trim() || 'LichSan',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['owner-sheet'] });
      showToast('Đã lưu cấu hình liên kết Google Sheet!');
    },
    onError: (err: unknown) => showToast(extractApiErrorMessage(err, 'Không thể lưu cấu hình Google Sheet.'), 'error'),
  });

  const syncMutation = useMutation({
    mutationFn: triggerSheetSyncApi,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['owner-sheet'] });
      queryClient.invalidateQueries({ queryKey: ['slots'] });
      showToast('Đã hoàn tất kéo dữ liệu lịch sân từ Google Sheet.');
    },
    onError: (err: unknown) => showToast(extractApiErrorMessage(err, 'Không thể đồng bộ Google Sheet.'), 'error'),
  });

  const oauthMutation = useMutation({
    mutationFn: () => fetchSheetOAuthUrlApi(conn?.fieldId || undefined),
    onSuccess: (url) => {
      window.location.href = url;
    },
    onError: (err: unknown) => showToast(extractApiErrorMessage(err, 'Không thể khởi tạo kết nối Google OAuth.'), 'error'),
  });

  function handleDownloadTemplate() {
    const blob = new Blob([`\uFEFF${CSV_TEMPLATE_10_COLS}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'velopitch_template_10_cot.csv';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Đã tải file template 10 cột mẫu (CSV UTF-8).');
  }

  function handleSaveConfig(e: FormEvent) {
    e.preventDefault();
    if (!spreadsheetUrl.trim()) return;
    saveMutation.mutate();
  }

  if (isLoading || !conn) {
    return <div className="h-72 rounded-xl bg-white border border-slate-200 animate-pulse" />;
  }

  const latestLog = conn.logs[0];

  return (
    <div className="space-y-6 max-w-5xl">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            Đồng bộ Google Sheet
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Tự động đọc lịch slot trống mỗi 5 phút từ Google Sheet của cụm sân (chuẩn 10 cột).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-sm font-semibold text-slate-800"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>Tải template 10 cột mẫu</span>
          </button>
          <button
            type="button"
            disabled={syncMutation.isPending}
            onClick={() => syncMutation.mutate()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white px-4 py-2 text-sm font-bold"
          >
            <RefreshCw className={`w-4 h-4 ${syncMutation.isPending ? 'animate-spin' : ''}`} />
            <span>{syncMutation.isPending ? 'Đang đồng bộ...' : 'Đồng bộ ngay'}</span>
          </button>
        </div>
      </header>

      {/* Google OAuth Connection Card */}
      <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <p className="font-bold text-base text-slate-900">Tài khoản Google OAuth</p>
              {renderConnectionStatusBadge(conn.status)}
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              Email: <strong>{conn.googleEmail || 'Chưa liên kết'}</strong> · Lần đồng bộ cuối:{' '}
              <span className="tabular-nums font-medium">
                {conn.lastPullAt ? formatDateTimeVn(conn.lastPullAt) : 'Chưa chạy'}
              </span>
            </p>
            {conn.lastError && (
              <p className="text-xs text-red-600 mt-1">Lỗi gần nhất: {conn.lastError}</p>
            )}
          </div>
        </div>

        <button
          type="button"
          disabled={oauthMutation.isPending}
          onClick={() => oauthMutation.mutate()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700"
        >
          <Link2 className="w-4 h-4" />{' '}
          {conn.status === SheetConnectionStatus.ACTIVE
            ? 'Kết nối lại Google OAuth'
            : 'Kết nối Google OAuth'}
        </button>
      </section>

      {/* Spreadsheet Link & Tab Selector */}
      <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
        <form onSubmit={handleSaveConfig} className="space-y-4">
          <h2 className="font-bold text-base text-slate-900">Cấu hình tệp bảng tính</h2>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-8">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Đường dẫn Google Sheet (URL)
              </label>
              <input
                type="url"
                required
                value={spreadsheetUrl}
                onChange={(e) => setSpreadsheetUrl(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
              />
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Tên Tab (Trang tính)
              </label>
              <input
                type="text"
                required
                list="sheet-tabs-list"
                value={tabName}
                onChange={(e) => setTabName(e.target.value)}
                placeholder="LichSan"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold focus:border-emerald-600 focus:outline-none focus:ring-1 focus:ring-emerald-600"
              />
              <datalist id="sheet-tabs-list">
                {conn.availableTabs.map((t) => (
                  <option key={t} value={t} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="rounded-lg bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 text-sm font-bold"
            >
              Lưu liên kết Sheet
            </button>
          </div>
        </form>
      </section>

      {/* Detailed Row-Level Error Table (per convention.md Section 5) */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-bold text-base text-slate-900">
              Nhật ký lỗi chi tiết lần đồng bộ gần nhất
            </h2>
            {latestLog && (
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                Lúc {formatDateTimeVn(latestLog.at)} · Thành công:{' '}
                <strong className="text-emerald-700">{latestLog.rowsOk} dòng</strong> · Lỗi:{' '}
                <strong className="text-red-600">{latestLog.rowsError} dòng</strong>
              </p>
            )}
          </div>
        </div>

        {!latestLog || latestLog.errors.length === 0 ? (
          <div className="p-6 text-center text-sm text-emerald-700 font-semibold">
            Không có dòng lỗi nào ở lần đồng bộ gần nhất!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-red-50/70 border-b border-red-100 text-xs text-red-900">
                  <th className="px-4 py-3 font-bold w-28">Số dòng</th>
                  <th className="px-4 py-3 font-bold w-40">Cột dữ liệu</th>
                  <th className="px-4 py-3 font-bold">Mô tả lỗi chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {latestLog.errors.map((err, idx) => (
                  <tr key={idx} className="hover:bg-red-50/30">
                    <td className="px-4 py-3 font-mono font-bold text-red-700 tabular-nums">
                      Dòng {err.rowNumber}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">
                      {err.column ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-800 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                      <span>Dòng {err.rowNumber}: {err.message}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Sync Run History */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h2 className="font-bold text-sm text-slate-900">Lịch sử các lượt chạy đồng bộ</h2>
        </div>
        <div className="divide-y divide-slate-100 text-sm">
          {conn.logs.map((log) => (
            <div key={log.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-xs font-bold">
                  {log.direction}
                </span>
                <span className="text-xs text-slate-600 tabular-nums">
                  {formatDateTimeVn(log.at)}
                </span>
              </div>
              <div className="flex items-center gap-4 text-xs tabular-nums">
                <span className="font-bold text-emerald-700">{log.rowsOk} dòng hợp lệ</span>
                <span className={`font-bold ${log.rowsError > 0 ? 'text-red-600' : 'text-slate-400'}`}>
                  {log.rowsError} dòng lỗi
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
