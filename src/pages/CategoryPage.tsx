import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { usePortal } from '../context/PortalContext';
import { useDocumentSeo } from '../hooks/useDocumentSeo';
import { EditorialImage } from '../components/EditorialImage';
import { AdSlot } from '../components/AdSlot';

export function CategoryPage() {
  const { slug } = useParams<{ slug: string }>();
  const { lang, articles, categories, settings } = usePortal();
  const [page, setPage] = useState(1);
  const perPage = 6;

  const category = categories.find((c) => c.slug === slug);
  const regionalCats = categories.filter((c) => c.isRegional);
  const childCategories = categories.filter((c) => c.parentSlug === slug);

  const filteredArticles = useMemo(() => {
    if (!slug) return articles;
    return articles.filter(
      (a) => a.categorySlug === slug || a.subcategorySlug === slug
    );
  }, [articles, slug]);

  const totalPages = Math.max(1, Math.ceil(filteredArticles.length / perPage));
  const paginated = filteredArticles.slice((page - 1) * perPage, page * perPage);

  const title = category
    ? lang === 'hi'
      ? category.nameHi
      : category.nameEn
    : (slug || 'News').replace(/-/g, ' ');

  const desc = category
    ? lang === 'hi'
      ? category.descriptionHi
      : category.descriptionEn
    : '';

  useDocumentSeo({
    title: `${title} — Latest News & Reports | ${settings.brandNameEn}`,
    description: desc || `Latest verified coverage in ${title}.`,
    canonicalPath: `/category/${slug}`,
  });

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      <header className="rgb-page-masthead p-6 sm:p-7 space-y-3">
        <nav aria-label="Breadcrumb" className="text-xs text-neutral-500 dark:text-neutral-400 flex items-center gap-2">
          <Link to="/" className="rgb-hover-accent transition-colors">{lang === 'hi' ? 'होम' : 'Home'}</Link>
          <span aria-hidden="true">/</span>
          <span className="rgb-accent-text font-semibold">{title}</span>
        </nav>
        <h1 className="font-editorial text-3xl sm:text-4xl font-bold text-neutral-950 dark:text-white">
          {title}
        </h1>
        {desc && (
          <p className="text-sm sm:text-base text-neutral-600 dark:text-neutral-300 max-w-2xl">
            {desc}
          </p>
        )}

        {/* Subcategories or Regional State quick switcher */}
        {(childCategories.length > 0 || category?.isRegional) && (
          <div className="flex flex-wrap items-center gap-2.5 pt-2 text-xs">
            {(childCategories.length > 0 ? childCategories : regionalCats).map((sub) => (
              <Link
                key={sub.id}
                to={`/category/${sub.slug}`}
                className={`px-3 py-1.5 border transition-colors ${
                  sub.slug === slug
                    ? 'rgb-accent-solid border-transparent font-semibold'
                    : 'bg-white/80 dark:bg-[#121722] border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 rgb-hover-accent'
                }`}
              >
                {lang === 'hi' ? sub.nameHi : sub.nameEn}
              </Link>
            ))}
          </div>
        )}
      </header>

      {/* Category Top Banner */}
      <AdSlot placement="category_top_banner" categorySlug={slug} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-8 space-y-8">
          {paginated.length === 0 ? (
            <div className="border rgb-card bg-white dark:bg-[#121722] p-10 text-center space-y-3">
              <p className="font-editorial text-xl font-bold text-neutral-900 dark:text-neutral-100">
                {lang === 'hi' ? 'इस श्रेणी में अभी कोई समाचार प्रकाशित नहीं है' : 'No published stories in this desk yet'}
              </p>
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                {lang === 'hi'
                  ? 'संपादकीय CMS से इस श्रेणी में नई रिपोर्ट प्रकाशित की जा सकती है।'
                  : 'Editors can publish new dispatches directly into this category from the Newsroom CMS.'}
              </p>
              <Link to="/" className="inline-block text-xs font-semibold rgb-accent-text hover:underline">
                {lang === 'hi' ? 'होमपेज देखें' : 'Browse Front Page'}
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {paginated.map((article, idx) => (
                <React.Fragment key={article.id}>
                  <article className="py-6 first:pt-0">
                    <Link
                      to={`/news/${article.categorySlug}/${article.slug}`}
                      className="group grid grid-cols-1 sm:grid-cols-12 gap-6 items-start"
                    >
                      <div className="sm:col-span-5 aspect-[16/10] overflow-hidden bg-neutral-200 dark:bg-neutral-900">
                        <EditorialImage
                          src={article.featuredImage}
                          alt={article.imageAlt || article.titleEn}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </div>
                      <div className="sm:col-span-7 space-y-2">
                        <div className="text-xs text-neutral-500 dark:text-neutral-400 font-data">
                          {article.authorName} · {new Date(article.publishedAt).toLocaleDateString()} · {article.readTimeMinutes} min
                        </div>
                        <h2 className="font-editorial text-xl sm:text-2xl font-bold leading-snug text-neutral-950 dark:text-white group-hover:text-[#b91c1c] dark:group-hover:text-red-400">
                          {lang === 'hi' ? article.titleHi : article.titleEn}
                        </h2>
                        <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed line-clamp-3">
                          {lang === 'hi' ? article.summaryHi : article.summaryEn}
                        </p>
                      </div>
                    </Link>
                  </article>
                  {idx === 1 && (
                    <div className="py-4">
                      <AdSlot placement="category_between_cards" categorySlug={slug} />
                    </div>
                  )}
                </React.Fragment>
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <nav aria-label="Pagination" className="flex items-center justify-between pt-4 border-t border-neutral-200 dark:border-neutral-800">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-4 py-2 text-xs font-semibold border border-neutral-200 dark:border-neutral-700 disabled:opacity-40"
              >
                {lang === 'hi' ? 'पिछला' : 'Previous'}
              </button>
              <span className="text-xs font-data text-neutral-500">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-4 py-2 text-xs font-semibold border border-neutral-200 dark:border-neutral-700 disabled:opacity-40"
              >
                {lang === 'hi' ? 'अगला' : 'Next'}
              </button>
            </nav>
          )}

          {/* Category Footer Banner */}
          <AdSlot placement="category_footer" categorySlug={slug} />
        </div>

        <aside className="lg:col-span-4 space-y-8">
          <AdSlot placement="category_sidebar" categorySlug={slug} />
          <div className="border-t border-neutral-200 dark:border-neutral-800 pt-5 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
              {lang === 'hi' ? 'अन्य श्रेणियाँ' : 'Explore All Desks'}
            </h2>
            <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-neutral-700 dark:text-neutral-300">
              {categories.map((c) => (
                <Link key={c.id} to={`/category/${c.slug}`} className="hover:text-[#b91c1c] hover:underline">
                  {lang === 'hi' ? c.nameHi : c.nameEn}
                </Link>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
