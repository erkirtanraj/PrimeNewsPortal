import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowUpRight, Play, X } from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { sanitizeSafeUrl } from '../lib/editorial';
import {
  buildSandboxedAdSrcDoc,
  normalizeAdCodeHeight,
  sanitizeAdImageUrl,
} from '../lib/ad-creative';
import { selectAdForPlacement } from '../lib/ad-engine';
import { resolveAdSensePublisherId } from '../lib/ad-networks';
import { getPlacementConfig, toCanonicalPlacement } from '../lib/ad-placements';
import { AdSenseUnit } from './AdSenseUnit';
import { GamAdUnit } from './GamAdUnit';
import type { AdPlacement, DeviceTarget } from '../types/news';

const SESSION_ID_KEY = 'ss_ams_sid_v1';
const FREQ_MAP_KEY = 'ss_ams_freq_v1';

function getBrowserSessionId(): string {
  try {
    const existing = window.sessionStorage.getItem(SESSION_ID_KEY);
    if (existing) return existing;
    const created = `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    window.sessionStorage.setItem(SESSION_ID_KEY, created);
    return created;
  } catch {
    return 's-ephemeral';
  }
}

function readSessionFrequencyMap(): Record<string, number> {
  try {
    const raw = window.sessionStorage.getItem(FREQ_MAP_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function incrementSessionFrequency(adId: string): void {
  try {
    const current = readSessionFrequencyMap();
    current[adId] = (current[adId] || 0) + 1;
    window.sessionStorage.setItem(FREQ_MAP_KEY, JSON.stringify(current));
  } catch {
    // ignore
  }
}

function detectDevice(): DeviceTarget {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth;
  if (w < 640) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

export interface AdSlotProps {
  placement: AdPlacement;
  categorySlug?: string;
  className?: string;
  /** Optional callback for skippable video pre-roll overlays */
  onSkip?: () => void;
}

export function AdSlot({ placement, categorySlug, className = '', onSkip }: AdSlotProps) {
  const { ads, adPlacements, adSettings, adConsent, lang } = usePortal();
  const location = useLocation();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const trackedKeyRef = useRef<string | null>(null);

  const [device, setDevice] = useState<DeviceTarget>(() => detectDevice());
  const [imgFailed, setImgFailed] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [skipCountdown, setSkipCountdown] = useState(5);

  useEffect(() => {
    const onResize = () => setDevice(detectDevice());
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const canonical = toCanonicalPlacement(placement);
  const placementCfg = useMemo(
    () => getPlacementConfig(canonical, adPlacements),
    [canonical, adPlacements]
  );

  // Respect placement-level enable/disable switch from CMS Placement Registry
  const placementEnabled = placementCfg ? placementCfg.enabled : true;

  const ad = useMemo(() => {
    if (!placementEnabled) return null;
    return selectAdForPlacement(ads, {
      placement,
      language: lang,
      device,
      categorySlug,
      sessionImpressionCounts: readSessionFrequencyMap(),
    });
  }, [ads, placement, lang, device, categorySlug, placementEnabled]);

  useEffect(() => {
    setImgFailed(false);
  }, [ad?.id, ad?.desktopImageUrl, ad?.mobileImageUrl, ad?.imageUrl]);

  // Countdown for skippable video pre-roll
  useEffect(() => {
    if (canonical !== 'video_preroll' || !ad) return;
    const total = Math.max(3, Math.min(10, ad.videoSkipSeconds || 5));
    setSkipCountdown(total);
    const interval = window.setInterval(() => {
      setSkipCountdown((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [canonical, ad?.id, ad?.videoSkipSeconds]);

  // Viewability-based real impression tracking via IntersectionObserver (never fires off-screen)
  useEffect(() => {
    if (!ad || dismissed) return;
    const trackKey = `${ad.id}:${canonical}:${location.pathname}`;
    if (trackedKeyRef.current === trackKey) return;

    const sendImpression = () => {
      if (trackedKeyRef.current === trackKey) return;
      trackedKeyRef.current = trackKey;
      incrementSessionFrequency(ad.id);
      fetch(`/api/v1/ads/${ad.id}/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'impression',
          placementId: canonical,
          deviceCategory: device,
          pageContext: location.pathname,
          categorySlug,
          language: lang,
          referrer: typeof document !== 'undefined' ? document.referrer : '',
          sessionId: getBrowserSessionId(),
        }),
      }).catch(() => {});
    };

    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      sendImpression();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting && e.intersectionRatio >= 0.35)) {
          sendImpression();
          observer.disconnect();
        }
      },
      { threshold: [0.35] }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ad, canonical, device, location.pathname, categorySlug, lang, dismissed]);

  if (!placementEnabled || dismissed) return null;

  const isSponsoredType =
    ad?.format === 'sponsored_article' ||
    ad?.provider === 'sponsored_article' ||
    ad?.format === 'affiliate' ||
    ad?.provider === 'affiliate' ||
    canonical === 'search_sponsored_result';
  const customShortDisclosure =
    lang === 'hi'
      ? adSettings.disclosureTextHi && adSettings.disclosureTextHi.length <= 24
        ? adSettings.disclosureTextHi
        : ''
      : adSettings.disclosureTextEn && adSettings.disclosureTextEn.length <= 24
        ? adSettings.disclosureTextEn
        : '';
  const disclosureLabel =
    customShortDisclosure ||
    (lang === 'hi'
      ? isSponsoredType
        ? 'प्रायोजित'
        : 'विज्ञापन'
      : isSponsoredType
        ? 'Sponsored'
        : 'Advertisement');

  // Programmatic Network Fallbacks (Google AdSense or Google Ad Manager GPT — never both on the same slot)
  const resolvedPubId = resolveAdSensePublisherId(adSettings);
  const slotAdSenseId = ad?.adsenseSlotId || placementCfg?.adsenseSlotId || '';
  const slotGamPath = ad?.gamAdUnitPath || placementCfg?.gamAdUnitPath || '';

  if (
    (ad?.provider === 'adsense' && slotAdSenseId) ||
    (!ad && placementCfg?.defaultProviderMode === 'adsense' && slotAdSenseId)
  ) {
    return (
      <AdSenseUnit
        publisherId={resolvedPubId}
        slotId={slotAdSenseId}
        consent={adConsent}
        settings={adSettings}
        label={disclosureLabel}
        className={className}
      />
    );
  }

  if (
    (ad?.provider === 'gam' && slotGamPath) ||
    (!ad && placementCfg?.defaultProviderMode === 'gam' && slotGamPath)
  ) {
    return (
      <GamAdUnit
        adUnitPath={slotGamPath}
        sizePreset={ad?.bannerSize || placementCfg?.desktopSize || '728x90'}
        consent={adConsent}
        settings={adSettings}
        categorySlug={categorySlug}
        language={lang}
        label={disclosureLabel}
        className={className}
      />
    );
  }

  // Safe empty collapse when no eligible campaign or network slot is active
  if (!ad) return null;

  const safeHref = sanitizeSafeUrl(ad.targetUrl);
  const isInternal = safeHref.startsWith('/');
  const headline = lang === 'hi' ? ad.headlineHi : ad.headlineEn;
  const body = lang === 'hi' ? ad.bodyHi : ad.bodyEn;
  const cta = lang === 'hi' ? ad.ctaHi : ad.ctaEn;
  const creativeType = ad.creativeType || 'text';
  const responsiveImageRaw =
    device === 'mobile'
      ? ad.mobileImageUrl || ad.desktopImageUrl || ad.imageUrl
      : ad.desktopImageUrl || ad.imageUrl || ad.mobileImageUrl;
  const safeImageUrl = sanitizeAdImageUrl(responsiveImageRaw);

  const isSlimBanner =
    canonical === 'home_header_banner' ||
    canonical === 'home_below_breaking' ||
    canonical === 'article_above_headline' ||
    canonical === 'video_midroll';
  const isMobileSticky = canonical === 'mobile_bottom_sticky';
  const isSponsoredSearch = canonical === 'search_sponsored_result';
  const isVideoPreRoll = canonical === 'video_preroll';

  const handleClick = () => {
    fetch(`/api/v1/ads/${ad.id}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'click',
        placementId: canonical,
        deviceCategory: device,
        pageContext: location.pathname,
        categorySlug,
        language: lang,
        referrer: typeof document !== 'undefined' ? document.referrer : '',
        sessionId: getBrowserSessionId(),
      }),
    }).catch(() => {});
  };

  // A. Mobile Bottom Sticky (strictly <= 15% viewport height, dismissible, mobile-only)
  if (isMobileSticky) {
    return (
      <div
        ref={containerRef}
        className={`fixed bottom-0 left-0 right-0 z-40 md:hidden bg-white dark:bg-[#101624] border-t-2 border-neutral-300 dark:border-neutral-700 shadow-lg max-h-[64px] px-3 py-2 flex items-center justify-between gap-2 no-print ${className}`}
        aria-label={`${disclosureLabel}: ${headline}`}
      >
        {isInternal ? (
          <Link to={safeHref} onClick={handleClick} className="flex items-center gap-2.5 min-w-0 flex-1">
            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 shrink-0">
              {lang === 'hi' ? 'विज्ञापन' : 'AD'}
            </span>
            <span className="text-xs font-semibold text-neutral-900 dark:text-white truncate">{headline}</span>
            <span className="text-[11px] font-semibold rgb-accent-text whitespace-nowrap shrink-0">
              {cta}
            </span>
          </Link>
        ) : (
          <a
            href={safeHref}
            target="_blank"
            rel="sponsored noopener noreferrer"
            onClick={handleClick}
            className="flex items-center gap-2.5 min-w-0 flex-1"
          >
            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 shrink-0">
              {lang === 'hi' ? 'विज्ञापन' : 'AD'}
            </span>
            <span className="text-xs font-semibold text-neutral-900 dark:text-white truncate">{headline}</span>
            <span className="text-[11px] font-semibold rgb-accent-text whitespace-nowrap shrink-0">
              {cta}
            </span>
          </a>
        )}
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label={lang === 'hi' ? 'विज्ञापन बंद करें' : 'Dismiss sticky banner'}
          className="p-1.5 text-neutral-500 hover:text-neutral-950 dark:hover:text-white shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    );
  }

  // B. Skippable Video Pre-Roll Sponsor Slate
  if (isVideoPreRoll) {
    return (
      <div
        ref={containerRef}
        className={`relative bg-[#0B101D] text-white border border-neutral-800 overflow-hidden min-h-[220px] flex flex-col justify-between p-5 ${className}`}
        aria-label={`${disclosureLabel}: ${headline}`}
      >
        <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-300">
          <span className="font-semibold uppercase tracking-wider px-2 py-0.5 bg-amber-500/20 text-amber-300 border border-amber-500/30">
            {disclosureLabel} · {ad.advertiserName || ad.provider.toUpperCase()}
          </span>
          {onSkip && (
            <button
              type="button"
              disabled={skipCountdown > 0}
              onClick={onSkip}
              className="px-3 py-1 text-xs font-semibold bg-white/10 hover:bg-white/20 disabled:opacity-60 border border-white/20 transition-colors"
            >
              {skipCountdown > 0
                ? lang === 'hi'
                  ? `${skipCountdown} सेकंड में स्किप करें`
                  : `Skip Ad in ${skipCountdown}s`
                : lang === 'hi'
                  ? 'विज्ञापन स्किप करें →'
                  : 'Skip Ad →'}
            </button>
          )}
        </div>

        <div className="my-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          {safeImageUrl && !imgFailed && (
            <div className="md:col-span-5 overflow-hidden border border-white/10 bg-black/40">
              <img
                src={safeImageUrl}
                alt={ad.imageAlt || headline}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-36 object-cover"
              />
            </div>
          )}
          <div className={safeImageUrl && !imgFailed ? 'md:col-span-7 space-y-2' : 'md:col-span-12 space-y-2'}>
            <p className="font-editorial text-lg sm:text-xl font-bold leading-snug text-white">
              {headline}
            </p>
            {body && <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed">{body}</p>}
            <div className="pt-2 flex flex-wrap items-center gap-3">
              {isInternal ? (
                <Link
                  to={safeHref}
                  onClick={handleClick}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rgb-accent-bg text-white"
                >
                  {cta} <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              ) : (
                <a
                  href={safeHref}
                  target="_blank"
                  rel="sponsored noopener noreferrer"
                  onClick={handleClick}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rgb-accent-bg text-white"
                >
                  {cta} <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              )}
              {onSkip && skipCountdown === 0 && (
                <button
                  type="button"
                  onClick={onSkip}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-200 hover:text-white"
                >
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  {lang === 'hi' ? 'वीडियो चलाएं' : 'Continue to Video'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // C. Sandboxed Custom Ad Code (Strict SafeFrame iframe — omits allow-same-origin)
  if (creativeType === 'code' && ad.adCode?.trim()) {
    const frameHeight = normalizeAdCodeHeight(ad.codeHeight, canonical);
    return (
      <div
        ref={containerRef}
        className={`rgb-card border bg-neutral-50/90 dark:bg-[#111622] overflow-hidden ${className}`}
        aria-label={`${disclosureLabel}: ${ad.name}`}
      >
        <div className="px-3 py-1 border-b border-neutral-200/70 dark:border-neutral-800 flex items-center justify-between text-[10px] font-medium text-neutral-500 dark:text-neutral-400">
          <span>
            {disclosureLabel} · <span className="font-data">{ad.provider.toUpperCase()}</span>
          </span>
          {ad.slotCode && <span className="font-data opacity-75">{ad.slotCode}</span>}
        </div>
        <div className="p-2 bg-white dark:bg-[#0D121D]">
          <iframe
            title={`${disclosureLabel}: ${ad.name}`}
            srcDoc={buildSandboxedAdSrcDoc(ad.adCode)}
            sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
            referrerPolicy="no-referrer"
            loading="lazy"
            width="100%"
            height={frameHeight}
            className="w-full border-0 block"
          />
        </div>
      </div>
    );
  }

  // D. Responsive Image Banner (uses mobileImageUrl on mobile & desktopImageUrl on desktop; reserved heights prevent CLS)
  if (creativeType === 'image' && safeImageUrl && !imgFailed) {
    const imageBanner = (
      <div className="overflow-hidden">
        <div className="px-3 py-1 border-b border-neutral-200/70 dark:border-neutral-800 flex items-center justify-between text-[10px] font-medium text-neutral-500 dark:text-neutral-400">
          <span>
            {disclosureLabel}
            {ad.advertiserName ? ` · ${ad.advertiserName}` : ''}
          </span>
          <span className="inline-flex items-center gap-1 rgb-accent-text font-semibold">
            {cta || (lang === 'hi' ? 'विवरण देखें' : 'Learn More')}
            <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
          </span>
        </div>
        <div
          className={`relative bg-neutral-100 dark:bg-[#0D121D] overflow-hidden ${
            isSlimBanner ? 'min-h-[84px] max-h-[120px]' : 'min-h-[140px] max-h-[280px]'
          }`}
        >
          <img
            src={safeImageUrl}
            alt={ad.imageAlt || headline || ad.name}
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setImgFailed(true)}
            className={`w-full block ${
              isSlimBanner ? 'h-[84px] sm:h-[108px] object-cover' : 'h-auto max-h-[260px] object-cover'
            }`}
          />
        </div>
        {headline && (
          <div className="px-3.5 py-2 flex items-center justify-between gap-3 bg-white dark:bg-[#121722] border-t border-neutral-200/70 dark:border-neutral-800">
            <p className="text-xs font-semibold text-neutral-900 dark:text-neutral-100 truncate">
              {headline}
            </p>
            <span className="font-data text-[10px] text-neutral-500 whitespace-nowrap shrink-0">
              {ad.slotCode}
            </span>
          </div>
        )}
      </div>
    );

    const imageBoxClass = `block rgb-card border bg-neutral-50/90 dark:bg-[#111622] transition-colors ${className}`;
    return (
      <div ref={containerRef}>
        {isInternal ? (
          <Link
            to={safeHref}
            onClick={handleClick}
            className={imageBoxClass}
            aria-label={`${disclosureLabel}: ${headline || ad.name}`}
          >
            {imageBanner}
          </Link>
        ) : (
          <a
            href={safeHref}
            target="_blank"
            rel="sponsored noopener noreferrer"
            onClick={handleClick}
            className={imageBoxClass}
            aria-label={`${disclosureLabel}: ${headline || ad.name}`}
          >
            {imageBanner}
          </a>
        )}
      </div>
    );
  }

  // E. Native / Editorial / Sponsored Search Result Banner
  const inner = isSlimBanner ? (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4 min-h-[44px]">
      <div className="flex flex-wrap sm:flex-nowrap items-center gap-x-2.5 gap-y-0.5 min-w-0">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 whitespace-nowrap shrink-0">
          {disclosureLabel} · <span className="font-data">{ad.provider.toUpperCase()}</span>
        </span>
        <span aria-hidden="true" className="hidden sm:inline text-neutral-300 dark:text-neutral-700">|</span>
        <p className="text-xs sm:text-sm font-semibold text-neutral-900 dark:text-neutral-100 truncate">
          {headline}
        </p>
      </div>
      <span className="inline-flex items-center gap-1 text-xs font-semibold rgb-accent-text whitespace-nowrap shrink-0">
        {cta}
        <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
      </span>
    </div>
  ) : (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-h-[84px]">
      <div className="space-y-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
          <span
            className={
              isSponsoredSearch
                ? 'px-1.5 py-0.5 bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 font-semibold text-[10px] uppercase tracking-wider'
                : ''
            }
          >
            {isSponsoredSearch
              ? lang === 'hi'
                ? 'प्रायोजित परिणाम'
                : 'Sponsored Result'
              : disclosureLabel}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-data">
            {ad.advertiserName || ad.provider.toUpperCase()}
          </span>
        </div>
        <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 leading-snug">
          {headline}
        </p>
        {body && (
          <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">{body}</p>
        )}
      </div>
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold rgb-accent-text whitespace-nowrap shrink-0">
        {cta}
        <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
      </span>
    </div>
  );

  const boxClass = `block rgb-card border bg-neutral-50/90 dark:bg-[#111622] ${
    isSlimBanner ? 'px-4 py-2.5' : 'px-5 py-4'
  } ${isSponsoredSearch ? 'border-amber-300 dark:border-amber-700/60' : ''} transition-colors ${className}`;

  return (
    <div ref={containerRef}>
      {isInternal ? (
        <Link to={safeHref} onClick={handleClick} className={boxClass} aria-label={`${disclosureLabel}: ${headline}`}>
          {inner}
        </Link>
      ) : (
        <a
          href={safeHref}
          target="_blank"
          rel="sponsored noopener noreferrer"
          onClick={handleClick}
          className={boxClass}
          aria-label={`${disclosureLabel}: ${headline}`}
        >
          {inner}
        </a>
      )}
    </div>
  );
}
