import { FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search } from 'lucide-react';
import {
  createBlogPostApi,
  fetchBlogPostsApi,
  toggleBlogStatusApi,
} from '../../lib/services';
import { extractApiErrorMessage } from '../../lib/api';
import { formatDateVn } from '../../lib/format';
import { useToast } from '../../contexts/ToastContext';
import { BlogStatusBadge } from '../../components/common/StatusBadge';
import { Modal } from '../../components/common/Modal';
import type { BlogKind, BlogStatus } from '../../types/domain';

export default function AdminBlogPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [statusFilter, setStatusFilter] = useState<'ALL' | BlogStatus>('ALL');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [kind, setKind] = useState<BlogKind>('FIELD');
  const [excerpt, setExcerpt] = useState('');
  const [body, setBody] = useState('');

  const { data: posts = [], isLoading } = useQuery({
    queryKey: ['admin-blog'],
    queryFn: () => fetchBlogPostsApi(true),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: BlogStatus }) =>
      toggleBlogStatusApi(id, status),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['admin-blog'] });
      queryClient.invalidateQueries({ queryKey: ['blog-posts'] });
      showToast(vars.status === 'PUBLISHED' ? 'Đã đăng lại bài viết!' : 'Đã gỡ bài viết khỏi trang công khai.');
    },
    onError: (err: unknown) => showToast(extractApiErrorMessage(err, 'Không thể cập nhật trạng thái bài viết.'), 'error'),
  });

  const createMutation = useMutation({
    mutationFn: () => createBlogPostApi({ title, slug, kind, excerpt, body }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-blog'] });
      queryClient.invalidateQueries({ queryKey: ['blog-posts'] });
      setCreateOpen(false);
      setTitle('');
      setSlug('');
      setExcerpt('');
      setBody('');
      showToast('Đã xuất bản bài viết mới!');
    },
    onError: (err: unknown) => showToast(extractApiErrorMessage(err, 'Không thể tạo bài viết mới.'), 'error'),
  });

  const publishedCount = posts.filter((p) => p.status === 'PUBLISHED').length;
  const unpublishedCount = posts.filter((p) => p.status === 'UNPUBLISHED').length;

  const filtered = posts.filter((p) => {
    if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      if (!p.title.toLowerCase().includes(q) && !p.slug.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || !slug.trim()) return;
    createMutation.mutate();
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Quản lý bài viết Blog</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Kiểm duyệt, gỡ bài vi phạm hoặc đăng lại các bài viết SEO giới thiệu sân và kèo hot cuối tuần.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 text-sm font-bold shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Viết bài mới</span>
        </button>
      </header>

      {/* Filter Pills + Search Bar (Stitch /admin/blog parity) */}
      <section className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setStatusFilter('ALL')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold border ${
              statusFilter === 'ALL'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-slate-50 text-slate-700 border-slate-200'
            }`}
          >
            Tất cả ({posts.length})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('PUBLISHED')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold border ${
              statusFilter === 'PUBLISHED'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-slate-50 text-slate-700 border-slate-200'
            }`}
          >
            Đang hiển thị ({publishedCount})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('UNPUBLISHED')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold border ${
              statusFilter === 'UNPUBLISHED'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-slate-50 text-slate-700 border-slate-200'
            }`}
          >
            Đã gỡ ({unpublishedCount})
          </button>
        </div>

        <label className="relative flex items-center w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm tiêu đề hoặc slug..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm focus:bg-white focus:border-emerald-600 focus:outline-none"
          />
        </label>
      </section>

      {/* Blog Data Table */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="h-48 animate-pulse bg-slate-50" />
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">Chưa có bài viết nào.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <th className="px-4 py-3.5 font-semibold">Tiêu đề bài viết</th>
                  <th className="px-4 py-3.5 font-semibold">Chuyên mục</th>
                  <th className="px-4 py-3.5 font-semibold">Lượt xem</th>
                  <th className="px-4 py-3.5 font-semibold">Ngày đăng</th>
                  <th className="px-4 py-3.5 font-semibold">Trạng thái</th>
                  <th className="px-4 py-3.5 font-semibold text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((post) => (
                  <tr key={post.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <p className="font-bold text-slate-900">{post.title}</p>
                      <p className="font-mono text-xs text-slate-500 mt-0.5">/blog/{post.slug}</p>
                    </td>
                    <td className="px-4 py-3.5 text-slate-700 whitespace-nowrap">
                      {post.kind === 'FIELD'
                        ? 'Giới thiệu sân'
                        : post.kind === 'HOT_MATCHES'
                          ? 'Kèo hot cuối tuần'
                          : 'Kinh nghiệm / Sự kiện'}
                    </td>
                    <td className="px-4 py-3.5 font-bold text-slate-900 tabular-nums">
                      {post.views.toLocaleString('vi-VN')}
                    </td>
                    <td className="px-4 py-3.5 text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateVn(post.publishedAt)}
                    </td>
                    <td className="px-4 py-3.5">
                      <BlogStatusBadge status={post.status} />
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      {post.status === 'PUBLISHED' ? (
                        <button
                          type="button"
                          disabled={toggleMutation.isPending}
                          onClick={() => toggleMutation.mutate({ id: post.id, status: 'UNPUBLISHED' })}
                          className="rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 px-3 py-1.5 text-xs font-bold"
                        >
                          Gỡ bài
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={toggleMutation.isPending}
                          onClick={() => toggleMutation.mutate({ id: post.id, status: 'PUBLISHED' })}
                          className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold"
                        >
                          Đăng lại
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Viết bài Blog mới">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tiêu đề bài viết</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Top 5 sân 7 đẹp nhất khu vực Bình Thạnh"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Slug URL</label>
              <input
                type="text"
                required
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="top-5-san-7-binh-thanh"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Chuyên mục</label>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as BlogKind)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="FIELD">Giới thiệu sân</option>
                <option value="HOT_MATCHES">Kèo hot cuối tuần</option>
                <option value="PLATFORM">Kinh nghiệm</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Mô tả ngắn</label>
            <input
              type="text"
              required
              value={excerpt}
              onChange={(e) => setExcerpt(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nội dung bài viết</label>
            <textarea
              rows={4}
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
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
              Xuất bản ngay
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
