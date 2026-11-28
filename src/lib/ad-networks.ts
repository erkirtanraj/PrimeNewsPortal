import type { AdConsentState, BannerSizePreset } from '../types/ads';
import { BANNER_SIZE_DIMENSIONS } from './ad-placements';

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>> & { requestNonPersonalizedAds?: number };
    googletag?: {
      cmd: Array<() => void>;
      apiReady?: boolean;
      defineSlot: (adUnitPath: string, size: number[] | number[][], optDiv: string) => GptSlot | null;
      sizeMapping: () => {
        addSize: (viewport: number[], slotSizes: number[] | number[][]) => unknown;
        build: () => unknown;
      };
      pubads: () => {
        enableSingleRequest: () => void;
        enableLazyLoad: (opts: { fetchMarginPercent: number; renderMarginPercent: number; mobileScaling: number }) => void;
        setPrivacySettings: (opts: { nonPersonalizedAds?: boolean; limitedAds?: boolean }) => void;
        collapseEmptyDivs: (optCollapseBeforeAdFetch?: boolean) => void;
        setTargeting?: (key: string, value: string | string[]) => void;
        addEventListener: (event: string, listener: (event: { slot: GptSlot; isEmpty: boolean }) => void) => void;
      };
      enableServices: () => void;
      display: (divId: string) => void;
      destroySlots: (slots?: GptSlot[]) => boolean;
    };
  }
}

export interface GptSlot {
  defineSizeMapping: (mapping: unknown) => GptSlot;
  addService: (service: unknown) => GptSlot;
  getSlotElementId: () => string;
}

const SCRIPT_IDS = {
  adsense: 'samacharsetu-adsense-sdk',
  gpt: 'samacharsetu-gpt-sdk',
};

let adsenseState: 'idle' | 'loading' | 'loaded' | 'blocked' = 'idle';
let gptState: 'idle' | 'loading' | 'loaded' | 'blocked' = 'idle';
let gptServicesEnabled = false;
let loadedAdSensePublisher = '';

export function resetAdNetworkLoaderStateForTests() {
  adsenseState = 'idle';
  gptState = 'idle';
  gptServicesEnabled = false;
  loadedAdSensePublisher = '';
}

export function getAdNetworkStatus() {
  return {
    adsenseState,
    gptState,
    loadedAdSensePublisher,
  };
}

export function isValidAdSensePublisherId(id: string | undefined): boolean {
  if (!id) return false;
  return /^ca-pub-\d{10,20}$/.test(id.trim());
}

export function isValidGamAdUnitPath(path: string | undefined): boolean {
  if (!path) return false;
  return /^\/[0-9]{4,16}\/[a-zA-Z0-9_\-/]{2,120}$/.test(path.trim());
}

/**
 * Resolves the Google AdSense publisher ID from environment variable or CMS runtime settings.
 * Never hardcodes a publisher ID.
 */
export function resolveAdSensePublisherId(
  settingsOrId?: string | { adsensePublisherId?: string }
): string {
  const envId =
    typeof import.meta !== 'undefined' && (import.meta as { env?: Record<string, string> }).env
      ? (import.meta as { env?: Record<string, string> }).env?.VITE_ADSENSE_PUBLISHER_ID || ''
      : '';
  const fromSettings =
    typeof settingsOrId === 'string'
      ? settingsOrId
      : settingsOrId && typeof settingsOrId.adsensePublisherId === 'string'
        ? settingsOrId.adsensePublisherId
        : '';
  const candidate = (fromSettings || envId || '').trim();
  return isValidAdSensePublisherId(candidate) ? candidate : '';
}

export function shouldLoadAdScripts(consent: AdConsentState, consentRequired: boolean): boolean {
  if (!consentRequired) return true;
  if (!consent.decided) return false;
  return consent.mode !== 'essential_only';
}

export function isNonPersonalizedMode(consent: AdConsentState, defaultNpa: boolean): boolean {
  if (consent.mode === 'non_personalized') return true;
  if (!consent.decided) return defaultNpa;
  return false;
}

/**
 * Loads the Google AdSense script at most once, with consent-aware NPA flag and ad-blocker resilience.
 */
