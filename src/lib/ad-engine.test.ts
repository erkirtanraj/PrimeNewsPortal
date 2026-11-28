import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdAnalyticsSummary,
  calculateCtr,
  calculateEstimatedRevenue,
  classifyReferrer,
  evaluateAdEventValidity,
  evaluateCampaignStatus,
  isBotUserAgent,
  selectAdForPlacement,
  validateDestinationUrl,
} from './ad-engine';
import type { AdEventRecord, Advertisement } from '../types/ads';

function makeAd(overrides: Partial<Advertisement> = {}): Advertisement {
  return {
    id: 'ad-test-1',
    name: 'Test Banner',
    campaignId: 'camp-1',
    campaignName: 'Test Campaign',
    advertiserId: 'adv-1',
    advertiserName: 'Acme India',
    placement: 'home_top_banner',
    provider: 'direct',
    format: 'banner',
    creativeType: 'text',
    headlineEn: 'Test Headline',
    headlineHi: 'टेस्ट शीर्षक',
    bodyEn: 'Body',
    bodyHi: 'बॉडी',
    ctaEn: 'Explore',
    ctaHi: 'देखें',
    targetUrl: 'https://example.com/offer',
    slotCode: 'TEST-1',
    active: true,
    campaignStatus: 'active',
    approvalStatus: 'approved',
    priority: 60,
    targetLanguage: 'both',
    targetCategories: [],
    targetDevices: ['desktop', 'tablet', 'mobile'],
    impressions: 0,
    clicks: 0,
    validImpressions: 0,
    validClicks: 0,
    ...overrides,
  };
}

test('validateDestinationUrl allows safe HTTPS/HTTP/internal URLs and blocks open redirects & SSRF', () => {
  assert.equal(validateDestinationUrl('https://samacharsetu.in/deals').valid, true);
  assert.equal(validateDestinationUrl('/category/business-news').valid, true);

  assert.equal(validateDestinationUrl('javascript:alert(1)').valid, false);
  assert.equal(validateDestinationUrl('data:text/html,<script>alert(1)</script>').valid, false);
  assert.equal(validateDestinationUrl('//evil.example.com/phish').valid, false);
  assert.equal(validateDestinationUrl('/news/../../etc/passwd').valid, false);
  assert.equal(validateDestinationUrl('http://localhost:3000/admin').valid, false);
  assert.equal(validateDestinationUrl('http://127.0.0.1/secret').valid, false);
  assert.equal(validateDestinationUrl('http://169.254.169.254/latest/meta-data/').valid, false);
  assert.equal(validateDestinationUrl('https://user:pass@example.com').valid, false);
});

test('evaluateCampaignStatus enforces approval, schedule windows, and impression/click caps', () => {
  const now = Date.parse('2026-06-15T12:00:00.000Z');

  assert.equal(evaluateCampaignStatus(makeAd({ approvalStatus: 'pending' }), now), 'pending_approval');
  assert.equal(evaluateCampaignStatus(makeAd({ approvalStatus: 'rejected' }), now), 'rejected');
  assert.equal(evaluateCampaignStatus(makeAd({ active: false }), now), 'paused');
  assert.equal(
    evaluateCampaignStatus(makeAd({ startsAt: '2026-06-20T00:00:00.000Z' }), now),
    'scheduled'
  );
  assert.equal(
    evaluateCampaignStatus(makeAd({ endsAt: '2026-06-10T00:00:00.000Z' }), now),
    'expired'
  );
  assert.equal(
    evaluateCampaignStatus(makeAd({ maxImpressions: 100, validImpressions: 100 }), now),
    'expired'
  );
  assert.equal(
    evaluateCampaignStatus(makeAd({ maxClicks: 10, validClicks: 10 }), now),
    'expired'
  );
  assert.equal(
    evaluateCampaignStatus(
      makeAd({ startsAt: '2026-06-01T00:00:00.000Z', endsAt: '2026-07-01T00:00:00.000Z' }),
      now
    ),
    'active'
  );
});

