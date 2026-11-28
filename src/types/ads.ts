export type AdProvider =
  | 'adsense'
  | 'gam'
  | 'admob_web'
  | 'direct'
  | 'sponsored_article'
  | 'house'
  | 'affiliate';

export type AdFormat =
  | 'banner'
  | 'native'
  | 'video_preroll'
  | 'video_midroll'
  | 'sponsored_article'
  | 'affiliate'
  | 'house';

export type AdCreativeType = 'text' | 'image' | 'code';

export type BannerSizePreset =
  | '970x250'
  | '728x90'
  | '336x280'
  | '300x250'
  | '320x100'
  | '320x50'
  | 'fluid';

export type PricingModel = 'cpm' | 'cpc' | 'flat_rate' | 'network';

export type CampaignStatus =
  | 'draft'
  | 'pending_approval'
  | 'scheduled'
  | 'active'
  | 'paused'
  | 'expired'
  | 'archived'
  | 'rejected';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export type DeviceTarget = 'desktop' | 'tablet' | 'mobile';

export type AdLanguageTarget = 'both' | 'en' | 'hi';

export type LegacyAdPlacement =
  | 'header'
  | 'sidebar'
  | 'in_article'
  | 'homepage'
  | 'video'
  | 'footer'
  | 'mobile_sticky';

export type CanonicalAdPlacement =
  // Homepage
  | 'home_header_banner'
  | 'home_below_breaking'
  | 'home_top_banner'
  | 'home_between_sections'
  | 'home_sidebar'
  | 'home_bottom_banner'
  // Article Page
  | 'article_above_headline'
  | 'article_below_headline'
  | 'article_between_paragraphs'
  | 'article_after_content'
  | 'article_sidebar'
  | 'article_related_section'
  | 'article_footer'
  // Category Page
  | 'category_top_banner'
  | 'category_between_cards'
  | 'category_sidebar'
  | 'category_footer'
  // Video Page
  | 'video_preroll'
  | 'video_midroll'
  | 'video_sidebar'
  | 'video_recommendations'
  // Search Page
  | 'search_sponsored_result'
  | 'search_result_banner'
  // Mobile Specific
  | 'mobile_top_banner'
  | 'mobile_in_feed'
  | 'mobile_bottom_sticky'
  | 'mobile_responsive_native';

export type AdPlacement = CanonicalAdPlacement | LegacyAdPlacement;

export type PlacementGroup = 'homepage' | 'article' | 'category' | 'video' | 'search' | 'mobile';

export interface AdPlacementConfig {
  id: CanonicalAdPlacement;
  legacyAlias?: LegacyAdPlacement;
  group: PlacementGroup;
  labelEn: string;
  labelHi: string;
  description: string;
  desktopSize: BannerSizePreset;
  tabletSize: BannerSizePreset;
  mobileSize: BannerSizePreset;
  reservedHeightDesktop: number;
  reservedHeightMobile: number;
  allowedProviders: AdProvider[];
  defaultProviderMode: 'direct_first' | 'adsense' | 'gam';
  adsenseSlotId?: string;
  gamAdUnitPath?: string;
  enabled: boolean;
}

