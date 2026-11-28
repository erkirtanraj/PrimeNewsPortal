import { useEffect, useId, useRef, useState } from 'react';
import {
  destroyGptSlot,
  isNonPersonalizedMode,
  isValidGamAdUnitPath,
  loadGptScriptOnce,
  resolveGptSizesForPreset,
  shouldLoadAdScripts,
  type GptSlot,
} from '../lib/ad-networks';
import type { AdConsentState, AdSettings, BannerSizePreset } from '../types/ads';

interface GamAdUnitProps {
  adUnitPath: string;
  sizePreset: BannerSizePreset;
  consent: AdConsentState;
  settings: AdSettings;
  categorySlug?: string;
  language: 'en' | 'hi';
  label: string;
  className?: string;
}

/**
 * Policy-compliant Google Ad Manager (GPT) slot:
 * - Single-request & lazy-load compatible
 * - Consent-aware (setPrivacySettings nonPersonalizedAds when NPA active)
 * - Collapses empty slots cleanly and destroys GPT slot on unmount/route change
 */
export function GamAdUnit({
  adUnitPath,
  sizePreset,
  consent,
  settings,
  categorySlug,
  language,
  label,
  className = '',
}: GamAdUnitProps) {
  const reactId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const domId = `gam-slot-${reactId}`;
  const slotRef = useRef<GptSlot | null>(null);
  const [collapsed, setCollapsed] = useState(false);

  const validPath = isValidGamAdUnitPath(adUnitPath);
  const allowed =
    settings.gamEnabled &&
    validPath &&
    shouldLoadAdScripts(consent, settings.consentRequired);

  useEffect(() => {
    if (!allowed) return;
    let cancelled = false;
    const npa = isNonPersonalizedMode(consent, settings.defaultNonPersonalizedAds);

    loadGptScriptOnce({
      nonPersonalized: npa,
      singleRequest: settings.gamSingleRequest,
      lazyLoad: settings.gamLazyLoad,
    }).then((status) => {
      if (cancelled || status !== 'loaded' || !window.googletag?.cmd) {
        if (status !== 'loaded') setCollapsed(true);
        return;
      }

      const sizes = resolveGptSizesForPreset(sizePreset);

      window.googletag.cmd.push(() => {
        if (cancelled || !window.googletag) return;
        const pubads = window.googletag.pubads();
        pubads.setPrivacySettings({ nonPersonalizedAds: npa });
        if (categorySlug && typeof pubads.setTargeting === 'function') {
          pubads.setTargeting('category', categorySlug);
        }
        if (typeof pubads.setTargeting === 'function') {
          pubads.setTargeting('lang', language);
        }

        const slot = window.googletag.defineSlot(adUnitPath, sizes, domId);
        if (!slot) {
          setCollapsed(true);
          return;
        }
        slot.addService(pubads);
        slotRef.current = slot;
        window.googletag.enableServices();
        window.googletag.display(domId);
      });
    });

    return () => {
      cancelled = true;
      if (slotRef.current) {
        destroyGptSlot(slotRef.current);
        slotRef.current = null;
      }
    };
  }, [allowed, adUnitPath, sizePreset, consent, settings, categorySlug, language, domId]);

  if (!allowed || collapsed) return null;

  return (
    <div
      className={`rgb-card border bg-neutral-50/90 dark:bg-[#111622] overflow-hidden ${className}`}
      aria-label={`Advertisement: ${label}`}
    >
      <div className="px-3 py-1 border-b border-neutral-200/70 dark:border-neutral-800 flex items-center justify-between text-[10px] font-medium text-neutral-500 dark:text-neutral-400">
        <span>{label} · <span className="font-data">GOOGLE AD MANAGER</span></span>
      </div>
      <div className="p-2 min-h-[90px] flex items-center justify-center bg-white dark:bg-[#0D121D]">
        <div id={domId} className="w-full flex justify-center" />
      </div>
    </div>
  );
}