test('selectAdForPlacement applies contextual targeting, priority, and session frequency cap', () => {
  const ads: Advertisement[] = [
    makeAd({
      id: 'ad-generic',
      placement: 'article_sidebar',
      priority: 50,
      targetLanguage: 'both',
      targetCategories: [],
    }),
    makeAd({
      id: 'ad-biz-hi',
      placement: 'article_sidebar',
      priority: 80,
      targetLanguage: 'hi',
      targetCategories: ['business-news'],
      frequencyCapPerSession: 2,
    }),
    makeAd({
      id: 'ad-pending-high',
      placement: 'article_sidebar',
      priority: 100,
      approvalStatus: 'pending',
    }),
  ];

  // Hindi business article picks higher-priority contextual match (ignores unapproved ad)
  const pickedHiBiz = selectAdForPlacement(ads, {
    placement: 'article_sidebar',
    language: 'hi',
    device: 'desktop',
    categorySlug: 'business-news',
    sessionImpressionCounts: { 'ad-biz-hi': 1 },
  });
  assert.equal(pickedHiBiz?.id, 'ad-biz-hi');

  // Once frequency cap (2) is reached, falls back cleanly to generic ad
  const pickedCapped = selectAdForPlacement(ads, {
    placement: 'article_sidebar',
    language: 'hi',
    device: 'desktop',
    categorySlug: 'business-news',
    sessionImpressionCounts: { 'ad-biz-hi': 2 },
  });
  assert.equal(pickedCapped?.id, 'ad-generic');

  // English sports article skips Hindi business ad
  const pickedEnSports = selectAdForPlacement(ads, {
    placement: 'article_sidebar',
    language: 'en',
    device: 'mobile',
    categorySlug: 'cricket',
  });
  assert.equal(pickedEnSports?.id, 'ad-generic');
});

test('CTR and estimated revenue formulas never fabricate revenue before real events occur', () => {
  assert.equal(calculateCtr(0, 0), 0);
  assert.equal(calculateCtr(5, 250), 2);

  assert.equal(
    calculateEstimatedRevenue({ pricingModel: 'cpm', rateInr: 200, validImpressions: 1500, validClicks: 0 }),
    300
  );
  assert.equal(
    calculateEstimatedRevenue({ pricingModel: 'cpc', rateInr: 15, validImpressions: 100, validClicks: 10, budgetInr: 100 }),
    100 // respects budget cap
  );
  assert.equal(
    calculateEstimatedRevenue({ pricingModel: 'flat_rate', rateInr: 15000, validImpressions: 0, validClicks: 0 }),
    0 // zero revenue until at least 1 real impression
  );
  assert.equal(
    calculateEstimatedRevenue({ pricingModel: 'flat_rate', rateInr: 15000, validImpressions: 1, validClicks: 0 }),
    15000
  );
});

test('evaluateAdEventValidity filters bots, rapid duplicate events, and click-fraud bursts', () => {
  const now = Date.parse('2026-06-15T12:00:00.000Z');
  const humanUa = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36';

  assert.equal(isBotUserAgent('Googlebot/2.1'), true);
  assert.equal(isBotUserAgent(humanUa), false);
  assert.equal(classifyReferrer('https://www.google.com/search?q=news', 'samacharsetu.in'), 'search');
  assert.equal(classifyReferrer('https://x.com/samacharsetu', 'samacharsetu.in'), 'social');

  const botResult = evaluateAdEventValidity({
    type: 'impression',
    adId: 'ad-1',
    placementId: 'home_top_banner',
    sessionHash: 'sess-a',
    userAgent: 'curl/8.5.0',
    nowMs: now,
    recentEvents: [],
  });
  assert.equal(botResult.valid, false);
  assert.equal(botResult.filteredReason, 'bot');

  const priorEvent: AdEventRecord = {
    id: 'e1',
    type: 'impression',
    adId: 'ad-1',
    campaignId: 'c1',
    advertiserId: 'adv-1',
    placementId: 'home_top_banner',
    timestamp: new Date(now - 20_000).toISOString(),
    deviceCategory: 'desktop',
    pageContext: '/',
    language: 'en',
    referrerCategory: 'direct',
    sessionHash: 'sess-a',
    valid: true,
  };

  const dupResult = evaluateAdEventValidity({
    type: 'impression',
    adId: 'ad-1',
    placementId: 'home_top_banner',
    sessionHash: 'sess-a',
    userAgent: humanUa,
    nowMs: now,
    recentEvents: [priorEvent],
  });
  assert.equal(dupResult.valid, false);
  assert.equal(dupResult.filteredReason, 'duplicate');

  // 8 prior clicks in last hour triggers click-fraud burst filter
  const burstClicks: AdEventRecord[] = Array.from({ length: 8 }, (_, idx) => ({
    ...priorEvent,
    id: `clk-${idx}`,
    type: 'click',
    adId: `ad-${idx + 10}`,
    timestamp: new Date(now - (idx + 2) * 60_000).toISOString(),
  }));

  const fraudResult = evaluateAdEventValidity({
    type: 'click',
    adId: 'ad-99',
    placementId: 'home_top_banner',
    sessionHash: 'sess-a',
    userAgent: humanUa,
    nowMs: now,
    recentEvents: burstClicks,
  });
  assert.equal(fraudResult.valid, false);
  assert.equal(fraudResult.filteredReason, 'fraud_click_burst');
});