export function loadAdSenseScriptOnce(
  publisherId: string,
  options: { nonPersonalized: boolean; autoAds?: boolean }
): Promise<'loaded' | 'blocked' | 'invalid'> {
  if (!isValidAdSensePublisherId(publisherId)) {
    return Promise.resolve('invalid');
  }
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return Promise.resolve('invalid');
  }

  window.adsbygoogle = window.adsbygoogle || [];
  window.adsbygoogle.requestNonPersonalizedAds = options.nonPersonalized ? 1 : 0;

  if (adsenseState === 'loaded' && loadedAdSensePublisher === publisherId) {
    return Promise.resolve('loaded');
  }
  if (adsenseState === 'blocked') {
    return Promise.resolve('blocked');
  }

  const existingScript = document.getElementById(SCRIPT_IDS.adsense) as HTMLScriptElement | null;
  if (existingScript) {
    adsenseState = 'loaded';
    loadedAdSensePublisher = publisherId;
    return Promise.resolve('loaded');
  }

  adsenseState = 'loading';
  loadedAdSensePublisher = publisherId;

  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.id = SCRIPT_IDS.adsense;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(publisherId)}`;
    script.onload = () => {
      adsenseState = 'loaded';
      resolve('loaded');
    };
    script.onerror = () => {
      adsenseState = 'blocked';
      resolve('blocked');
    };
    document.head.appendChild(script);
  });
}

export function pushAdSenseUnit(nonPersonalized: boolean): boolean {
  if (typeof window === 'undefined' || adsenseState === 'blocked') return false;
  try {
    window.adsbygoogle = window.adsbygoogle || [];
    window.adsbygoogle.requestNonPersonalizedAds = nonPersonalized ? 1 : 0;
    window.adsbygoogle.push({});
    return true;
  } catch {
    return false;
  }
}

/**
 * Loads Google Publisher Tag (GPT) for Google Ad Manager at most once.
 */
export function loadGptScriptOnce(options: {
  nonPersonalized: boolean;
  singleRequest: boolean;
  lazyLoad: boolean;
}): Promise<'loaded' | 'blocked' | 'invalid'> {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return Promise.resolve('invalid');
  }

  window.googletag = window.googletag || ({ cmd: [] } as unknown as NonNullable<Window['googletag']>);

  const configureServices = () => {
    if (!window.googletag || gptServicesEnabled) return;
    const pubads = window.googletag.pubads();
    pubads.setPrivacySettings({ nonPersonalizedAds: options.nonPersonalized });
    if (options.singleRequest) {
      pubads.enableSingleRequest();
    }
    if (options.lazyLoad) {
      pubads.enableLazyLoad({
        fetchMarginPercent: 200,
        renderMarginPercent: 100,
        mobileScaling: 1.5,
      });
    }
    pubads.collapseEmptyDivs(true);
    window.googletag.enableServices();
    gptServicesEnabled = true;
  };

  if (gptState === 'loaded') {
    window.googletag.cmd.push(configureServices);
    return Promise.resolve('loaded');
  }
  if (gptState === 'blocked') {
    return Promise.resolve('blocked');
  }

  const existing = document.getElementById(SCRIPT_IDS.gpt);
  if (existing) {
    gptState = 'loaded';
    window.googletag.cmd.push(configureServices);
    return Promise.resolve('loaded');
  }

  gptState = 'loading';
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.id = SCRIPT_IDS.gpt;
    script.async = true;
    script.src = 'https://securepubads.g.doubleclick.net/tag/js/gpt.js';
    script.onload = () => {
      gptState = 'loaded';
      window.googletag?.cmd.push(configureServices);
      resolve('loaded');
    };
    script.onerror = () => {
      gptState = 'blocked';
      resolve('blocked');
    };
    document.head.appendChild(script);
  });
}

export function resolveGptSizesForPreset(preset: BannerSizePreset): number[][] {
  if (preset === 'fluid') return [[728, 90], [336, 280], [300, 250], [320, 100]];
  const dim = BANNER_SIZE_DIMENSIONS[preset];
  return dim && dim.width > 0 ? [[dim.width, dim.height]] : [[300, 250]];
}

/**
 * Safely destroys a GPT slot during React unmount or route transitions to prevent duplicate ad requests.
 */
export function destroyGptSlot(slot: GptSlot | null): boolean {
  if (!slot || typeof window === 'undefined' || !window.googletag) return false;
  try {
    let destroyed = false;
    window.googletag.cmd.push(() => {
      destroyed = window.googletag?.destroySlots([slot]) ?? false;
    });
    return destroyed || true;
  } catch {
    return false;
  }
}
