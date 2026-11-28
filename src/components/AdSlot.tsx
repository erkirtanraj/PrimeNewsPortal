import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { sanitizeSafeUrl } from '../lib/editorial';
import {
  buildSandboxedAdSrcDoc,
  normalizeAdCodeHeight,
  sanitizeAdImageUrl,
} from '../lib/ad-creative';
import type { AdPlacement } from '../types/news';

export function AdSlot({ placement, className = '' }: { placement: AdPlacement; className?: string }) {
  const { ads, lang } = usePortal();
  const trackedRef = useRef<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const ad = ads.find((item) => item.active && item.placement === placement);

  useEffect(() => {
    setImgFailed(false);
  }, [ad?.id, ad?.imageUrl]);

  useEffect(() => {
    if (!ad || trackedRef.current === ad.id) return;
    trackedRef.current = ad.id;
    fetch(`/api/v1/ads/${ad.id}/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'impression' }),
    }).catch(() => {});
  }, [ad]);

  if (!ad) return null;

  const safeHref = sanitizeSafeUrl(ad.targetUrl);
  const isInternal = safeHref.startsWith('/');
  const headline = lang === 'hi' ? ad.headlineHi : ad.headlineEn;
  const body = lang === 'hi' ? ad.bodyHi : ad.bodyEn;
  const cta = lang === 'hi' ? ad.ctaHi : ad.ctaEn;
  const creativeType = ad.creativeType || 'text';
  const safeImageUrl = sanitizeAdImageUrl(ad.imageUrl);
  const isHeader = placement === 'header';

  const handleClick = () => {
    fetch(`/api/v1/ads/${ad.id}/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'click' }),
    }).catch(() => {});
  };

  // 1. Sandboxed Custom Ad Code (Google AdSense / GAM / Custom HTML Banner)
  // Rendered inside a strict SafeFrame iframe (no allow-same-origin) to isolate third-party code.
  if (creativeType === 'code' && ad.adCode?.trim()) {
    const frameHeight = normalizeAdCodeHeight(ad.codeHeight, placement);
    return (
      <div
        className={`rgb-card border bg-neutral-50/90 dark:bg-[#111622] overflow-hidden ${className}`}
        aria-label={`Advertisement: ${ad.name}`}
      >
        <div className="px-3 py-1 border-b border-neutral-200/70 dark:border-neutral-800 flex items-center justify-between text-[10px] font-medium text-neutral-500 dark:text-neutral-400">
          <span>
            {lang === 'hi' ? 'विज्ञापन' : 'Advertisement'} ·{' '}
            <span className="font-data">{ad.provider.toUpperCase()}</span>
          </span>
          {ad.slotCode && <span className="font-data opacity-75">{ad.slotCode}</span>}
        </div>
        <div className="p-2 bg-white dark:bg-[#0D121D]">
          <iframe
            title={`Advertisement: ${ad.name}`}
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

  // 2. Image Banner Advertisement
  if (creativeType === 'image' && safeImageUrl && !imgFailed) {
    const imageBanner = (
      <div className="overflow-hidden">
        <div className="px-3 py-1 border-b border-neutral-200/70 dark:border-neutral-800 flex items-center justify-between text-[10px] font-medium text-neutral-500 dark:text-neutral-400">
          <span>
            {lang === 'hi' ? 'विज्ञापन' : 'Advertisement'} ·{' '}
            <span className="font-data">{ad.provider.toUpperCase()}</span>
          </span>
          <span className="inline-flex items-center gap-1 rgb-accent-text font-semibold">
            {cta || (lang === 'hi' ? 'विवरण देखें' : 'Learn More')}
            <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
          </span>
        </div>
        <div
          className={`relative bg-neutral-100 dark:bg-[#0D121D] overflow-hidden ${
            isHeader ? 'max-h-[120px]' : 'max-h-[300px]'
          }`}
        >
          <img
            src={safeImageUrl}
            alt={ad.imageAlt || headline || ad.name}
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setImgFailed(true)}
            className={`w-full block ${
              isHeader ? 'h-[96px] sm:h-[112px] object-cover' : 'h-auto max-h-[280px] object-cover'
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

    if (isInternal) {
      return (
        <Link
          to={safeHref}
          onClick={handleClick}
          className={imageBoxClass}
          aria-label={`Advertisement: ${headline || ad.name}`}
        >
          {imageBanner}
        </Link>
      );
    }

    return (
      <a
        href={safeHref}
        target="_blank"
        rel="sponsored noopener noreferrer"
        onClick={handleClick}
        className={imageBoxClass}
        aria-label={`Advertisement: ${headline || ad.name}`}
      >
        {imageBanner}
      </a>
    );
  }

  // 3. Default Native / Editorial Text Banner
  const inner = isHeader ? (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4">
      <div className="flex flex-wrap sm:flex-nowrap items-center gap-x-2.5 gap-y-0.5 min-w-0">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400 whitespace-nowrap shrink-0">
          {lang === 'hi' ? 'विज्ञापन' : 'Ad'} · <span className="font-data">{ad.provider.toUpperCase()}</span>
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
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="space-y-1 min-w-0">
        <div className="flex items-center gap-2 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
          <span>{lang === 'hi' ? 'विज्ञापन' : 'Advertisement'}</span>
          <span aria-hidden="true">·</span>
          <span className="font-data">{ad.provider.toUpperCase()}</span>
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
    isHeader ? 'px-4 py-2.5' : 'px-5 py-4'
  } transition-colors ${className}`;

  if (isInternal) {
    return (
      <Link to={safeHref} onClick={handleClick} className={boxClass} aria-label={`Advertisement: ${headline}`}>
        {inner}
      </Link>
    );
  }

  return (
    <a
      href={safeHref}
      target="_blank"
      rel="sponsored noopener noreferrer"
      onClick={handleClick}
      className={boxClass}
      aria-label={`Advertisement: ${headline}`}
    >
      {inner}
    </a>
  );
}
