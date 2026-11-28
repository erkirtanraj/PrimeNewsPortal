import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Camera, Clock, Play, Radio } from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { useDocumentSeo } from '../hooks/useDocumentSeo';
import { formatDuration, getCategoryLabel } from '../lib/editorial';
import { EditorialImage } from '../components/EditorialImage';
import { AdSlot } from '../components/AdSlot';

function formatShortDate(iso: string, lang: 'en' | 'hi') {
  try {
    return new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export function HomePage() {
  const {
    lang,
    loading,
    error,
    articles,
    categories,
    liveEvents,
    videos,
    galleries,
    settings,
  } = usePortal();

  const regionalCategories = useMemo(
    () => categories.filter((c) => c.isRegional),
    [categories]
  );
  const [activeStateSlug, setActiveStateSlug] = useState<string>('all');

  useDocumentSeo({
    title: `${lang === 'hi' ? settings.brandNameHi : settings.brandNameEn} — ${
      lang === 'hi' ? 'ब्रेकिंग इंडिया न्यूज़, लाइव कवरेज और ताज़ा खबरें' : 'Breaking India News, Live Coverage & Hindi-English Journalism'
    }`,
    description: lang === 'hi' ? settings.taglineHi : settings.taglineEn,
    canonicalPath: '/',
  });

  const sortedSections = useMemo(
    () =>
      [...(settings.homepageSections || [])]
        .filter((s) => s.enabled)
        .sort((a, b) => a.order - b.order),
    [settings.homepageSections]
  );

  const featuredArticles = useMemo(() => {
    const featured = articles.filter((a) => a.isFeatured);
    return featured.length > 0 ? featured : articles.slice(0, 3);
  }, [articles]);

  const leadStory = featuredArticles[0] || articles[0];
  const secondaryStories = articles.filter((a) => a.id !== leadStory?.id).slice(0, 4);
  const trendingArticles = useMemo(
    () => [...articles].sort((a, b) => b.views - a.views),
    [articles]
  );
  const editorsPicks = useMemo(
    () => articles.filter((a) => a.isEditorsPick || a.categorySlug === 'opinion'),
    [articles]
  );
  const activeLiveEvent = liveEvents.find((e) => e.status === 'live') || liveEvents[0];

  const regionalArticles = useMemo(() => {
    const stateSlugs = new Set(regionalCategories.map((c) => c.slug));
    const pool = articles.filter(
      (a) =>
        stateSlugs.has(a.categorySlug) ||
        (a.subcategorySlug && stateSlugs.has(a.subcategorySlug))
    );
    if (activeStateSlug === 'all') return pool;
    return pool.filter(
      (a) => a.categorySlug === activeStateSlug || a.subcategorySlug === activeStateSlug
    );
  }, [articles, regionalCategories, activeStateSlug]);

  const longVideos = useMemo(() => videos.filter((v) => !v.isShort), [videos]);
  const shortVideos = useMemo(() => videos.filter((v) => v.isShort), [videos]);

  if (loading && articles.length === 0) {
    return (
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-10 space-y-8 animate-pulse">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 h-[420px] bg-neutral-200 dark:bg-neutral-800" />
          <div className="lg:col-span-4 space-y-4">
            <div className="h-24 bg-neutral-200 dark:bg-neutral-800" />
            <div className="h-24 bg-neutral-200 dark:bg-neutral-800" />
            <div className="h-24 bg-neutral-200 dark:bg-neutral-800" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-5 space-y-10">
      {error && (
        <div
          role="status"
          className="border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-900 dark:text-amber-200"
        >
          {error}
        </div>
      )}

      {/* Configurable Homepage Header Leaderboard & Below Breaking Ads (desktop/tablet) vs Mobile Top Banner */}
      <div className="hidden md:block space-y-3">
        <AdSlot placement="home_header_banner" />
        <AdSlot placement="home_below_breaking" />
      </div>
      <div className="md:hidden">
        <AdSlot placement="mobile_top_banner" />
      </div>

      {/* Render CMS-configured Homepage Sections in exact Admin order */}
      {sortedSections.map((section) => {
        if (section.key === 'lead_grid' && leadStory) {
          return (
            <section key={section.id} aria-labelledby="lead-desk-heading" className="space-y-4">
              <h1 id="lead-desk-heading" className="sr-only">
                {lang === 'hi' ? section.titleHi : section.titleEn}
              </h1>

              {/* Active Live Blog Strip */}
              {activeLiveEvent && (
                <Link
                  to={`/live/${activeLiveEvent.slug}`}
                  className="rgb-page-masthead flex flex-col md:flex-row md:items-center justify-between gap-2.5 px-4 py-3 hover:opacity-95 transition-opacity"
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider rgb-accent-text whitespace-nowrap shrink-0">
                      <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                      {activeLiveEvent.status === 'live'
                        ? lang === 'hi'
                          ? 'लाइव ब्लॉग'
                          : 'LIVE COVERAGE'
                        : lang === 'hi'
                          ? 'प्रमुख कवरेज'
                          : 'COVERAGE'}
                    </span>
                    <span className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 truncate">
                      {lang === 'hi' ? activeLiveEvent.titleHi : activeLiveEvent.titleEn}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold rgb-accent-text whitespace-nowrap shrink-0">
                    {lang === 'hi' ? 'अपडेट देखें' : 'Follow Updates'}
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                </Link>
              )}

              {/* 3-Tier Editorial Hero Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
                {/* Tier 1: Dominant Lead Story (7 cols) */}
                <article className="lg:col-span-7 group">
                  <Link
                    to={`/news/${leadStory.categorySlug}/${leadStory.slug}`}
                    className="block space-y-3.5"
                  >
                    <div className="aspect-[16/9] max-h-[340px] w-full overflow-hidden bg-neutral-200 dark:bg-neutral-900 border rgb-accent-border">
                      <EditorialImage
                        src={leadStory.featuredImage}
                        alt={leadStory.imageAlt || leadStory.titleEn}
                        priority
                        className="w-full h-full object-cover group-hover:scale-[1.015] transition-transform duration-300"
                      />
                    </div>
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                        <span className="font-semibold rgb-accent-text">
                          {getCategoryLabel(categories, leadStory.categorySlug, lang)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{leadStory.authorName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-data">{formatShortDate(leadStory.publishedAt, lang)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{leadStory.readTimeMinutes} {lang === 'hi' ? 'मिनट' : 'min read'}</span>
                      </div>
                      <h2 className="font-editorial text-2xl sm:text-3xl lg:text-[2.25rem] font-bold leading-tight text-neutral-950 dark:text-white rgb-hover-accent transition-colors">
                        {lang === 'hi' ? leadStory.titleHi : leadStory.titleEn}
                      </h2>
                      <p className="text-sm sm:text-base text-neutral-600 dark:text-neutral-300 leading-relaxed max-w-2xl">
                        {lang === 'hi' ? leadStory.summaryHi : leadStory.summaryEn}
                      </p>
                    </div>
                  </Link>
                </article>

                {/* Tier 2: Top Headlines Stack (5 cols) */}
                <div className="lg:col-span-5 divide-y divide-neutral-200 dark:divide-neutral-800 border-t lg:border-t-0 lg:border-l border-neutral-200 dark:border-neutral-800 lg:pl-8">
                  <div className="pb-3 flex items-center justify-between">
                    <h2 className="text-xs font-bold uppercase tracking-wider rgb-accent-text">
                      {lang === 'hi' ? 'प्रमुख समाचार' : 'Top Headlines'}
                    </h2>
                    <Link
                      to="/category/india-news"
                      className="text-xs font-semibold rgb-accent-text hover:underline"
                    >
                      {lang === 'hi' ? 'सभी खबरें' : 'View All'}
                    </Link>
                  </div>

                  {secondaryStories.slice(0, Math.max(3, section.limit - 1)).map((story) => (
                    <article key={story.id} className="py-4 first:pt-3">
                      <Link
                        to={`/news/${story.categorySlug}/${story.slug}`}
                        className="group grid grid-cols-12 gap-4 items-start"
                      >
                        <div className="col-span-8 space-y-1.5">
                          <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                            <span className="font-semibold rgb-accent-text">
                              {getCategoryLabel(categories, story.categorySlug, lang)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-data">{story.readTimeMinutes}m</span>
                          </div>
                          <h3 className="font-editorial text-base font-bold leading-snug text-neutral-900 dark:text-neutral-100 rgb-hover-accent transition-colors">
                            {lang === 'hi' ? story.titleHi : story.titleEn}
                          </h3>
                        </div>
                        <div className="col-span-4 aspect-[4/3] overflow-hidden bg-neutral-200 dark:bg-neutral-900">
                          <EditorialImage
                            src={story.featuredImage}
                            alt={story.imageAlt || story.titleEn}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        </div>
                      </Link>
                    </article>
                  ))}
                </div>
              </div>

              {/* Homepage Top Banner */}
              <AdSlot placement="home_top_banner" className="mt-4" />
            </section>
          );
        }

        if (section.key === 'trending_strip') {
          return (
            <section
              key={section.id}
              aria-labelledby="trending-heading"
              className="rgb-section-rule pt-8 space-y-6"
            >
              <div className="flex items-baseline justify-between gap-4">
                <h2
                  id="trending-heading"
                  className="font-editorial text-2xl font-bold text-neutral-950 dark:text-white"
                >
                  {lang === 'hi' ? section.titleHi : section.titleEn}
                </h2>
                <Link
                  to="/search"
                  className="text-xs font-semibold text-[#b91c1c] dark:text-red-400 hover:underline whitespace-nowrap"
                >
                  {lang === 'hi' ? 'ट्रेंडिंग खोजें' : 'Explore Archive'}
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6">
                {trendingArticles.slice(0, section.limit).map((article, idx) => (
                  <article
                    key={article.id}
                    className="border-t border-neutral-200 dark:border-neutral-800 pt-4 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
                      <span className="font-data text-sm font-semibold text-[#b91c1c] dark:text-red-400">
                        0{idx + 1}.
                      </span>
                      <span className="font-data tabular-nums">
                        {article.views.toLocaleString()} {lang === 'hi' ? 'पाठक' : 'reads'}
                      </span>
                    </div>
                    <Link
                      to={`/news/${article.categorySlug}/${article.slug}`}
                      className="block font-editorial text-base font-bold leading-snug text-neutral-900 dark:text-neutral-100 hover:text-[#b91c1c] dark:hover:text-red-400 transition-colors"
                    >
                      {lang === 'hi' ? article.titleHi : article.titleEn}
                    </Link>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      {getCategoryLabel(categories, article.categorySlug, lang)} · {article.authorName}
                    </p>
                  </article>
                ))}
              </div>
            </section>
          );
        }

        if (section.key === 'regional_desks') {
          return (
            <section
              key={section.id}
              aria-labelledby="regional-heading"
              className="border-t border-neutral-200 dark:border-neutral-800 pt-8 space-y-6"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <h2
                  id="regional-heading"
                  className="font-editorial text-2xl font-bold text-neutral-950 dark:text-white"
                >
                  {lang === 'hi' ? section.titleHi : section.titleEn}
                </h2>

                {/* Interactive State Filter Buttons */}
                <div
                  role="tablist"
                  aria-label="Filter regional state news"
                  className="flex items-center gap-1 overflow-x-auto p-1 bg-neutral-100 dark:bg-[#131823] border border-neutral-200 dark:border-neutral-800"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeStateSlug === 'all'}
                    onClick={() => setActiveStateSlug('all')}
                    className={`px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                      activeStateSlug === 'all'
                        ? 'bg-white dark:bg-[#232B3D] text-neutral-950 dark:text-white'
                        : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                    }`}
                  >
                    {lang === 'hi' ? 'सभी राज्य' : 'All States'}
                  </button>
                  {regionalCategories.map((stateCat) => (
                    <button
                      key={stateCat.id}
                      type="button"
                      role="tab"
                      aria-selected={activeStateSlug === stateCat.slug}
                      onClick={() => setActiveStateSlug(stateCat.slug)}
                      className={`px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                        activeStateSlug === stateCat.slug
                          ? 'bg-white dark:bg-[#232B3D] text-neutral-950 dark:text-white'
                          : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                      }`}
                    >
                      {lang === 'hi' ? stateCat.nameHi : stateCat.nameEn.replace(' News', '')}
                    </button>
                  ))}
                </div>
              </div>

              {regionalArticles.length === 0 ? (
                <p className="text-sm text-neutral-500 dark:text-neutral-400 py-6">
                  {lang === 'hi'
                    ? 'इस राज्य डेस्क में अभी कोई प्रकाशित समाचार नहीं है।'
                    : 'No published dispatches for this state desk yet.'}
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                  {regionalArticles.slice(0, section.limit).map((article) => (
                    <article
                      key={article.id}
                      className="group bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 flex flex-col"
                    >
                      <Link
                        to={`/news/${article.categorySlug}/${article.slug}`}
                        className="aspect-[16/10] overflow-hidden bg-neutral-200 dark:bg-neutral-900"
                      >
                        <EditorialImage
                          src={article.featuredImage}
                          alt={article.imageAlt || article.titleEn}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </Link>
                      <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                        <div className="space-y-2">
                          <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                            <span className="font-semibold text-[#b91c1c] dark:text-red-400">
                              {getCategoryLabel(categories, article.categorySlug, lang)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-data">{formatShortDate(article.publishedAt, lang)}</span>
                          </div>
                          <h3 className="font-editorial text-lg font-bold leading-snug text-neutral-950 dark:text-white">
                            <Link
                              to={`/news/${article.categorySlug}/${article.slug}`}
                              className="hover:text-[#b91c1c] dark:hover:text-red-400 transition-colors"
                            >
                              {lang === 'hi' ? article.titleHi : article.titleEn}
                            </Link>
                          </h3>
                          <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 line-clamp-2 leading-relaxed">
                            {lang === 'hi' ? article.summaryHi : article.summaryEn}
                          </p>
                        </div>
                        <p className="text-xs text-neutral-500 dark:text-neutral-400 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                          {article.authorName} · {article.readTimeMinutes} {lang === 'hi' ? 'मिनट' : 'min read'}
                        </p>
                      </div>
                    </article>
                  ))}
                </div>
              )}

              {/* Between News Sections & Mobile In-Feed */}
              <AdSlot placement="home_between_sections" className="mt-4" />
              <div className="md:hidden">
                <AdSlot placement="mobile_in_feed" />
              </div>
            </section>
          );
        }

        if (section.key === 'video_desk') {
          return (
            <section
              key={section.id}
              aria-labelledby="video-desk-heading"
              className="bg-[#111318] text-white -mx-4 sm:-mx-6 px-4 sm:px-6 py-10 space-y-8"
            >
              <div className="flex items-baseline justify-between gap-4">
                <h2 id="video-desk-heading" className="font-editorial text-2xl font-bold text-white">
                  {lang === 'hi' ? section.titleHi : section.titleEn}
                </h2>
                <Link
                  to="/video"
                  className="text-xs font-semibold text-red-400 hover:underline whitespace-nowrap"
                >
                  {lang === 'hi' ? 'सभी वीडियो देखें' : 'All Videos & Reels'}
                </Link>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* Featured Video Reports */}
                <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-6">
                  {longVideos.slice(0, 2).map((vid) => (
                    <Link
                      key={vid.id}
                      to={`/video/${vid.slug}`}
                      className="group block space-y-3"
                    >
                      <div className="relative aspect-video overflow-hidden bg-neutral-900">
                        <EditorialImage
                          src={vid.thumbnailUrl}
                          alt={lang === 'hi' ? vid.titleHi : vid.titleEn}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                        <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-xs text-white">
                          <span className="inline-flex items-center gap-1.5 font-semibold">
                            <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                            {lang === 'hi' ? 'चलाएँ' : 'Watch'}
                          </span>
                          <span className="font-data bg-black/70 px-1.5 py-0.5">
                            {formatDuration(vid.durationSeconds)}
                          </span>
                        </div>
                      </div>
                      <h3 className="font-editorial text-lg font-bold leading-snug text-white group-hover:text-red-400 transition-colors">
                        {lang === 'hi' ? vid.titleHi : vid.titleEn}
                      </h3>
                      <p className="text-xs text-neutral-400 font-data">
                        {vid.playlist} · {vid.views.toLocaleString()} {lang === 'hi' ? 'व्यूज़' : 'views'}
                      </p>
                    </Link>
                  ))}
                </div>

                {/* Vertical Shorts / News Reels */}
                <div className="lg:col-span-4 space-y-4 border-t lg:border-t-0 lg:border-l border-neutral-800 pt-6 lg:pt-0 lg:pl-6">
                  <p className="text-xs font-bold uppercase tracking-wider text-neutral-400">
                    {lang === 'hi' ? 'शॉर्ट न्यूज़ रील्स' : 'Short-Form News Reels'}
                  </p>
                  <div className="grid grid-cols-3 gap-3">
                    {shortVideos.slice(0, 3).map((reel) => (
                      <Link
                        key={reel.id}
                        to={`/video/${reel.slug}`}
                        className="group relative aspect-[9/16] overflow-hidden bg-neutral-900 block"
                      >
                        <EditorialImage
                          src={reel.thumbnailUrl}
                          alt={lang === 'hi' ? reel.titleHi : reel.titleEn}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
                        <div className="absolute bottom-2 left-2 right-2 space-y-1">
                          <span className="font-data text-[10px] text-neutral-300">
                            {formatDuration(reel.durationSeconds)}
                          </span>
                          <p className="text-[11px] font-semibold leading-tight text-white line-clamp-3">
                            {lang === 'hi' ? reel.titleHi : reel.titleEn}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          );
        }

        if (section.key === 'photo_stories') {
          return (
            <section
              key={section.id}
              aria-labelledby="photo-stories-heading"
              className="space-y-6"
            >
              <div className="flex items-baseline justify-between gap-4">
                <h2
                  id="photo-stories-heading"
                  className="font-editorial text-2xl font-bold text-neutral-950 dark:text-white"
                >
                  {lang === 'hi' ? section.titleHi : section.titleEn}
                </h2>
                <Link
                  to="/photos"
                  className="text-xs font-semibold text-[#b91c1c] dark:text-red-400 hover:underline whitespace-nowrap"
                >
                  {lang === 'hi' ? 'सभी फोटो स्टोरीज़' : 'All Photo Stories'}
                </Link>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {galleries.slice(0, section.limit).map((gal) => (
                  <Link
                    key={gal.id}
                    to={`/photos/${gal.slug}`}
                    className="group relative aspect-[4/3] overflow-hidden bg-neutral-900 block"
                  >
                    <EditorialImage
                      src={gal.coverImage}
                      alt={lang === 'hi' ? gal.titleHi : gal.titleEn}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
                    <div className="absolute bottom-0 inset-x-0 p-5 space-y-2 text-white">
                      <div className="flex items-center gap-2 text-xs text-neutral-200">
                        <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {gal.slides.length} {lang === 'hi' ? 'तस्वीरें' : 'frames'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {gal.isVisualStory
                            ? lang === 'hi'
                              ? 'विजुअल स्टोरी'
                              : 'Visual Story'
                            : lang === 'hi'
                              ? 'फोटो निबंध'
                              : 'Photo Essay'}
                        </span>
                      </div>
                      <h3 className="font-editorial text-lg font-bold leading-snug text-white group-hover:underline">
                        {lang === 'hi' ? gal.titleHi : gal.titleEn}
                      </h3>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          );
        }

        if (section.key === 'category_spotlight') {
          const spotlight = articles.filter((a) =>
            ['business-news', 'cricket', 'technology', 'jobs-employment', 'world-news'].includes(
              a.categorySlug
            )
          );
          return (
            <section
              key={section.id}
              aria-labelledby="spotlight-heading"
              className="border-t border-neutral-200 dark:border-neutral-800 pt-8 grid grid-cols-1 lg:grid-cols-12 gap-8"
            >
              <div className="lg:col-span-8 space-y-6">
                <h2
                  id="spotlight-heading"
                  className="font-editorial text-2xl font-bold text-neutral-950 dark:text-white"
                >
                  {lang === 'hi' ? section.titleHi : section.titleEn}
                </h2>
                <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {spotlight.slice(0, section.limit).map((article) => (
                    <article key={article.id} className="py-5 first:pt-0">
                      <Link
                        to={`/news/${article.categorySlug}/${article.slug}`}
                        className="group grid grid-cols-1 sm:grid-cols-12 gap-5 items-start"
                      >
                        <div className="sm:col-span-4 aspect-[4/3] overflow-hidden bg-neutral-200 dark:bg-neutral-900">
                          <EditorialImage
                            src={article.featuredImage}
                            alt={article.imageAlt || article.titleEn}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        </div>
                        <div className="sm:col-span-8 space-y-2">
                          <div className="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                            <span className="font-semibold text-[#b91c1c] dark:text-red-400">
                              {getCategoryLabel(categories, article.categorySlug, lang)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{article.authorName}</span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-data">
                              <Clock className="w-3 h-3" aria-hidden="true" />
                              {article.readTimeMinutes}m
                            </span>
                          </div>
                          <h3 className="font-editorial text-xl font-bold leading-snug text-neutral-950 dark:text-white group-hover:text-[#b91c1c] dark:group-hover:text-red-400 transition-colors">
                            {lang === 'hi' ? article.titleHi : article.titleEn}
                          </h3>
                          <p className="text-sm text-neutral-600 dark:text-neutral-400 line-clamp-2 leading-relaxed">
                            {lang === 'hi' ? article.summaryHi : article.summaryEn}
                          </p>
                        </div>
                      </Link>
                    </article>
                  ))}
                </div>
              </div>

              {/* Right Sidebar: Editor's Picks + Sidebar Ad */}
              <aside className="lg:col-span-4 space-y-8">
                <AdSlot placement="home_sidebar" />
                <div className="border-t border-neutral-200 dark:border-neutral-800 pt-6 space-y-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                    {lang === 'hi' ? 'संपादक की पसंद व विचार' : 'Opinion & Editor’s Picks'}
                  </h3>
                  <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                    {editorsPicks.slice(0, 4).map((pick) => (
                      <article key={pick.id} className="py-3.5 first:pt-0 space-y-1">
                        <Link
                          to={`/news/${pick.categorySlug}/${pick.slug}`}
                          className="font-editorial text-base font-bold leading-snug text-neutral-900 dark:text-neutral-100 hover:text-[#b91c1c] dark:hover:text-red-400 transition-colors block"
                        >
                          {lang === 'hi' ? pick.titleHi : pick.titleEn}
                        </Link>
                        <p className="text-xs text-neutral-500 dark:text-neutral-400">
                          {pick.authorName} · {pick.authorRole}
                        </p>
                      </article>
                    ))}
                  </div>
                </div>
              </aside>
            </section>
          );
        }

        return null;
      })}

      {/* Homepage Bottom Banner */}
      <AdSlot placement="home_bottom_banner" />
    </div>
  );
}
