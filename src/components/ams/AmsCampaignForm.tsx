import React, { useRef, useState } from 'react';
import { Code2, Eye, FileText, Image as ImageIcon, Upload } from 'lucide-react';
import {
  buildSandboxedAdSrcDoc,
  defaultAdCodeHeight,
  normalizeAdCodeHeight,
  SAMPLE_HTML_AD_CODE,
  sanitizeAdImageUrl,
  validateAdCreativeInput,
} from '../../lib/ad-creative';
import { formatPlacementGroup, PLACEMENT_GROUPS, toCanonicalPlacement } from '../../lib/ad-placements';
import type {
  AdCreativeType,
  AdFormat,
  AdLanguageTarget,
  AdPlacement,
  AdPlacementConfig,
  AdProvider,
  Advertisement,
  BannerSizePreset,
  Category,
  DeviceTarget,
  MediaAsset,
  PricingModel,
} from '../../types/news';

export interface AmsCampaignFormValues {
  name: string;
  campaignName: string;
  advertiserName: string;
  advertiserContact: string;
  provider: AdProvider;
  format: AdFormat;
  placement: AdPlacement;
  bannerSize: BannerSizePreset;
  creativeType: AdCreativeType;
  desktopImageUrl: string;
  mobileImageUrl: string;
  imageAlt: string;
  adsenseSlotId: string;
  gamAdUnitPath: string;
  adCode: string;
  codeHeight: number;
  headlineEn: string;
  headlineHi: string;
  bodyEn: string;
  bodyHi: string;
  ctaEn: string;
  ctaHi: string;
  targetUrl: string;
  slotCode: string;
  startsAt: string;
  endsAt: string;
  budgetInr: number;
  pricingModel: PricingModel;
  rateInr: number;
  targetLanguage: AdLanguageTarget;
  targetCategories: string[];
  targetDevices: DeviceTarget[];
  priority: number;
  frequencyCapPerSession: number;
  maxImpressions: number;
  maxClicks: number;
}

export function createEmptyCampaignForm(): AmsCampaignFormValues {
  return {
    name: '',
    campaignName: '',
    advertiserName: 'Livenow24x7.com Editorial',
    advertiserContact: '',
    provider: 'direct',
    format: 'banner',
    placement: 'home_top_banner',
    bannerSize: '728x90',
    creativeType: 'text',
    desktopImageUrl: '',
    mobileImageUrl: '',
    imageAlt: '',
    adsenseSlotId: '',
    gamAdUnitPath: '',
    adCode: '',
    codeHeight: 160,
    headlineEn: '',
    headlineHi: '',
    bodyEn: '',
    bodyHi: '',
    ctaEn: 'Learn More',
    ctaHi: 'जानें',
    targetUrl: '/category/business-news',
    slotCode: '',
    startsAt: '',
    endsAt: '',
    budgetInr: 0,
    pricingModel: 'flat_rate',
    rateInr: 0,
    targetLanguage: 'both',
    targetCategories: [],
    targetDevices: ['desktop', 'tablet', 'mobile'],
    priority: 60,
    frequencyCapPerSession: 0,
    maxImpressions: 0,
    maxClicks: 0,
  };
}

export function adToCampaignFormValues(ad: Advertisement): AmsCampaignFormValues {
  const canonical = toCanonicalPlacement(ad.placement);
  return {
    name: ad.name || '',
    campaignName: ad.campaignName || ad.name || '',
    advertiserName: ad.advertiserName || '',
    advertiserContact: ad.advertiserContact || '',
    provider: ad.provider || 'direct',
    format: ad.format || 'banner',
    placement: canonical,
    bannerSize: ad.bannerSize || 'fluid',
    creativeType: ad.creativeType || 'text',
    desktopImageUrl: ad.desktopImageUrl || ad.imageUrl || '',
    mobileImageUrl: ad.mobileImageUrl || '',
    imageAlt: ad.imageAlt || '',
    adsenseSlotId: ad.adsenseSlotId || '',
    gamAdUnitPath: ad.gamAdUnitPath || '',
    adCode: ad.adCode || '',
    codeHeight: normalizeAdCodeHeight(ad.codeHeight, canonical),
    headlineEn: ad.headlineEn || '',
    headlineHi: ad.headlineHi || '',
    bodyEn: ad.bodyEn || '',
    bodyHi: ad.bodyHi || '',
    ctaEn: ad.ctaEn || 'Learn More',
    ctaHi: ad.ctaHi || 'जानें',
    targetUrl: ad.targetUrl || '/',
    slotCode: ad.slotCode || '',
    startsAt: ad.startsAt ? ad.startsAt.slice(0, 16) : '',
    endsAt: ad.endsAt ? ad.endsAt.slice(0, 16) : '',
    budgetInr: ad.budgetInr || 0,
    pricingModel: ad.pricingModel || 'flat_rate',
    rateInr: ad.rateInr || 0,
    targetLanguage: ad.targetLanguage || 'both',
    targetCategories: ad.targetCategories || [],
    targetDevices: ad.targetDevices && ad.targetDevices.length > 0 ? ad.targetDevices : ['desktop', 'tablet', 'mobile'],
    priority: ad.priority || 60,
    frequencyCapPerSession: ad.frequencyCapPerSession || 0,
    maxImpressions: ad.maxImpressions || 0,
    maxClicks: ad.maxClicks || 0,
  };
}

