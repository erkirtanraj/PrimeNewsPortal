import { useEffect, useRef, useState } from 'react';
import {
  isNonPersonalizedMode,
  isValidAdSensePublisherId,
  loadAdSenseScriptOnce,
  pushAdSenseUnit,
  shouldLoadAdScripts,
} from '../lib/ad-networks';
import type { AdConsentState, AdSettings } from '../types/ads';

interface AdSenseUnitProps {
  publisherId: string;
  slotId: string;
  format?: 'auto' | 'rectangle' | 'horizontal' | 'fluid';
  consent: AdConsentState;
  settings: AdSettings;
  label: string;
  className?: string;
}

/**
 * Policy-compliant Google AdSense slot:
 * - Loads adsbygoogle.js once via singleton loader
 * - Respects user consent (Essential Only skips third-party script, Non-Personalized passes data-npa)
 * - Lazy loads via IntersectionObserver
 * - Gracefully collapses if blocked by an ad blocker (never crashes page)
 * - Never auto-refreshes or generates synthetic clicks
 */
export function AdSenseUnit({
  publisherId,
  slotId,
  format = 'auto',
  consent,
  settings,
  label,
  className = '',
}: AdSenseUnitProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pushedRef = useRef(false);
  const [inView, setInView] = useState(false);
  const [failed, setFailed] = useState(false);

  const validPub = isValidAdSensePublisherId(publisherId);
  const allowed =
    settings.adsenseEnabled &&
    validPub &&
    Boolean(slotId) &&
    shouldLoadAdScripts(consent, settings.consentRequired);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !allowed) return;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [allowed]);

  const npa = isNonPersonalizedMode(consent, settings.defaultNonPersonalizedAds);

  useEffect(() => {
    if (!allowed || !inView || pushedRef.current) return;
    let active = true;
    loadAdSenseScriptOnce(publisherId, { nonPersonalized: npa }).then((status) => {
      if (!active) return;
      if (status !== 'loaded') {
        setFailed(true);
        return;
      }
      pushedRef.current = true;
      const ok = pushAdSenseUnit(npa);
      if (!ok) setFailed(true);
    });
    return () => {
      active = false;
    };
  }, [allowed, inView, publisherId, npa]);

  if (!allowed || failed) return null;

  return (
    <div
      ref={containerRef}
      className={`rgb-card border bg-neutral-50/90 dark:bg-[#111622] overflow-hidden ${className}`}
      aria-label={`Advertisement: ${label}`}
    >
      <div className="px-3 py-1 border-b border-neutral-200/70 dark:border-neutral-800 flex items-center justify-between text-[10px] font-medium text-neutral-500 dark:text-neutral-400">
        <span>{label} · <span className="font-data">ADSENSE</span></span>
        <span className="font-data opacity-75">{npa ? 'NPA' : 'STD'}</span>
      </div>
      <div className="p-2 min-h-[90px] flex items-center justify-center bg-white dark:bg-[#0D121D]">
        <ins
          className="adsbygoogle block w-full"
          data-ad-client={publisherId}
          data-ad-slot={slotId}
          data-ad-format={format}
          data-full-width-responsive="true"
          data-npa-on-unknown-consent={npa ? '1' : undefined}
        />
      </div>
    </div>
  );
}
