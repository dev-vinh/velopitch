import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { fetchAuditLogsApi } from '../../lib/services';
import { formatDateTimeVn } from '../../lib/format';

export default function AdminAuditLogPage() {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const { data: logs = [], isLoading } = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: fetchAuditLogsApi,
  });

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-extrabold text-slate-900">Nhật ký hệ thống (Audit Log)</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Ghi nhận toàn bộ thao tác duyệt chủ sân, sửa cấu hình nghiệp vụ, khóa tài khoản và xử lý tài chính.
        </p>
      </header>

      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="h-48 animate-pulse bg-slate-50" />
        ) : logs.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">Chưa có nhật ký thao tác nào.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {logs.map((log) => {
              const open = expandedId === log.id;
              return (
                <div key={log.id} className="p-4">
                  <button
                    type="button"
                    onClick={() => setExpandedId(open ? null : log.id)}
                    className="w-full flex flex-wrap items-center justify-between gap-3 text-left"
                  >
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-900 text-white font-mono text-xs font-bold">
                        {log.action}
                      </span>
                      <span className="text-xs font-semibold text-slate-700">
                        {log.entityType} · <span className="font-mono text-slate-500">{log.entityId}</span>
                      </span>
                      <span className="text-xs text-slate-500">bởi {log.actorEmail}</span>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-slate-500 tabular-nums">
                      <span>IP: {log.ip}</span>
                      <span>{formatDateTimeVn(log.at)}</span>
                      {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </div>
                  </button>

                  {open && (
                    <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                        <p className="font-bold text-slate-600 mb-1">Trạng thái trước (before_state)</p>
                        <pre className="font-mono text-[11px] text-slate-800 overflow-x-auto">
                          {JSON.stringify(log.beforeState ?? {}, null, 2)}
                        </pre>
                      </div>
                      <div className="bg-emerald-50/50 border border-emerald-200 rounded-lg p-3">
                        <p className="font-bold text-emerald-800 mb-1">Trạng thái sau (after_state)</p>
                        <pre className="font-mono text-[11px] text-emerald-950 overflow-x-auto">
                          {JSON.stringify(log.afterState ?? {}, null, 2)}
                        </pre>
                      </div>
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
