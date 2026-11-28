import React, { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  BarChart3,
  Building2,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  LayoutGrid,
  Megaphone,
  Pause,
  Play,
  Plus,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { hasAdPermission } from '../lib/access-control';
import {
  buildSandboxedAdSrcDoc,
  normalizeAdCodeHeight,
  sanitizeAdImageUrl,
} from '../lib/ad-creative';
import { DEFAULT_AD_PLACEMENTS } from '../lib/ad-placements';
import { DEFAULT_AD_SETTINGS } from '../data/seedData';
import { AmsOverviewTab } from './ams/AmsOverviewTab';
import {
  adToCampaignFormValues,
  AmsCampaignForm,
  createEmptyCampaignForm,
  type AmsCampaignFormValues,
} from './ams/AmsCampaignForm';
import { AmsPlacementsTab } from './ams/AmsPlacementsTab';
import { AmsAdvertisersTab } from './ams/AmsAdvertisersTab';
import { AmsSettingsTab } from './ams/AmsSettingsTab';
import type {
  AdAnalyticsFilter,
  AdAnalyticsSummary,
  AdInvoice,
  AdPlacementConfig,
  AdSettings,
  Advertisement,
  AdvertiserAccount,
  Category,
  MediaAsset,
  PermissionKey,
} from '../types/news';

interface AdminAdsPanelProps {
  ads: Advertisement[];
  media: MediaAsset[];
  categories?: Category[];
  effectivePermissions?: PermissionKey[];
  authHeaders: () => Record<string, string>;
  onRefresh: () => Promise<void>;
  onToast: (message: string) => void;
}

type AmsSubTab = 'overview' | 'campaigns' | 'placements' | 'advertisers' | 'settings';

const DEFAULT_FILTERS: Required<AdAnalyticsFilter> = {
  dateRange: '30d',
  advertiserId: 'all',
  campaignName: '',
  placement: 'all',
  format: 'all',
  status: 'all',
  language: 'all',
  category: 'all',
};

const EMPTY_SUMMARY: AdAnalyticsSummary = {
  totals: {
    totalAds: 0,
    activeCampaigns: 0,
    scheduledCampaigns: 0,
    expiredCampaigns: 0,
    pendingApprovalCampaigns: 0,
    pausedCampaigns: 0,
    totalImpressions: 0,
    totalClicks: 0,
    filteredEvents: 0,
    ctr: 0,
    estimatedRevenueInr: 0,
  },
  byDate: [],
  byAdvertiser: [],
  byPlacement: [],
};

export function AdminAdsPanel({
  ads: fallbackAds,
  media,
  categories = [],
  effectivePermissions = ['ads.manage'],
  authHeaders,
  onRefresh,
  onToast,
}: AdminAdsPanelProps) {
  const { syncAdToFirestore, syncAdSettingsToFirestore } = usePortal();

  const canCreate = hasAdPermission(effectivePermissions, 'ads.create');
  const canEdit = hasAdPermission(effectivePermissions, 'ads.edit');
  const canDelete = hasAdPermission(effectivePermissions, 'ads.delete');
  const canApprove = hasAdPermission(effectivePermissions, 'ads.approve');
  const canPublish = hasAdPermission(effectivePermissions, 'ads.publish');
  const canBilling = hasAdPermission(effectivePermissions, 'ads.billing');
  const canSettings = hasAdPermission(effectivePermissions, 'ads.settings');

  const [subTab, setSubTab] = useState<AmsSubTab>('overview');
  const [filters, setFilters] = useState<Required<AdAnalyticsFilter>>(DEFAULT_FILTERS);
  const [loadingDash, setLoadingDash] = useState(false);

  const [summary, setSummary] = useState<AdAnalyticsSummary>(EMPTY_SUMMARY);
  const [ads, setAds] = useState<Advertisement[]>(fallbackAds);
  const [advertisers, setAdvertisers] = useState<AdvertiserAccount[]>([]);
  const [placements, setPlacements] = useState<AdPlacementConfig[]>(DEFAULT_AD_PLACEMENTS);
  const [invoices, setInvoices] = useState<AdInvoice[]>([]);
  const [adSettings, setAdSettings] = useState<AdSettings>(DEFAULT_AD_SETTINGS);

  // Campaign CRUD state
  const [showForm, setShowForm] = useState(false);
  const [editingAdId, setEditingAdId] = useState<string | null>(null);
  const [form, setForm] = useState<AmsCampaignFormValues>(createEmptyCampaignForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [previewAd, setPreviewAd] = useState<Advertisement | null>(null);
  const [listStatusFilter, setListStatusFilter] = useState<string>('all');

  const loadDashboard = useCallback(async () => {
    setLoadingDash(true);
    try {
      const qs = new URLSearchParams({
        dateRange: filters.dateRange,
        advertiserId: filters.advertiserId,
        campaignName: filters.campaignName,
        placement: filters.placement,
        format: filters.format,
        status: filters.status,
        language: filters.language,
        category: filters.category,
      });
      const res = await fetch(`/api/v1/admin/ams/dashboard?${qs.toString()}`, {
        headers: authHeaders(),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.summary) setSummary(data.summary);
      if (Array.isArray(data.ads)) setAds(data.ads);
      if (Array.isArray(data.advertisers)) setAdvertisers(data.advertisers);
      if (Array.isArray(data.placements)) setPlacements(data.placements);
      if (Array.isArray(data.invoices)) setInvoices(data.invoices);
      if (data.settings) setAdSettings(data.settings);
    } catch {
      // keep existing fallback state
    } finally {
      setLoadingDash(false);
    }
  }, [filters, authHeaders]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (ads.length === 0 && fallbackAds.length > 0) {
      setAds(fallbackAds);
    }
  }, [fallbackAds, ads.length]);

  const refreshAll = async () => {
    await Promise.all([loadDashboard(), onRefresh()]);
  };

  const resetForm = () => {
    setEditingAdId(null);
    setForm(createEmptyCampaignForm());
    setFormError(null);
    setShowForm(false);
  };

  const handleSaveCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);
    try {
      const url = editingAdId ? `/api/v1/admin/ads/${editingAdId}` : '/api/v1/admin/ads';
      const payload = {
        ...form,
        startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : undefined,
        endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : undefined,
        codeHeight: normalizeAdCodeHeight(form.codeHeight, form.placement),
      };
      const res = await fetch(url, {
        method: editingAdId ? 'PUT' : 'POST',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(result.error || 'Failed to save advertisement campaign.');
        return;
      }
      if (result.data) {
        syncAdToFirestore(result.data).catch(() => {});
      }
      const wasEditing = Boolean(editingAdId);
      resetForm();
      onToast(wasEditing ? 'Advertisement campaign updated.' : 'Advertisement campaign created.');
      await refreshAll();
    } catch {
      setFormError('Network error while saving campaign.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLifecycleAction = async (
    ad: Advertisement,
    action: 'activate' | 'pause' | 'expire' | 'archive'
  ) => {
    const res = await fetch(`/api/v1/admin/ads/${ad.id}/status`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ action }),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      onToast(payload.error || 'Unable to update campaign status.');
      return;
    }
    if (payload.data) syncAdToFirestore(payload.data).catch(() => {});
    onToast(`Campaign "${ad.name}" -> ${action}.`);
    await refreshAll();
  };

  const handleDuplicate = async (ad: Advertisement) => {
    const res = await fetch(`/api/v1/admin/ads/${ad.id}/duplicate`, {
      method: 'POST',
      headers: authHeaders(),
    });
    if (res.ok) {
      onToast(`Duplicated "${ad.name}" as draft.`);
      await refreshAll();
    }
  };

  const handleDelete = async (ad: Advertisement) => {
    const res = await fetch(`/api/v1/admin/ads/${ad.id}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    if (res.ok) {
      if (editingAdId === ad.id) resetForm();
      onToast(`Deleted "${ad.name}".`);
      await refreshAll();
    }
  };

  const pendingCount = ads.filter(
    (a) => a.approvalStatus === 'pending' || a.campaignStatus === 'pending_approval'
  ).length;

  const filteredCampaignList =
    listStatusFilter === 'all'
      ? ads
      : ads.filter((a) => (a.campaignStatus || (a.active ? 'active' : 'paused')) === listStatusFilter);

  const tabs: Array<{ id: AmsSubTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Analytics Overview', icon: <BarChart3 className="w-3.5 h-3.5" /> },
    { id: 'campaigns', label: `Campaigns & Ads (${ads.length})`, icon: <Megaphone className="w-3.5 h-3.5" /> },
    { id: 'placements', label: `Placements (${placements.length})`, icon: <LayoutGrid className="w-3.5 h-3.5" /> },
    {
      id: 'advertisers',
      label: `Advertisers & Billing${pendingCount > 0 ? ` (${pendingCount} pending)` : ''}`,
      icon: <Building2 className="w-3.5 h-3.5" />,
    },
    { id: 'settings', label: 'Networks & Privacy', icon: <Settings2 className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="space-y-6">
      {/* AMS Sub-Navigation Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-3">
        <div
          role="tablist"
          aria-label="Advertisement Management System Sections"
          className="flex flex-wrap items-center gap-1.5 text-xs"
        >
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={subTab === tab.id}
              onClick={() => setSubTab(tab.id)}
              className={`px-3.5 py-2 inline-flex items-center gap-1.5 font-semibold border transition-colors ${
                subTab === tab.id
                  ? 'rgb-accent-bg border-transparent'
                  : 'bg-white dark:bg-[#121722] border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:border-neutral-400'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={() => {
              setSubTab('campaigns');
              setEditingAdId(null);
              setForm(createEmptyCampaignForm());
              setShowForm(true);
            }}
            className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold rgb-accent-bg whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New Ad Campaign</span>
          </button>
        )}
      </div>

      {/* SUB-TAB 1: ANALYTICS OVERVIEW */}
      {subTab === 'overview' && (
        <AmsOverviewTab
          summary={summary}
          filter={filters}
          onFilterChange={setFilters}
          onResetFilters={() => setFilters(DEFAULT_FILTERS)}
          advertisers={advertisers}
          placements={placements}
          categories={categories}
          loading={loadingDash}
        />
      )}

      {/* SUB-TAB 2: CAMPAIGNS & ADS CRUD */}
      {subTab === 'campaigns' && (
        <div className="space-y-6">
          {showForm && (
            <AmsCampaignForm
              editingAdId={editingAdId}
              form={form}
              setForm={setForm}
              placements={placements}
              categories={categories}
              media={media}
              submitting={submitting}
              formError={formError}
              setFormError={setFormError}
              onSubmit={handleSaveCampaign}
              onCancel={resetForm}
            />
          )}

          {/* Status Filter Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {['all', 'active', 'scheduled', 'pending_approval', 'paused', 'expired', 'archived', 'rejected'].map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setListStatusFilter(st)}
                    className={`px-2.5 py-1 border font-semibold capitalize ${
                      listStatusFilter === st
                        ? 'rgb-accent-solid border-transparent'
                        : 'bg-white dark:bg-[#121722] border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300'
                    }`}
                  >
                    {st.replace('_', ' ')}
                  </button>
                )
              )}
            </div>
            {!showForm && canCreate && (
              <button
                type="button"
                onClick={() => {
                  setEditingAdId(null);
                  setForm(createEmptyCampaignForm());
                  setShowForm(true);
                }}
                className="text-xs font-semibold rgb-accent-text hover:underline"
              >
                + Open Campaign Builder
              </button>
            )}
          </div>

          {/* Inline Preview Drawer */}
          {previewAd && (
            <div className="bg-white dark:bg-[#121722] border-2 rgb-accent-border p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <p className="font-bold text-neutral-950 dark:text-white">
                  Preview: {previewAd.name} ({previewAd.placement})
                </p>
                <button
                  type="button"
                  onClick={() => setPreviewAd(null)}
                  aria-label="Close preview"
                  className="p-1 text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {previewAd.creativeType === 'code' && previewAd.adCode ? (
                <iframe
                  title={`Preview ${previewAd.name}`}
                  srcDoc={buildSandboxedAdSrcDoc(previewAd.adCode)}
                  sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
                  referrerPolicy="no-referrer"
                  width="100%"
                  height={normalizeAdCodeHeight(previewAd.codeHeight, previewAd.placement)}
                  className="w-full border border-neutral-200 dark:border-neutral-800 block"
                />
              ) : (
                <div className="max-w-xl border border-neutral-200 dark:border-neutral-700 p-3 space-y-2">
                  <p className="text-[10px] uppercase text-neutral-500">
                    Advertisement · {previewAd.advertiserName || previewAd.provider.toUpperCase()}
                  </p>
                  {sanitizeAdImageUrl(previewAd.desktopImageUrl || previewAd.imageUrl) && (
                    <img
                      src={sanitizeAdImageUrl(previewAd.desktopImageUrl || previewAd.imageUrl)}
                      alt={previewAd.imageAlt || previewAd.name}
                      referrerPolicy="no-referrer"
                      className="w-full max-h-40 object-cover"
                    />
                  )}
                  <p className="font-semibold text-sm text-neutral-950 dark:text-white">{previewAd.headlineEn}</p>
                  {previewAd.bodyEn && <p className="text-neutral-600 dark:text-neutral-300">{previewAd.bodyEn}</p>}
                  <p className="font-data text-[11px] text-neutral-500">Destination: {previewAd.targetUrl}</p>
                </div>
              )}
            </div>
          )}

          {/* Campaigns Inventory List */}
          <div className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800 text-xs">
            {filteredCampaignList.length === 0 ? (
              <p className="p-8 text-center text-neutral-500">
                No advertisement campaigns match this status filter.
              </p>
            ) : (
              filteredCampaignList.map((ad) => {
                const status = ad.campaignStatus || (ad.active ? 'active' : 'paused');
                const thumb = sanitizeAdImageUrl(ad.desktopImageUrl || ad.imageUrl);
                const ctr = ad.impressions > 0 ? ((ad.clicks / ad.impressions) * 100).toFixed(2) : '0.00';

                return (
                  <div key={ad.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5 min-w-0">
                      {thumb && (
                        <img
                          src={thumb}
                          alt={ad.imageAlt || ad.name}
                          referrerPolicy="no-referrer"
                          className="w-20 h-12 object-cover border border-neutral-200 dark:border-neutral-700 shrink-0"
                        />
                      )}
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-neutral-950 dark:text-white">
                            {ad.name}
                          </span>
                          <span
                            className={`font-data text-[10px] uppercase px-1.5 py-0.5 border ${
                              status === 'active'
                                ? 'border-emerald-300 text-emerald-700 dark:text-emerald-400'
                                : status === 'pending_approval'
                                  ? 'border-amber-300 text-amber-700 dark:text-amber-400'
                                  : status === 'scheduled'
                                    ? 'border-blue-300 text-blue-700 dark:text-blue-400'
                                    : status === 'rejected'
                                      ? 'border-red-300 text-red-700 dark:text-red-400'
                                      : 'border-neutral-300 text-neutral-600 dark:text-neutral-400'
                            }`}
                          >
                            {status.replace('_', ' ')}
                          </span>
                          <span className="font-data text-[10px] uppercase text-neutral-500">
                            {ad.provider} · {ad.format || 'banner'} · {ad.placement}
                          </span>
                        </div>
                        <p className="text-neutral-600 dark:text-neutral-400">
                          {ad.advertiserName || 'Editorial'} · Campaign: {ad.campaignName || ad.name} · Priority{' '}
                          <span className="font-data">{ad.priority ?? 60}</span>
                        </p>
                        <p className="font-data text-[11px] text-neutral-500 tabular-nums">
                          {ad.impressions.toLocaleString()} impr · {ad.clicks.toLocaleString()} clicks · CTR {ctr}%
                          {ad.budgetInr ? ` · Budget ₹${ad.budgetInr.toLocaleString()}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewAd(ad)}
                        className="inline-flex items-center gap-1 font-semibold text-neutral-700 dark:text-neutral-200 hover:underline"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Preview</span>
                      </button>

                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAdId(ad.id);
                            setForm(adToCampaignFormValues(ad));
                            setFormError(null);
                            setShowForm(true);
                          }}
                          className="font-semibold rgb-accent-text hover:underline"
                        >
                          Edit
                        </button>
                      )}

                      {canCreate && (
                        <button
                          type="button"
                          onClick={() => handleDuplicate(ad)}
                          className="inline-flex items-center gap-1 text-neutral-600 dark:text-neutral-300 hover:underline"
                        >
                          <Copy className="w-3 h-3" aria-hidden="true" />
                          <span>Duplicate</span>
                        </button>
                      )}

                      {canApprove && status === 'pending_approval' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await fetch(`/api/v1/admin/ads/${ad.id}/approval`, {
                              method: 'POST',
                              headers: authHeaders(),
                              body: JSON.stringify({ decision: 'approve', activate: true }),
                            });
                            if (res.ok) {
                              onToast(`Approved and activated "${ad.name}".`);
                              await refreshAll();
                            }
                          }}
                          className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold hover:underline"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Approve</span>
                        </button>
                      )}

                      {canPublish && status !== 'pending_approval' && (
                        <>
                          {status === 'active' ? (
                            <button
                              type="button"
                              onClick={() => handleLifecycleAction(ad, 'pause')}
                              className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-semibold hover:underline"
                            >
                              <Pause className="w-3 h-3" aria-hidden="true" />
                              <span>Pause</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleLifecycleAction(ad, 'activate')}
                              className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold hover:underline"
                            >
                              <Play className="w-3 h-3" aria-hidden="true" />
                              <span>Activate</span>
                            </button>
                          )}
                          {status !== 'expired' && (
                            <button
                              type="button"
                              onClick={() => handleLifecycleAction(ad, 'expire')}
                              className="inline-flex items-center gap-1 text-neutral-600 dark:text-neutral-400 hover:underline"
                            >
                              <Clock className="w-3 h-3" aria-hidden="true" />
                              <span>Expire</span>
                            </button>
                          )}
                          {status !== 'archived' && (
                            <button
                              type="button"
                              onClick={() => handleLifecycleAction(ad, 'archive')}
                              className="inline-flex items-center gap-1 text-neutral-600 dark:text-neutral-400 hover:underline"
                            >
                              <Archive className="w-3 h-3" aria-hidden="true" />
                              <span>Archive</span>
                            </button>
                          )}
                        </>
                      )}

                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDelete(ad)}
                          className="inline-flex items-center gap-1 text-red-600 font-semibold hover:underline"
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: 27 PLACEMENTS REGISTRY */}
      {subTab === 'placements' && (
        <AmsPlacementsTab
          placements={placements}
          canEditSettings={canSettings}
          authHeaders={authHeaders}
          onRefresh={refreshAll}
          onToast={onToast}
        />
      )}

      {/* SUB-TAB 4: DIRECT ADVERTISERS, APPROVAL QUEUE & GST BILLING */}
      {subTab === 'advertisers' && (
        <AmsAdvertisersTab
          ads={ads}
          advertisers={advertisers}
          invoices={invoices}
          canApprove={canApprove}
          canBilling={canBilling}
          authHeaders={authHeaders}
          onRefresh={refreshAll}
          onToast={onToast}
        />
      )}

      {/* SUB-TAB 5: ADSENSE, GAM, ADMOB WEB & CONSENT SETTINGS */}
      {subTab === 'settings' && (
        <AmsSettingsTab
          settings={adSettings}
          canEditSettings={canSettings}
          authHeaders={authHeaders}
          onSaved={async (updated) => {
            setAdSettings(updated);
            syncAdSettingsToFirestore(updated).catch(() => {});
            await refreshAll();
          }}
          onToast={onToast}
        />
      )}
    </div>
  );
}
