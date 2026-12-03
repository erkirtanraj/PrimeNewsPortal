import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  CheckCircle2,
  FileSpreadsheet,
  Image as ImageIcon,
  LogOut,
  Megaphone,
  Pause,
  PlusCircle,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { useDocumentSeo } from '../hooks/useDocumentSeo';
import { sanitizeAdImageUrl } from '../lib/ad-creative';
import { formatPlacementGroup } from '../lib/ad-placements';
import type {
  AdAnalyticsSummary,
  AdFormat,
  AdInvoice,
  AdLanguageTarget,
  AdPlacementConfig,
  Advertisement,
  AdvertiserAccount,
  BannerSizePreset,
  DeviceTarget,
  PricingModel,
} from '../types/news';

interface AdvertiserSessionState {
  token: string;
  advertiser: AdvertiserAccount;
}

interface AdvertiserOverviewPayload {
  advertiser: AdvertiserAccount;
  campaigns: Advertisement[];
  invoices: AdInvoice[];
  analytics: AdAnalyticsSummary;
  placements: AdPlacementConfig[];
}

const MAX_UPLOAD_BYTES = 1_000_000;
const ALLOWED_UPLOAD_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

function defaultStartIso(): string {
  return new Date().toISOString().slice(0, 16);
}

function defaultEndIso(): string {
  return new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 16);
}

