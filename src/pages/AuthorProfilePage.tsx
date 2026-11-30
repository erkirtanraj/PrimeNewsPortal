import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  Clock,
  Eye,
  Mail,
  MapPin,
  Share2,
  UserCheck,
} from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { useDocumentSeo } from '../hooks/useDocumentSeo';
import { DEFAULT_AUTHORS } from '../data/seedData';
import {
  buildAuthorProfileJsonLd,
  buildBreadcrumbJsonLd,
  findAuthorBySlug,
  getCategoryLabel,
} from '../lib/editorial';
import { EditorialImage } from '../components/EditorialImage';
import { AdSlot } from '../components/AdSlot';
import type { Article, AuthorProfile } from '../types/news';

function getAuthorInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AuthorProfilePage() {
  const { slug } = useParams<{ slug: string }>();
  const { lang, articles, categories, settings } = usePortal();

  const initialResolved = useMemo(
    () => (slug ? findAuthorBySlug(slug, articles, DEFAULT_AUTHORS) : null),
    [slug, articles]
  );

  const [author, setAuthor] = useState<AuthorProfile | null>(() => initialResolved?.author ?? null);
  const [authoredArticles, setAuthoredArticles] = useState<Article[]>(
    () => initialResolved?.articles ?? []
  );
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [loading, setLoading] = useState<boolean>(() => !initialResolved);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setNotFound(false);
    setActiveCategory('all');

    if (initialResolved) {
      setAuthor(initialResolved.author);
      setAuthoredArticles(initialResolved.articles);
      setLoading(false);
    } else {
      setLoading(true);
    }

    fetch(`/api/v1/authors/${encodeURIComponent(slug)}`)
      .then((res) => {
        if (!res.ok) throw new Error('Author not found');
        return res.json();
      })
      .then((payload) => {
        if (cancelled) return;
        if (payload.author) {
          setAuthor(payload.author);
          setAuthoredArticles(Array.isArray(payload.articles) ? payload.articles : []);
          setLoading(false);
        } else {
          throw new Error('Malformed payload');
        }
      })
      .catch(() => {
        if (cancelled) return;
        const resolved = findAuthorBySlug(slug, articles, DEFAULT_AUTHORS);
        if (resolved) {
          setAuthor(resolved.author);
          setAuthoredArticles(resolved.articles);
          setLoading(false);
        } else {
          setAuthor(null);
          setAuthoredArticles([]);
          setLoading(false);
          setNotFound(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [slug, articles, initialResolved]);

  const roleText = author ? (lang === 'hi' ? author.roleHi : author.roleEn) : '';
  const bioText = author ? (lang === 'hi' ? author.bioHi : author.bioEn) : '';

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const art of authoredArticles) {
      map.set(art.categorySlug, (map.get(art.categorySlug) || 0) + 1);
    }
    return Array.from(map.entries());
  }, [authoredArticles]);

  const filteredArticles = useMemo(() => {
    if (activeCategory === 'all') return authoredArticles;
    return authoredArticles.filter((art) => art.categorySlug === activeCategory);
  }, [authoredArticles, activeCategory]);

  const totalViews = useMemo(
    () => authoredArticles.reduce((sum, art) => sum + (art.views || 0), 0),
    [authoredArticles]
  );

  const jsonLd = useMemo(() => {
    if (!author || typeof window === 'undefined') return undefined;
    return [
      buildAuthorProfileJsonLd(author, window.location.origin, lang),
      buildBreadcrumbJsonLd(
        [
          { name: lang === 'hi' ? 'होम' : 'Home', path: '/' },
          { name: author.name, path: `/author/${author.slug}` },
        ],
        window.location.origin
      ),
    ];
  }, [author, lang]);

  useDocumentSeo({
    title: author
      ? `${author.name} — ${roleText} | ${settings.brandNameEn}`
      : `${lang === 'hi' ? 'संवाददाता प्रोफ़ाइल' : 'Contributor Profile'} | ${settings.brandNameEn}`,
    description: bioText || settings.taglineEn,
    canonicalPath: author ? `/author/${author.slug}` : undefined,
    jsonLd,
  });

  if (loading && !author) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <p className="text-sm text-neutral-500 dark:text-neutral-400">
          {lang === 'hi' ? 'संवाददाता प्रोफ़ाइल लोड हो रही है…' : 'Loading contributor profile…'}
        </p>
      </div>
    );
  }

  if (notFound || !author) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-editorial text-3xl font-bold text-neutral-950 dark:text-white">
          {lang === 'hi' ? 'संवाददाता प्रोफ़ाइल उपलब्ध नहीं है' : 'Contributor profile not found'}
        </h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          {lang === 'hi'
            ? 'यह लेखक लिंक उपलब्ध नहीं है या बदल दिया गया है।'
            : 'This contributor page could not be found in our newsroom directory.'}
        </p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#b91c1c]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          {lang === 'hi' ? 'होमपेज पर लौटें' : 'Return to Front Page'}
        </Link>
      </div>
    );
  }

  const trendingSidebar = [...articles]
    .filter((a) => a.status === 'published')
    .sort((a, b) => b.views - a.views)
    .slice(0, 5);

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400"
      >
        <Link to="/" className="rgb-hover-accent transition-colors">
          {lang === 'hi' ? 'होम' : 'Home'}
        </Link>
        <span aria-hidden="true">/</span>
        <span>{lang === 'hi' ? 'संपादकीय टीम' : 'Contributors'}</span>
        <span aria-hidden="true">/</span>
        <span className="font-medium text-neutral-800 dark:text-neutral-200">{author.name}</span>
      </nav>

      {/* Contributor Masthead */}
      <header className="rgb-page-masthead p-6 sm:p-8 border border-neutral-200 dark:border-neutral-800">
        <div className="flex flex-col md:flex-row md:items-start gap-6">
          <div className="shrink-0">
            {author.avatarUrl ? (
              <EditorialImage
                src={author.avatarUrl}
                alt={author.name}
                className="w-24 h-24 object-cover border-2 border-[#b91c1c]"
              />
            ) : (
              <div
                aria-hidden="true"
                className="w-24 h-24 bg-[#b91c1c] text-white font-editorial text-3xl font-bold flex items-center justify-center border-2 border-neutral-900 dark:border-neutral-200"
              >
                {getAuthorInitials(author.name)}
              </div>
            )}
          </div>

          <div className="flex-1 space-y-3 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 font-bold uppercase tracking-wider text-[#b91c1c] dark:text-red-400">
                <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                {lang === 'hi' ? 'सत्यापित न्यूज़ रूम संवाददाता' : 'Verified Newsroom Contributor'}
              </span>
              {author.location && (
                <>
                  <span aria-hidden="true" className="text-neutral-400">·</span>
                  <span className="inline-flex items-center gap-1 text-neutral-600 dark:text-neutral-400">
                    <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                    {author.location}
                  </span>
                </>
              )}
            </div>

            <div>
              <h1 className="font-editorial text-3xl sm:text-4xl font-bold text-neutral-950 dark:text-white">
                {author.name}
              </h1>
              <p className="text-sm font-semibold text-neutral-700 dark:text-neutral-300 mt-1">
                {roleText}
              </p>
            </div>

            <p className="text-sm sm:text-base text-neutral-700 dark:text-neutral-300 leading-relaxed max-w-3xl">
              {bioText}
            </p>

            {author.expertise && author.expertise.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                <span className="font-bold uppercase tracking-wider text-neutral-500">
                  {lang === 'hi' ? 'प्रमुख बीट:' : 'Beats:'}
                </span>
                {author.expertise.map((topic, idx) => (
                  <span key={topic} className="inline-flex items-center gap-2">
                    <Link
                      to={`/search?q=${encodeURIComponent(topic)}`}
                      className="font-medium text-neutral-800 dark:text-neutral-200 hover:text-[#b91c1c] dark:hover:text-red-400 hover:underline"
                    >
                      {topic}
                    </Link>
                    {idx < author.expertise.length - 1 && (
                      <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-700">·</span>
                    )}
                  </span>
                ))}
              </div>
            )}

            {/* Stats & Contact Row */}
            <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-6 text-xs">
                <div className="inline-flex items-center gap-1.5 text-neutral-700 dark:text-neutral-300">
                  <BookOpen className="w-4 h-4 text-[#b91c1c]" aria-hidden="true" />
                  <span className="font-data font-bold text-sm text-neutral-950 dark:text-white">
                    {authoredArticles.length}
                  </span>
                  <span>{lang === 'hi' ? 'प्रकाशित रिपोर्ट' : 'Published Reports'}</span>
                </div>
                <div className="inline-flex items-center gap-1.5 text-neutral-700 dark:text-neutral-300">
                  <Eye className="w-4 h-4 text-[#b91c1c]" aria-hidden="true" />
                  <span className="font-data font-bold text-sm text-neutral-950 dark:text-white tabular-nums">
                    {totalViews.toLocaleString()}
                  </span>
                  <span>{lang === 'hi' ? 'कुल पाठक व्यूज़' : 'Total Readership Views'}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs">
                {author.email && (
                  <a
                    href={`mailto:${author.email}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-neutral-300 dark:border-neutral-700 font-semibold text-neutral-800 dark:text-neutral-200 hover:border-[#b91c1c] transition-colors"
                  >
                    <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                    {lang === 'hi' ? 'संपर्क करें' : 'Editorial Tip'}
                  </a>
                )}
                {author.socials?.x && (
                  <a
                    href={author.socials.x}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-neutral-300 dark:border-neutral-700 font-semibold text-neutral-800 dark:text-neutral-200 hover:border-[#b91c1c] transition-colors"
                  >
                    <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                    X / Twitter
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content + Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <section aria-labelledby="author-articles-heading" className="lg:col-span-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-3">
            <h2
              id="author-articles-heading"
              className="font-editorial text-2xl font-bold text-neutral-950 dark:text-white"
            >
              {lang === 'hi'
                ? `${author.name} की प्रकाशित खबरें`
                : `Reporting by ${author.name}`}
            </h2>

            {categoryCounts.length > 1 && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setActiveCategory('all')}
                  className={`px-3 py-1 border font-semibold transition-colors ${
                    activeCategory === 'all'
                      ? 'bg-[#b91c1c] text-white border-[#b91c1c]'
                      : 'border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:border-[#b91c1c]'
                  }`}
                >
                  {lang === 'hi' ? 'सभी' : 'All'} ({authoredArticles.length})
                </button>
                {categoryCounts.map(([catSlug, count]) => (
                  <button
                    key={catSlug}
                    type="button"
                    onClick={() => setActiveCategory(catSlug)}
                    className={`px-3 py-1 border font-semibold transition-colors ${
                      activeCategory === catSlug
                        ? 'bg-[#b91c1c] text-white border-[#b91c1c]'
                        : 'border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:border-[#b91c1c]'
                    }`}
                  >
                    {getCategoryLabel(categories, catSlug, lang)} ({count})
                  </button>
                ))}
              </div>
            )}
          </div>

          {filteredArticles.length === 0 ? (
            <div className="border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121722] p-8 text-center text-sm text-neutral-600 dark:text-neutral-400">
              {lang === 'hi'
                ? 'इस श्रेणी में अभी कोई प्रकाशित समाचार उपलब्ध नहीं है।'
                : 'No published reports found in this section yet.'}
            </div>
          ) : (
            <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {filteredArticles.map((art) => {
                const artTitle = lang === 'hi' ? art.titleHi : art.titleEn;
                const artSummary = lang === 'hi' ? art.summaryHi : art.summaryEn;
                return (
                  <article
                    key={art.id}
                    className="py-6 first:pt-0 grid grid-cols-1 sm:grid-cols-12 gap-5 group"
                  >
                    <Link
                      to={`/news/${art.categorySlug}/${art.slug}`}
                      className="sm:col-span-4 aspect-[16/10] overflow-hidden bg-neutral-200 dark:bg-neutral-900 block"
                    >
                      <EditorialImage
                        src={art.featuredImage}
                        alt={art.imageAlt || artTitle}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    </Link>

                    <div className="sm:col-span-8 flex flex-col justify-between space-y-2.5">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                          <Link
                            to={`/category/${art.categorySlug}`}
                            className="font-bold text-[#b91c1c] dark:text-red-400 hover:underline"
                          >
                            {getCategoryLabel(categories, art.categorySlug, lang)}
                          </Link>
                          <span aria-hidden="true">·</span>
                          <time dateTime={art.publishedAt} className="font-data">
                            {new Date(art.publishedAt).toLocaleDateString(
                              lang === 'hi' ? 'hi-IN' : 'en-IN',
                              { dateStyle: 'medium' }
                            )}
                          </time>
                        </div>

                        <Link to={`/news/${art.categorySlug}/${art.slug}`} className="block">
                          <h3 className="font-editorial text-xl font-bold leading-snug text-neutral-950 dark:text-white group-hover:text-[#b91c1c] dark:group-hover:text-red-400 transition-colors">
                            {artTitle}
                          </h3>
                        </Link>

                        <p className="text-sm text-neutral-600 dark:text-neutral-400 line-clamp-2 leading-relaxed">
                          {artSummary}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-4 text-xs text-neutral-500 dark:text-neutral-400">
                        <span className="inline-flex items-center gap-1 font-data">
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          {art.readTimeMinutes} {lang === 'hi' ? 'मिनट पढ़ें' : 'min read'}
                        </span>
                        <span className="font-data tabular-nums">
                          {(art.views ?? 0).toLocaleString()} {lang === 'hi' ? 'व्यूज़' : 'views'}
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <aside className="lg:col-span-4 space-y-8">
          <AdSlot placement="category_sidebar" />

          <div className="border-t border-neutral-200 dark:border-neutral-800 pt-5 space-y-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
              {lang === 'hi' ? 'अभी ट्रेंडिंग' : 'Trending Across Livenow24x7.com'}
            </h2>
            <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {trendingSidebar.map((item, idx) => (
                <Link
                  key={item.id}
                  to={`/news/${item.categorySlug}/${item.slug}`}
                  className="py-3 first:pt-0 flex items-start gap-3 group"
                >
                  <span className="font-data text-sm font-semibold text-[#b91c1c] dark:text-red-400">
                    0{idx + 1}.
                  </span>
                  <span className="font-editorial text-sm font-bold leading-snug text-neutral-900 dark:text-neutral-100 group-hover:text-[#b91c1c] dark:group-hover:text-red-400">
                    {lang === 'hi' ? item.titleHi : item.titleEn}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
