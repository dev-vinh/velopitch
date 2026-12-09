import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';

interface FieldItem {
  id: string;
  name: string;
  address: string;
  district: string;
}

export default function FieldsPage() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['fields'],
    queryFn: async () => {
      const res = await api.get<{ content: FieldItem[] }>('/fields');
      return res.data.content;
    },
  });

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Danh sách cụm sân TP.HCM</h1>
      {isLoading && <p className="text-slate-500">Đang tải danh sách sân...</p>}
      {isError && <p className="text-red-600">Không kết nối được backend (/api/v1/fields).</p>}
      {data && data.length === 0 && (
        <p className="text-slate-500">Chưa có cụm sân nào được khai báo.</p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {data?.map((field) => (
          <div key={field.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <h2 className="font-semibold text-lg">{field.name}</h2>
            <p className="text-sm text-emerald-700 font-medium">{field.district}</p>
            <p className="text-sm text-slate-600 mt-1">{field.address}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
