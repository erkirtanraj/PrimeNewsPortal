import type {
  AdAnalyticsFilter,
  AdAnalyticsSummary,
  AdEventRecord,
  AdFormat,
  AdLanguageTarget,
  AdPlacement,
  AdPlacementConfig,
  AdProvider,
  Advertisement,
  ApprovalStatus,
  BannerSizePreset,
  CampaignStatus,
  DeviceTarget,
  PricingModel,
} from '../types/ads';
import {
  DEFAULT_AD_PLACEMENTS,
  getPlacementCandidateKeys,
  getPlacementConfig,
  toCanonicalPlacement,
} from './ad-placements';

export const ALLOWED_AD_PROVIDERS: readonly AdProvider[] = [
  'adsense',
  'gam',
  'admob_web',
  'direct',
  'sponsored_article',
  'house',
  'affiliate',
];

export const ALLOWED_AD_FORMATS: readonly AdFormat[] = [
  'banner',
  'native',
  'video_preroll',
  'video_midroll',
  'sponsored_article',
  'affiliate',
  'house',
];

export const ALLOWED_PRICING_MODELS: readonly PricingModel[] = [
  'cpm',
  'cpc',
  'flat_rate',
  'network',
];

export const ALLOWED_BANNER_SIZES: readonly BannerSizePreset[] = [
  '970x250',
  '728x90',
  '336x280',
  '300x250',
  '320x100',
  '320x50',
  'fluid',
];

export const ALLOWED_CAMPAIGN_STATUSES: readonly CampaignStatus[] = [
  'draft',
  'pending_approval',
  'scheduled',
  'active',
  'paused',
  'expired',
  'archived',
  'rejected',
];

export const ALLOWED_APPROVAL_STATUSES: readonly ApprovalStatus[] = [
  'pending',
  'approved',
  'rejected',
];

export const ALLOWED_DEVICES: readonly DeviceTarget[] = ['desktop', 'tablet', 'mobile'];

const BOT_USER_AGENT_RE =
  /(bot|crawler|spider|slurp|bingpreview|facebookexternalhit|headlesschrome|phantomjs|selenium|puppeteer|wget|curl|python-requests|go-http-client|lighthouse|pagespeed)/i;

const PRIVATE_OR_LOOPBACK_HOST_RE =
  /^(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|::1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|169\.254\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+)$/i;

/**
 * Strictly validates advertisement destination URLs.
 * Blocks open-redirect schemes (//evil.com), javascript:, data:, vbscript:, control chars,
 * and private/loopback network destinations.
 */
export function validateDestinationUrl(rawUrl: unknown): { valid: boolean; url: string; error?: string } {
  if (typeof rawUrl !== 'string') {
    return { valid: false, url: '', error: 'Destination URL is required.' };
  }
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 500) {
    return { valid: false, url: '', error: 'Destination URL must be between 1 and 500 characters.' };
  }
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) {
    return { valid: false, url: '', error: 'Destination URL contains invalid characters.' };
  }

  // Allow safe internal site paths (single leading slash, no protocol-relative "//", no backslash tricks)
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.includes('\\') || trimmed.includes('..')) {
      return { valid: false, url: '', error: 'Relative destination URLs cannot use protocol-relative or traversal patterns.' };
    }
    return { valid: true, url: trimmed };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { valid: false, url: '', error: 'Only HTTPS or HTTP destination URLs are permitted.' };
    }
    if (parsed.username || parsed.password) {
      return { valid: false, url: '', error: 'Embedded credentials are not permitted in destination URLs.' };
    }
    if (PRIVATE_OR_LOOPBACK_HOST_RE.test(parsed.hostname)) {
      return { valid: false, url: '', error: 'Local or private network destination URLs are blocked.' };
    }
    return { valid: true, url: parsed.toString() };
  } catch {
    return { valid: false, url: '', error: 'Enter a valid HTTPS URL or internal path starting with "/".' };
  }
}

/**
 * Evaluates an advertisement's effective runtime status given schedule timestamps and impression/click caps.
 */
