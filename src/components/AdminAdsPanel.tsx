import React, { useRef, useState } from 'react';
import { Code2, Eye, FileText, Image as ImageIcon, Upload } from 'lucide-react';
import {
  buildSandboxedAdSrcDoc,
  defaultAdCodeHeight,
  normalizeAdCodeHeight,
  SAMPLE_HTML_AD_CODE,
  sanitizeAdImageUrl,
  validateAdCreativeInput,
} from '../lib/ad-creative';
import type { AdCreativeType, AdPlacement, Advertisement, MediaAsset } from '../types/news';

interface AdminAdsPanelProps {
  ads: Advertisement[];
  media: MediaAsset[];
  authHeaders: () => Record<string, string>;
  onRefresh: () => Promise<void>;
  onToast: (message: string) => void;
}

interface AdFormState {
  name: string;
  placement: AdPlacement;
  provider: Advertisement['provider'];
  creativeType: AdCreativeType;
  headlineEn: string;
  headlineHi: string;
  bodyEn: string;
  ctaEn: string;
  targetUrl: string;
  slotCode: string;
  imageUrl: string;
  imageAlt: string;
  adCode: string;
  codeHeight: number;
}

const EMPTY_AD_FORM: AdFormState = {
  name: '',
  placement: 'sidebar',
  provider: 'adsense',
  creativeType: 'text',
  headlineEn: '',
  headlineHi: '',
  bodyEn: '',
  ctaEn: 'Learn More',
  targetUrl: '/category/business-news',
  slotCode: '',
  imageUrl: '',
  imageAlt: '',
  adCode: '',
  codeHeight: 260,
};

const MAX_UPLOAD_BYTES = 1_000_000; // 1MB raster image cap
const ALLOWED_UPLOAD_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

