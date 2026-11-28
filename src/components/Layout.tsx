import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { usePortal } from '../context/PortalContext';
import { resolvePageTheme } from '../lib/page-theme';
import { Header } from './Header';
import { ConsentBanner } from './ConsentBanner';
import { AdSlot } from './AdSlot';

export function Layout({ children }: { children: React.ReactNode }) {
  const { lang, settings, categories, setConsentModalOpen } = usePortal();
  const location = useLocation();

  const isAdminRoute = location.pathname.startsWith('/admin');
  const pageTheme = resolvePageTheme(location.pathname);
  const brandName = lang === 'hi' ? settings.brandNameHi : settings.brandNameEn;

  if (isAdminRoute) {
    return <>{children}</>;
  }

  const regionalCats = categories.filter((c) => c.isRegional);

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
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-4 gap-10">
          <div className="space-y-3">
            <Link to="/" className="font-editorial text-2xl font-bold text-neutral-950 dark:text-white rgb-hover-accent transition-colors">
              {brandName}
            </Link>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
              {lang === 'hi' ? settings.taglineHi : settings.taglineEn}
            </p>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              {settings.officeAddress}
            </p>
            <p className="text-xs font-data text-neutral-600 dark:text-neutral-400">
              {settings.contactEmail} · {settings.editorialPhone}
            </p>
          </div>

          <div>
            <h2 className="text-xs font-bold tracking-wider uppercase rgb-accent-text mb-3">
              {lang === 'hi' ? 'राज्यों के डेस्क' : 'Regional State Desks'}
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

          <div>
            <h2 className="text-xs font-bold tracking-wider uppercase rgb-accent-text mb-3">
              {lang === 'hi' ? 'समाचार अनुभाग' : 'Editorial Sections'}
            </h2>
            <ul className="space-y-2 text-xs text-neutral-600 dark:text-neutral-400">
              <li><Link to="/category/india-news" className="rgb-hover-accent transition-colors">{lang === 'hi' ? 'देश' : 'India News'}</Link></li>
              <li><Link to="/category/world-news" className="rgb-hover-accent transition-colors">{lang === 'hi' ? 'दुनिया' : 'World News'}</Link></li>
              <li><Link to="/category/business-news" className="rgb-hover-accent transition-colors">{lang === 'hi' ? 'बिज़नेस' : 'Business & Markets'}</Link></li>
              <li><Link to="/category/cricket" className="rgb-hover-accent transition-colors">{lang === 'hi' ? 'क्रिकेट' : 'Cricket & Sports'}</Link></li>
              <li><Link to="/category/jobs-employment" className="rgb-hover-accent transition-colors">{lang === 'hi' ? 'नौकरी-रोजगार' : 'Jobs & Railways'}</Link></li>
              <li><Link to="/category/technology" className="rgb-hover-accent transition-colors">{lang === 'hi' ? 'टेक्नोलॉजी' : 'Technology'}</Link></li>
              <li><Link to="/category/opinion" className="rgb-hover-accent transition-colors">{lang === 'hi' ? 'विचार' : 'Opinion & Analysis'}</Link></li>
            </ul>
          </div>

          <div>
            <h2 className="text-xs font-bold tracking-wider uppercase rgb-accent-text mb-3">
              {lang === 'hi' ? 'संपादकीय मानक व नीतियाँ' : 'Editorial Standards & Policies'}
            </h2>
            <ul className="space-y-2 text-xs text-neutral-600 dark:text-neutral-400">
              <li><Link to="/page/about" className="rgb-hover-accent transition-colors">{lang === 'hi' ? 'हमारे बारे में' : 'About Us'}</Link></li>
              <li><Link to="/page/contact" className="rgb-hover-accent transition-colors">{lang === 'hi' ? 'संपर्क करें' : 'Contact Newsroom'}</Link></li>
              <li><Link to="/page/editorial-policy" className="rgb-hover-accent transition-colors">{lang === 'hi' ? 'संपादकीय नीति' : 'Editorial Policy'}</Link></li>
              <li><Link to="/page/corrections-policy" className="rgb-hover-accent transition-colors">{lang === 'hi' ? 'सुधार नीति' : 'Corrections Policy'}</Link></li>
              <li><Link to="/page/privacy-policy" className="rgb-hover-accent transition-colors">{lang === 'hi' ? 'गोपनीयता नीति' : 'Privacy Policy'}</Link></li>
              <li><Link to="/page/terms" className="rgb-hover-accent transition-colors">{lang === 'hi' ? 'नियम व शर्तें' : 'Terms & Conditions'}</Link></li>
              <li><Link to="/page/advertiser-disclosure" className="rgb-hover-accent transition-colors">{lang === 'hi' ? 'विज्ञापन प्रकटीकरण' : 'Advertiser Disclosure'}</Link></li>
              <li><Link to="/advertise" className="font-semibold rgb-accent-text hover:underline">{lang === 'hi' ? 'हमारे साथ विज्ञापन दें' : 'Advertise With Us'}</Link></li>
            </ul>
          </div>
        </div>

        <div className="border-t border-neutral-200 dark:border-neutral-800">
          <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-neutral-500 dark:text-neutral-400">
            <p>© {new Date().getFullYear()} {settings.brandNameEn}. All rights reserved.</p>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => setConsentModalOpen(true)}
                className="rgb-hover-accent transition-colors font-medium"
              >
                {lang === 'hi' ? 'गोपनीयता व विज्ञापन विकल्प' : 'Privacy & Ad Choices'}
              </button>
              <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" className="rgb-hover-accent transition-colors">Sitemap</a>
              <a href="/sitemap-news.xml" target="_blank" rel="noopener noreferrer" className="rgb-hover-accent transition-colors">News Sitemap</a>
              <a href="/robots.txt" target="_blank" rel="noopener noreferrer" className="rgb-hover-accent transition-colors">Robots</a>
              <a href="/api/v1/docs" target="_blank" rel="noopener noreferrer" className="rgb-hover-accent transition-colors">REST API Docs</a>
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