export function evaluateCampaignStatus(
  ad: Pick<
    Advertisement,
    | 'active'
    | 'campaignStatus'
    | 'approvalStatus'
    | 'startsAt'
    | 'endsAt'
    | 'maxImpressions'
    | 'maxClicks'
    | 'impressions'
    | 'clicks'
    | 'validImpressions'
    | 'validClicks'
  >,
  nowMs: number = Date.now()
): CampaignStatus {
  const explicit = ad.campaignStatus;
  if (explicit === 'archived' || explicit === 'rejected' || explicit === 'draft') {
    return explicit;
  }
  if (ad.approvalStatus === 'rejected') return 'rejected';
  if (ad.approvalStatus === 'pending' || explicit === 'pending_approval') {
    return 'pending_approval';
  }
  if (explicit === 'paused' || !ad.active) {
    return 'paused';
  }

  const startMs = ad.startsAt ? Date.parse(ad.startsAt) : NaN;
  const endMs = ad.endsAt ? Date.parse(ad.endsAt) : NaN;

  if (Number.isFinite(endMs) && nowMs >= endMs) {
    return 'expired';
  }
  const effectiveImpressions = ad.validImpressions ?? ad.impressions ?? 0;
  const effectiveClicks = ad.validClicks ?? ad.clicks ?? 0;
  if (ad.maxImpressions && ad.maxImpressions > 0 && effectiveImpressions >= ad.maxImpressions) {
    return 'expired';
  }
  if (ad.maxClicks && ad.maxClicks > 0 && effectiveClicks >= ad.maxClicks) {
    return 'expired';
  }
  if (Number.isFinite(startMs) && nowMs < startMs) {
    return 'scheduled';
  }
  return 'active';
}

export function isAdDeliverable(ad: Advertisement, nowMs: number = Date.now()): boolean {
  if (ad.approvalStatus && ad.approvalStatus !== 'approved') return false;
  return evaluateCampaignStatus(ad, nowMs) === 'active';
}

export interface AdSelectionContext {
  placement: AdPlacement;
  language: 'en' | 'hi';
  device: DeviceTarget;
  categorySlug?: string;
  sessionImpressionCounts?: Record<string, number>;
  nowMs?: number;
  allowFallbackAlias?: boolean;
}

/**
 * Selects the highest-priority eligible advertisement for a placement using contextual targeting
 * (language, category, device, schedule, approval status, frequency cap).
 * Never uses sensitive personal attributes.
 */
export function selectAdForPlacement(
  ads: Advertisement[],
  ctx: AdSelectionContext
): Advertisement | null {
  const nowMs = ctx.nowMs ?? Date.now();
  const candidateKeys = ctx.allowFallbackAlias === false
    ? [ctx.placement, toCanonicalPlacement(ctx.placement)]
    : getPlacementCandidateKeys(ctx.placement);

  const exactKeys = new Set<AdPlacement>([ctx.placement, toCanonicalPlacement(ctx.placement)]);

  const eligible = ads.filter((ad) => {
    if (!isAdDeliverable(ad, nowMs)) return false;

    const adCanonical = toCanonicalPlacement(ad.placement);
    if (!candidateKeys.includes(ad.placement) && !candidateKeys.includes(adCanonical)) {
      return false;
    }

    // Language targeting
    const targetLang: AdLanguageTarget = ad.targetLanguage || 'both';
    if (targetLang !== 'both' && targetLang !== ctx.language) {
      return false;
    }

    // Device targeting
    if (ad.targetDevices && ad.targetDevices.length > 0 && !ad.targetDevices.includes(ctx.device)) {
      return false;
    }

    // Category targeting
    if (ad.targetCategories && ad.targetCategories.length > 0) {
      if (!ctx.categorySlug || !ad.targetCategories.includes(ctx.categorySlug)) {
        return false;
      }
    }

    // Frequency cap per session
    if (ad.frequencyCapPerSession && ad.frequencyCapPerSession > 0 && ctx.sessionImpressionCounts) {
      const seen = ctx.sessionImpressionCounts[ad.id] || 0;
      if (seen >= ad.frequencyCapPerSession) {
        return false;
      }
    }

    return true;
  });

  if (eligible.length === 0) return null;

  eligible.sort((a, b) => {
    const aExact = exactKeys.has(a.placement) || exactKeys.has(toCanonicalPlacement(a.placement)) ? 1 : 0;
    const bExact = exactKeys.has(b.placement) || exactKeys.has(toCanonicalPlacement(b.placement)) ? 1 : 0;
    if (aExact !== bExact) return bExact - aExact;

    const aCatMatch =
      ctx.categorySlug && a.targetCategories && a.targetCategories.includes(ctx.categorySlug) ? 1 : 0;
    const bCatMatch =
      ctx.categorySlug && b.targetCategories && b.targetCategories.includes(ctx.categorySlug) ? 1 : 0;
    if (aCatMatch !== bCatMatch) return bCatMatch - aCatMatch;

    const aPriority = a.priority ?? 50;
    const bPriority = b.priority ?? 50;
    if (aPriority !== bPriority) return bPriority - aPriority;

    return (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '');
  });

  return eligible[0];
}

