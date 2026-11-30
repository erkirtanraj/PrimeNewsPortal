import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Menu,
  Moon,
  Newspaper,
  Radio,
  Search,
  Settings,
  Sun,
  Tv,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import {
  formatIstDateTime,
  getTabLabel,
  isExternalMenuUrl,
  isHeaderTabActive,
  resolveHeaderNavTabs,
  resolveTopNetworkLinks,
  resolveTrendingTopicTabs,
} from '../lib/header-nav';

export function Header() {
  const {
    lang,
    setLang,
    theme,
    toggleTheme,
    settings,
    categories,
    breakingNews,
    trendingSearches,
    firebaseUser,
    addSearchHistory,
  } = usePortal();

  const navigate = useNavigate();
  const location = useLocation();

  const [nowIst, setNowIst] = useState(() => formatIstDateTime(new Date()));
  const [megaMenuOpen, setMegaMenuOpen] = useState(false);
  const [networkMoreOpen, setNetworkMoreOpen] = useState(false);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const [editionOpen, setEditionOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [breakingDismissed, setBreakingDismissed] = useState(false);
  const [isSpeakingRadio, setIsSpeakingRadio] = useState(false);

  const networkRef = useRef<HTMLDivElement | null>(null);
  const navBarRef = useRef<HTMLElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const topicsScrollRef = useRef<HTMLDivElement | null>(null);

  // Live IST clock updating every 30s
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowIst(formatIstDateTime(new Date()));
    }, 30000);
    return () => window.clearInterval(id);
  }, []);

  // Close all open popovers on route change
  useEffect(() => {
    setMegaMenuOpen(false);
    setNetworkMoreOpen(false);
    setOpenDropdownId(null);
    setEditionOpen(false);
    setAlertsOpen(false);
    setSearchOpen(false);
  }, [location.pathname, location.search]);

  // Close popovers on outside click or Escape key
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const inNetwork = networkRef.current?.contains(target);
      const inNav = navBarRef.current?.contains(target);
      if (!inNetwork && !inNav) {
        setNetworkMoreOpen(false);
        setOpenDropdownId(null);
        setEditionOpen(false);
        setAlertsOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMegaMenuOpen(false);
        setNetworkMoreOpen(false);
        setOpenDropdownId(null);
        setEditionOpen(false);
        setAlertsOpen(false);
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  // Focus search input when expanded
  useEffect(() => {
    if (searchOpen) {
      window.setTimeout(() => searchInputRef.current?.focus(), 40);
    }
  }, [searchOpen]);

  // Cleanup speech synthesis on unmount
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const networkLinks = useMemo(
    () =>
      resolveTopNetworkLinks(
        settings.brandNameEn,
        settings.brandNameHi,
        settings.navigationMenus?.topNetworkMenu
      ),
    [settings.brandNameEn, settings.brandNameHi, settings.navigationMenus?.topNetworkMenu]
  );

  const navTabs = useMemo(
    () => resolveHeaderNavTabs(categories, settings.navigationMenus?.headerMenu),
    [categories, settings.navigationMenus?.headerMenu]
  );

  const topicTabs = useMemo(
    () => resolveTrendingTopicTabs(trendingSearches, settings.navigationMenus?.trendingTopicsMenu),
    [trendingSearches, settings.navigationMenus?.trendingTopicsMenu]
  );

  const regionalCats = useMemo(
    () => categories.filter((c) => c.isRegional),
    [categories]
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchTerm.trim();
    if (!q) {
      navigate('/search');
      setSearchOpen(false);
      return;
    }
    addSearchHistory(q);
    navigate(`/search?q=${encodeURIComponent(q)}`);
    setSearchOpen(false);
  };

  const scrollTopics = (direction: 'left' | 'right') => {
    const el = topicsScrollRef.current;
    if (!el) return;
    el.scrollBy({
      left: direction === 'left' ? -280 : 280,
      behavior: 'smooth',
    });
  };

  const toggleRadioBulletin = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      navigate('/live');
      return;
    }
    if (isSpeakingRadio) {
      window.speechSynthesis.cancel();
      setIsSpeakingRadio(false);
      return;
    }
    const headlines = breakingNews
      .slice(0, 3)
      .map((item) => (lang === 'hi' ? item.headlineHi : item.headlineEn))
      .join('. ');
    const text =
      headlines ||
      (lang === 'hi'
        ? `${settings.brandNameHi} लाइव समाचार बुलेटिन में आपका स्वागत है।`
        : `Welcome to ${settings.brandNameEn} live news audio bulletin.`);
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
    utterance.rate = 0.98;
    utterance.onend = () => setIsSpeakingRadio(false);
    utterance.onerror = () => setIsSpeakingRadio(false);
    setIsSpeakingRadio(true);
    window.speechSynthesis.speak(utterance);
  };

  const rawBrand = (lang === 'hi' ? settings.brandNameHi : settings.brandNameEn).trim() || 'Livenow24x7.com';
  let brandTopWord = rawBrand;
  let brandBottomWord = '';
  if (rawBrand.includes(' ')) {
    const parts = rawBrand.split(/\s+/);
    brandTopWord = parts[0];
    brandBottomWord = parts.slice(1).join(' ');
  } else {
    const alphaNumMatch = rawBrand.match(/^([A-Za-z]+)(\d.*)$/);
    if (alphaNumMatch) {
      brandTopWord = alphaNumMatch[1];
      brandBottomWord = alphaNumMatch[2];
    } else if (rawBrand.includes('.')) {
      const dotIdx = rawBrand.lastIndexOf('.');
      brandTopWord = rawBrand.slice(0, dotIdx);
      brandBottomWord = rawBrand.slice(dotIdx);
    }
  }

  return (
    <>
      {/* 3px Chromatic RGB Spectrum Rail */}
      <div aria-hidden="true" className="rgb-spectrum-rail no-print" />

      {/* TIER 1: Top Utility & Network Strip (non-sticky for <=15% mobile sticky compliance) */}
      <div ref={networkRef} className="rgb-network-bar relative z-[45] no-print">
        <div className="max-w-[1360px] mx-auto pl-4 sm:pl-6 pr-0 sm:pr-6 h-10 flex items-center justify-between gap-4">
          {/* Live IST Date & Time */}
          <div className="font-data text-[11px] sm:text-xs text-neutral-600 dark:text-neutral-300 whitespace-nowrap shrink-0 tabular-nums">
            {nowIst}
          </div>

          {/* Horizontal Network / Desk Links */}
          <nav
            aria-label="Network and editions"
            className="hidden xl:flex items-center gap-4 text-xs font-semibold text-neutral-500 dark:text-neutral-400 overflow-x-auto scrollbar-none flex-1 min-w-0 justify-center"
          >
            {networkLinks.map((item) => {
              const external = isExternalMenuUrl(item.to) || item.openInNewTab;
              const active =
                !isExternalMenuUrl(item.to) &&
                (item.to === '/'
                  ? location.pathname === '/'
                  : location.pathname.startsWith(item.to));
              const cls = `whitespace-nowrap shrink-0 transition-colors ${
                item.isBrand || active
                  ? 'text-neutral-950 dark:text-white font-bold'
                  : 'hover:text-neutral-950 dark:hover:text-white'
              }`;
              return external ? (
                <a
                  key={item.id}
                  href={item.to}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cls}
                >
                  {getTabLabel(item, lang)}
                </a>
              ) : (
                <Link key={item.id} to={item.to} className={cls}>
                  {getTabLabel(item, lang)}
                </Link>
              );
            })}
          </nav>

          {/* Right: More Network Chevron + Crimson/RGB Sign In CTA */}
          <div className="flex items-center h-full shrink-0">
            <div className="relative hidden md:flex items-center h-full">
              <button
                type="button"
                onClick={() => {
                  setNetworkMoreOpen((v) => !v);
                  setOpenDropdownId(null);
                  setEditionOpen(false);
                  setAlertsOpen(false);
                }}
                aria-label={lang === 'hi' ? 'अन्य डेस्क और सेवाएँ' : 'More network desks'}
                aria-expanded={networkMoreOpen}
                className="h-full px-2.5 bg-neutral-100 dark:bg-[#192234] hover:bg-neutral-200 dark:hover:bg-[#232F46] text-neutral-700 dark:text-neutral-200 flex items-center justify-center transition-colors border-x border-neutral-200/80 dark:border-neutral-700/80"
              >
                <ChevronDown
                  className={`w-4 h-4 transition-transform ${networkMoreOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {networkMoreOpen && (
                <div className="absolute right-0 top-full mt-1 w-72 bg-white dark:bg-[#121826] border border-neutral-200 dark:border-neutral-700 shadow-xl p-4 z-50">
                  <p className="text-[11px] font-bold uppercase tracking-wider rgb-accent-text mb-2.5">
                    {lang === 'hi' ? 'सभी डेस्क व नेटवर्क' : 'All Desks & Bureaus'}
                  </p>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                    {categories.slice(0, 14).map((cat) => (
                      <Link
                        key={cat.id}
                        to={`/category/${cat.slug}`}
                        className="py-1 text-neutral-700 dark:text-neutral-300 rgb-hover-accent truncate"
                      >
                        {lang === 'hi' ? cat.nameHi : cat.nameEn}
                      </Link>
                    ))}
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-xs">
                    <Link to="/admin" className="inline-flex items-center gap-1.5 font-semibold rgb-accent-text hover:underline">
                      <Settings className="w-3.5 h-3.5" />
                      <span>{lang === 'hi' ? 'संपादकीय CMS' : 'Newsroom CMS'}</span>
                    </Link>
                    <Link to="/page/about" className="text-neutral-500 hover:underline">
                      {lang === 'hi' ? 'हमारे बारे में' : 'About'}
                    </Link>
                  </div>
                </div>
              )}
            </div>

            <Link
              to="/account"
              className="rgb-signin-cta h-full px-4 sm:px-5 inline-flex items-center gap-2 text-xs sm:text-[13px] font-bold whitespace-nowrap shrink-0"
            >
              <span>
                {firebaseUser
                  ? firebaseUser.displayName?.split(' ')[0] || 'Account'
                  : lang === 'hi'
                    ? 'साइन इन'
                    : 'Sign In'}
              </span>
              <User className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>

      {/* TIER 2: Sticky Broadcast Navy/RGB Primary Navigation Bar */}
      <header ref={navBarRef} className="sticky top-0 z-40 rgb-broadcast-bar text-white no-print">
        <div className="max-w-[1360px] mx-auto px-3 sm:px-6 h-[56px] flex items-center justify-between gap-3 lg:gap-5">
          {/* Left: Hamburger Button + Overhanging Broadcast Crest */}
          <div className="flex items-center gap-2.5 sm:gap-4 shrink-0">
            <button
              type="button"
              onClick={() => {
                setMegaMenuOpen((v) => !v);
                setOpenDropdownId(null);
                setEditionOpen(false);
                setAlertsOpen(false);
              }}
              aria-label={megaMenuOpen ? 'Close sections menu' : 'Open sections menu'}
              aria-expanded={megaMenuOpen}
              className="w-9 h-9 inline-flex items-center justify-center text-white/95 hover:text-white hover:bg-white/10 rounded transition-colors focus-visible:outline-2 focus-visible:outline-white"
            >
              {megaMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <Link
              to="/"
              aria-label={lang === 'hi' ? settings.brandNameHi : settings.brandNameEn}
              className="rgb-brand-crest relative z-10 -my-2 sm:-my-3 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-md inline-flex flex-col items-center justify-center leading-none shrink-0"
            >
              <span className="rgb-brand-crest-inner font-editorial font-extrabold text-[13px] sm:text-[16px] tracking-tight text-white whitespace-nowrap drop-shadow-xs">
                {brandTopWord}
              </span>
              {brandBottomWord && (
                <span className="rgb-brand-crest-inner font-editorial font-black text-[11px] sm:text-[13px] tracking-tight text-amber-200 whitespace-nowrap -mt-0.5 drop-shadow-xs">
                  {brandBottomWord}
                </span>
              )}
            </Link>
          </div>

          {/* Center: Primary Broadcast Nav Tabs (with Gold Specials, Dropdowns & Auto More) */}
          <nav
            aria-label="Primary navigation"
            className={`hidden lg:flex items-center h-full flex-1 min-w-0 pl-1 ${
              navTabs.length >= 8 ? 'gap-2.5 xl:gap-3.5' : 'gap-4 xl:gap-5'
            }`}
          >
            {navTabs.slice(0, 8).map((tab) => {
              const active = isHeaderTabActive(tab, location.pathname);
              const hasDropdown = Boolean(tab.children && tab.children.length > 0);
              const isOpen = openDropdownId === tab.id;
              const tabExternal = isExternalMenuUrl(tab.to) || tab.openInNewTab;
              const sizeCls = navTabs.length >= 8 ? 'text-[13px] xl:text-[14px]' : 'text-[14px] xl:text-[15px]';
              const tabLinkCls = `h-full inline-flex items-center ${sizeCls} font-bold whitespace-nowrap transition-colors ${
                active
                  ? 'rgb-broadcast-tab-active'
                  : tab.highlightGold
                    ? 'text-[#FACC15] hover:text-yellow-200'
                    : 'text-white/95 hover:text-white'
              }`;

              return (
                <div
                  key={tab.id}
                  className="relative h-full flex items-center shrink-0"
                >
                  {hasDropdown ? (
                    <div className={`h-full inline-flex items-center gap-0.5 ${active ? 'rgb-broadcast-tab-active' : ''}`}>
                      {tabExternal ? (
                        <a
                          href={tab.to}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`h-full inline-flex items-center ${sizeCls} font-bold whitespace-nowrap transition-colors ${
                            tab.highlightGold ? 'text-[#FACC15] hover:text-yellow-200' : 'text-white/95 hover:text-white'
                          }`}
                        >
                          {getTabLabel(tab, lang)}
                        </a>
                      ) : (
                        <Link
                          to={tab.to}
                          className={`h-full inline-flex items-center ${sizeCls} font-bold whitespace-nowrap transition-colors ${
                            tab.highlightGold ? 'text-[#FACC15] hover:text-yellow-200' : 'text-white/95 hover:text-white'
                          }`}
                        >
                          {getTabLabel(tab, lang)}
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setOpenDropdownId((prev) => (prev === tab.id ? null : tab.id));
                          setEditionOpen(false);
                          setAlertsOpen(false);
                          setNetworkMoreOpen(false);
                        }}
                        aria-label={`${getTabLabel(tab, lang)} sub-sections`}
                        aria-expanded={isOpen}
                        className="p-0.5 text-white/80 hover:text-white transition-colors"
                      >
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                        />
                      </button>
                    </div>
                  ) : tabExternal ? (
                    <a
                      href={tab.to}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={tabLinkCls}
                    >
                      {getTabLabel(tab, lang)}
                    </a>
                  ) : (
                    <Link to={tab.to} className={tabLinkCls}>
                      {getTabLabel(tab, lang)}
                    </Link>
                  )}

                  {hasDropdown && isOpen && (
                    <div
                      role="menu"
                      className="absolute left-0 top-full mt-0 w-60 bg-white dark:bg-[#121826] text-neutral-900 dark:text-neutral-100 border border-neutral-200 dark:border-neutral-700 shadow-2xl py-2 z-50"
                    >
                      {tab.children!.map((child, childIdx) => {
                        const childActive = !isExternalMenuUrl(child.to) && location.pathname === child.to;
                        const childExternal = isExternalMenuUrl(child.to) || child.openInNewTab;
                        const childCls = `block px-4 py-2 text-xs font-semibold transition-colors ${
                          childActive
                            ? 'rgb-accent-text bg-neutral-50 dark:bg-[#1A2234]'
                            : 'text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-[#1A2234] rgb-hover-accent'
                        }`;
                        return childExternal ? (
                          <a
                            key={child.id || `${child.to}-${childIdx}`}
                            href={child.to}
                            target="_blank"
                            rel="noopener noreferrer"
                            role="menuitem"
                            className={childCls}
                          >
                            {getTabLabel(child, lang)}
                          </a>
                        ) : (
                          <Link
                            key={child.id || `${child.to}-${childIdx}`}
                            to={child.to}
                            role="menuitem"
                            className={childCls}
                          >
                            {getTabLabel(child, lang)}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}

            {navTabs.length > 8 && (
              <div className="relative h-full flex items-center shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setOpenDropdownId((prev) => (prev === '__more__' ? null : '__more__'));
                    setEditionOpen(false);
                    setAlertsOpen(false);
                    setNetworkMoreOpen(false);
                  }}
                  aria-expanded={openDropdownId === '__more__'}
                  className="h-full inline-flex items-center gap-0.5 text-[13px] xl:text-[14px] font-bold text-white/95 hover:text-white whitespace-nowrap transition-colors"
                >
                  <span>{lang === 'hi' ? 'अन्य' : 'More'}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${openDropdownId === '__more__' ? 'rotate-180' : ''}`}
                  />
                </button>
                {openDropdownId === '__more__' && (
                  <div
                    role="menu"
                    className="absolute right-0 top-full mt-0 w-56 bg-white dark:bg-[#121826] text-neutral-900 dark:text-neutral-100 border border-neutral-200 dark:border-neutral-700 shadow-2xl py-2 z-50"
                  >
                    {navTabs.slice(8).map((extraTab) => {
                      const extraExternal = isExternalMenuUrl(extraTab.to) || extraTab.openInNewTab;
                      const extraCls =
                        'block px-4 py-2 text-xs font-semibold text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-[#1A2234] rgb-hover-accent';
                      return extraExternal ? (
                        <a
                          key={extraTab.id}
                          href={extraTab.to}
                          target="_blank"
                          rel="noopener noreferrer"
                          role="menuitem"
                          className={extraCls}
                        >
                          {getTabLabel(extraTab, lang)}
                        </a>
                      ) : (
                        <Link
                          key={extraTab.id}
                          to={extraTab.to}
                          role="menuitem"
                          className={extraCls}
                        >
                          {getTabLabel(extraTab, lang)}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </nav>

          {/* Right: Broadcast Utility Cluster (EDITION, E-PAPER, THEME, RADIO, ALERTS, LIVE TV, SEARCH) */}
          <div className="flex items-center gap-2 sm:gap-3.5 shrink-0">
            {/* EDITION Language Selector Pill */}
            <div className="relative flex items-center gap-1.5">
              <span className="hidden xl:inline text-[10px] font-bold tracking-wider uppercase text-white/85 whitespace-nowrap">
                {lang === 'hi' ? 'संस्करण' : 'EDITION'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setEditionOpen((v) => !v);
                  setOpenDropdownId(null);
                  setAlertsOpen(false);
                  setNetworkMoreOpen(false);
                }}
                aria-label="Change edition and language"
                aria-expanded={editionOpen}
                className="h-8 px-2.5 rounded-full bg-white text-neutral-900 inline-flex items-center gap-1.5 text-xs font-bold shadow-xs hover:bg-neutral-100 transition-colors whitespace-nowrap shrink-0"
              >
                {/* Clean inline Indian Tricolor circular emblem */}
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  aria-hidden="true"
                  className="shrink-0 rounded-full"
                >
                  <clipPath id="in-flag-clip">
                    <circle cx="8" cy="8" r="8" />
                  </clipPath>
                  <g clipPath="url(#in-flag-clip)">
                    <rect width="16" height="5.34" y="0" fill="#FF9933" />
                    <rect width="16" height="5.34" y="5.33" fill="#FFFFFF" />
                    <rect width="16" height="5.34" y="10.66" fill="#138808" />
                    <circle cx="8" cy="8" r="1.5" fill="none" stroke="#000080" strokeWidth="0.7" />
                  </g>
                </svg>
                <span>{lang === 'hi' ? 'हिन्दी' : 'IN'}</span>
                <ChevronDown className="w-3.5 h-3.5 text-neutral-600" />
              </button>

              {editionOpen && (
                <div className="absolute right-0 top-full mt-2 w-48 bg-white dark:bg-[#121826] text-neutral-900 dark:text-neutral-100 border border-neutral-200 dark:border-neutral-700 shadow-2xl p-2 z-50">
                  <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                    {lang === 'hi' ? 'भाषा चुनें' : 'Select Edition'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setLang('en');
                      setEditionOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-2 text-xs font-semibold flex items-center justify-between transition-colors ${
                      lang === 'en'
                        ? 'rgb-accent-text bg-neutral-100 dark:bg-[#1B2436]'
                        : 'hover:bg-neutral-50 dark:hover:bg-[#1A2234]'
                    }`}
                  >
                    <span>India — English</span>
                    {lang === 'en' && <span className="font-data text-[10px]">ACTIVE</span>}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLang('hi');
                      setEditionOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-2 text-xs font-semibold flex items-center justify-between transition-colors ${
                      lang === 'hi'
                        ? 'rgb-accent-text bg-neutral-100 dark:bg-[#1B2436]'
                        : 'hover:bg-neutral-50 dark:hover:bg-[#1A2234]'
                    }`}
                  >
                    <span>भारत — हिन्दी</span>
                    {lang === 'hi' && <span className="font-data text-[10px]">सक्रिय</span>}
                  </button>
                </div>
              )}
            </div>

            {/* E-PAPER Icon with "New!" micro-tag */}
            <Link
              to="/photos"
              className="hidden sm:flex flex-col items-center justify-center relative px-1.5 pt-1 text-white/90 hover:text-white transition-colors shrink-0"
              aria-label="E-Paper and Visual Stories"
            >
              <span className="absolute -top-0.5 -right-2 bg-[#E11D48] text-white text-[8px] font-bold px-1 py-px leading-tight rounded-xs">
                New!
              </span>
              <Newspaper className="w-4 h-4" aria-hidden="true" />
              <span className="text-[9px] font-bold tracking-tight uppercase mt-0.5 leading-none">
                E-PAPER
              </span>
            </Link>

            {/* Theme Toggle (Light / Dark Mode) */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="hidden md:flex flex-col items-center justify-center px-1 text-white/90 hover:text-white transition-colors shrink-0"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-300" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4" aria-hidden="true" />
              )}
              <span className="text-[9px] font-bold tracking-tight uppercase mt-0.5 leading-none">
                {theme === 'dark' ? 'LIGHT' : 'DARK'}
              </span>
            </button>

            {/* RADIO Audio Bulletin Toggle */}
            <button
              type="button"
              onClick={toggleRadioBulletin}
              aria-label={isSpeakingRadio ? 'Stop audio news bulletin' : 'Play audio news bulletin'}
              aria-pressed={isSpeakingRadio}
              className={`hidden sm:flex flex-col items-center justify-center px-1 transition-colors shrink-0 ${
                isSpeakingRadio ? 'text-amber-300' : 'text-white/90 hover:text-white'
              }`}
            >
              {isSpeakingRadio ? (
                <VolumeX className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Radio className="w-4 h-4" aria-hidden="true" />
              )}
              <span className="text-[9px] font-bold tracking-tight uppercase mt-0.5 leading-none">
                {isSpeakingRadio ? 'STOP' : 'RADIO'}
              </span>
            </button>

            {/* Notifications Bell with Breaking Count Badge */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setAlertsOpen((v) => !v);
                  setOpenDropdownId(null);
                  setEditionOpen(false);
                  setNetworkMoreOpen(false);
                }}
                aria-label={`Breaking news alerts (${breakingNews.length})`}
                aria-expanded={alertsOpen}
                className="relative w-8 h-8 inline-flex items-center justify-center text-white/95 hover:text-white hover:bg-white/10 rounded transition-colors"
              >
                <Bell className="w-[18px] h-[18px]" aria-hidden="true" />
                {breakingNews.length > 0 && (
                  <span className="font-data absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-bold inline-flex items-center justify-center leading-none">
                    {breakingNews.length}
                  </span>
                )}
              </button>

              {alertsOpen && (
                <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-white dark:bg-[#121826] text-neutral-900 dark:text-neutral-100 border border-neutral-200 dark:border-neutral-700 shadow-2xl z-50">
                  <div className="px-4 py-2.5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider rgb-accent-text">
                      {lang === 'hi' ? 'ताज़ा ब्रेकिंग अलर्ट' : 'Breaking News Alerts'}
                    </span>
                    {breakingDismissed && (
                      <button
                        type="button"
                        onClick={() => setBreakingDismissed(false)}
                        className="text-[11px] font-semibold rgb-accent-text hover:underline"
                      >
                        {lang === 'hi' ? 'टिकर दिखाएँ' : 'Show Bar'}
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800">
                    {breakingNews.length === 0 ? (
                      <p className="p-4 text-xs text-neutral-500">
                        {lang === 'hi' ? 'अभी कोई नया ब्रेकिंग अलर्ट नहीं है।' : 'No active breaking alerts right now.'}
                      </p>
                    ) : (
                      breakingNews.map((item) => (
                        <Link
                          key={item.id}
                          to={
                            item.articleSlug
                              ? `/news/${item.categorySlug || 'india-news'}/${item.articleSlug}`
                              : '/live'
                          }
                          className="block px-4 py-3 hover:bg-neutral-50 dark:hover:bg-[#1A2234] transition-colors"
                        >
                          <p className="text-xs font-semibold leading-snug text-neutral-900 dark:text-neutral-100">
                            {lang === 'hi' ? item.headlineHi : item.headlineEn}
                          </p>
                          <span className="text-[10px] font-bold uppercase rgb-accent-text mt-1 inline-block">
                            {lang === 'hi' ? 'पूरी खबर पढ़ें →' : 'Read Bulletin →'}
                          </span>
                        </Link>
                      ))
                    )}
                  </div>
                  <div className="px-4 py-2 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-xs bg-neutral-50 dark:bg-[#0F1420]">
                    <Link to="/live" className="font-semibold rgb-accent-text hover:underline">
                      {lang === 'hi' ? 'लाइव कवरेज देखें' : 'Open Live Coverage'}
                    </Link>
                    <button
                      type="button"
                      onClick={toggleRadioBulletin}
                      className="inline-flex items-center gap-1 text-neutral-600 dark:text-neutral-300 hover:underline"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>{isSpeakingRadio ? 'Stop Audio' : 'Listen'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* LIVE TV Screen Badge Icon */}
            <Link
              to="/live-tv"
              aria-label="Watch Live TV"
              className="inline-flex flex-col items-center justify-center group shrink-0"
            >
              <span className="px-1.5 py-0.5 bg-[#D90429] group-hover:bg-[#EF233C] border border-white/80 rounded-xs text-[10px] font-black tracking-wider text-white leading-none inline-flex items-center gap-0.5 transition-colors">
                <Tv className="w-3 h-3 hidden" aria-hidden="true" />
                <span>LIVE</span>
              </span>
              <span aria-hidden="true" className="w-3.5 h-[2px] bg-white/80 mt-0.5 rounded-full" />
            </Link>

            {/* Search Magnifier Button */}
            <button
              type="button"
              onClick={() => {
                setSearchOpen((v) => !v);
                setOpenDropdownId(null);
                setEditionOpen(false);
                setAlertsOpen(false);
              }}
              aria-label={searchOpen ? 'Close search bar' : 'Search news'}
              aria-expanded={searchOpen}
              className="w-8 h-8 inline-flex items-center justify-center text-white/95 hover:text-white hover:bg-white/10 rounded transition-colors"
            >
              {searchOpen ? <X className="w-5 h-5" /> : <Search className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Expandable Search Bar directly below sticky broadcast nav */}
        {searchOpen && (
          <div className="bg-white dark:bg-[#111622] text-neutral-900 dark:text-neutral-100 border-t border-neutral-200 dark:border-neutral-800 shadow-lg">
            <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-3 flex items-center gap-3">
              <form onSubmit={handleSearchSubmit} className="flex-1 flex items-center gap-2" role="search">
                <label htmlFor="broadcast-search-input" className="sr-only">
                  {lang === 'hi' ? 'खबरें खोजें' : 'Search news, states, cricket, videos'}
                </label>
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    ref={searchInputRef}
                    id="broadcast-search-input"
                    type="search"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder={
                      lang === 'hi'
                        ? 'खबरें, राज्य, क्रिकेट, वीडियो या विषय खोजें...'
                        : 'Search headlines, states, cricket, business, or videos...'
                    }
                    className="w-full h-10 pl-10 pr-4 text-sm bg-neutral-50 dark:bg-[#182030] border border-neutral-300 dark:border-neutral-700 rgb-input-focus"
                  />
                </div>
                <button
                  type="submit"
                  className="rgb-accent-bg h-10 px-5 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0"
                >
                  {lang === 'hi' ? 'खोजें' : 'Search'}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Full-Width All-Sections Mega Menu Drawer (works on Desktop & Mobile) */}
        {megaMenuOpen && (
          <div className="bg-white dark:bg-[#111622] text-neutral-900 dark:text-neutral-100 border-t border-neutral-200 dark:border-neutral-800 shadow-2xl max-h-[75vh] overflow-y-auto">
            <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-neutral-200 dark:border-neutral-800">
                <div className="flex flex-wrap items-center gap-3">
                  <Link to="/" className="px-3 py-1.5 text-xs font-bold rgb-accent-solid">
                    {lang === 'hi' ? 'होमपेज' : 'Front Page'}
                  </Link>
                  <Link to="/live" className="px-3 py-1.5 text-xs font-semibold border border-neutral-200 dark:border-neutral-700 rgb-hover-accent">
                    {lang === 'hi' ? 'लाइव कवरेज' : 'Live Coverage'}
                  </Link>
                  <Link to="/live-tv" className="px-3 py-1.5 text-xs font-semibold border border-neutral-200 dark:border-neutral-700 rgb-hover-accent">
                    {lang === 'hi' ? 'लाइव टीवी' : 'Live TV'}
                  </Link>
                  <Link to="/video" className="px-3 py-1.5 text-xs font-semibold border border-neutral-200 dark:border-neutral-700 rgb-hover-accent">
                    {lang === 'hi' ? 'वीडियो और रील्स' : 'Videos & Reels'}
                  </Link>
                  <Link to="/photos" className="px-3 py-1.5 text-xs font-semibold border border-neutral-200 dark:border-neutral-700 rgb-hover-accent">
                    {lang === 'hi' ? 'फोटो गैलरी / ई-पेपर' : 'Photo Stories / E-Paper'}
                  </Link>
                  <Link to="/admin" className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold border rgb-accent-border rgb-accent-text">
                    <Settings className="w-3.5 h-3.5" />
                    <span>{lang === 'hi' ? 'संपादकीय CMS' : 'Newsroom CMS'}</span>
                  </Link>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setLang(lang === 'hi' ? 'en' : 'hi')}
                    className="px-3 py-1.5 text-xs font-semibold border border-neutral-200 dark:border-neutral-700"
                  >
                    {lang === 'hi' ? 'Switch to English' : 'हिन्दी में पढ़ें'}
                  </button>
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="px-3 py-1.5 text-xs font-semibold border border-neutral-200 dark:border-neutral-700 inline-flex items-center gap-1.5"
                  >
                    {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                    <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider rgb-accent-text mb-3">
                    {lang === 'hi' ? 'राज्यों के ब्यूरो' : 'Regional State Desks'}
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-xs font-medium">
                    {regionalCats.map((cat) => (
                      <Link
                        key={cat.id}
                        to={`/category/${cat.slug}`}
                        className="py-1 text-neutral-700 dark:text-neutral-300 rgb-hover-accent"
                      >
                        {lang === 'hi' ? cat.nameHi : cat.nameEn}
                      </Link>
                    ))}
                  </div>
                </div>

                <div className="md:col-span-3">
                  <p className="text-xs font-bold uppercase tracking-wider rgb-accent-text mb-3">
                    {lang === 'hi' ? 'सभी समाचार अनुभाग' : 'All Editorial Categories'}
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 text-xs font-medium">
                    {categories.map((cat) => (
                      <Link
                        key={cat.id}
                        to={`/category/${cat.slug}`}
                        className="py-1 text-neutral-700 dark:text-neutral-300 rgb-hover-accent truncate"
                      >
                        {lang === 'hi' ? cat.nameHi : cat.nameEn}
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* TIER 3: Centered Rounded Crimson/RGB Breaking News Capsule */}
      {breakingNews.length > 0 && !breakingDismissed && (
        <div className="w-full max-w-[1360px] mx-auto px-3 sm:px-6 pt-3.5 pb-1 no-print">
          <div
            aria-label="Breaking News"
            className="rgb-breaking-pill w-full rounded-full text-white px-3.5 sm:px-6 h-10 sm:h-11 flex items-center gap-2.5 sm:gap-4 overflow-hidden"
          >
            <span className="font-extrabold italic uppercase tracking-wide text-[11px] sm:text-base whitespace-nowrap shrink-0">
              {lang === 'hi' ? 'ब्रेकिंग न्यूज़' : 'BREAKING NEWS'}
            </span>
            <span aria-hidden="true" className="h-5 w-px bg-white/40 shrink-0" />
            <div className="relative flex-1 min-w-0 overflow-hidden">
              <div className="animate-ticker flex items-center gap-12 text-xs sm:text-[15px] font-bold">
                {[...breakingNews, ...breakingNews].map((item, idx) => (
                  <Link
                    key={`${item.id}-${idx}`}
                    to={
                      item.articleSlug
                        ? `/news/${item.categorySlug || 'india-news'}/${item.articleSlug}`
                        : '/live'
                    }
                    className="whitespace-nowrap text-white hover:underline underline-offset-2"
                  >
                    {lang === 'hi' ? item.headlineHi : item.headlineEn}
                  </Link>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setBreakingDismissed(true)}
              aria-label="Dismiss breaking news bar"
              className="w-7 h-7 rounded-full hover:bg-white/15 inline-flex items-center justify-center text-white/90 hover:text-white shrink-0 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* TIER 4: Scrollable Trending Topic Tab Strip with Left/Right Carousel Arrows */}
      <div className="w-full max-w-[1360px] mx-auto px-3 sm:px-6 pt-2.5 pb-2 no-print">
        <div className="relative w-full flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => scrollTopics('left')}
            aria-label="Scroll trending topics left"
            className="w-7 h-7 rounded-full bg-neutral-200/90 dark:bg-[#1E2638] hover:bg-neutral-300 dark:hover:bg-[#2A354D] text-neutral-700 dark:text-neutral-200 inline-flex items-center justify-center shrink-0 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <nav
            ref={topicsScrollRef}
            aria-label="Trending topics"
            className="flex-1 min-w-0 flex items-center gap-2 sm:gap-2.5 overflow-x-auto scrollbar-none py-0.5"
          >
            {topicTabs.map((topic) => {
              const external = isExternalMenuUrl(topic.to) || topic.openInNewTab;
              return external ? (
                <a
                  key={topic.id}
                  href={topic.to}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rgb-topic-chip px-3.5 py-1.5 rounded-lg text-xs sm:text-[13px] font-bold whitespace-nowrap shrink-0"
                >
                  {getTabLabel(topic, lang)}
                </a>
              ) : (
                <Link
                  key={topic.id}
                  to={topic.to}
                  onClick={() => {
                    if (topic.query) addSearchHistory(topic.query);
                  }}
                  className="rgb-topic-chip px-3.5 py-1.5 rounded-lg text-xs sm:text-[13px] font-bold whitespace-nowrap shrink-0"
                >
                  {getTabLabel(topic, lang)}
                </Link>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => scrollTopics('right')}
            aria-label="Scroll trending topics right"
            className="w-7 h-7 rounded-full bg-neutral-200/90 dark:bg-[#1E2638] hover:bg-neutral-300 dark:hover:bg-[#2A354D] text-neutral-700 dark:text-neutral-200 inline-flex items-center justify-center shrink-0 transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </>
  );
}