export function AdvertisePage() {
  const { lang, settings, categories, adPlacements } = usePortal();

  useDocumentSeo({
    title: `${lang === 'hi' ? 'हमारे साथ विज्ञापन दें' : 'Advertise With Us'} | ${settings.brandNameEn}`,
    description:
      lang === 'hi'
        ? 'Livenow24x7.com पर प्रत्यक्ष विज्ञापन अभियान बुक करें, क्रिएटिव अपलोड करें और वास्तविक प्रदर्शन ट्रैक करें।'
        : 'Book direct advertising campaigns on Livenow24x7.com, upload responsive banners, and track verified impressions and clicks.',
    canonicalPath: '/advertise',
  });

  // Strict in-memory advertiser Bearer token (never persisted to localStorage)
  const [session, setSession] = useState<AdvertiserSessionState | null>(null);
  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Registration & Login forms
  const [regForm, setRegForm] = useState({
    companyName: '',
    contactName: '',
    email: '',
    phone: '',
    website: '',
    gstNumber: '',
    password: '',
  });
  const [loginForm, setLoginForm] = useState({ email: '', password: '' });

  // Authenticated portal state
  const [activeTab, setActiveTab] = useState<'campaigns' | 'submit' | 'invoices'>('campaigns');
  const [overview, setOverview] = useState<AdvertiserOverviewPayload | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Campaign submission form
  const desktopFileRef = useRef<HTMLInputElement | null>(null);
  const mobileFileRef = useRef<HTMLInputElement | null>(null);
  const [submittingCampaign, setSubmittingCampaign] = useState(false);
  const [campaignError, setCampaignError] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile'>('desktop');
  const [campaignForm, setCampaignForm] = useState({
    campaignName: '',
    name: '',
    placement: 'home_top_banner',
    format: 'banner' as AdFormat,
    creativeType: 'image' as 'image' | 'text',
    bannerSize: '728x90' as BannerSizePreset,
    desktopImageUrl: '',
    mobileImageUrl: '',
    imageAlt: '',
    headlineEn: '',
    headlineHi: '',
    bodyEn: '',
    ctaEn: 'Learn More',
    targetUrl: 'https://',
    startsAt: defaultStartIso(),
    endsAt: defaultEndIso(),
    pricingModel: 'flat_rate' as PricingModel,
    budgetInr: 15000,
    rateInr: 15000,
    targetLanguage: 'both' as AdLanguageTarget,
    targetCategories: [] as string[],
    targetDevices: ['desktop', 'tablet', 'mobile'] as DeviceTarget[],
  });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const authHeaders = useCallback((): Record<string, string> => {
    const base: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (session?.token) {
      base.Authorization = `Bearer ${session.token}`;
    }
    return base;
  }, [session]);

  const loadOverview = useCallback(async () => {
    if (!session) return;
    setLoadingOverview(true);
    try {
      const res = await fetch('/api/v1/advertisers/me/overview', {
        credentials: 'same-origin',
        headers: authHeaders(),
      });
      if (res.status === 401) {
        setSession(null);
        setOverview(null);
        return;
      }
      if (res.ok) {
        const data: AdvertiserOverviewPayload = await res.json();
        setOverview(data);
      }
    } finally {
      setLoadingOverview(false);
    }
  }, [session, authHeaders]);

  // Attempt HttpOnly cookie session restoration on mount
  useEffect(() => {
    fetch('/api/v1/advertisers/me/overview', { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: AdvertiserOverviewPayload | null) => {
        if (data?.advertiser) {
          setSession((prev) => prev || { token: '', advertiser: data.advertiser });
          setOverview(data);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (session) {
      loadOverview();
    }
  }, [session, loadOverview]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await fetch('/api/v1/advertisers/register', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify(regForm),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuthError(payload.error || 'Could not register advertiser account.');
        return;
      }
      setSession({ token: payload.token || '', advertiser: payload.advertiser });
      setActiveTab('submit');
      showToast(
        lang === 'hi'
          ? 'विज्ञापनदाता खाता सफलतापूर्वक पंजीकृत हो गया।'
          : 'Advertiser account registered. Submit your first campaign below.'
      );
    } catch {
      setAuthError('Network error while registering advertiser account.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await fetch('/api/v1/advertisers/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify(loginForm),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuthError(payload.error || 'Invalid advertiser email or password.');
        return;
      }
      setSession({ token: payload.token || '', advertiser: payload.advertiser });
      setActiveTab('campaigns');
    } catch {
      setAuthError('Network error while signing in.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/v1/advertisers/logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: authHeaders(),
    }).catch(() => {});
    setSession(null);
    setOverview(null);
  };

  const handleBannerUpload = (target: 'desktopImageUrl' | 'mobileImageUrl', file?: File) => {
    if (!file) return;
    setCampaignError(null);
    if (!ALLOWED_UPLOAD_TYPES.has(file.type)) {
      setCampaignError('Only PNG, JPEG, WebP, or GIF banner images are allowed.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setCampaignError('Banner image must be 1 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      const safe = sanitizeAdImageUrl(raw);
      if (!safe) {
        setCampaignError('Could not validate selected image.');
        return;
      }
      setCampaignForm((prev) => ({
        ...prev,
        creativeType: 'image',
        [target]: safe,
        imageAlt: prev.imageAlt || file.name.replace(/\.[^.]+$/, ''),
      }));
    };
    reader.readAsDataURL(file);
  };

  const toggleDevice = (dev: DeviceTarget) => {
    setCampaignForm((prev) => {
      const exists = prev.targetDevices.includes(dev);
      const next = exists
        ? prev.targetDevices.filter((d) => d !== dev)
        : [...prev.targetDevices, dev];
      return { ...prev, targetDevices: next.length > 0 ? next : ['desktop'] };
    });
  };

  const toggleCategory = (slug: string) => {
    setCampaignForm((prev) => ({
      ...prev,
      targetCategories: prev.targetCategories.includes(slug)
        ? prev.targetCategories.filter((c) => c !== slug)
        : [...prev.targetCategories, slug],
    }));
  };

  const handleSubmitCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setCampaignError(null);
    setSubmittingCampaign(true);
    try {
      const res = await fetch('/api/v1/advertisers/me/campaigns', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          ...campaignForm,
          startsAt: new Date(campaignForm.startsAt).toISOString(),
          endsAt: new Date(campaignForm.endsAt).toISOString(),
        }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setCampaignError(payload.error || 'Could not submit campaign.');
        return;
      }
      setCampaignForm((prev) => ({
        ...prev,
        campaignName: '',
        name: '',
        headlineEn: '',
        headlineHi: '',
        bodyEn: '',
        desktopImageUrl: '',
        mobileImageUrl: '',
        targetUrl: 'https://',
      }));
      if (desktopFileRef.current) desktopFileRef.current.value = '';
      if (mobileFileRef.current) mobileFileRef.current.value = '';
      showToast(
        lang === 'hi'
          ? 'अभियान समीक्षा के लिए सबमिट किया गया और GST चालान तैयार हो गया।'
          : 'Campaign submitted for Editorial Approval and GST invoice generated.'
      );
      await loadOverview();
      setActiveTab('campaigns');
    } catch {
      setCampaignError('Network error while submitting campaign.');
    } finally {
      setSubmittingCampaign(false);
    }
  };

  const handlePauseCampaign = async (adId: string) => {
    const res = await fetch(`/api/v1/advertisers/me/campaigns/${adId}`, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({ campaignStatus: 'paused' }),
    });
    if (res.ok) {
      showToast('Campaign paused.');
      await loadOverview();
    }
  };

  const enabledPlacements = (overview?.placements || adPlacements).filter((p) => p.enabled);
  const safePreviewImg = sanitizeAdImageUrl(
    previewMode === 'mobile'
      ? campaignForm.mobileImageUrl || campaignForm.desktopImageUrl
      : campaignForm.desktopImageUrl || campaignForm.mobileImageUrl
  );

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Masthead */}
      <header className="rgb-page-masthead p-6 sm:p-7 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider rgb-accent-text">
            <Megaphone className="w-4 h-4" aria-hidden="true" />
            <span>
              {lang === 'hi' ? 'प्रत्यक्ष विज्ञापनदाता पोर्टल' : 'Direct Advertiser Self-Service Portal'}
            </span>
          </div>
          <h1 className="font-editorial text-3xl sm:text-4xl font-bold text-neutral-950 dark:text-white">
            {lang === 'hi'
              ? `${settings.brandNameHi} पर विज्ञापन अभियान चलाएँ`
              : `Advertise on ${settings.brandNameEn}`}
          </h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-300 max-w-2xl leading-relaxed">
            {lang === 'hi'
              ? 'द्विभाषी पाठकों तक पारदर्शी, ब्रांड-सुरक्षित विज्ञापन प्लेसमेंट के माध्यम से पहुँचें। सभी अभियानों की संपादकीय समीक्षा के बाद ही प्रकाशन होता है।'
              : 'Reach verified bilingual Hindi & English readers with contextual placements, transparent real-event analytics, and automated GST invoicing. Every campaign undergoes editorial review before going live.'}
          </p>
        </div>

        {session ? (
          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right text-xs">
              <p className="font-semibold text-neutral-950 dark:text-white">
                {session.advertiser.companyName}
              </p>
              <p className="font-data text-neutral-500">{session.advertiser.email}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="h-9 px-3 inline-flex items-center gap-1.5 text-xs font-semibold border border-neutral-300 dark:border-neutral-700 hover:border-red-600 text-neutral-700 dark:text-neutral-200"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'hi' ? 'साइन आउट' : 'Sign Out'}</span>
            </button>
          </div>
        ) : (
          <Link
            to="/page/advertiser-disclosure"
            className="text-xs font-semibold rgb-accent-text hover:underline whitespace-nowrap"
          >
            {lang === 'hi' ? 'विज्ञापन नीति पढ़ें' : 'Read Advertising Policy'}
          </Link>
        )}
      </header>

      {toast && (
        <div
          role="status"
          className="border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs font-semibold text-emerald-900 dark:text-emerald-200 flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      )}

      {/* UNAUTHENTICATED VIEW: Register / Login + Inventory Overview */}
      {!session ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Auth Card */}
          <div className="lg:col-span-6 bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-6 space-y-5">
            <div
              role="tablist"
              aria-label="Advertiser portal authentication mode"
              className="inline-flex p-1 bg-neutral-100 dark:bg-[#0B0E14] border border-neutral-200 dark:border-neutral-800 text-xs"
            >
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'register'}
                onClick={() => {
                  setAuthMode('register');
                  setAuthError(null);
                }}
                className={`px-4 py-1.5 font-semibold transition-colors ${
                  authMode === 'register'
                    ? 'rgb-accent-solid'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                {lang === 'hi' ? 'नया खाता पंजीकरण' : 'Register Company'}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authMode === 'login'}
                onClick={() => {
                  setAuthMode('login');
                  setAuthError(null);
                }}
                className={`px-4 py-1.5 font-semibold transition-colors ${
                  authMode === 'login'
                    ? 'rgb-accent-solid'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                {lang === 'hi' ? 'विज्ञापनदाता लॉगिन' : 'Advertiser Sign In'}
              </button>
            </div>

            {authMode === 'register' ? (
              <form onSubmit={handleRegister} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="adv-company" className="block font-semibold text-neutral-700 dark:text-neutral-300">
                      Company / Brand Name *
                    </label>
                    <input
                      id="adv-company"
                      required
                      value={regForm.companyName}
                      onChange={(e) => setRegForm((p) => ({ ...p, companyName: e.target.value }))}
                      placeholder="e.g. Bharat Solar Technologies Pvt Ltd"
                      className="w-full h-10 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="adv-contact" className="block font-semibold text-neutral-700 dark:text-neutral-300">
                      Contact Person *
                    </label>
                    <input
                      id="adv-contact"
                      required
                      value={regForm.contactName}
                      onChange={(e) => setRegForm((p) => ({ ...p, contactName: e.target.value }))}
                      placeholder="Full name"
                      className="w-full h-10 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="adv-email" className="block font-semibold text-neutral-700 dark:text-neutral-300">
                      Business Email *
                    </label>
                    <input
                      id="adv-email"
                      type="email"
                      required
                      value={regForm.email}
                      onChange={(e) => setRegForm((p) => ({ ...p, email: e.target.value }))}
                      placeholder="marketing@company.in"
                      className="w-full h-10 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="adv-phone" className="block font-semibold text-neutral-700 dark:text-neutral-300">
                      Phone Number *
                    </label>
                    <input
                      id="adv-phone"
                      required
                      value={regForm.phone}
                      onChange={(e) => setRegForm((p) => ({ ...p, phone: e.target.value }))}
                      placeholder="+91 98XXXXXXXX"
                      className="w-full h-10 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="adv-website" className="block font-semibold text-neutral-700 dark:text-neutral-300">
                      Website URL (Optional)
                    </label>
                    <input
                      id="adv-website"
                      value={regForm.website}
                      onChange={(e) => setRegForm((p) => ({ ...p, website: e.target.value }))}
                      placeholder="https://company.in"
                      className="w-full h-10 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="adv-gst" className="block font-semibold text-neutral-700 dark:text-neutral-300">
                      GSTIN (Optional for Tax Invoice)
                    </label>
                    <input
                      id="adv-gst"
                      value={regForm.gstNumber}
                      onChange={(e) => setRegForm((p) => ({ ...p, gstNumber: e.target.value }))}
                      placeholder="27AAFCB1234K1Z5"
                      className="w-full h-10 px-3 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label htmlFor="adv-password" className="block font-semibold text-neutral-700 dark:text-neutral-300">
                    Account Password * (min 8 characters)
                  </label>
                  <input
                    id="adv-password"
                    type="password"
                    required
                    minLength={8}
                    value={regForm.password}
                    onChange={(e) => setRegForm((p) => ({ ...p, password: e.target.value }))}
                    placeholder="Choose a strong password"
                    className="w-full h-10 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                  />
                </div>

                {authError && (
                  <p role="alert" className="text-xs font-semibold text-red-600 dark:text-red-400">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full h-10 rgb-accent-bg font-semibold text-sm disabled:opacity-60"
                >
                  {authBusy ? 'Creating Account...' : 'Create Advertiser Account'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleLogin} className="space-y-4 text-xs">
                <div className="space-y-1">
                  <label htmlFor="adv-login-email" className="block font-semibold text-neutral-700 dark:text-neutral-300">
                    Business Email *
                  </label>
                  <input
                    id="adv-login-email"
                    type="email"
                    required
                    value={loginForm.email}
                    onChange={(e) => setLoginForm((p) => ({ ...p, email: e.target.value }))}
                    placeholder="marketing@company.in"
                    className="w-full h-10 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="adv-login-password" className="block font-semibold text-neutral-700 dark:text-neutral-300">
                    Password *
                  </label>
                  <input
                    id="adv-login-password"
                    type="password"
                    required
                    value={loginForm.password}
                    onChange={(e) => setLoginForm((p) => ({ ...p, password: e.target.value }))}
                    placeholder="••••••••"
                    className="w-full h-10 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                  />
                </div>

                {authError && (
                  <p role="alert" className="text-xs font-semibold text-red-600 dark:text-red-400">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full h-10 rgb-accent-bg font-semibold text-sm disabled:opacity-60"
                >
                  {authBusy ? 'Signing In...' : 'Sign In to Advertiser Console'}
                </button>
              </form>
            )}
          </div>

          {/* Right Column: Standards & Placement Inventory */}
          <div className="lg:col-span-6 space-y-5">
            <div className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-6 space-y-4">
              <h2 className="font-editorial text-xl font-bold text-neutral-950 dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 rgb-accent-text" aria-hidden="true" />
                <span>{lang === 'hi' ? 'पारदर्शी विज्ञापन मानक' : 'Editorial & Brand Safety Standards'}</span>
              </h2>
              <ul className="space-y-2.5 text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed list-disc pl-5">
                <li>
                  <strong>Verified Real Metrics:</strong> Impressions are recorded only when banners enter the reader viewport, with automatic duplicate and bot filtering.
                </li>
                <li>
                  <strong>Mandatory Editorial Review:</strong> All direct campaigns enter a review queue before activation to protect reader trust and layout quality.
                </li>
                <li>
                  <strong>Contextual Targeting Only:</strong> Target by news category, Hindi/English edition, and device type without invasive personal profiling.
                </li>
                <li>
                  <strong>Transparent Billing:</strong> Instant GST-ready invoices (18% GST itemized) generated automatically for every submitted campaign.
                </li>
              </ul>
            </div>

            <div className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-6 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                Available Placement Inventory ({enabledPlacements.length} Active Slots)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                {enabledPlacements.slice(0, 8).map((slot) => (
                  <div
                    key={slot.id}
                    className="p-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-200 dark:border-neutral-800 space-y-0.5"
                  >
                    <p className="font-semibold text-neutral-900 dark:text-white">{slot.labelEn}</p>
                    <p className="font-data text-[11px] text-neutral-500">
                      {formatPlacementGroup(slot.group)} · Desktop {slot.desktopSize} · Mobile {slot.mobileSize}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* AUTHENTICATED ADVERTISER CONSOLE */
        <div className="space-y-6">
          {/* Sub-navigation */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 pb-3">
            <div role="tablist" aria-label="Advertiser dashboard sections" className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'campaigns'}
                onClick={() => setActiveTab('campaigns')}
                className={`px-4 py-2 font-semibold inline-flex items-center gap-1.5 border ${
                  activeTab === 'campaigns'
                    ? 'rgb-accent-bg border-transparent'
                    : 'bg-white dark:bg-[#121722] border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>My Campaigns ({overview?.campaigns.length || 0})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'submit'}
                onClick={() => setActiveTab('submit')}
                className={`px-4 py-2 font-semibold inline-flex items-center gap-1.5 border ${
                  activeTab === 'submit'
                    ? 'rgb-accent-bg border-transparent'
                    : 'bg-white dark:bg-[#121722] border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200'
                }`}
              >
                <PlusCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Submit New Campaign</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'invoices'}
                onClick={() => setActiveTab('invoices')}
                className={`px-4 py-2 font-semibold inline-flex items-center gap-1.5 border ${
                  activeTab === 'invoices'
                    ? 'rgb-accent-bg border-transparent'
                    : 'bg-white dark:bg-[#121722] border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Invoices & GST ({overview?.invoices.length || 0})</span>
              </button>
            </div>
          </div>

          {/* KPI Strip */}
          {overview && (
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
              {[
                { label: 'Active Campaigns', value: overview.analytics.totals.activeCampaigns },
                { label: 'Pending Review', value: overview.analytics.totals.pendingApprovalCampaigns },
                {
                  label: 'Verified Impressions',
                  value: overview.analytics.totals.totalImpressions.toLocaleString(),
                },
                {
                  label: 'Verified Clicks',
                  value: overview.analytics.totals.totalClicks.toLocaleString(),
                },
                { label: 'Click-Through Rate', value: `${overview.analytics.totals.ctr.toFixed(2)}%` },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-4 space-y-1"
                >
                  <p className="text-[11px] font-medium text-neutral-500">{kpi.label}</p>
                  <p className="font-data text-2xl font-bold text-neutral-950 dark:text-white tabular-nums">
                    {kpi.value}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* TAB 1: MY CAMPAIGNS */}
          {activeTab === 'campaigns' && (
            <div className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800">
              {loadingOverview && !overview ? (
                <p className="p-6 text-xs text-neutral-500">Loading your campaigns...</p>
              ) : !overview || overview.campaigns.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <p className="font-editorial text-xl font-bold text-neutral-950 dark:text-white">
                    No campaigns submitted yet
                  </p>
                  <p className="text-xs text-neutral-500">
                    Launch your first banner or native campaign to reach readers across desktop and mobile.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('submit')}
                    className="h-9 px-4 rgb-accent-bg text-xs font-semibold"
                  >
                    Submit Your First Campaign
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-neutral-200 dark:divide-neutral-800 text-xs">
                  {overview.campaigns.map((camp) => (
                    <div
                      key={camp.id}
                      className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-neutral-950 dark:text-white">
                            {camp.name}
                          </span>
                          <span
                            className={`font-data text-[10px] uppercase px-2 py-0.5 border ${
                              camp.campaignStatus === 'active'
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                                : camp.campaignStatus === 'pending_approval'
                                  ? 'border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                                  : camp.campaignStatus === 'rejected'
                                    ? 'border-red-300 bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300'
                                    : 'border-neutral-300 bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300'
                            }`}
                          >
                            {camp.campaignStatus === 'pending_approval'
                              ? 'Pending Approval'
                              : camp.campaignStatus || (camp.active ? 'active' : 'paused')}
                          </span>
                          <span className="font-data text-[11px] text-neutral-500">
                            Placement: {camp.placement}
                          </span>
                        </div>
                        <p className="text-neutral-600 dark:text-neutral-400">
                          Campaign: <strong>{camp.campaignName || camp.name}</strong> · Budget:{' '}
                          <span className="font-data">₹{(camp.budgetInr || 0).toLocaleString()}</span> (
                          {(camp.pricingModel || 'flat_rate').toUpperCase()})
                        </p>
                        <p className="font-data text-[11px] text-neutral-500 tabular-nums">
                          {camp.impressions.toLocaleString()} impressions · {camp.clicks.toLocaleString()}{' '}
                          clicks · Destination: {camp.targetUrl}
                        </p>
                        {camp.rejectionReason && (
                          <p className="text-red-600 dark:text-red-400 font-medium">
                            Review Note: {camp.rejectionReason}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        {camp.campaignStatus === 'active' && (
                          <button
                            type="button"
                            onClick={() => handlePauseCampaign(camp.id)}
                            className="h-8 px-3 inline-flex items-center gap-1 border border-amber-300 text-amber-800 dark:text-amber-300 font-semibold"
                          >
                            <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Pause</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: SUBMIT NEW CAMPAIGN */}
          {activeTab === 'submit' && (
            <form
              onSubmit={handleSubmitCampaign}
              className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-6 space-y-6 text-xs"
            >
              <div className="border-b border-neutral-200 dark:border-neutral-800 pb-4 space-y-1">
                <h2 className="font-editorial text-xl font-bold text-neutral-950 dark:text-white">
                  Submit Direct Advertising Campaign
                </h2>
                <p className="text-neutral-500">
                  Submit responsive banner or native creatives. Custom executable scripts are restricted to Newsroom Ad Ops for reader security.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label htmlFor="camp-name" className="block font-semibold">
                    Campaign Name *
                  </label>
                  <input
                    id="camp-name"
                    required
                    value={campaignForm.campaignName}
                    onChange={(e) => setCampaignForm((p) => ({ ...p, campaignName: e.target.value }))}
                    placeholder="e.g. Festive Solar Launch 2026"
                    className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="camp-ad-title" className="block font-semibold">
                    Advertisement Title *
                  </label>
                  <input
                    id="camp-ad-title"
                    required
                    value={campaignForm.name}
                    onChange={(e) => setCampaignForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="e.g. Homepage Leaderboard Banner"
                    className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="camp-placement" className="block font-semibold">
                    Placement Slot *
                  </label>
                  <select
                    id="camp-placement"
                    value={campaignForm.placement}
                    onChange={(e) => setCampaignForm((p) => ({ ...p, placement: e.target.value }))}
                    className="w-full h-9 px-2 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                  >
                    {enabledPlacements.map((slot) => (
                      <option key={slot.id} value={slot.id}>
                        [{formatPlacementGroup(slot.group)}] {slot.labelEn} ({slot.desktopSize})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="space-y-1">
                  <label htmlFor="camp-creative" className="block font-semibold">
                    Creative Type
                  </label>
                  <select
                    id="camp-creative"
                    value={campaignForm.creativeType}
                    onChange={(e) =>
                      setCampaignForm((p) => ({ ...p, creativeType: e.target.value as 'image' | 'text' }))
                    }
                    className="w-full h-9 px-2 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                  >
                    <option value="image">Image Banner (Desktop & Mobile)</option>
                    <option value="text">Native Text Card</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="camp-format" className="block font-semibold">
                    Ad Format
                  </label>
                  <select
                    id="camp-format"
                    value={campaignForm.format}
                    onChange={(e) => setCampaignForm((p) => ({ ...p, format: e.target.value as AdFormat }))}
                    className="w-full h-9 px-2 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                  >
                    <option value="banner">Display Banner</option>
                    <option value="native">Native In-Feed</option>
                    <option value="video_preroll">Video Pre-Roll Slate</option>
                    <option value="sponsored_article">Sponsored Feature Promo</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="camp-size" className="block font-semibold">
                    Banner Size Preset
                  </label>
                  <select
                    id="camp-size"
                    value={campaignForm.bannerSize}
                    onChange={(e) =>
                      setCampaignForm((p) => ({ ...p, bannerSize: e.target.value as BannerSizePreset }))
                    }
                    className="w-full h-9 px-2 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                  >
                    <option value="728x90">728×90 Leaderboard</option>
                    <option value="970x250">970×250 Billboard</option>
                    <option value="300x250">300×250 Medium Rectangle</option>
                    <option value="336x280">336×280 Large Rectangle</option>
                    <option value="320x100">320×100 Mobile Banner</option>
                    <option value="320x50">320×50 Mobile Sticky</option>
                    <option value="fluid">Responsive Fluid</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="camp-target-url" className="block font-semibold">
                    Destination URL * (https://)
                  </label>
                  <input
                    id="camp-target-url"
                    required
                    value={campaignForm.targetUrl}
                    onChange={(e) => setCampaignForm((p) => ({ ...p, targetUrl: e.target.value }))}
                    placeholder="https://yourbrand.in/offer"
                    className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                  />
                </div>
              </div>

              {/* Creative Headlines & Banner Uploads */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label htmlFor="camp-hl-en" className="block font-semibold">
                    Headline (English) *
                  </label>
                  <input
                    id="camp-hl-en"
                    required
                    value={campaignForm.headlineEn}
                    onChange={(e) => setCampaignForm((p) => ({ ...p, headlineEn: e.target.value }))}
                    placeholder="Clean Solar Microgrids for Indian Homes"
                    className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="camp-hl-hi" className="block font-semibold">
                    Headline (Hindi — Optional)
                  </label>
                  <input
                    id="camp-hl-hi"
                    value={campaignForm.headlineHi}
                    onChange={(e) => setCampaignForm((p) => ({ ...p, headlineHi: e.target.value }))}
                    placeholder="भारतीय घरों के लिए स्वच्छ सौर ऊर्जा"
                    className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="camp-cta" className="block font-semibold">
                    Call-to-Action Button
                  </label>
                  <input
                    id="camp-cta"
                    value={campaignForm.ctaEn}
                    onChange={(e) => setCampaignForm((p) => ({ ...p, ctaEn: e.target.value }))}
                    placeholder="Learn More"
                    className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                  />
                </div>
              </div>

              {campaignForm.creativeType === 'image' && (
                <div className="p-4 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-200 dark:border-neutral-800 space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label htmlFor="camp-desktop-img" className="block font-semibold">
                        Desktop Banner Image * (HTTPS URL or Upload ≤ 1MB)
                      </label>
                      <div className="flex gap-2">
                        <input
                          id="camp-desktop-img"
                          value={campaignForm.desktopImageUrl}
                          onChange={(e) => setCampaignForm((p) => ({ ...p, desktopImageUrl: e.target.value }))}
                          placeholder="https://cdn.brand.in/banner-desktop.jpg"
                          className="flex-1 h-9 px-3 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
                        />
                        <input
                          ref={desktopFileRef}
                          id="camp-desktop-file"
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          onChange={(e) => handleBannerUpload('desktopImageUrl', e.target.files?.[0])}
                          className="sr-only"
                        />
                        <label
                          htmlFor="camp-desktop-file"
                          className="h-9 px-3 inline-flex items-center gap-1.5 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#121722] cursor-pointer font-semibold whitespace-nowrap"
                        >
                          <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Upload</span>
                        </label>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label htmlFor="camp-mobile-img" className="block font-semibold">
                        Mobile Banner Image (Optional — defaults to Desktop)
                      </label>
                      <div className="flex gap-2">
                        <input
                          id="camp-mobile-img"
                          value={campaignForm.mobileImageUrl}
                          onChange={(e) => setCampaignForm((p) => ({ ...p, mobileImageUrl: e.target.value }))}
                          placeholder="https://cdn.brand.in/banner-mobile.jpg"
                          className="flex-1 h-9 px-3 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
                        />
                        <input
                          ref={mobileFileRef}
                          id="camp-mobile-file"
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          onChange={(e) => handleBannerUpload('mobileImageUrl', e.target.files?.[0])}
                          className="sr-only"
                        />
                        <label
                          htmlFor="camp-mobile-file"
                          className="h-9 px-3 inline-flex items-center gap-1.5 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#121722] cursor-pointer font-semibold whitespace-nowrap"
                        >
                          <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Upload</span>
                        </label>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Schedule & Budget */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="space-y-1">
                  <label htmlFor="camp-start" className="block font-semibold">
                    Start Date & Time *
                  </label>
                  <input
                    id="camp-start"
                    type="datetime-local"
                    required
                    value={campaignForm.startsAt}
                    onChange={(e) => setCampaignForm((p) => ({ ...p, startsAt: e.target.value }))}
                    className="w-full h-9 px-2 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="camp-end" className="block font-semibold">
                    End Date & Time *
                  </label>
                  <input
                    id="camp-end"
                    type="datetime-local"
                    required
                    value={campaignForm.endsAt}
                    onChange={(e) => setCampaignForm((p) => ({ ...p, endsAt: e.target.value }))}
                    className="w-full h-9 px-2 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="camp-pricing" className="block font-semibold">
                    Pricing Model
                  </label>
                  <select
                    id="camp-pricing"
                    value={campaignForm.pricingModel}
                    onChange={(e) => {
                      const pm = e.target.value as PricingModel;
                      setCampaignForm((p) => ({
                        ...p,
                        pricingModel: pm,
                        rateInr: pm === 'cpm' ? 180 : pm === 'cpc' ? 18 : p.budgetInr,
                      }));
                    }}
                    className="w-full h-9 px-2 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                  >
                    <option value="flat_rate">Flat-Rate Sponsorship</option>
                    <option value="cpm">CPM (Per 1,000 Impressions)</option>
                    <option value="cpc">CPC (Per Verified Click)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="camp-budget" className="block font-semibold">
                    Campaign Budget (INR ₹) *
                  </label>
                  <input
                    id="camp-budget"
                    type="number"
                    min={500}
                    required
                    value={campaignForm.budgetInr}
                    onChange={(e) =>
                      setCampaignForm((p) => ({
                        ...p,
                        budgetInr: Number(e.target.value) || 500,
                        rateInr: p.pricingModel === 'flat_rate' ? Number(e.target.value) || 500 : p.rateInr,
                      }))
                    }
                    className="w-full h-9 px-3 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="camp-lang" className="block font-semibold">
                    Target Language
                  </label>
                  <select
                    id="camp-lang"
                    value={campaignForm.targetLanguage}
                    onChange={(e) =>
                      setCampaignForm((p) => ({ ...p, targetLanguage: e.target.value as AdLanguageTarget }))
                    }
                    className="w-full h-9 px-2 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                  >
                    <option value="both">Hindi + English (Both)</option>
                    <option value="hi">Hindi Edition Only</option>
                    <option value="en">English Edition Only</option>
                  </select>
                </div>
              </div>

              {/* Contextual Targeting (Devices & Categories) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                <div className="space-y-2">
                  <span className="block font-semibold">Target Devices</span>
                  <div className="flex flex-wrap gap-3">
                    {(['desktop', 'tablet', 'mobile'] as DeviceTarget[]).map((dev) => (
                      <label key={dev} className="inline-flex items-center gap-1.5 cursor-pointer capitalize">
                        <input
                          type="checkbox"
                          checked={campaignForm.targetDevices.includes(dev)}
                          onChange={() => toggleDevice(dev)}
                          className="accent-[#b91c1c]"
                        />
                        <span>{dev}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <span className="block font-semibold">
                    Target News Categories (leave unchecked for run-of-site)
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {categories.slice(0, 10).map((cat) => {
                      const active = campaignForm.targetCategories.includes(cat.slug);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => toggleCategory(cat.slug)}
                          className={`px-2.5 py-1 border text-[11px] font-medium ${
                            active
                              ? 'rgb-accent-solid border-transparent'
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

              {/* Live Responsive Banner Preview */}
              <div className="p-4 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-200 dark:border-neutral-800 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 rgb-accent-text" aria-hidden="true" />
                    <span>Live Creative Preview</span>
                  </span>
                  <div className="inline-flex border border-neutral-300 dark:border-neutral-700 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setPreviewMode('desktop')}
                      className={`px-2.5 py-1 font-semibold ${
                        previewMode === 'desktop' ? 'rgb-accent-solid' : 'text-neutral-600 dark:text-neutral-300'
                      }`}
                    >
                      Desktop
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode('mobile')}
                      className={`px-2.5 py-1 font-semibold ${
                        previewMode === 'mobile' ? 'rgb-accent-solid' : 'text-neutral-600 dark:text-neutral-300'
                      }`}
                    >
                      Mobile
                    </button>
                  </div>
                </div>

                <div
                  className={`mx-auto border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#121722] overflow-hidden ${
                    previewMode === 'mobile' ? 'max-w-[340px]' : 'max-w-2xl'
                  }`}
                >
                  <div className="px-3 py-1 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-[10px] text-neutral-500">
                    <span>Advertisement · {session.advertiser.companyName}</span>
                    <span className="font-semibold rgb-accent-text">{campaignForm.ctaEn || 'Learn More'}</span>
                  </div>
                  {campaignForm.creativeType === 'image' && safePreviewImg ? (
                    <img
                      src={safePreviewImg}
                      alt={campaignForm.imageAlt || campaignForm.headlineEn || 'Banner preview'}
                      referrerPolicy="no-referrer"
                      className="w-full max-h-40 object-cover block"
                    />
                  ) : (
                    <div className="p-4 space-y-1">
                      <p className="text-sm font-semibold text-neutral-950 dark:text-white">
                        {campaignForm.headlineEn || 'Your campaign headline will appear here'}
                      </p>
                      <p className="text-xs text-neutral-500">
                        {campaignForm.bodyEn || 'Supporting copy and destination link preview'}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {campaignError && (
                <p role="alert" className="text-xs font-semibold text-red-600 dark:text-red-400">
                  {campaignError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                <p className="text-[11px] text-neutral-500 font-data">
                  Estimated Tax Invoice: ₹{campaignForm.budgetInr.toLocaleString()} + 18% GST (₹
                  {Math.round(campaignForm.budgetInr * 0.18).toLocaleString()}) ={' '}
                  <strong>₹{Math.round(campaignForm.budgetInr * 1.18).toLocaleString()}</strong>
                </p>
                <button
                  type="submit"
                  disabled={submittingCampaign}
                  className="h-10 px-6 rgb-accent-bg font-semibold text-xs disabled:opacity-60"
                >
                  {submittingCampaign ? 'Submitting...' : 'Submit Campaign for Approval'}
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: INVOICES & GST BILLING */}
          {activeTab === 'invoices' && (
            <div className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 overflow-x-auto">
              {!overview || overview.invoices.length === 0 ? (
                <p className="p-8 text-center text-xs text-neutral-500">
                  No invoices generated yet. Invoices are automatically created when you submit a campaign.
                </p>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-neutral-50 dark:bg-[#161C29] border-b border-neutral-200 dark:border-neutral-800">
                      <th className="px-4 py-3 font-semibold">Invoice #</th>
                      <th className="px-4 py-3 font-semibold">Campaign</th>
                      <th className="px-4 py-3 font-semibold">Model</th>
                      <th className="px-4 py-3 font-semibold text-right">Subtotal</th>
                      <th className="px-4 py-3 font-semibold text-right">GST (18%)</th>
                      <th className="px-4 py-3 font-semibold text-right">Total (INR)</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                    {overview.invoices.map((inv) => (
                      <tr key={inv.id}>
                        <td className="px-4 py-3 font-data font-semibold">{inv.invoiceNumber}</td>
                        <td className="px-4 py-3">{inv.campaignName}</td>
                        <td className="px-4 py-3 font-data uppercase">{inv.pricingModel}</td>
                        <td className="px-4 py-3 text-right font-data tabular-nums">
                          ₹{inv.subtotalInr.toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right font-data tabular-nums">
                          ₹{inv.gstInr.toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right font-data font-bold tabular-nums">
                          ₹{inv.totalInr.toLocaleString()}
                        </td>
                        <td className="px-4 py-3 font-data uppercase">
                          <span
                            className={
                              inv.status === 'paid'
                                ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                : inv.status === 'void'
                                  ? 'text-red-600'
                                  : 'text-amber-700 dark:text-amber-400 font-semibold'
                            }
                          >
                            {inv.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
