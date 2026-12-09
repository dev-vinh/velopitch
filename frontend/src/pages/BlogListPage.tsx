import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { fetchBlogPostsApi } from '../lib/services';
import { formatDateVn } from '../lib/format';
import { BlogKind, FilterAll } from '../types/domain';

const KIND_LABELS: Record<BlogKind, { label: string; badgeClass: string }> = {
  [BlogKind.FIELD]: { label: 'Giới thiệu sân', badgeClass: 'bg-emerald-50 text-emerald-800' },
  [BlogKind.HOT_MATCHES]: { label: 'Kèo hot cuối tuần', badgeClass: 'bg-amber-50 text-amber-800' },
  [BlogKind.PLATFORM]: { label: 'Kinh nghiệm', badgeClass: 'bg-blue-50 text-blue-800' },
};

export default function BlogListPage() {
  const [kindFilter, setKindFilter] = useState<BlogKind | FilterAll>(FilterAll.ALL);

  const { data: posts = [], isLoading } = useQuery({
    queryKey: ['blog-posts'],
    queryFn: () => fetchBlogPostsApi(false),
  });

  const filtered =
    kindFilter === FilterAll.ALL ? posts : posts.filter((p) => p.kind === kindFilter);

  let postsContent;
  if (isLoading) {
    postsContent = (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-72 rounded-xl bg-white border border-slate-200 animate-pulse" />
        ))}
      </div>
    );
  } else if (filtered.length === 0) {
    postsContent = (
      <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
        Chưa có bài viết nào trong chuyên mục này.
      </div>
    );
  } else {
    postsContent = (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filtered.map((post) => {
          const meta = KIND_LABELS[post.kind];
          return (
            <article
              key={post.id}
              className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm hover:border-emerald-300 transition-colors flex flex-col"
            >
              {post.coverImage && (
                <Link to={`/blog/${post.slug}`} className="block h-44 bg-slate-100 overflow-hidden">
                  <img
                    src={post.coverImage}
                    alt={post.title}
                    className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                  />
                </Link>
              )}
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${meta.badgeClass}`}>
                      {meta.label}
                    </span>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {formatDateVn(post.publishedAt)} · {post.readMinutes} phút đọc
                    </span>
                  </div>
                  <Link
                    to={`/blog/${post.slug}`}
                    className="block font-bold text-base text-slate-900 hover:text-emerald-700 leading-snug"
                  >
                    {post.title}
                  </Link>
                  <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                    {post.excerpt}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-500">{post.author}</span>
                  <Link
                    to={`/blog/${post.slug}`}
                    className="inline-flex items-center gap-0.5 font-bold text-emerald-700 hover:text-emerald-800"
                  >
                    <span>Đọc bài viết</span>
                    <ChevronRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              Blog bóng đá phủi TP.HCM
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Review sân đẹp, tổng hợp kèo hot cuối tuần và hướng dẫn cọc an toàn.
            </p>
          </div>
          <span className="text-xs font-bold text-emerald-700 tabular-nums">
            {filtered.length} bài viết
          </span>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {[
            { key: FilterAll.ALL, label: 'Tất cả' },
            { key: BlogKind.FIELD, label: 'Giới thiệu sân' },
            { key: BlogKind.HOT_MATCHES, label: 'Kèo hot cuối tuần' },
            { key: BlogKind.PLATFORM, label: 'Kinh nghiệm' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setKindFilter(tab.key)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap transition-colors ${
                kindFilter === tab.key
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      {postsContent}
    </div>
  );
}
