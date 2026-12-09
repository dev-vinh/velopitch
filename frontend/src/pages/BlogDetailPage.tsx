import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Calendar, Clock, Eye } from 'lucide-react';
import { fetchBlogBySlugApi } from '../lib/services';
import { formatDateVn } from '../lib/format';

export default function BlogDetailPage() {
  const { slug = '' } = useParams();

  const { data: post, isLoading } = useQuery({
    queryKey: ['blog-post', slug],
    queryFn: () => fetchBlogBySlugApi(slug),
  });

  if (isLoading) {
    return <div className="h-80 rounded-xl bg-white border border-slate-200 animate-pulse" />;
  }

  if (!post) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center space-y-3">
        <p className="font-bold text-slate-900">Không tìm thấy bài viết</p>
        <Link
          to="/blog"
          className="inline-flex px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold"
        >
          Về trang Blog
        </Link>
      </div>
    );
  }

  return (
    <article className="max-w-3xl mx-auto space-y-5">
      <Link
        to="/blog"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Danh sách bài viết</span>
      </Link>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
        {post.coverImage && (
          <img src={post.coverImage} alt={post.title} className="w-full h-56 sm:h-72 object-cover" />
        )}
        <div className="p-5 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 font-semibold">
              {post.kind === 'FIELD'
                ? 'Giới thiệu sân'
                : post.kind === 'HOT_MATCHES'
                  ? 'Kèo hot cuối tuần'
                  : 'Kinh nghiệm'}
            </span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Calendar className="w-3.5 h-3.5" /> {formatDateVn(post.publishedAt)}
            </span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock className="w-3.5 h-3.5" /> {post.readMinutes} phút đọc
            </span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Eye className="w-3.5 h-3.5" /> {post.views.toLocaleString('vi-VN')} lượt xem
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 leading-tight">
            {post.title}
          </h1>

          <p className="text-base font-medium text-slate-700 leading-relaxed border-l-4 border-emerald-600 pl-4">
            {post.excerpt}
          </p>

          <div className="space-y-4 text-sm sm:text-base text-slate-700 leading-relaxed">
            {post.bodyParagraphs.map((paragraph, idx) => (
              <p key={idx}>{paragraph}</p>
            ))}
          </div>

          <div className="pt-5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-semibold text-slate-500">Tác giả: {post.author}</span>
            <div className="flex items-center gap-2">
              {post.fieldId && (
                <Link
                  to={`/san/${post.fieldId}`}
                  className="px-4 py-2 rounded-lg border border-emerald-600 text-emerald-700 hover:bg-emerald-50 text-sm font-semibold"
                >
                  Xem lịch sân này
                </Link>
              )}
              <Link
                to="/keo"
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
              >
                Tìm kèo ngay
              </Link>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
