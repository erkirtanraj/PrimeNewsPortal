import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { usePortal } from '../context/PortalContext';
import { resolvePageTheme } from '../lib/page-theme';
import { isExternalMenuUrl } from '../lib/header-nav';
import { resolveFooterConfig } from '../lib/site-pages';
import { Header } from './Header';
import { ConsentBanner } from './ConsentBanner';
import { AdSlot } from './AdSlot';

export function Layout({ children }: { children: React.ReactNode }) {
  const { lang, settings, categories, setConsentModalOpen } = usePortal();
  const location = useLocation();

  const isAdminRoute = location.pathname.startsWith('/admin');
  const pageTheme = resolvePageTheme(location.pathname);
  const brandName = lang === 'hi' ? settings.brandNameHi : settings.brandNameEn;
  const footer = resolveFooterConfig(settings);

  if (isAdminRoute) {
    return <>{children}</>;
  }

  const regionalCats = categories.filter((c) => c.isRegional);
  const visibleSectionLinks = footer.sectionLinks
    .filter((item) => item.enabled !== false)
    .sort((a, b) => a.order - b.order);
  const visiblePolicyLinks = footer.policyLinks
    .filter((item) => item.enabled !== false)
    .sort((a, b) => a.order - b.order);

  const year = String(new Date().getFullYear());
  const copyrightLine = (lang === 'hi' ? footer.copyrightTextHi : footer.copyrightTextEn).replace(
    /\{year\}/g,
    year
  );

  const socialItems = [
    { key: 'x', label: 'X', url: settings.socialLinks?.x },
    { key: 'facebook', label: 'Facebook', url: settings.socialLinks?.facebook },
    { key: 'youtube', label: 'YouTube', url: settings.socialLinks?.youtube },
    { key: 'whatsapp', label: 'WhatsApp', url: settings.socialLinks?.whatsapp },
  ].filter((s) => Boolean(s.url && s.url.trim()));

  const renderFooterLink = (item: (typeof visibleSectionLinks)[number]) => {
    const label = lang === 'hi' ? item.labelHi || item.labelEn : item.labelEn || item.labelHi;
    const cls = item.highlight
      ? 'font-semibold rgb-accent-text hover:underline'
      : 'rgb-hover-accent transition-colors';
    if (isExternalMenuUrl(item.to) || item.openInNewTab) {
      return (
        <a href={item.to} target="_blank" rel="noopener noreferrer" className={cls}>
          {label}
        </a>
      );
    }
    return (
      <Link to={item.to} className={cls}>
        {label}
      </Link>
    );
  };

  return (
    <div
      data-page-theme={pageTheme.key}
      className="min-h-screen flex flex-col overflow-x-clip rgb-page-canvas text-[#111318] dark:text-[#F3F4F6]"
    >
      <Header />

      {/* Main Content Viewport */}
      <main className="flex-1">{children}</main>

      {/* Editorial Footer */}
      <footer className="mt-16 rgb-footer no-print">
        <div
          className={`max-w-[1320px] mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 gap-10 ${
            footer.showRegionalDesks ? 'md:grid-cols-4' : 'md:grid-cols-3'
          }`}
        >
          <div className="space-y-3">
            <Link
              to="/"
              className="font-editorial text-2xl font-bold text-neutral-950 dark:text-white rgb-hover-accent transition-colors"
            >
              {brandName}
            </Link>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
              {lang === 'hi' ? footer.aboutTextHi : footer.aboutTextEn}
            </p>
            {settings.officeAddress && (
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {settings.officeAddress}
              </p>
            )}
            <p className="text-xs font-data text-neutral-600 dark:text-neutral-400">
              {settings.contactEmail}
              {settings.editorialPhone ? ` · ${settings.editorialPhone}` : ''}
            </p>
            {footer.showSocialLinks && socialItems.length > 0 && (
              <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-semibold text-neutral-600 dark:text-neutral-300">
                {socialItems.map((s) => (
                  <a
                    key={s.key}
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rgb-hover-accent transition-colors"
                  >
                    {s.label}
                  </a>
                ))}
              </div>
            )}
          </div>

          {footer.showRegionalDesks && (
            <div>
              <h2 className="text-xs font-bold tracking-wider uppercase rgb-accent-text mb-3">
                {lang === 'hi' ? footer.regionalHeadingHi : footer.regionalHeadingEn}
              </h2>
              <ul className="space-y-2 text-xs text-neutral-600 dark:text-neutral-400">
                {regionalCats.map((cat) => (
                  <li key={cat.id}>
                    <Link to={`/category/${cat.slug}`} className="rgb-hover-accent transition-colors">
                      {lang === 'hi' ? cat.nameHi : cat.nameEn}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <h2 className="text-xs font-bold tracking-wider uppercase rgb-accent-text mb-3">
              {lang === 'hi' ? footer.sectionsHeadingHi : footer.sectionsHeadingEn}
            </h2>
            <ul className="space-y-2 text-xs text-neutral-600 dark:text-neutral-400">
              {visibleSectionLinks.map((item) => (
                <li key={item.id}>{renderFooterLink(item)}</li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="text-xs font-bold tracking-wider uppercase rgb-accent-text mb-3">
              {lang === 'hi' ? footer.policiesHeadingHi : footer.policiesHeadingEn}
            </h2>
            <ul className="space-y-2 text-xs text-neutral-600 dark:text-neutral-400">
              {visiblePolicyLinks.map((item) => (
                <li key={item.id}>{renderFooterLink(item)}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="border-t border-neutral-200 dark:border-neutral-800">
          <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-neutral-500 dark:text-neutral-400">
            <p>{copyrightLine}</p>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => setConsentModalOpen(true)}
                className="rgb-hover-accent transition-colors font-medium"
              >
                {lang === 'hi' ? 'गोपनीयता व विज्ञापन विकल्प' : 'Privacy & Ad Choices'}
              </button>
              {footer.showUtilityLinks && (
                <>
                  <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" className="rgb-hover-accent transition-colors">Sitemap</a>
                  <a href="/sitemap-news.xml" target="_blank" rel="noopener noreferrer" className="rgb-hover-accent transition-colors">News Sitemap</a>
                  <a href="/robots.txt" target="_blank" rel="noopener noreferrer" className="rgb-hover-accent transition-colors">Robots</a>
                  <a href="/api/v1/docs" target="_blank" rel="noopener noreferrer" className="rgb-hover-accent transition-colors">REST API Docs</a>
                </>
              )}
            </div>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Sticky Ad Slot (<= 64px, dismissible, mobile only) */}
      <AdSlot placement="mobile_bottom_sticky" />

      {/* Privacy & Ad Consent Banner */}
      <ConsentBanner />
    </div>
  );
}