interface AmsCampaignFormProps {
  editingAdId: string | null;
  form: AmsCampaignFormValues;
  setForm: React.Dispatch<React.SetStateAction<AmsCampaignFormValues>>;
  placements: AdPlacementConfig[];
  categories: Category[];
  media: MediaAsset[];
  submitting: boolean;
  formError: string | null;
  setFormError: (err: string | null) => void;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
}

const MAX_UPLOAD_BYTES = 1_000_000;
const ALLOWED_UPLOAD_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

export function AmsCampaignForm({
  editingAdId,
  form,
  setForm,
  placements,
  categories,
  media,
  submitting,
  formError,
  setFormError,
  onSubmit,
  onCancel,
}: AmsCampaignFormProps) {
  const desktopFileRef = useRef<HTMLInputElement | null>(null);
  const mobileFileRef = useRef<HTMLInputElement | null>(null);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [showCodePreview, setShowCodePreview] = useState(true);

  const handleUpload = (field: 'desktopImageUrl' | 'mobileImageUrl', file?: File) => {
    if (!file) return;
    setFormError(null);
    if (!ALLOWED_UPLOAD_TYPES.has(file.type)) {
      setFormError('Only PNG, JPEG, WebP, or GIF banner images are allowed.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setFormError('Banner image must be 1 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const safe = sanitizeAdImageUrl(typeof reader.result === 'string' ? reader.result : '');
      if (!safe) {
        setFormError('Could not validate uploaded image.');
        return;
      }
      setForm((p) => ({
        ...p,
        creativeType: 'image',
        [field]: safe,
        imageAlt: p.imageAlt || file.name.replace(/\.[^.]+$/, ''),
      }));
    };
    reader.readAsDataURL(file);
  };

  const toggleDevice = (dev: DeviceTarget) => {
    setForm((p) => {
      const next = p.targetDevices.includes(dev)
        ? p.targetDevices.filter((d) => d !== dev)
        : [...p.targetDevices, dev];
      return { ...p, targetDevices: next.length > 0 ? next : ['desktop'] };
    });
  };

  const toggleCategory = (slug: string) => {
    setForm((p) => ({
      ...p,
      targetCategories: p.targetCategories.includes(slug)
        ? p.targetCategories.filter((c) => c !== slug)
        : [...p.targetCategories, slug],
    }));
  };

  const handleLocalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (form.name.trim().length < 2) {
      setFormError('Advertisement title must be at least 2 characters.');
      return;
    }
    const isNetworkSlot =
      (form.provider === 'adsense' && form.adsenseSlotId.trim().length >= 4) ||
      (form.provider === 'gam' && form.gamAdUnitPath.trim().startsWith('/'));
    if (!isNetworkSlot) {
      const check = validateAdCreativeInput({
        creativeType: form.creativeType,
        headlineEn: form.headlineEn || form.name,
        desktopImageUrl: form.desktopImageUrl,
        mobileImageUrl: form.mobileImageUrl,
        imageUrl: form.desktopImageUrl,
        adCode: form.adCode,
      });
      if (!check.valid) {
        setFormError(check.error || 'Please check creative fields.');
        return;
      }
    }
    onSubmit(e);
  };

  const safePreviewImage = sanitizeAdImageUrl(
    previewViewport === 'mobile'
      ? form.mobileImageUrl || form.desktopImageUrl
      : form.desktopImageUrl || form.mobileImageUrl
  );
  const resolvedCodeHeight = normalizeAdCodeHeight(form.codeHeight, form.placement);

  return (
    <form
      onSubmit={handleLocalSubmit}
      className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-5 space-y-5 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-3">
        <div>
          <h3 className="font-bold text-sm text-neutral-950 dark:text-white">
            {editingAdId ? 'Edit Advertisement Campaign' : 'Create Advertisement Campaign'}
          </h3>
          <p className="text-[11px] text-neutral-500">
            Supports Google AdSense, Google Ad Manager, AdMob Web, Direct Campaigns, Sponsored Articles, Native, Video, House & Affiliate formats.
          </p>
        </div>
        {editingAdId && (
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 border border-neutral-300 dark:border-neutral-700 font-semibold"
          >
            Cancel Edit
          </button>
        )}
      </div>

      {/* Creative Type Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Advertisement creative type"
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-neutral-100 dark:bg-[#0B0E14] border border-neutral-200 dark:border-neutral-800"
        >
          {(
            [
              { id: 'text', label: 'Text / Native', icon: <FileText className="w-3.5 h-3.5" /> },
              { id: 'image', label: 'Responsive Image Banner', icon: <ImageIcon className="w-3.5 h-3.5" /> },
              { id: 'code', label: 'Sandboxed Ad Code', icon: <Code2 className="w-3.5 h-3.5" /> },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={form.creativeType === tab.id}
              onClick={() => {
                setFormError(null);
                setForm((p) => ({
                  ...p,
                  creativeType: tab.id,
                  codeHeight: tab.id === 'code' ? p.codeHeight || defaultAdCodeHeight(p.placement) : p.codeHeight,
                }));
              }}
              className={`px-3 py-1.5 inline-flex items-center gap-1.5 font-semibold whitespace-nowrap ${
                form.creativeType === tab.id
                  ? 'rgb-accent-solid'
                  : 'text-neutral-700 dark:text-neutral-300'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        <div className="text-[11px] font-data text-neutral-500">
          27 Canonical Placements · Strict SafeFrame Isolation
        </div>
      </div>

      {/* Row 1: Identity & Advertiser */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="space-y-1">
          <label htmlFor="ams-title" className="block font-semibold">Advertisement Title *</label>
          <input
            id="ams-title"
            required
            value={form.name}
            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            placeholder="e.g. Budget 2026 Top Banner"
            className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="ams-campaign" className="block font-semibold">Campaign Name</label>
          <input
            id="ams-campaign"
            value={form.campaignName}
            onChange={(e) => setForm((p) => ({ ...p, campaignName: e.target.value }))}
            placeholder="e.g. Q4 Brand Awareness"
            className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="ams-adv-name" className="block font-semibold">Advertiser Name</label>
          <input
            id="ams-adv-name"
            value={form.advertiserName}
            onChange={(e) => setForm((p) => ({ ...p, advertiserName: e.target.value }))}
            placeholder="Company or Sponsor"
            className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="ams-adv-contact" className="block font-semibold">Advertiser Contact</label>
          <input
            id="ams-adv-contact"
            value={form.advertiserContact}
            onChange={(e) => setForm((p) => ({ ...p, advertiserContact: e.target.value }))}
            placeholder="contact@brand.in"
            className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          />
        </div>
      </div>

      {/* Row 2: Provider, Format, Placement (all 27 grouped), Size */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="space-y-1">
          <label htmlFor="ams-provider" className="block font-semibold">Ad Network / Provider</label>
          <select
            id="ams-provider"
            value={form.provider}
            onChange={(e) => setForm((p) => ({ ...p, provider: e.target.value as AdProvider }))}
            className="w-full h-9 px-2 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          >
            <option value="direct">Direct Advertiser</option>
            <option value="adsense">Google AdSense</option>
            <option value="gam">Google Ad Manager (GPT)</option>
            <option value="admob_web">Google AdMob Web</option>
            <option value="sponsored_article">Sponsored Article</option>
            <option value="house">House Advertisement</option>
            <option value="affiliate">Affiliate Partner</option>
          </select>
        </div>

        <div className="space-y-1">
          <label htmlFor="ams-format" className="block font-semibold">Advertisement Format</label>
          <select
            id="ams-format"
            value={form.format}
            onChange={(e) => setForm((p) => ({ ...p, format: e.target.value as AdFormat }))}
            className="w-full h-9 px-2 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          >
            <option value="banner">Banner Advertisement</option>
            <option value="native">Native Advertisement</option>
            <option value="video_preroll">Video Pre-Roll</option>
            <option value="video_midroll">Video Mid-Roll</option>
            <option value="sponsored_article">Sponsored Article</option>
            <option value="house">House Advertisement</option>
            <option value="affiliate">Affiliate Advertisement</option>
          </select>
        </div>

        <div className="space-y-1">
          <label htmlFor="ams-placement" className="block font-semibold">Placement Slot (27 Locations)</label>
          <select
            id="ams-placement"
            value={form.placement}
            onChange={(e) => {
              const nextP = e.target.value as AdPlacement;
              setForm((p) => ({
                ...p,
                placement: nextP,
                codeHeight: defaultAdCodeHeight(nextP),
              }));
            }}
            className="w-full h-9 px-2 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          >
            {PLACEMENT_GROUPS.map((group) => (
              <optgroup key={group} label={formatPlacementGroup(group)}>
                {placements
                  .filter((pl) => pl.group === group)
                  .map((pl) => (
                    <option key={pl.id} value={pl.id}>
                      {pl.labelEn} ({pl.desktopSize})
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label htmlFor="ams-size" className="block font-semibold">Banner Size Preset</label>
          <select
            id="ams-size"
            value={form.bannerSize}
            onChange={(e) => setForm((p) => ({ ...p, bannerSize: e.target.value as BannerSizePreset }))}
            className="w-full h-9 px-2 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          >
            <option value="970x250">970×250 Billboard</option>
            <option value="728x90">728×90 Leaderboard</option>
            <option value="336x280">336×280 Large Rectangle</option>
            <option value="300x250">300×250 Medium Rectangle</option>
            <option value="320x100">320×100 Large Mobile</option>
            <option value="320x50">320×50 Mobile Sticky</option>
            <option value="fluid">Fluid / Native</option>
          </select>
        </div>
      </div>

      {/* Programmatic Network IDs when AdSense or GAM selected */}
      {(form.provider === 'adsense' || form.provider === 'gam' || form.provider === 'admob_web') && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3 bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900">
          <div className="space-y-1">
            <label htmlFor="ams-adsense-slot" className="block font-semibold">AdSense Slot ID</label>
            <input
              id="ams-adsense-slot"
              value={form.adsenseSlotId}
              onChange={(e) => setForm((p) => ({ ...p, adsenseSlotId: e.target.value }))}
              placeholder="e.g. 8492017421"
              className="w-full h-9 px-3 font-data bg-white dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="ams-gam-path" className="block font-semibold">GAM Ad Unit Path</label>
            <input
              id="ams-gam-path"
              value={form.gamAdUnitPath}
              onChange={(e) => setForm((p) => ({ ...p, gamAdUnitPath: e.target.value }))}
              placeholder="/12345678/livenow24x7_home_top"
              className="w-full h-9 px-3 font-data bg-white dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="ams-slot-code" className="block font-semibold">Internal Slot Reference</label>
            <input
              id="ams-slot-code"
              value={form.slotCode}
              onChange={(e) => setForm((p) => ({ ...p, slotCode: e.target.value }))}
              placeholder="GAM-HOME-728"
              className="w-full h-9 px-3 font-data bg-white dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
            />
          </div>
        </div>
      )}

      {/* Creative Section: Image */}
      {form.creativeType === 'image' && (
        <div className="p-4 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-200 dark:border-neutral-800 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="ams-desktop-img" className="block font-semibold">Desktop Banner Image *</label>
              <div className="flex gap-2">
                <input
                  id="ams-desktop-img"
                  value={form.desktopImageUrl}
                  onChange={(e) => setForm((p) => ({ ...p, desktopImageUrl: e.target.value }))}
                  placeholder="https://... or /src/assets/images/..."
                  className="flex-1 h-9 px-3 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
                />
                <input
                  ref={desktopFileRef}
                  id="ams-desktop-file"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={(e) => handleUpload('desktopImageUrl', e.target.files?.[0])}
                  className="sr-only"
                />
                <label
                  htmlFor="ams-desktop-file"
                  className="h-9 px-3 inline-flex items-center gap-1.5 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#121722] cursor-pointer font-semibold"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Upload</span>
                </label>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ams-mobile-img" className="block font-semibold">Mobile Banner Image (Optional)</label>
              <div className="flex gap-2">
                <input
                  id="ams-mobile-img"
                  value={form.mobileImageUrl}
                  onChange={(e) => setForm((p) => ({ ...p, mobileImageUrl: e.target.value }))}
                  placeholder="Optional mobile-optimized image"
                  className="flex-1 h-9 px-3 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
                />
                <input
                  ref={mobileFileRef}
                  id="ams-mobile-file"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={(e) => handleUpload('mobileImageUrl', e.target.files?.[0])}
                  className="sr-only"
                />
                <label
                  htmlFor="ams-mobile-file"
                  className="h-9 px-3 inline-flex items-center gap-1.5 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#121722] cursor-pointer font-semibold"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Upload</span>
                </label>
              </div>
            </div>
          </div>

          {media.length > 0 && (
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-neutral-500">Quick Pick from Media Library:</span>
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {media.slice(0, 8).map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() =>
                      setForm((p) => ({
                        ...p,
                        desktopImageUrl: asset.url,
                        imageAlt: p.imageAlt || asset.altEn || asset.title,
                      }))
                    }
                    className="shrink-0 flex items-center gap-2 p-1.5 pr-3 border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#121722] hover:border-neutral-400"
                  >
                    <img
                      src={asset.url}
                      alt={asset.altEn || asset.title}
                      referrerPolicy="no-referrer"
                      className="w-9 h-6 object-cover"
                    />
                    <span className="text-[11px] max-w-[110px] truncate">{asset.title}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Creative Section: Custom Code */}
      {form.creativeType === 'code' && (
        <div className="p-4 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-200 dark:border-neutral-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="ams-code" className="font-semibold">
              Sandboxed HTML / Ad Tag Code * (Isolated SafeFrame)
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setForm((p) => ({ ...p, adCode: SAMPLE_HTML_AD_CODE }))}
                className="px-2.5 py-1 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#121722] font-semibold"
              >
                Insert Sample HTML Banner
              </button>
              <button
                type="button"
                onClick={() => setShowCodePreview((v) => !v)}
                className="px-2.5 py-1 inline-flex items-center gap-1 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#121722] font-semibold"
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{showCodePreview ? 'Hide Preview' : 'Show Preview'}</span>
              </button>
            </div>
          </div>
          <textarea
            id="ams-code"
            rows={5}
            value={form.adCode}
            onChange={(e) => setForm((p) => ({ ...p, adCode: e.target.value }))}
            placeholder="Paste HTML banner or third-party ad snippet..."
            className="w-full p-3 font-data bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
          />
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="ams-code-height" className="text-[11px] text-neutral-500">Frame Height (px):</label>
            <input
              id="ams-code-height"
              type="number"
              min={60}
              max={600}
              value={form.codeHeight}
              onChange={(e) => setForm((p) => ({ ...p, codeHeight: Number(e.target.value) || 140 }))}
              className="w-20 h-8 px-2 font-data bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
            />
            {[90, 140, 250, 320].map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setForm((p) => ({ ...p, codeHeight: h }))}
                className={`px-2 py-1 font-data border ${
                  form.codeHeight === h ? 'rgb-accent-border rgb-accent-text font-semibold' : 'border-neutral-300 dark:border-neutral-700'
                }`}
              >
                {h}px
              </button>
            ))}
          </div>
          {showCodePreview && form.adCode.trim().length >= 5 && (
            <div className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#121722] p-2">
              <iframe
                title="Sandboxed Ad Code Preview"
                srcDoc={buildSandboxedAdSrcDoc(form.adCode)}
                sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
                referrerPolicy="no-referrer"
                width="100%"
                height={resolvedCodeHeight}
                className="w-full border-0 block"
              />
            </div>
          )}
        </div>
      )}

      {/* Copy & Destination URL */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="space-y-1">
          <label htmlFor="ams-hl-en" className="block font-semibold">Headline (English)</label>
          <input
            id="ams-hl-en"
            value={form.headlineEn}
            onChange={(e) => setForm((p) => ({ ...p, headlineEn: e.target.value }))}
            placeholder="Primary banner headline"
            className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="ams-hl-hi" className="block font-semibold">Headline (Hindi)</label>
          <input
            id="ams-hl-hi"
            value={form.headlineHi}
            onChange={(e) => setForm((p) => ({ ...p, headlineHi: e.target.value }))}
            placeholder="हिन्दी शीर्षक"
            className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="ams-url" className="block font-semibold">Destination URL</label>
          <input
            id="ams-url"
            value={form.targetUrl}
            onChange={(e) => setForm((p) => ({ ...p, targetUrl: e.target.value }))}
            placeholder="https://... or /category/business-news"
            className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          />
        </div>
        <div className="space-y-1 md:col-span-2">
          <label htmlFor="ams-body-en" className="block font-semibold">Supporting Description</label>
          <input
            id="ams-body-en"
            value={form.bodyEn}
            onChange={(e) => setForm((p) => ({ ...p, bodyEn: e.target.value }))}
            placeholder="Optional supporting description for native/sidebar cards"
            className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="ams-cta" className="block font-semibold">CTA Label (EN)</label>
          <input
            id="ams-cta"
            value={form.ctaEn}
            onChange={(e) => setForm((p) => ({ ...p, ctaEn: e.target.value }))}
            placeholder="Learn More"
            className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          />
        </div>
      </div>

      {/* Schedule, Budget & Delivery Caps */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 pt-2 border-t border-neutral-200 dark:border-neutral-800">
        <div className="space-y-1">
          <label htmlFor="ams-start" className="block font-semibold">Start Date/Time</label>
          <input
            id="ams-start"
            type="datetime-local"
            value={form.startsAt}
            onChange={(e) => setForm((p) => ({ ...p, startsAt: e.target.value }))}
            className="w-full h-9 px-2 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="ams-end" className="block font-semibold">End Date/Time</label>
          <input
            id="ams-end"
            type="datetime-local"
            value={form.endsAt}
            onChange={(e) => setForm((p) => ({ ...p, endsAt: e.target.value }))}
            className="w-full h-9 px-2 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="ams-pricing" className="block font-semibold">Pricing Model</label>
          <select
            id="ams-pricing"
            value={form.pricingModel}
            onChange={(e) => setForm((p) => ({ ...p, pricingModel: e.target.value as PricingModel }))}
            className="w-full h-9 px-2 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          >
            <option value="flat_rate">Flat Rate</option>
            <option value="cpm">CPM (per 1k impr)</option>
            <option value="cpc">CPC (per click)</option>
            <option value="network">Programmatic Network</option>
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="ams-budget" className="block font-semibold">Budget (INR ₹)</label>
          <input
            id="ams-budget"
            type="number"
            min={0}
            value={form.budgetInr}
            onChange={(e) => setForm((p) => ({ ...p, budgetInr: Number(e.target.value) || 0 }))}
            className="w-full h-9 px-2 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="ams-rate" className="block font-semibold">Rate (INR ₹)</label>
          <input
            id="ams-rate"
            type="number"
            min={0}
            value={form.rateInr}
            onChange={(e) => setForm((p) => ({ ...p, rateInr: Number(e.target.value) || 0 }))}
            className="w-full h-9 px-2 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          />
        </div>
      </div>

      {/* Contextual Targeting, Priority & Caps */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="space-y-1">
          <label htmlFor="ams-lang" className="block font-semibold">Target Language</label>
          <select
            id="ams-lang"
            value={form.targetLanguage}
            onChange={(e) => setForm((p) => ({ ...p, targetLanguage: e.target.value as AdLanguageTarget }))}
            className="w-full h-9 px-2 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          >
            <option value="both">Both (HI + EN)</option>
            <option value="hi">Hindi Only</option>
            <option value="en">English Only</option>
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="ams-priority" className="block font-semibold">Priority (1-100)</label>
          <input
            id="ams-priority"
            type="number"
            min={1}
            max={100}
            value={form.priority}
            onChange={(e) => setForm((p) => ({ ...p, priority: Number(e.target.value) || 60 }))}
            className="w-full h-9 px-2 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="ams-freq" className="block font-semibold">Freq Cap / Session</label>
          <input
            id="ams-freq"
            type="number"
            min={0}
            value={form.frequencyCapPerSession}
            onChange={(e) => setForm((p) => ({ ...p, frequencyCapPerSession: Number(e.target.value) || 0 }))}
            className="w-full h-9 px-2 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="ams-max-impr" className="block font-semibold">Max Impressions (0=∞)</label>
          <input
            id="ams-max-impr"
            type="number"
            min={0}
            value={form.maxImpressions}
            onChange={(e) => setForm((p) => ({ ...p, maxImpressions: Number(e.target.value) || 0 }))}
            className="w-full h-9 px-2 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor="ams-max-clicks" className="block font-semibold">Max Clicks (0=∞)</label>
          <input
            id="ams-max-clicks"
            type="number"
            min={0}
            value={form.maxClicks}
            onChange={(e) => setForm((p) => ({ ...p, maxClicks: Number(e.target.value) || 0 }))}
            className="w-full h-9 px-2 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          />
        </div>
      </div>

      {/* Devices & Categories */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <span className="block font-semibold">Target Devices</span>
          <div className="flex flex-wrap gap-3">
            {(['desktop', 'tablet', 'mobile'] as DeviceTarget[]).map((dev) => (
              <label key={dev} className="inline-flex items-center gap-1.5 cursor-pointer capitalize">
                <input
                  type="checkbox"
                  checked={form.targetDevices.includes(dev)}
                  onChange={() => toggleDevice(dev)}
                  className="accent-[#b91c1c]"
                />
                <span>{dev}</span>
              </label>
            ))}
          </div>
        </div>
        <div className="space-y-1.5">
          <span className="block font-semibold">Target Categories (empty = all desks)</span>
          <div className="flex flex-wrap gap-1.5">
            {categories.slice(0, 12).map((cat) => {
              const selected = form.targetCategories.includes(cat.slug);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => toggleCategory(cat.slug)}
                  className={`px-2 py-0.5 border text-[11px] ${
                    selected
                      ? 'rgb-accent-solid border-transparent font-semibold'
                      : 'border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300'
                  }`}
                >
                  {cat.nameEn}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Live Desktop/Mobile Preview */}
      {form.creativeType !== 'code' && (
        <div className="p-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-200 dark:border-neutral-800 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[11px]">Live Responsive Preview</span>
            <div className="inline-flex border border-neutral-300 dark:border-neutral-700 text-[10px]">
              <button
                type="button"
                onClick={() => setPreviewViewport('desktop')}
                className={`px-2 py-0.5 font-semibold ${previewViewport === 'desktop' ? 'rgb-accent-solid' : ''}`}
              >
                Desktop
              </button>
              <button
                type="button"
                onClick={() => setPreviewViewport('mobile')}
                className={`px-2 py-0.5 font-semibold ${previewViewport === 'mobile' ? 'rgb-accent-solid' : ''}`}
              >
                Mobile
              </button>
            </div>
          </div>
          <div
            className={`mx-auto border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#121722] overflow-hidden ${
              previewViewport === 'mobile' ? 'max-w-[320px]' : 'max-w-xl'
            }`}
          >
            <div className="px-3 py-1 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-[10px] text-neutral-500">
              <span>Advertisement · {form.advertiserName || form.provider.toUpperCase()}</span>
              <span className="font-semibold rgb-accent-text">{form.ctaEn || 'Learn More'}</span>
            </div>
            {form.creativeType === 'image' && safePreviewImage ? (
              <img
                src={safePreviewImage}
                alt={form.imageAlt || form.headlineEn || 'Preview'}
                referrerPolicy="no-referrer"
                className="w-full max-h-36 object-cover block"
              />
            ) : (
              <div className="p-3 space-y-1">
                <p className="text-sm font-semibold text-neutral-950 dark:text-white">
                  {form.headlineEn || form.name || 'Headline preview'}
                </p>
                {form.bodyEn && <p className="text-xs text-neutral-500">{form.bodyEn}</p>}
              </div>
            )}
          </div>
        </div>
      )}

      {formError && (
        <p role="alert" className="text-xs font-semibold text-red-600 dark:text-red-400">
          {formError}
        </p>
      )}

      <div className="flex items-center justify-end gap-3 pt-1">
        {editingAdId && (
          <button
            type="button"
            onClick={onCancel}
            className="h-9 px-4 border border-neutral-300 dark:border-neutral-700 font-semibold"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="h-9 px-5 rgb-accent-bg font-semibold disabled:opacity-50"
        >
          {submitting ? 'Saving...' : editingAdId ? 'Update Campaign' : 'Create Advertisement'}
        </button>
      </div>
    </form>
  );
}
