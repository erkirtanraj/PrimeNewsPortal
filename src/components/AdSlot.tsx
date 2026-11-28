import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { sanitizeSafeUrl } from '../lib/editorial';
import type { AdPlacement } from '../types/news';

export function AdSlot({ placement, className = '' }: { placement: AdPlacement; className?: string }) {
  const { ads, lang } = usePortal();
  const trackedRef = useRef<string | null>(null);

  const ad = ads.find((item) => item.active && item.placement === placement);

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

  const handleClick = () => {
    fetch(`/api/v1/ads/${ad.id}/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'click' }),
    }).catch(() => {});
  };

  const isHeader = placement === 'header';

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
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#b91c1c] dark:text-red-400 whitespace-nowrap shrink-0">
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
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#b91c1c] dark:text-red-400 whitespace-nowrap shrink-0">
        {cta}
        <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
      </span>
    </div>
  );

  const boxClass = `block border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#111622] ${
    isHeader ? 'px-4 py-2.5' : 'px-5 py-4'
  } hover:border-neutral-300 dark:hover:border-neutral-700 transition-colors ${className}`;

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
