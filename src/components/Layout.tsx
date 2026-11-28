import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Menu,
  Moon,
  Radio,
  Search,
  Settings,
  Sun,
  User,
  X,
} from 'lucide-react';
import { usePortal } from '../context/PortalContext';

export function Layout({ children }: { children: React.ReactNode }) {
  const {
    lang,
    setLang,
    theme,
    toggleTheme,
    settings,
    categories,
    breakingNews,
    firebaseUser,
    addSearchHistory,
  } = usePortal();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const navigate = useNavigate();
  const location = useLocation();

  const isAdminRoute = location.pathname.startsWith('/admin');
  const brandName = lang === 'hi' ? settings.brandNameHi : settings.brandNameEn;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchTerm.trim();
    if (!q) {
      navigate('/search');
      return;
    }
    addSearchHistory(q);
    navigate(`/search?q=${encodeURIComponent(q)}`);
    setMobileMenuOpen(false);
  };

  if (isAdminRoute) {
    return <>{children}</>;
  }

  const regionalCats = categories.filter((c) => c.isRegional);
  const topCats = categories;

  return (
    <div className="min-h-screen flex flex-col bg-[#F9F9F8] dark:bg-[#0B0E14] text-[#111318] dark:text-[#F3F4F6]">
      {/* Sticky Top Bar — strict 3-zone contract */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#0F131C]/95 backdrop-blur border-b border-neutral-200 dark:border-neutral-800">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Clean single-line brand wordmark */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="lg:hidden p-2 -ml-2 text-neutral-700 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b91c1c]"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <Link
              to="/"
              className="font-editorial text-xl sm:text-2xl font-bold tracking-tight text-neutral-950 dark:text-white whitespace-nowrap shrink-0"
            >
              {brandName}
            </Link>
          </div>

          {/* Zone 2: 5 concise single-line text nav links */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-7 text-sm font-medium text-neutral-700 dark:text-neutral-300"
          >
            <Link
              to="/category/india-news"
              className="hover:text-[#b91c1c] dark:hover:text-red-400 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {lang === 'hi' ? 'देश' : 'India'}
            </Link>
            <Link
              to="/category/bihar-news"
              className="hover:text-[#b91c1c] dark:hover:text-red-400 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {lang === 'hi' ? 'राज्य' : 'States'}
            </Link>
            <Link
              to="/live"
              className="hover:text-[#b91c1c] dark:hover:text-red-400 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {lang === 'hi' ? 'लाइव कवरेज' : 'Live'}
            </Link>
            <Link
              to="/video"
              className="hover:text-[#b91c1c] dark:hover:text-red-400 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {lang === 'hi' ? 'वीडियो' : 'Videos'}
            </Link>
            <Link
              to="/photos"
              className="hover:text-[#b91c1c] dark:hover:text-red-400 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              {lang === 'hi' ? 'फोटो' : 'Photos'}
            </Link>
          </nav>

          {/* Zone 3: 1 primary action CTA */}
          <div className="flex items-center shrink-0">
            <Link
              to="/live-tv"
              style={{ backgroundColor: settings.accentColor }}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b91c1c]"
            >
              <Radio className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'hi' ? 'लाइव टीवी' : 'Live TV'}</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Non-sticky Editorial Utility & Search Rail */}
      <div className="bg-white dark:bg-[#0F131C] border-b border-neutral-200 dark:border-neutral-800 no-print">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <form onSubmit={handleSearchSubmit} className="relative flex-1 min-w-[200px] max-w-md" role="search">
            <label htmlFor="header-search-input" className="sr-only">
              {lang === 'hi' ? 'खबरें खोजें' : 'Search news, states, videos'}
            </label>
            <input
              id="header-search-input"
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={lang === 'hi' ? 'खबरें, राज्य, क्रिकेट या वीडियो खोजें...' : 'Search news, states, cricket, videos...'}
              className="w-full h-9 pl-3 pr-9 text-sm bg-neutral-100 dark:bg-[#161C29] border border-neutral-200 dark:border-neutral-700 text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-500 focus:outline-none focus:border-[#b91c1c]"
            />
            <button
              type="submit"
              aria-label="Submit search"
              className="absolute right-0 top-0 h-9 w-9 flex items-center justify-center text-neutral-600 dark:text-neutral-300 hover:text-[#b91c1c]"
            >
              <Search className="w-4 h-4" />
            </button>
          </form>

          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            {/* Bilingual Language Switch */}
            <div
              role="group"
              aria-label="Language selector"
              className="inline-flex items-center p-0.5 bg-neutral-100 dark:bg-[#161C29] border border-neutral-200 dark:border-neutral-700"
            >
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  lang === 'en'
                    ? 'bg-white dark:bg-[#232B3D] text-neutral-950 dark:text-white'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang('hi')}
                className={`px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  lang === 'hi'
                    ? 'bg-white dark:bg-[#232B3D] text-neutral-950 dark:text-white'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                हिन्दी
              </button>
            </div>

            {/* Light / Dark Mode Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="h-9 px-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-[#161C29] transition-colors whitespace-nowrap shrink-0"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>

            {/* Reader Account Link */}
            <Link
              to="/account"
              className="h-9 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-[#161C29] transition-colors whitespace-nowrap shrink-0"
            >
              <User className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {firebaseUser
                  ? firebaseUser.displayName?.split(' ')[0] || 'Account'
                  : lang === 'hi'
                    ? 'लॉगिन'
                    : 'Account'}
              </span>
            </Link>

            {/* Editorial CMS Link */}
            <Link
              to="/admin"
              className="h-9 px-3 inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-900 dark:text-neutral-100 bg-neutral-100 dark:bg-[#1A2131] border border-neutral-200 dark:border-neutral-700 hover:border-[#b91c1c] transition-colors whitespace-nowrap shrink-0"
            >
              <Settings className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'hi' ? 'संपादकीय CMS' : 'Newsroom CMS'}</span>
            </Link>
          </div>
        </div>

        {/* Horizontally scrollable Category Strip */}
        <nav
          aria-label="News categories"
          className="border-t border-neutral-100 dark:border-neutral-800/80 overflow-x-auto"
        >
          <div className="max-w-[1320px] mx-auto px-4 sm:px-6 h-10 flex items-center gap-5 text-xs font-medium text-neutral-600 dark:text-neutral-400">
            {topCats.map((cat) => (
              <Link
                key={cat.id}
                to={`/category/${cat.slug}`}
                className={`whitespace-nowrap shrink-0 hover:text-[#b91c1c] dark:hover:text-red-400 transition-colors ${
                  location.pathname === `/category/${cat.slug}`
                    ? 'text-[#b91c1c] dark:text-red-400 font-semibold'
                    : ''
                }`}
              >
                {lang === 'hi' ? cat.nameHi : cat.nameEn}
              </Link>
            ))}
          </div>
        </nav>
      </div>

      {/* Breaking News Ticker */}
      {breakingNews.length > 0 && (
        <div
          aria-label="Breaking News"
          className="bg-[#111318] dark:bg-[#171B26] text-white border-b border-neutral-800 overflow-hidden no-print"
        >
          <div className="max-w-[1320px] mx-auto flex items-stretch">
            <div
              style={{ backgroundColor: settings.accentColor }}
              className="px-3.5 sm:px-4 py-2 text-xs font-bold tracking-wider uppercase whitespace-nowrap shrink-0 flex items-center"
            >
              {lang === 'hi' ? 'ब्रेकिंग न्यूज़' : 'Breaking'}
            </div>
            <div className="relative flex-1 overflow-hidden py-2">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-0 top-0 bottom-0 w-6 bg-gradient-to-r from-[#111318] dark:from-[#171B26] to-transparent z-10"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-[#111318] dark:from-[#171B26] to-transparent z-10"
              />
              <div className="animate-ticker flex items-center gap-10 pl-6 text-xs sm:text-sm">
                {[...breakingNews, ...breakingNews].map((item, idx) => (
                  <Link
                    key={`${item.id}-${idx}`}
                    to={
                      item.articleSlug
                        ? `/news/${item.categorySlug || 'india-news'}/${item.articleSlug}`
                        : '/live'
                    }
                    className="whitespace-nowrap hover:underline text-neutral-100"
                  >
                    {lang === 'hi' ? item.headlineHi : item.headlineEn}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-white dark:bg-[#111622] border-b border-neutral-200 dark:border-neutral-800 px-4 py-5 space-y-5">
          <div className="grid grid-cols-2 gap-2.5 text-sm font-semibold">
            <Link to="/" onClick={() => setMobileMenuOpen(false)} className="py-2 border-b border-neutral-100 dark:border-neutral-800">
              {lang === 'hi' ? 'होमपेज' : 'Front Page'}
            </Link>
            <Link to="/live" onClick={() => setMobileMenuOpen(false)} className="py-2 border-b border-neutral-100 dark:border-neutral-800">
              {lang === 'hi' ? 'लाइव कवरेज' : 'Live Coverage'}
            </Link>
            <Link to="/video" onClick={() => setMobileMenuOpen(false)} className="py-2 border-b border-neutral-100 dark:border-neutral-800">
              {lang === 'hi' ? 'वीडियो और रील्स' : 'Videos & Reels'}
            </Link>
            <Link to="/photos" onClick={() => setMobileMenuOpen(false)} className="py-2 border-b border-neutral-100 dark:border-neutral-800">
              {lang === 'hi' ? 'फोटो स्टोरीज़' : 'Photo Stories'}
            </Link>
          </div>
          <div>
            <p className="text-xs font-semibold text-neutral-500 mb-2">
              {lang === 'hi' ? 'सभी श्रेणियाँ' : 'All Desks & States'}
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-neutral-700 dark:text-neutral-300">
              {categories.map((cat) => (
                <Link
                  key={cat.id}
                  to={`/category/${cat.slug}`}
                  onClick={() => setMobileMenuOpen(false)}
                  className="hover:text-[#b91c1c]"
                >
                  {lang === 'hi' ? cat.nameHi : cat.nameEn}
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Main Content Viewport */}
      <main className="flex-1">{children}</main>

      {/* Editorial Footer */}
      <footer className="mt-16 bg-white dark:bg-[#0F131C] border-t border-neutral-200 dark:border-neutral-800 no-print">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-4 gap-10">
          <div className="space-y-3">
            <Link to="/" className="font-editorial text-2xl font-bold text-neutral-950 dark:text-white">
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
            <h2 className="text-xs font-bold tracking-wider uppercase text-neutral-900 dark:text-neutral-100 mb-3">
              {lang === 'hi' ? 'राज्यों के डेस्क' : 'Regional State Desks'}
            </h2>
            <ul className="space-y-2 text-xs text-neutral-600 dark:text-neutral-400">
              {regionalCats.map((cat) => (
                <li key={cat.id}>
                  <Link to={`/category/${cat.slug}`} className="hover:text-[#b91c1c] dark:hover:text-red-400">
                    {lang === 'hi' ? cat.nameHi : cat.nameEn}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="text-xs font-bold tracking-wider uppercase text-neutral-900 dark:text-neutral-100 mb-3">
              {lang === 'hi' ? 'समाचार अनुभाग' : 'Editorial Sections'}
            </h2>
            <ul className="space-y-2 text-xs text-neutral-600 dark:text-neutral-400">
              <li><Link to="/category/india-news" className="hover:text-[#b91c1c]">{lang === 'hi' ? 'देश' : 'India News'}</Link></li>
              <li><Link to="/category/world-news" className="hover:text-[#b91c1c]">{lang === 'hi' ? 'दुनिया' : 'World News'}</Link></li>
              <li><Link to="/category/business-news" className="hover:text-[#b91c1c]">{lang === 'hi' ? 'बिज़नेस' : 'Business & Markets'}</Link></li>
              <li><Link to="/category/cricket" className="hover:text-[#b91c1c]">{lang === 'hi' ? 'क्रिकेट' : 'Cricket & Sports'}</Link></li>
              <li><Link to="/category/jobs-employment" className="hover:text-[#b91c1c]">{lang === 'hi' ? 'नौकरी-रोजगार' : 'Jobs & Railways'}</Link></li>
              <li><Link to="/category/technology" className="hover:text-[#b91c1c]">{lang === 'hi' ? 'टेक्नोलॉजी' : 'Technology'}</Link></li>
              <li><Link to="/category/opinion" className="hover:text-[#b91c1c]">{lang === 'hi' ? 'विचार' : 'Opinion & Analysis'}</Link></li>
            </ul>
          </div>

          <div>
            <h2 className="text-xs font-bold tracking-wider uppercase text-neutral-900 dark:text-neutral-100 mb-3">
              {lang === 'hi' ? 'संपादकीय मानक व नीतियाँ' : 'Editorial Standards & Policies'}
            </h2>
            <ul className="space-y-2 text-xs text-neutral-600 dark:text-neutral-400">
              <li><Link to="/page/about" className="hover:text-[#b91c1c]">{lang === 'hi' ? 'हमारे बारे में' : 'About Us'}</Link></li>
              <li><Link to="/page/contact" className="hover:text-[#b91c1c]">{lang === 'hi' ? 'संपर्क करें' : 'Contact Newsroom'}</Link></li>
              <li><Link to="/page/editorial-policy" className="hover:text-[#b91c1c]">{lang === 'hi' ? 'संपादकीय नीति' : 'Editorial Policy'}</Link></li>
              <li><Link to="/page/corrections-policy" className="hover:text-[#b91c1c]">{lang === 'hi' ? 'सुधार नीति' : 'Corrections Policy'}</Link></li>
              <li><Link to="/page/privacy-policy" className="hover:text-[#b91c1c]">{lang === 'hi' ? 'गोपनीयता नीति' : 'Privacy Policy'}</Link></li>
              <li><Link to="/page/terms" className="hover:text-[#b91c1c]">{lang === 'hi' ? 'नियम व शर्तें' : 'Terms & Conditions'}</Link></li>
              <li><Link to="/page/advertiser-disclosure" className="hover:text-[#b91c1c]">{lang === 'hi' ? 'विज्ञापन प्रकटीकरण' : 'Advertiser Disclosure'}</Link></li>
            </ul>
          </div>
        </div>

        <div className="border-t border-neutral-200 dark:border-neutral-800">
          <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-neutral-500 dark:text-neutral-400">
            <p>© {new Date().getFullYear()} {settings.brandNameEn}. All rights reserved.</p>
            <div className="flex items-center gap-4">
              <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" className="hover:text-[#b91c1c]">Sitemap</a>
              <a href="/sitemap-news.xml" target="_blank" rel="noopener noreferrer" className="hover:text-[#b91c1c]">News Sitemap</a>
              <a href="/robots.txt" target="_blank" rel="noopener noreferrer" className="hover:text-[#b91c1c]">Robots</a>
              <a href="/api/v1/docs" target="_blank" rel="noopener noreferrer" className="hover:text-[#b91c1c]">REST API Docs</a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