export function AdminAdsPanel({
  ads,
  media,
  authHeaders,
  onRefresh,
  onToast,
}: AdminAdsPanelProps) {
  const [editingAdId, setEditingAdId] = useState<string | null>(null);
  const [form, setForm] = useState<AdFormState>(EMPTY_AD_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showPreview, setShowPreview] = useState(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const resetForm = () => {
    setEditingAdId(null);
    setForm(EMPTY_AD_FORM);
    setFormError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleImageFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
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
      const result = typeof reader.result === 'string' ? reader.result : '';
      const safe = sanitizeAdImageUrl(result);
      if (!safe) {
        setFormError('Could not validate uploaded image file.');
        return;
      }
      setForm((prev) => ({
        ...prev,
        creativeType: 'image',
        imageUrl: safe,
        imageAlt: prev.imageAlt || file.name.replace(/\.[^.]+$/, ''),
      }));
    };
    reader.onerror = () => {
      setFormError('Failed to read selected image file.');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (form.name.trim().length < 2) {
      setFormError('Ad unit name must be at least 2 characters.');
      return;
    }

    const validation = validateAdCreativeInput({
      creativeType: form.creativeType,
      headlineEn: form.headlineEn,
      imageUrl: form.imageUrl,
      adCode: form.adCode,
    });
    if (!validation.valid) {
      setFormError(validation.error || 'Please check the advertisement creative fields.');
      return;
    }

    setSubmitting(true);
    try {
      const url = editingAdId ? `/api/v1/admin/ads/${editingAdId}` : '/api/v1/admin/ads';
      const res = await fetch(url, {
        method: editingAdId ? 'PUT' : 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          ...form,
          codeHeight: normalizeAdCodeHeight(form.codeHeight, form.placement),
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(payload.error || 'Failed to save advertisement placement.');
        return;
      }
      const wasEditing = Boolean(editingAdId);
      resetForm();
      onToast(wasEditing ? 'Advertisement updated.' : 'Advertisement created.');
      await onRefresh();
    } catch {
      setFormError('Network error while saving advertisement.');
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (ad: Advertisement) => {
    setEditingAdId(ad.id);
    setFormError(null);
    setForm({
      name: ad.name,
      placement: ad.placement,
      provider: ad.provider,
      creativeType: ad.creativeType || 'text',
      headlineEn: ad.headlineEn || '',
      headlineHi: ad.headlineHi || '',
      bodyEn: ad.bodyEn || '',
      ctaEn: ad.ctaEn || 'Learn More',
      targetUrl: ad.targetUrl || '/category/business-news',
      slotCode: ad.slotCode || '',
      imageUrl: ad.imageUrl || '',
      imageAlt: ad.imageAlt || '',
      adCode: ad.adCode || '',
      codeHeight: normalizeAdCodeHeight(ad.codeHeight, ad.placement),
    });
  };

  const safePreviewImageUrl = sanitizeAdImageUrl(form.imageUrl);
  const resolvedPreviewHeight = normalizeAdCodeHeight(form.codeHeight, form.placement);

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-5 space-y-5 text-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-sm text-neutral-950 dark:text-white">
              {editingAdId ? 'Edit Advertisement Placement' : 'Create Advertisement Placement'}
            </h2>
            <p className="text-[11px] text-neutral-500 mt-0.5">
              Choose Text Banner, Image Banner (URL, upload, or Media Library), or Custom Ad Code (Google AdSense / GAM / HTML).
            </p>
          </div>
          {editingAdId && (
            <button
              type="button"
              onClick={resetForm}
              className="px-3 py-1.5 border border-neutral-300 dark:border-neutral-700 font-semibold text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-[#1A2131]"
            >
              Cancel Edit
            </button>
          )}
        </div>

        {/* Creative Type Selector */}
        <div className="space-y-1.5">
          <span className="block text-[11px] font-semibold text-neutral-600 dark:text-neutral-400">
            Creative Type
          </span>
          <div
            role="tablist"
            aria-label="Advertisement creative type"
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-neutral-100 dark:bg-[#0B0E14] border border-neutral-200 dark:border-neutral-800"
          >
            <button
              type="button"
              role="tab"
              aria-selected={form.creativeType === 'text'}
              onClick={() => {
                setFormError(null);
                setForm((p) => ({ ...p, creativeType: 'text' }));
              }}
              className={`px-3 py-1.5 inline-flex items-center gap-1.5 font-semibold transition-colors whitespace-nowrap ${
                form.creativeType === 'text'
                  ? 'rgb-accent-solid'
                  : 'text-neutral-700 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Text Banner</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={form.creativeType === 'image'}
              onClick={() => {
                setFormError(null);
                setForm((p) => ({ ...p, creativeType: 'image' }));
              }}
              className={`px-3 py-1.5 inline-flex items-center gap-1.5 font-semibold transition-colors whitespace-nowrap ${
                form.creativeType === 'image'
                  ? 'rgb-accent-solid'
                  : 'text-neutral-700 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Image Banner</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={form.creativeType === 'code'}
              onClick={() => {
                setFormError(null);
                setForm((p) => ({
                  ...p,
                  creativeType: 'code',
                  codeHeight: p.codeHeight || defaultAdCodeHeight(p.placement),
                }));
              }}
              className={`px-3 py-1.5 inline-flex items-center gap-1.5 font-semibold transition-colors whitespace-nowrap ${
                form.creativeType === 'code'
                  ? 'rgb-accent-solid'
                  : 'text-neutral-700 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Custom Ad Code</span>
            </button>
          </div>
        </div>

        {/* Common Placement Metadata */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="space-y-1">
            <label htmlFor="ad-unit-name" className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
              Ad Unit Name *
            </label>
            <input
              id="ad-unit-name"
              required
              placeholder="e.g. Header Leaderboard 728x90"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700 rgb-input-focus"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="ad-placement" className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
              Placement Slot
            </label>
            <select
              id="ad-placement"
              value={form.placement}
              onChange={(e) => {
                const nextPlacement = e.target.value as AdPlacement;
                setForm((p) => ({
                  ...p,
                  placement: nextPlacement,
                  codeHeight: defaultAdCodeHeight(nextPlacement),
                }));
              }}
              className="w-full h-9 px-2 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
            >
              <option value="header">Header</option>
              <option value="sidebar">Sidebar</option>
              <option value="in_article">In-Article</option>
              <option value="homepage">Homepage</option>
              <option value="video">Video</option>
              <option value="footer">Footer</option>
              <option value="mobile_sticky">Mobile Sticky</option>
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="ad-provider" className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
              Ad Network / Provider
            </label>
            <select
              id="ad-provider"
              value={form.provider}
              onChange={(e) =>
                setForm((p) => ({ ...p, provider: e.target.value as Advertisement['provider'] }))
              }
              className="w-full h-9 px-2 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
            >
              <option value="adsense">Google AdSense</option>
              <option value="gam">Google Ad Manager</option>
              <option value="direct">Direct Sponsor</option>
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="ad-slot-code" className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
              Slot Reference Code
            </label>
            <input
              id="ad-slot-code"
              placeholder="e.g. GAM-HDR-728x90"
              value={form.slotCode}
              onChange={(e) => setForm((p) => ({ ...p, slotCode: e.target.value }))}
              className="w-full h-9 px-3 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700 rgb-input-focus"
            />
          </div>
        </div>

        {/* MODE 1: TEXT / NATIVE BANNER FIELDS */}
        {form.creativeType === 'text' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1 md:col-span-2">
              <label htmlFor="ad-headline-en" className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                Headline *
              </label>
              <input
                id="ad-headline-en"
                required
                placeholder="Banner headline"
                value={form.headlineEn}
                onChange={(e) => setForm((p) => ({ ...p, headlineEn: e.target.value }))}
                className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700 rgb-input-focus"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="ad-cta" className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                CTA Label
              </label>
              <input
                id="ad-cta"
                placeholder="Learn More"
                value={form.ctaEn}
                onChange={(e) => setForm((p) => ({ ...p, ctaEn: e.target.value }))}
                className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700 rgb-input-focus"
              />
            </div>
            <div className="space-y-1 md:col-span-2">
              <label htmlFor="ad-body-en" className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                Supporting Description (Optional)
              </label>
              <input
                id="ad-body-en"
                placeholder="Short supporting line for sidebar or in-article cards"
                value={form.bodyEn}
                onChange={(e) => setForm((p) => ({ ...p, bodyEn: e.target.value }))}
                className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700 rgb-input-focus"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="ad-target-url" className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                Click Destination URL
              </label>
              <input
                id="ad-target-url"
                placeholder="https://... or /category/business-news"
                value={form.targetUrl}
                onChange={(e) => setForm((p) => ({ ...p, targetUrl: e.target.value }))}
                className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700 rgb-input-focus"
              />
            </div>
          </div>
        )}

        {/* MODE 2: IMAGE BANNER FIELDS */}
        {form.creativeType === 'image' && (
          <div className="space-y-4 p-4 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-200 dark:border-neutral-800">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-7 space-y-1">
                <label htmlFor="ad-image-url" className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                  Banner Image URL * (HTTPS, local path, or upload below)
                </label>
                <input
                  id="ad-image-url"
                  required
                  placeholder="/src/assets/images/... or https://cdn.example.com/banner.jpg"
                  value={form.imageUrl}
                  onChange={(e) => setForm((p) => ({ ...p, imageUrl: e.target.value }))}
                  className="w-full h-9 px-3 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700 rgb-input-focus"
                />
              </div>
              <div className="md:col-span-5 flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  id="ad-image-upload"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleImageFileUpload}
                  className="sr-only"
                />
                <label
                  htmlFor="ad-image-upload"
                  className="h-9 px-3 inline-flex items-center gap-2 cursor-pointer border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#121722] hover:bg-neutral-100 dark:hover:bg-[#1A2131] font-semibold whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Upload Image (PNG/JPG/WebP)</span>
                </label>
                {form.imageUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setForm((p) => ({ ...p, imageUrl: '' }));
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="h-9 px-2.5 text-neutral-500 hover:text-red-600 font-semibold"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {/* Quick Pick from Newsroom Media Library */}
            {media.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                  Or pick from Newsroom Media Library:
                </p>
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {media.slice(0, 8).map((asset) => {
                    const selected = form.imageUrl === asset.url;
                    return (
                      <button
                        key={asset.id}
                        type="button"
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            imageUrl: asset.url,
                            imageAlt: p.imageAlt || asset.altEn || asset.title,
                          }))
                        }
                        className={`shrink-0 flex items-center gap-2 p-1.5 pr-3 border text-left transition-colors ${
                          selected
                            ? 'rgb-accent-border bg-white dark:bg-[#161D2C]'
                            : 'border-neutral-200 dark:border-neutral-800 bg-white/80 dark:bg-[#121722] hover:border-neutral-400'
                        }`}
                      >
                        <img
                          src={asset.url}
                          alt={asset.altEn || asset.title}
                          referrerPolicy="no-referrer"
                          className="w-10 h-7 object-cover bg-neutral-200"
                        />
                        <span className="text-[11px] font-medium max-w-[120px] truncate">
                          {asset.title}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label htmlFor="ad-image-alt" className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                  Image Alt Text
                </label>
                <input
                  id="ad-image-alt"
                  placeholder="Accessible description of the banner"
                  value={form.imageAlt}
                  onChange={(e) => setForm((p) => ({ ...p, imageAlt: e.target.value }))}
                  className="w-full h-9 px-3 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700 rgb-input-focus"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="ad-image-headline" className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                  Optional Banner Caption
                </label>
                <input
                  id="ad-image-headline"
                  placeholder="Short caption shown below image (optional)"
                  value={form.headlineEn}
                  onChange={(e) => setForm((p) => ({ ...p, headlineEn: e.target.value }))}
                  className="w-full h-9 px-3 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700 rgb-input-focus"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="ad-image-target" className="block text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                  Click Destination URL
                </label>
                <input
                  id="ad-image-target"
                  placeholder="https://... or /category/business-news"
                  value={form.targetUrl}
                  onChange={(e) => setForm((p) => ({ ...p, targetUrl: e.target.value }))}
                  className="w-full h-9 px-3 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700 rgb-input-focus"
                />
              </div>
            </div>

            {safePreviewImageUrl && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold text-neutral-500">Live Banner Preview</p>
                <div className="border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#121722] p-2 max-w-xl">
                  <img
                    src={safePreviewImageUrl}
                    alt={form.imageAlt || form.name || 'Ad banner preview'}
                    referrerPolicy="no-referrer"
                    className="w-full max-h-40 object-cover block"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* MODE 3: CUSTOM AD CODE (ADSENSE / GAM / HTML) */}
        {form.creativeType === 'code' && (
          <div className="space-y-4 p-4 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-200 dark:border-neutral-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="ad-code-textarea" className="text-[11px] font-semibold text-neutral-700 dark:text-neutral-200">
                Ad Code Snippet * (Google AdSense, Google Ad Manager GPT, or custom HTML/CSS banner)
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setForm((p) => ({
                      ...p,
                      adCode: SAMPLE_HTML_AD_CODE,
                      headlineEn: p.headlineEn || 'Digital India Cloud & AI Summit 2026',
                    }))
                  }
                  className="px-2.5 py-1 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#121722] hover:bg-neutral-100 dark:hover:bg-[#1A2131] font-semibold"
                >
                  Insert Sample HTML Banner
                </button>
                <button
                  type="button"
                  onClick={() => setShowPreview((v) => !v)}
                  className="px-2.5 py-1 inline-flex items-center gap-1 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#121722] font-semibold"
                >
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{showPreview ? 'Hide Preview' : 'Show Preview'}</span>
                </button>
              </div>
            </div>

            <textarea
              id="ad-code-textarea"
              required
              rows={6}
              value={form.adCode}
              onChange={(e) => setForm((p) => ({ ...p, adCode: e.target.value }))}
              placeholder={'<!-- Paste Google AdSense <ins class="adsbygoogle">...</ins>, GAM tag, or custom HTML banner code -->'}
              className="w-full p-3 font-data text-xs bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700 rgb-input-focus leading-relaxed"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="ad-code-height" className="text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                  Slot Height (px):
                </label>
                <input
                  id="ad-code-height"
                  type="number"
                  min={60}
                  max={600}
                  value={form.codeHeight}
                  onChange={(e) => setForm((p) => ({ ...p, codeHeight: Number(e.target.value) || 120 }))}
                  className="w-20 h-8 px-2 font-data bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
                />
                {[90, 140, 250, 320].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, codeHeight: preset }))}
                    className={`px-2 py-1 text-[11px] font-data border ${
                      form.codeHeight === preset
                        ? 'rgb-accent-border rgb-accent-text font-semibold bg-white dark:bg-[#161D2C]'
                        : 'border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400'
                    }`}
                  >
                    {preset}px
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-neutral-500">
                Runs inside an isolated sandboxed frame on live pages to protect reader sessions.
              </p>
            </div>

            {showPreview && form.adCode.trim().length >= 5 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold text-neutral-500">
                  Sandboxed Live Preview ({resolvedPreviewHeight}px)
                </p>
                <div className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#121722] p-2">
                  <iframe
                    title="Advertisement Code Preview"
                    srcDoc={buildSandboxedAdSrcDoc(form.adCode)}
                    sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
                    referrerPolicy="no-referrer"
                    width="100%"
                    height={resolvedPreviewHeight}
                    className="w-full border-0 block"
                  />
                </div>
              </div>
            )}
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
              onClick={resetForm}
              className="h-9 px-4 border border-neutral-300 dark:border-neutral-700 font-semibold text-neutral-700 dark:text-neutral-200"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="rgb-accent-bg h-9 px-5 font-semibold disabled:opacity-50"
          >
            {submitting
              ? 'Saving...'
              : editingAdId
                ? 'Update Placement'
                : 'Create Placement'}
          </button>
        </div>
      </form>

      {/* Active & Held Advertisement Placements List */}
      <div className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800 text-xs">
        {ads.map((ad) => {
          const mode = ad.creativeType || 'text';
          const thumbUrl = mode === 'image' ? sanitizeAdImageUrl(ad.imageUrl) : '';
          return (
            <div key={ad.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                {thumbUrl && (
                  <img
                    src={thumbUrl}
                    alt={ad.imageAlt || ad.name}
                    referrerPolicy="no-referrer"
                    className="w-16 h-11 object-cover border border-neutral-200 dark:border-neutral-700 shrink-0"
                  />
                )}
                <div className="space-y-0.5 min-w-0">
                  <p className="font-semibold flex flex-wrap items-center gap-2 text-neutral-950 dark:text-white">
                    <span>
                      {ad.name} ({ad.placement})
                    </span>
                    <span className="font-data text-[10px] uppercase text-neutral-500">
                      · {mode === 'image' ? 'IMAGE BANNER' : mode === 'code' ? `AD CODE (${ad.codeHeight || 160}px)` : 'TEXT BANNER'}
                    </span>
                    <span
                      className={`font-data text-[10px] uppercase ${
                        ad.active
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {ad.active ? 'ACTIVE' : 'ON HOLD'}
                    </span>
                  </p>
                  <p className="font-data text-neutral-500">
                    {ad.provider.toUpperCase()} · {ad.slotCode} · {ad.impressions.toLocaleString()} impr ·{' '}
                    {ad.clicks.toLocaleString()} clicks
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => startEdit(ad)}
                  className="font-semibold rgb-accent-text hover:underline"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(`/api/v1/admin/ads/${ad.id}`, {
                      method: 'PUT',
                      headers: authHeaders(),
                      body: JSON.stringify({ active: !ad.active }),
                    });
                    onToast(ad.active ? 'Ad placement placed on hold.' : 'Ad placement resumed.');
                    await onRefresh();
                  }}
                  className={`font-semibold hover:underline ${
                    ad.active
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {ad.active ? 'Hold' : 'Resume'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch(`/api/v1/admin/ads/${ad.id}`, {
                      method: 'DELETE',
                      headers: authHeaders(),
                    });
                    if (editingAdId === ad.id) resetForm();
                    onToast('Ad placement deleted.');
                    await onRefresh();
                  }}
                  className="text-red-600 font-semibold hover:underline"
                >
                  Delete
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