export interface Advertisement {
  id: string;
  name: string;
  campaignId?: string;
  campaignName?: string;
  advertiserId?: string;
  advertiserName?: string;
  advertiserContact?: string;
  placement: AdPlacement;
  provider: AdProvider;
  format?: AdFormat;
  creativeType?: AdCreativeType;
  bannerSize?: BannerSizePreset;
  desktopImageUrl?: string;
  mobileImageUrl?: string;
  imageUrl?: string;
  imageAlt?: string;
  adCode?: string;
  codeHeight?: number;
  adsenseSlotId?: string;
  gamAdUnitPath?: string;
  videoUrl?: string;
  videoSkipSeconds?: number;
  headlineEn: string;
  headlineHi: string;
  bodyEn: string;
  bodyHi: string;
  ctaEn: string;
  ctaHi: string;
  targetUrl: string;
  slotCode: string;
  // Scheduling & Delivery
  startsAt?: string;
  endsAt?: string;
  budgetInr?: number;
  pricingModel?: PricingModel;
  rateInr?: number; // CPM per 1000 impr, CPC per click, or flat_rate total
  // Targeting (Strictly contextual — no sensitive personal inference)
  targetLanguage?: AdLanguageTarget;
  targetCategories?: string[];
  targetDevices?: DeviceTarget[];
  targetRegions?: string[];
  priority?: number; // 1 (lowest) to 100 (highest)
  frequencyCapPerSession?: number; // 0 = unlimited
  maxImpressions?: number; // 0 = unlimited
  maxClicks?: number; // 0 = unlimited
  // Status & Governance
  active: boolean;
  campaignStatus?: CampaignStatus;
  approvalStatus?: ApprovalStatus;
  approvedBy?: string;
  approvedAt?: string;
  rejectionReason?: string;
  // Real recorded event counters (never fabricated)
  impressions: number;
  clicks: number;
  validImpressions?: number;
  validClicks?: number;
  filteredBotEvents?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdvertiserAccount {
  id: string;
  companyName: string;
  contactName: string;
  email: string;
  phone: string;
  website?: string;
  gstNumber?: string;
  status: 'active' | 'pending' | 'suspended';
  createdAt: string;
  updatedAt: string;
}

export interface AdEventRecord {
  id: string;
  type: 'impression' | 'click';
  adId: string;
  campaignId: string;
  advertiserId: string;
  placementId: string;
  timestamp: string;
  deviceCategory: DeviceTarget;
  pageContext: string;
  categorySlug?: string;
  language: 'en' | 'hi';
  referrerCategory: 'direct' | 'internal' | 'search' | 'social' | 'external';
  sessionHash: string;
  valid: boolean;
  filteredReason?: 'duplicate' | 'bot' | 'rate_limited' | 'fraud_click_burst';
}

export interface AdInvoice {
  id: string;
  invoiceNumber: string;
  advertiserId: string;
  advertiserName: string;
  adId: string;
  campaignName: string;
  pricingModel: PricingModel;
  rateInr: number;
  budgetInr: number;
  billableImpressions: number;
  billableClicks: number;
  subtotalInr: number;
  gstInr: number;
  totalInr: number;
  status: 'draft' | 'issued' | 'paid' | 'void';
  issuedAt: string;
  dueDate: string;
  paidAt?: string;
}

export interface AdSettings {
  adsenseEnabled: boolean;
  adsensePublisherId: string; // e.g. ca-pub-XXXXXXXXXXXX
  adsenseAutoAds: boolean;
  gamEnabled: boolean;
  gamNetworkCode: string; // e.g. /12345678/samacharsetu
  gamSingleRequest: boolean;
  gamLazyLoad: boolean;
  admobWebEnabled: boolean;
  admobAppId: string;
  consentRequired: boolean;
  defaultNonPersonalizedAds: boolean;
  dataRetentionDays: number;
  allowDirectAdvertiserSignup: boolean;
  disclosureTextEn: string;
  disclosureTextHi: string;
  privacyPolicyUrl: string;
  updatedAt: string;
}

export interface AdConsentState {
  decided: boolean;
  mode: 'personalized' | 'non_personalized' | 'essential_only';
  updatedAt: string;
}

export interface AdAnalyticsFilter {
  dateRange?: '24h' | '7d' | '30d' | '90d' | 'all';
  advertiserId?: string;
  campaignName?: string;
  placement?: string;
  format?: string;
  status?: string;
  language?: string;
  category?: string;
}

export interface AdAnalyticsSummary {
  totals: {
    totalAds: number;
    activeCampaigns: number;
    scheduledCampaigns: number;
    expiredCampaigns: number;
    pendingApprovalCampaigns: number;
    pausedCampaigns: number;
    totalImpressions: number;
    totalClicks: number;
    filteredEvents: number;
    ctr: number;
    estimatedRevenueInr: number;
  };
  byDate: Array<{
    date: string;
    impressions: number;
    clicks: number;
    ctr: number;
    revenueInr: number;
  }>;
  byAdvertiser: Array<{
    advertiserId: string;
    advertiserName: string;
    campaignsCount: number;
    impressions: number;
    clicks: number;
    ctr: number;
    estimatedRevenueInr: number;
  }>;
  byPlacement: Array<{
    placement: string;
    label: string;
    impressions: number;
    clicks: number;
    ctr: number;
    estimatedRevenueInr: number;
  }>;
}