// --- Analytics Formulas (Strictly Real Recorded Events) ---

export function calculateCtr(validClicks: number, validImpressions: number): number {
  if (!Number.isFinite(validImpressions) || validImpressions <= 0) return 0;
  if (!Number.isFinite(validClicks) || validClicks <= 0) return 0;
  return Number(((validClicks / validImpressions) * 100).toFixed(2));
}

export function calculateEstimatedRevenue(params: {
  pricingModel?: PricingModel;
  rateInr?: number;
  budgetInr?: number;
  validImpressions: number;
  validClicks: number;
}): number {
  const model = params.pricingModel || 'network';
  const rate = Math.max(0, Number(params.rateInr) || 0);
  const impr = Math.max(0, Number(params.validImpressions) || 0);
  const clicks = Math.max(0, Number(params.validClicks) || 0);

  let raw = 0;
  if (model === 'cpm') {
    raw = (impr / 1000) * rate;
  } else if (model === 'cpc') {
    raw = clicks * rate;
  } else if (model === 'flat_rate') {
    // Only recognize flat-rate revenue once the campaign has at least 1 valid impression
    raw = impr > 0 ? rate || Math.max(0, Number(params.budgetInr) || 0) : 0;
  } else {
    // Network (AdSense/GAM): do not fabricate revenue without verified network RPM/rate
    raw = rate > 0 ? (impr / 1000) * rate : 0;
  }

  if (params.budgetInr && params.budgetInr > 0 && model !== 'flat_rate') {
    raw = Math.min(raw, params.budgetInr);
  }
  return Number(raw.toFixed(2));
}

// --- Bot Filtering, Event Deduplication & Click Fraud Detection ---

export function isBotUserAgent(userAgent: string | undefined): boolean {
  if (!userAgent || userAgent.trim().length < 6) return true;
  return BOT_USER_AGENT_RE.test(userAgent);
}

export function classifyReferrer(referrer: string | undefined, siteHost?: string): AdEventRecord['referrerCategory'] {
  if (!referrer || !referrer.trim()) return 'direct';
  try {
    const parsed = new URL(referrer);
    const host = parsed.hostname.toLowerCase();
    if (siteHost && host === siteHost.toLowerCase()) return 'internal';
    if (/(google|bing|duckduckgo|yahoo|yandex)\./i.test(host)) return 'search';
    if (/(facebook|twitter|x\.com|instagram|linkedin|whatsapp|t\.co|youtube)/i.test(host)) return 'social';
    return 'external';
  } catch {
    return 'direct';
  }
}

export interface EventValidationInput {
  type: 'impression' | 'click';
  adId: string;
  placementId: string;
  sessionHash: string;
  userAgent?: string;
  nowMs?: number;
  recentEvents: AdEventRecord[];
}

export interface EventValidationDecision {
  valid: boolean;
  filteredReason?: AdEventRecord['filteredReason'];
}

export const IMPRESSION_DEDUP_WINDOW_MS = 60_000; // 60 seconds per session + ad + placement
export const CLICK_DEDUP_WINDOW_MS = 15_000; // 15 seconds per session + ad
export const MAX_CLICKS_PER_SESSION_HOUR = 8; // Click-fraud burst cap

export function evaluateAdEventValidity(input: EventValidationInput): EventValidationDecision {
  const nowMs = input.nowMs ?? Date.now();

  if (isBotUserAgent(input.userAgent)) {
    return { valid: false, filteredReason: 'bot' };
  }

  const dedupWindow =
    input.type === 'impression' ? IMPRESSION_DEDUP_WINDOW_MS : CLICK_DEDUP_WINDOW_MS;

  let clicksInLastHour = 0;
  for (const ev of input.recentEvents) {
    if (ev.sessionHash !== input.sessionHash) continue;
    const evMs = Date.parse(ev.timestamp);
    if (!Number.isFinite(evMs)) continue;
    const ageMs = nowMs - evMs;
    if (ageMs < 0) continue;

    if (
      ev.type === input.type &&
      ev.adId === input.adId &&
      (input.type === 'click' || ev.placementId === input.placementId) &&
      ageMs <= dedupWindow
    ) {
      return { valid: false, filteredReason: 'duplicate' };
    }

    if (input.type === 'click' && ev.type === 'click' && ev.valid && ageMs <= 3_600_000) {
      clicksInLastHour += 1;
    }
  }

  if (input.type === 'click' && clicksInLastHour >= MAX_CLICKS_PER_SESSION_HOUR) {
    return { valid: false, filteredReason: 'fraud_click_burst' };
  }

  return { valid: true };
}

