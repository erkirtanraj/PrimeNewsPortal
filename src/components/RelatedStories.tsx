import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Newspaper, Tag } from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import {
  findRelatedArticles,
  getAuthorSlug,
  getCategoryLabel,
  type RelatedArticleMatch,
} from '../lib/editorial';
import { EditorialImage } from './EditorialImage';
import { AdSlot } from './AdSlot';
import type { Article } from '../types/news';

interface RelatedStoriesProps {
  currentArticle: Article;
  limit?: number;
  variant?: 'sidebar' | 'grid';
  initialRelated?: Article[];
}

export function RelatedStories({
  currentArticle,
  limit = 4,
  variant = 'grid',
  initialRelated,
}: RelatedStoriesProps) {
  const { lang, articles, categories } = usePortal();
  const [fetchedMatches, setFetchedMatches] = useState<RelatedArticleMatch[] | null>(null);
  const [loading, setLoading] = useState(true);

  const localFallback = useMemo(() => {
    const pool =
      initialRelated && initialRelated.length > 0
        ? [...initialRelated, ...articles]
        : articles;
    const deduped = Array.from(new Map(pool.map((item) => [item.id, item])).values());
    return findRelatedArticles(currentArticle, deduped, limit);
  }, [currentArticle, articles, initialRelated, limit]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    fetch(
      `/api/v1/news/${encodeURIComponent(currentArticle.slug)}/related?limit=${encodeURIComponent(String(limit))}`
    )
      .then((res) => {
        if (!res.ok) throw new Error('Related fetch failed');
        return res.json();
      })
      .then((payload) => {
        if (cancelled) return;
        if (Array.isArray(payload.matches) && payload.matches.length > 0) {
          setFetchedMatches(payload.matches);
        } else if (Array.isArray(payload.data) && payload.data.length > 0) {
          setFetchedMatches(
            payload.data.map((article: Article) => ({
              article,
              score: 1,
              matchedCategory: article.categorySlug === currentArticle.categorySlug,
              matchedTags: (article.tags || []).filter((t) =>
                (currentArticle.tags || []).some(
                  (ct) => ct.toLowerCase() === t.toLowerCase()
                )
              ),
              matchReasons: [],
            }))
          );
        } else {
          setFetchedMatches(null);
        }
      })
      .catch(() => {
        if (!cancelled) setFetchedMatches(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentArticle.slug, currentArticle.categorySlug, currentArticle.tags, limit]);

  const items = fetchedMatches && fetchedMatches.length > 0 ? fetchedMatches : localFallback;

  if (!loading && items.length === 0) {
    return null;
  }

  if (variant === 'sidebar') {
    return (
      <section
        aria-labelledby="related-sidebar-heading"
        className="border-t border-neutral-200 dark:border-neutral-800 pt-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h2
            id="related-sidebar-heading"
            className="text-xs font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400 inline-flex items-center gap-1.5"
          >
            <Newspaper className="w-3.5 h-3.5 text-[#b91c1c]" aria-hidden="true" />
            {lang === 'hi' ? 'संबंधित समाचार' : 'Related Stories'}
          </h2>
          <span className="text-[11px] font-data text-neutral-400">
            {items.length} {lang === 'hi' ? 'रिपोर्ट' : 'stories'}
          </span>
        </div>

        <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {items.map(({ article: item, matchedTags }) => {
            const itemTitle = lang === 'hi' ? item.titleHi : item.titleEn;
            const authorSlug = getAuthorSlug(item);
            return (
              <article key={item.id} className="py-3.5 first:pt-0 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <Link
                    to={`/category/${item.categorySlug}`}
                    className="font-semibold text-[#b91c1c] dark:text-red-400 hover:underline"
                  >
                    {getCategoryLabel(categories, item.categorySlug, lang)}
                  </Link>
                  <span className="font-data text-neutral-500">
                    {item.readTimeMinutes} {lang === 'hi' ? 'मिनट' : 'min'}
                  </span>
                </div>
                <Link
                  to={`/news/${item.categorySlug}/${item.slug}`}
                  className="block group"
                >
                  <h3 className="font-editorial text-base font-bold leading-snug text-neutral-900 dark:text-neutral-100 group-hover:text-[#b91c1c] dark:group-hover:text-red-400 transition-colors">
                    {itemTitle}
                  </h3>
                </Link>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                  <Link
                    to={`/author/${authorSlug}`}
                    className="hover:text-[#b91c1c] dark:hover:text-red-400 hover:underline font-medium"
                  >
                    {item.authorName}
                  </Link>
                  {matchedTags.length > 0 && (
                    <span className="inline-flex items-center gap-1 text-neutral-500 dark:text-neutral-400">
                      <Tag className="w-3 h-3" aria-hidden="true" />
                      #{matchedTags[0]}
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        <AdSlot placement="article_related_section" categorySlug={currentArticle.categorySlug} />
      </section>
    );
  }

  return (
    <section
      aria-labelledby="related-stories-heading"
      className="pt-8 border-t-2 border-neutral-900 dark:border-neutral-700 space-y-5 no-print"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2
            id="related-stories-heading"
            className="font-editorial text-2xl font-bold text-neutral-950 dark:text-white"
          >
            {lang === 'hi' ? 'संबंधित खबरें' : 'Related Stories'}
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            {lang === 'hi'
              ? 'समान श्रेणी और विषयों के आधार पर चुनी गई रिपोर्ट'
              : 'Matched dynamically by newsroom desk category and topic tags'}
          </p>
        </div>
        <Link
          to={`/category/${currentArticle.categorySlug}`}
          className="text-xs font-semibold text-[#b91c1c] dark:text-red-400 hover:underline"
        >
          {lang === 'hi'
            ? `${getCategoryLabel(categories, currentArticle.categorySlug, lang)} की सभी खबरें →`
            : `More in ${getCategoryLabel(categories, currentArticle.categorySlug, lang)} →`}
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        {items.map(({ article: item, matchedTags, matchedCategory }) => {
          const itemTitle = lang === 'hi' ? item.titleHi : item.titleEn;
          const itemSummary = lang === 'hi' ? item.summaryHi : item.summaryEn;
          const authorSlug = getAuthorSlug(item);
          return (
            <article
              key={item.id}
              className="border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121722] flex flex-col overflow-hidden group"
            >
              <Link
                to={`/news/${item.categorySlug}/${item.slug}`}
                className="aspect-[16/9] overflow-hidden bg-neutral-200 dark:bg-neutral-900 block"
              >
                <EditorialImage
                  src={item.featuredImage}
                  alt={item.imageAlt || itemTitle}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                />
              </Link>
              <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-500 dark:text-neutral-400">
                    <Link
                      to={`/category/${item.categorySlug}`}
                      className="font-bold text-[#b91c1c] dark:text-red-400 hover:underline"
                    >
                      {getCategoryLabel(categories, item.categorySlug, lang)}
                    </Link>
                    {matchedTags.length > 0 ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-neutral-600 dark:text-neutral-300">
                          #{matchedTags[0]}
                        </span>
                      </>
                    ) : matchedCategory ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{lang === 'hi' ? 'समान डेस्क' : 'Same Desk'}</span>
                      </>
                    ) : null}
                  </div>

                  <Link
                    to={`/news/${item.categorySlug}/${item.slug}`}
                    className="block"
                  >
                    <h3 className="font-editorial text-lg font-bold leading-snug text-neutral-950 dark:text-white group-hover:text-[#b91c1c] dark:group-hover:text-red-400 transition-colors line-clamp-2">
                      {itemTitle}
                    </h3>
                  </Link>

                  <p className="text-xs text-neutral-600 dark:text-neutral-400 line-clamp-2 leading-relaxed">
                    {itemSummary}
                  </p>
                </div>

                <div className="pt-2.5 border-t border-neutral-100 dark:border-neutral-800/80 flex items-center justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                  <Link
                    to={`/author/${authorSlug}`}
                    className="font-semibold text-neutral-800 dark:text-neutral-200 hover:text-[#b91c1c] dark:hover:text-red-400 hover:underline truncate"
                  >
                    {item.authorName}
                  </Link>
                  <span className="inline-flex items-center gap-1 font-data shrink-0">
                    <Clock className="w-3 h-3" aria-hidden="true" />
                    {item.readTimeMinutes} {lang === 'hi' ? 'मिनट' : 'min'}
                  </span>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