test('buildAdAnalyticsSummary reports zero without events and filters accurately across dimensions', () => {
  const now = Date.parse('2026-06-15T12:00:00.000Z');
  const adA = makeAd({
    id: 'ad-a',
    advertiserId: 'adv-solar',
    advertiserName: 'Solar India',
    placement: 'home_top_banner',
    pricingModel: 'cpc',
    rateInr: 20,
    targetLanguage: 'hi',
    targetCategories: ['business-news'],
  });
  const adB = makeAd({
    id: 'ad-b',
    advertiserId: 'adv-rail',
    advertiserName: 'Rail Academy',
    placement: 'article_sidebar',
    pricingModel: 'cpm',
    rateInr: 200,
    targetLanguage: 'en',
    campaignStatus: 'paused',
    active: false,
  });

  // Zero events -> strictly zero stats
  const emptySummary = buildAdAnalyticsSummary({ ads: [adA, adB], events: [], nowMs: now });
  assert.equal(emptySummary.totals.totalImpressions, 0);
  assert.equal(emptySummary.totals.totalClicks, 0);
  assert.equal(emptySummary.totals.estimatedRevenueInr, 0);
  assert.equal(emptySummary.totals.activeCampaigns, 1);
  assert.equal(emptySummary.totals.pausedCampaigns, 1);

  const events: AdEventRecord[] = [
    {
      id: 'ev1',
      type: 'impression',
      adId: 'ad-a',
      campaignId: 'camp-1',
      advertiserId: 'adv-solar',
      placementId: 'home_top_banner',
      timestamp: '2026-06-15T10:00:00.000Z',
      deviceCategory: 'desktop',
      pageContext: '/',
      categorySlug: 'business-news',
      language: 'hi',
      referrerCategory: 'direct',
      sessionHash: 's1',
      valid: true,
    },
    {
      id: 'ev2',
      type: 'click',
      adId: 'ad-a',
      campaignId: 'camp-1',
      advertiserId: 'adv-solar',
      placementId: 'home_top_banner',
      timestamp: '2026-06-15T10:01:00.000Z',
      deviceCategory: 'desktop',
      pageContext: '/',
      categorySlug: 'business-news',
      language: 'hi',
      referrerCategory: 'direct',
      sessionHash: 's1',
      valid: true,
    },
    {
      id: 'ev3',
      type: 'impression',
      adId: 'ad-a',
      campaignId: 'camp-1',
      advertiserId: 'adv-solar',
      placementId: 'home_top_banner',
      timestamp: '2026-06-15T10:01:10.000Z',
      deviceCategory: 'desktop',
      pageContext: '/',
      categorySlug: 'business-news',
      language: 'hi',
      referrerCategory: 'direct',
      sessionHash: 's1',
      valid: false,
      filteredReason: 'duplicate',
    },
  ];

  const filtered = buildAdAnalyticsSummary({
    ads: [adA, adB],
    events,
    filter: { advertiserId: 'adv-solar', language: 'hi', category: 'business-news', dateRange: '7d' },
    nowMs: now,
  });

  assert.equal(filtered.totals.totalAds, 1);
  assert.equal(filtered.totals.totalImpressions, 1);
  assert.equal(filtered.totals.totalClicks, 1);
  assert.equal(filtered.totals.filteredEvents, 1);
  assert.equal(filtered.totals.ctr, 100);
  assert.equal(filtered.totals.estimatedRevenueInr, 20);
  assert.equal(filtered.byAdvertiser[0].advertiserName, 'Solar India');
  assert.equal(filtered.byPlacement[0].placement, 'home_top_banner');
});
