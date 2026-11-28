import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Camera, Clock, Play, Search, TrendingUp } from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { useDocumentSeo } from '../hooks/useDocumentSeo';
import { formatDuration, getCategoryLabel } from '../lib/editorial';
import { EditorialImage } from '../components/EditorialImage';
import { AdSlot } from '../components/AdSlot';
import type { Article, GalleryItem, VideoItem } from '../types/news';

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const {
    lang,
    categories,
    settings,
    trendingSearches,
    searchHistory,
    addSearchHistory,
  } = usePortal();

  const initialQ = params.get('q') || '';
  const [inputValue, setInputValue] = useState(initialQ);
  const [categoryFilter, setCategoryFilter] = useState(params.get('category') || 'all');
  const [langFilter, setLangFilter] = useState<'all' | 'en' | 'hi'>('all');
  const [dateFilter, setDateFilter] = useState<'all' | '24h' | '7d' | '30d'>('all');

  const [results, setResults] = useState<{
    articles: Article[];
    videos: VideoItem[];
    galleries: GalleryItem[];
  }>({ articles: [], videos: [], galleries: [] });
  const [loading, setLoading] = useState(false);

  const activeQuery = params.get('q') || '';

  useDocumentSeo({
    title: activeQuery
      ? `Search: "${activeQuery}" | ${settings.brandNameEn}`
      : `Search News Archive | ${settings.brandNameEn}`,
    description: `Search bilingual Hindi and English news articles, videos, and photo galleries on ${settings.brandNameEn}.`,
    canonicalPath: '/search',
  });

  useEffect(() => {
    setInputValue(activeQuery);
  }, [activeQuery]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const qs = new URLSearchParams({
      q: activeQuery,
      category: categoryFilter,
      lang: langFilter,
      date: dateFilter,
    });
    fetch(`/api/v1/search?${qs.toString()}`)
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        setResults({
          articles: data.articles || [],
          videos: data.videos || [],
          galleries: data.galleries || [],
        });
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeQuery, categoryFilter, langFilter, dateFilter]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputValue.trim();
    if (trimmed) addSearchHistory(trimmed);
    const next = new URLSearchParams(params);
    if (trimmed) next.set('q', trimmed);
    else next.delete('q');
    setParams(next);
  };

  const applyKeyword = (kw: string) => {
    setInputValue(kw);
    addSearchHistory(kw);
    setParams({ q: kw });
  };

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      <header className="rgb-page-masthead p-6 sm:p-7 space-y-4">
        <p className="text-xs font-bold uppercase tracking-wider rgb-accent-text">
          {lang === 'hi' ? 'द्विभाषी समाचार खोज' : 'Bilingual Archive Search'}
        </p>
        <h1 className="font-editorial text-3xl sm:text-4xl font-bold text-neutral-950 dark:text-white">
          {lang === 'hi' ? 'समाचार खोजें' : 'Search News Archive'}
        </h1>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3 max-w-3xl">
          <div className="relative flex-1">
            <label htmlFor="search-page-input" className="sr-only">
              Search query
            </label>
            <input
              id="search-page-input"
              type="search"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder={
                lang === 'hi'
                  ? 'शीर्षक, विषय, राज्य, लेखक या टैग खोजें...'
                  : 'Search headlines, states, authors, railway recruitment, cricket...'
              }
              className="w-full h-11 pl-4 pr-10 text-sm bg-white dark:bg-[#121722] border rgb-accent-border rgb-input-focus transition-colors"
            />
            <Search className="w-4 h-4 text-neutral-400 absolute right-3 top-3.5" aria-hidden="true" />
          </div>
          <button
            type="submit"
            className="rgb-accent-bg h-11 px-6 text-sm font-semibold whitespace-nowrap"
          >
            {lang === 'hi' ? 'खोजें' : 'Search'}
          </button>
        </form>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-9 px-3 bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-700 rgb-input-focus"
          >
            <option value="all">{lang === 'hi' ? 'सभी श्रेणियाँ' : 'All Categories'}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {lang === 'hi' ? c.nameHi : c.nameEn}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as 'all' | '24h' | '7d' | '30d')}
            className="h-9 px-3 bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-700 rgb-input-focus"
          >
            <option value="all">{lang === 'hi' ? 'किसी भी समय' : 'Any Time'}</option>
            <option value="24h">{lang === 'hi' ? 'पिछले 24 घंटे' : 'Past 24 Hours'}</option>
            <option value="7d">{lang === 'hi' ? 'पिछले 7 दिन' : 'Past 7 Days'}</option>
            <option value="30d">{lang === 'hi' ? 'पिछले 30 दिन' : 'Past 30 Days'}</option>
          </select>

          <select
            aria-label="Filter by language"
            value={langFilter}
            onChange={(e) => setLangFilter(e.target.value as 'all' | 'en' | 'hi')}
            className="h-9 px-3 bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-700 rgb-input-focus"
          >
            <option value="all">{lang === 'hi' ? 'हिन्दी व अंग्रेज़ी' : 'All Languages'}</option>
            <option value="hi">हिन्दी (Hindi)</option>
            <option value="en">English</option>
          </select>
        </div>

        {/* Trending Keywords & Recent Searches */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-neutral-600 dark:text-neutral-400 pt-2">
          <span className="inline-flex items-center gap-1 font-bold text-neutral-800 dark:text-neutral-200">
            <TrendingUp className="w-3.5 h-3.5 rgb-accent-text" aria-hidden="true" />
            {lang === 'hi' ? 'ट्रेंडिंग खोज:' : 'Trending:'}
          </span>
          {trendingSearches.map((kw) => (
            <button
              key={kw}
              type="button"
              onClick={() => applyKeyword(kw)}
              className="rgb-hover-accent hover:underline transition-colors"
            >
              {kw}
            </button>
          ))}
        </div>

        {searchHistory.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-neutral-500">
            <span className="inline-flex items-center gap-1 font-semibold">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              {lang === 'hi' ? 'हाल की खोज:' : 'Recent:'}
            </span>
            {searchHistory.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => applyKeyword(term)}
                className="hover:text-neutral-900 dark:hover:text-white hover:underline"
              >
                {term}
              </button>
            ))}
          </div>
        )}
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Matching Articles */}
        <div className="lg:col-span-8 space-y-6">
          <div className="flex items-center justify-between text-xs text-neutral-500 font-data">
            <span>
              {loading
                ? 'Searching...'
                : `${results.articles.length} matching article${results.articles.length === 1 ? '' : 's'}${
                    activeQuery ? ` for "${activeQuery}"` : ''
                  }`}
            </span>
          </div>

          {/* Clearly Labeled Sponsored Search Result */}
          <AdSlot
            placement="search_sponsored_result"
            categorySlug={categoryFilter !== 'all' ? categoryFilter : undefined}
          />

          {!loading && results.articles.length === 0 ? (
            <div className="border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121722] p-10 text-center space-y-2">
              <p className="font-editorial text-xl font-bold text-neutral-950 dark:text-white">
                {lang === 'hi' ? 'कोई परिणाम नहीं मिला' : 'No matching stories found'}
              </p>
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                {lang === 'hi'
                  ? 'कृपया अलग कीवर्ड या श्रेणी फ़िल्टर आज़माएँ।'
                  : 'Try another keyword or clear your category and date filters.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {results.articles.map((article) => (
                <article key={article.id} className="py-5 first:pt-0">
                  <Link
                    to={`/news/${article.categorySlug}/${article.slug}`}
                    className="group grid grid-cols-1 sm:grid-cols-12 gap-5 items-start"
                  >
                    <div className="sm:col-span-4 aspect-[16/10] overflow-hidden bg-neutral-200 dark:bg-neutral-900">
                      <EditorialImage src={article.featuredImage} alt={article.titleEn} />
                    </div>
                    <div className="sm:col-span-8 space-y-1.5">
                      <div className="text-xs text-neutral-500 font-data">
                        <span className="font-semibold text-[#b91c1c] dark:text-red-400 font-sans">
                          {getCategoryLabel(categories, article.categorySlug, lang)}
                        </span>{' '}
                        · {article.authorName} · {new Date(article.publishedAt).toLocaleDateString()}
                      </div>
                      <h2 className="font-editorial text-xl font-bold leading-snug text-neutral-950 dark:text-white group-hover:text-[#b91c1c]">
                        {lang === 'hi' ? article.titleHi : article.titleEn}
                      </h2>
                      <p className="text-sm text-neutral-600 dark:text-neutral-400 line-clamp-2">
                        {lang === 'hi' ? article.summaryHi : article.summaryEn}
                      </p>
                    </div>
                  </Link>
                </article>
              ))}
            </div>
          )}
        </div>

        {/* Matching Videos, Photo Galleries & Search Banner */}
        <aside className="lg:col-span-4 space-y-8">
          <AdSlot
            placement="search_result_banner"
            categorySlug={categoryFilter !== 'all' ? categoryFilter : undefined}
          />
          {results.videos.length > 0 && (
            <div className="space-y-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500 inline-flex items-center gap-1.5">
                <Play className="w-3.5 h-3.5" />
                {lang === 'hi' ? 'संबंधित वीडियो' : 'Matching Videos'}
              </h2>
              <div className="space-y-3">
                {results.videos.map((v) => (
                  <Link
                    key={v.id}
                    to={`/video/${v.slug}`}
                    className="block border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121722] p-3.5 hover:border-[#b91c1c]"
                  >
                    <p className="font-editorial text-sm font-bold text-neutral-900 dark:text-neutral-100">
                      {lang === 'hi' ? v.titleHi : v.titleEn}
                    </p>
                    <p className="text-[11px] font-data text-neutral-500 mt-1">
                      {v.playlist} · {formatDuration(v.durationSeconds)}
                    </p>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {results.galleries.length > 0 && (
            <div className="space-y-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500 inline-flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5" />
                {lang === 'hi' ? 'फोटो स्टोरीज़' : 'Matching Photo Stories'}
              </h2>
              <div className="space-y-3">
                {results.galleries.map((g) => (
                  <Link
                    key={g.id}
                    to={`/photos/${g.slug}`}
                    className="block border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121722] p-3.5 hover:border-[#b91c1c]"
                  >
                    <p className="font-editorial text-sm font-bold text-neutral-900 dark:text-neutral-100">
                      {lang === 'hi' ? g.titleHi : g.titleEn}
                    </p>
                    <p className="text-[11px] font-data text-neutral-500 mt-1">
                      {g.slides.length} frames
                    </p>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
