import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { usePortal } from '../context/PortalContext';
import { useDocumentSeo } from '../hooks/useDocumentSeo';
import { findSitePageBySlug, resolveSitePages } from '../lib/site-pages';

export function InstitutionalPage() {
  const { slug = 'about' } = useParams<{ slug: string }>();
  const { lang, settings } = usePortal();
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    setSubmitted(false);
  }, [slug]);

  const allPages = resolveSitePages(settings);
  const page = findSitePageBySlug(settings, slug);
  const heading = page ? (lang === 'hi' ? page.titleHi : page.titleEn) : 'Page Not Found';
  const subtitle = page ? (lang === 'hi' ? page.subtitleHi : page.subtitleEn) : '';

  useDocumentSeo({
    title: `${heading} | ${settings.brandNameEn}`,
    description:
      page?.seoDescription ||
      `${heading} — ${settings.brandNameEn} newsroom governance and reader documentation.`,
    canonicalPath: `/page/${page?.slug || slug}`,
  });

  const handleTipSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
  };

  if (!page || page.enabled === false) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-6">
        <header className="rgb-page-masthead p-6 sm:p-7 space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider rgb-accent-text">
            {lang === 'hi' ? settings.brandNameHi : settings.brandNameEn}
          </p>
          <h1 className="font-editorial text-3xl font-bold text-neutral-950 dark:text-white">
            {lang === 'hi' ? 'यह पृष्ठ अभी उपलब्ध नहीं है' : 'This page is currently unavailable'}
          </h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            {lang === 'hi'
              ? 'यह जानकारी संपादकीय टीम द्वारा अस्थायी रूप से छिपाई गई है या अपडेट की जा रही है।'
              : 'This page has been temporarily hidden or is being updated by the newsroom team.'}
          </p>
        </header>
        <Link to="/" className="inline-flex items-center text-xs font-semibold rgb-accent-text hover:underline">
          {lang === 'hi' ? '← मुख्य पृष्ठ पर लौटें' : '← Back to Homepage'}
        </Link>
      </div>
    );
  }

  const relatedPages = allPages.filter((p) => p.enabled !== false && p.slug !== page.slug);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <header className="rgb-page-masthead p-6 sm:p-7 space-y-2">
        <p className="text-xs font-bold uppercase tracking-wider rgb-accent-text">
          {lang === 'hi' ? settings.brandNameHi : settings.brandNameEn}
        </p>
        <h1 className="font-editorial text-3xl sm:text-4xl font-bold text-neutral-950 dark:text-white">
          {heading}
        </h1>
        {subtitle && (
          <p className="text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed pt-1">
            {subtitle}
          </p>
        )}
      </header>

      <div className="space-y-6">
        {page.sections.map((sec) => {
          const secHeading = lang === 'hi' ? sec.headingHi || sec.headingEn : sec.headingEn || sec.headingHi;
          const secBody = lang === 'hi' ? sec.bodyHi || sec.bodyEn : sec.bodyEn || sec.bodyHi;
          return (
            <section key={sec.id} className="space-y-2">
              {secHeading && (
                <h2 className="font-editorial text-xl font-bold text-neutral-900 dark:text-neutral-100">
                  {secHeading}
                </h2>
              )}
              <div className="space-y-3 text-sm sm:text-base text-neutral-700 dark:text-neutral-300 leading-relaxed whitespace-pre-line">
                {secBody}
              </div>
            </section>
          );
        })}

        {page.showContactBox !== false && (
          <div className="border rgb-card bg-white dark:bg-[#121722] p-6 space-y-2 text-sm">
            <p className="font-semibold rgb-accent-text">
              {lang === 'hi' ? 'संपादकीय संपर्क विवरण' : 'Editorial Contact Details'}
            </p>
            {settings.officeAddress && (
              <p className="text-neutral-600 dark:text-neutral-400">{settings.officeAddress}</p>
            )}
            <p className="font-data text-xs text-neutral-700 dark:text-neutral-300">
              Email: {settings.contactEmail}
              {settings.editorialPhone ? ` · Desk Phone: ${settings.editorialPhone}` : ''}
            </p>
          </div>
        )}

        {page.showContactForm && (
          <form
            onSubmit={handleTipSubmit}
            className="border rgb-card bg-white dark:bg-[#121722] p-6 space-y-4"
          >
            <h2 className="font-editorial text-xl font-bold text-neutral-950 dark:text-white">
              {lang === 'hi'
                ? page.contactFormHeadingHi || 'सुधार अनुरोध या न्यूज़ टिप भेजें'
                : page.contactFormHeadingEn || 'Submit a Correction or News Tip'}
            </h2>
            {submitted ? (
              <p role="status" className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                {lang === 'hi'
                  ? page.contactSuccessMessageHi ||
                    'धन्यवाद। आपका संदेश हमारे ड्यूटी डेस्क संपादक को भेज दिया गया है।'
                  : page.contactSuccessMessageEn ||
                    'Thank you. Your message has been logged for our duty desk editor.'}
              </p>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    type="text"
                    placeholder={lang === 'hi' ? 'आपका नाम' : 'Your name'}
                    className="h-10 px-3 text-sm bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-200 dark:border-neutral-700 rgb-input-focus"
                  />
                  <input
                    required
                    type="email"
                    placeholder={lang === 'hi' ? 'ईमेल पता' : 'Email address'}
                    className="h-10 px-3 text-sm bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-200 dark:border-neutral-700 rgb-input-focus"
                  />
                </div>
                <textarea
                  required
                  rows={4}
                  placeholder={
                    lang === 'hi'
                      ? 'समाचार सुझाव, सुधार लिंक या पूछताछ लिखें...'
                      : 'Share news tip, correction URL, or inquiry...'
                  }
                  className="w-full p-3 text-sm bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-200 dark:border-neutral-700 rgb-input-focus"
                />
                <button type="submit" className="rgb-accent-bg px-5 py-2.5 text-xs font-semibold">
                  {lang === 'hi' ? 'न्यूज़ रूम को भेजें' : 'Send to Newsroom'}
                </button>
              </>
            )}
          </form>
        )}

        {relatedPages.length > 0 && (
          <nav
            aria-label="Other portal information pages"
            className="pt-6 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-neutral-600 dark:text-neutral-400"
          >
            {relatedPages.map((p) => (
              <Link
                key={p.slug}
                to={`/page/${p.slug}`}
                className="font-medium rgb-hover-accent transition-colors"
              >
                {lang === 'hi' ? p.titleHi : p.titleEn}
              </Link>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}