// --- Real-Event Analytics Aggregator ---

export function buildAdAnalyticsSummary(params: {
  ads: Advertisement[];
  events: AdEventRecord[];
  placements?: AdPlacementConfig[];
  filter?: AdAnalyticsFilter;
  nowMs?: number;
}): AdAnalyticsSummary {
  const nowMs = params.nowMs ?? Date.now();
  const filter = params.filter || {};
  const registry = params.placements || DEFAULT_AD_PLACEMENTS;

  const rangeMs: Record<string, number> = {
    '24h': 86_400_000,
    '7d': 7 * 86_400_000,
    '30d': 30 * 86_400_000,
    '90d': 90 * 86_400_000,
  };
  const cutoffMs =
    filter.dateRange && filter.dateRange !== 'all' && rangeMs[filter.dateRange]
      ? nowMs - rangeMs[filter.dateRange]
      : 0;

  const matchingAds = params.ads.filter((ad) => {
    const status = evaluateCampaignStatus(ad, nowMs);
    if (filter.advertiserId && filter.advertiserId !== 'all' && ad.advertiserId !== filter.advertiserId) {
      return false;
    }
    if (
      filter.campaignName &&
      filter.campaignName.trim() &&
      !`${ad.campaignName || ''} ${ad.name}`.toLowerCase().includes(filter.campaignName.trim().toLowerCase())
    ) {
      return false;
    }
    if (
      filter.placement &&
      filter.placement !== 'all' &&
      toCanonicalPlacement(ad.placement) !== toCanonicalPlacement(filter.placement as AdPlacement)
    ) {
      return false;
    }
    if (filter.format && filter.format !== 'all' && (ad.format || 'banner') !== filter.format) {
      return false;
    }
    if (filter.status && filter.status !== 'all' && status !== filter.status) {
      return false;
    }
    if (filter.language && filter.language !== 'all') {
      const targetLang = ad.targetLanguage || 'both';
      if (targetLang !== 'both' && targetLang !== filter.language) return false;
    }
    if (filter.category && filter.category !== 'all') {
      if (ad.targetCategories && ad.targetCategories.length > 0 && !ad.targetCategories.includes(filter.category)) {
        return false;
      }
    }
    return true;
  });

  const adMap = new Map<string, Advertisement>(matchingAds.map((a) => [a.id, a]));

  const filteredEvents = params.events.filter((ev) => {
    if (!adMap.has(ev.adId)) return false;
    const evMs = Date.parse(ev.timestamp);
    if (cutoffMs > 0 && (!Number.isFinite(evMs) || evMs < cutoffMs)) return false;
    if (filter.language && filter.language !== 'all' && ev.language !== filter.language) return false;
    if (filter.category && filter.category !== 'all' && ev.categorySlug && ev.categorySlug !== filter.category) {
      return false;
    }
    return true;
  });

  // Aggregate per-ad valid events inside the selected filter window
  const adWindowStats = new Map<string, { impressions: number; clicks: number }>();
  const byDateMap = new Map<string, { impressions: number; clicks: number; revenueInr: number }>();
  const byPlacementMap = new Map<string, { impressions: number; clicks: number; revenueInr: number }>();
  let totalImpressions = 0;
  let totalClicks = 0;
  let filteredOutCount = 0;

  for (const ev of filteredEvents) {
    if (!ev.valid) {
      filteredOutCount += 1;
      continue;
    }
    const ad = adMap.get(ev.adId);
    if (!ad) continue;

    const adStat = adWindowStats.get(ad.id) || { impressions: 0, clicks: 0 };
    const dateKey = ev.timestamp.slice(0, 10);
    const dateStat = byDateMap.get(dateKey) || { impressions: 0, clicks: 0, revenueInr: 0 };
    const placeKey = toCanonicalPlacement((ev.placementId || ad.placement) as AdPlacement);
    const placeStat = byPlacementMap.get(placeKey) || { impressions: 0, clicks: 0, revenueInr: 0 };

    const incrementalRev =
      ev.type === 'impression' && ad.pricingModel === 'cpm'
        ? (ad.rateInr || 0) / 1000
        : ev.type === 'click' && ad.pricingModel === 'cpc'
          ? ad.rateInr || 0
          : 0;

    if (ev.type === 'impression') {
      totalImpressions += 1;
      adStat.impressions += 1;
      dateStat.impressions += 1;
      placeStat.impressions += 1;
    } else {
      totalClicks += 1;
      adStat.clicks += 1;
      dateStat.clicks += 1;
      placeStat.clicks += 1;
    }
    dateStat.revenueInr = Number((dateStat.revenueInr + incrementalRev).toFixed(2));
    placeStat.revenueInr = Number((placeStat.revenueInr + incrementalRev).toFixed(2));

    adWindowStats.set(ad.id, adStat);
    byDateMap.set(dateKey, dateStat);
    byPlacementMap.set(placeKey, placeStat);
  }

  let activeCampaigns = 0;
  let scheduledCampaigns = 0;
  let expiredCampaigns = 0;
  let pendingApprovalCampaigns = 0;
  let pausedCampaigns = 0;
  let estimatedRevenueInr = 0;

  const byAdvertiserMap = new Map<
    string,
    {
      advertiserId: string;
      advertiserName: string;
      campaignsCount: number;
      impressions: number;
      clicks: number;
      estimatedRevenueInr: number;
    }
  >();

  for (const ad of matchingAds) {
    const status = evaluateCampaignStatus(ad, nowMs);
    if (status === 'active') activeCampaigns += 1;
    else if (status === 'scheduled') scheduledCampaigns += 1;
    else if (status === 'expired') expiredCampaigns += 1;
    else if (status === 'pending_approval') pendingApprovalCampaigns += 1;
    else if (status === 'paused') pausedCampaigns += 1;

    const stat = adWindowStats.get(ad.id) || { impressions: 0, clicks: 0 };
    const adRev = calculateEstimatedRevenue({
      pricingModel: ad.pricingModel,
      rateInr: ad.rateInr,
      budgetInr: ad.budgetInr,
      validImpressions: stat.impressions,
      validClicks: stat.clicks,
    });
    estimatedRevenueInr = Number((estimatedRevenueInr + adRev).toFixed(2));

    const advId = ad.advertiserId || 'house-editorial';
    const advName = ad.advertiserName || (ad.provider === 'house' ? 'Livenow24x7.com House' : `${ad.provider.toUpperCase()} Network`);
    const advEntry = byAdvertiserMap.get(advId) || {
      advertiserId: advId,
      advertiserName: advName,
      campaignsCount: 0,
      impressions: 0,
      clicks: 0,
      estimatedRevenueInr: 0,
    };
    advEntry.campaignsCount += 1;
    advEntry.impressions += stat.impressions;
    advEntry.clicks += stat.clicks;
    advEntry.estimatedRevenueInr = Number((advEntry.estimatedRevenueInr + adRev).toFixed(2));
    byAdvertiserMap.set(advId, advEntry);
  }

  const byDate = Array.from(byDateMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, v]) => ({
      date,
      impressions: v.impressions,
      clicks: v.clicks,
      ctr: calculateCtr(v.clicks, v.impressions),
      revenueInr: v.revenueInr,
    }));

  const byAdvertiser = Array.from(byAdvertiserMap.values())
    .map((v) => ({
      ...v,
      ctr: calculateCtr(v.clicks, v.impressions),
    }))
    .sort((a, b) => b.impressions - a.impressions);

  const byPlacement = Array.from(byPlacementMap.entries())
    .map(([placement, v]) => {
      const cfg = getPlacementConfig(placement as AdPlacement, registry);
      return {
        placement,
        label: cfg?.labelEn || placement,
        impressions: v.impressions,
        clicks: v.clicks,
        ctr: calculateCtr(v.clicks, v.impressions),
        estimatedRevenueInr: v.revenueInr,
      };
    })
    .sort((a, b) => b.impressions - a.impressions);

  return {
    totals: {
      totalAds: matchingAds.length,
      activeCampaigns,
      scheduledCampaigns,
      expiredCampaigns,
      pendingApprovalCampaigns,
      pausedCampaigns,
      totalImpressions,
      totalClicks,
      filteredEvents: filteredOutCount,
      ctr: calculateCtr(totalClicks, totalImpressions),
      estimatedRevenueInr,
    },
    byDate,
    byAdvertiser,
    byPlacement,
  };
}
