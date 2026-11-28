import React, { useEffect, useState } from 'react';
import { Save, ShieldCheck } from 'lucide-react';
import type { AdSettings } from '../../types/news';

interface AmsSettingsTabProps {
  settings: AdSettings;
  canEditSettings: boolean;
  authHeaders: () => Record<string, string>;
  onSaved: (updated: AdSettings) => Promise<void>;
  onToast: (msg: string) => void;
}

export function AmsSettingsTab({
  settings,
  canEditSettings,
  authHeaders,
  onSaved,
  onToast,
}: AmsSettingsTabProps) {
  const [draft, setDraft] = useState<AdSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch('/api/v1/admin/ams/settings', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify(draft),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(payload.error || 'Could not save network & privacy settings.');
        return;
      }
      onToast('Ad network and privacy settings saved.');
      await onSaved(payload.data || draft);
    } catch {
      setError('Network error while saving settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 text-xs">
      {/* Google AdSense */}
      <section className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-sm text-neutral-950 dark:text-white">Google AdSense Integration</h3>
            <p className="text-[11px] text-neutral-500">
              Loads AdSense asynchronously only when enabled and respects reader privacy consent mode.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
            <input
              type="checkbox"
              disabled={!canEditSettings}
              checked={draft.adsenseEnabled}
              onChange={(e) => setDraft((p) => ({ ...p, adsenseEnabled: e.target.checked }))}
              className="accent-[#b91c1c]"
            />
            <span>Enable AdSense</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label htmlFor="set-adsense-pub" className="block font-semibold">
              AdSense Publisher ID (ca-pub-XXXXXXXXXXXXXXXX)
            </label>
            <input
              id="set-adsense-pub"
              disabled={!canEditSettings}
              value={draft.adsensePublisherId}
              onChange={(e) => setDraft((p) => ({ ...p, adsensePublisherId: e.target.value }))}
              placeholder="ca-pub-1234567890123456"
              className="w-full h-9 px-3 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
            />
          </div>
          <div className="flex items-end pb-2">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                disabled={!canEditSettings}
                checked={draft.adsenseAutoAds}
                onChange={(e) => setDraft((p) => ({ ...p, adsenseAutoAds: e.target.checked }))}
                className="accent-[#b91c1c]"
              />
              <span>Enable AdSense Auto Ads (Global Loader)</span>
            </label>
          </div>
        </div>
      </section>

      {/* Google Ad Manager & AdMob Web */}
      <section className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-sm text-neutral-950 dark:text-white">
              Google Ad Manager (GPT) & AdMob Web
            </h3>
            <p className="text-[11px] text-neutral-500">
              Supports Single-Request Architecture (SRA), responsive size mapping, lazy loading, and empty-div collapse.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
            <input
              type="checkbox"
              disabled={!canEditSettings}
              checked={draft.gamEnabled}
              onChange={(e) => setDraft((p) => ({ ...p, gamEnabled: e.target.checked }))}
              className="accent-[#b91c1c]"
            />
            <span>Enable GAM (GPT)</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label htmlFor="set-gam-net" className="block font-semibold">
              GAM Network Code / Base Path
            </label>
            <input
              id="set-gam-net"
              disabled={!canEditSettings}
              value={draft.gamNetworkCode}
              onChange={(e) => setDraft((p) => ({ ...p, gamNetworkCode: e.target.value }))}
              placeholder="/12345678/samacharsetu"
              className="w-full h-9 px-3 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="set-admob-app" className="block font-semibold">
              AdMob Web / Companion App ID (Optional)
            </label>
            <input
              id="set-admob-app"
              disabled={!canEditSettings}
              value={draft.admobAppId}
              onChange={(e) => setDraft((p) => ({ ...p, admobAppId: e.target.value }))}
              placeholder="ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY"
              className="w-full h-9 px-3 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-5 pt-1">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              disabled={!canEditSettings}
              checked={draft.gamSingleRequest}
              onChange={(e) => setDraft((p) => ({ ...p, gamSingleRequest: e.target.checked }))}
              className="accent-[#b91c1c]"
            />
            <span>GPT Single Request Architecture</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              disabled={!canEditSettings}
              checked={draft.gamLazyLoad}
              onChange={(e) => setDraft((p) => ({ ...p, gamLazyLoad: e.target.checked }))}
              className="accent-[#b91c1c]"
            />
            <span>Lazy-Load Slots Near Viewport</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              disabled={!canEditSettings}
              checked={draft.admobWebEnabled}
              onChange={(e) => setDraft((p) => ({ ...p, admobWebEnabled: e.target.checked }))}
              className="accent-[#b91c1c]"
            />
            <span>Enable AdMob Web-Compatible Mobile Slots</span>
          </label>
        </div>
      </section>

      {/* Consent, Privacy & Disclosure */}
      <section className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-5 space-y-4">
        <h3 className="font-bold text-sm text-neutral-950 dark:text-white flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 rgb-accent-text" aria-hidden="true" />
          <span>Reader Consent (CMP), Disclosure & Direct Portal</span>
        </h3>

        <div className="flex flex-wrap gap-5">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              disabled={!canEditSettings}
              checked={draft.consentRequired}
              onChange={(e) => setDraft((p) => ({ ...p, consentRequired: e.target.checked }))}
              className="accent-[#b91c1c]"
            />
            <span>Show Privacy & Ad Consent Banner</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              disabled={!canEditSettings}
              checked={draft.defaultNonPersonalizedAds}
              onChange={(e) => setDraft((p) => ({ ...p, defaultNonPersonalizedAds: e.target.checked }))}
              className="accent-[#b91c1c]"
            />
            <span>Default to Non-Personalized Ads (NPA) until Consent</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              disabled={!canEditSettings}
              checked={draft.allowDirectAdvertiserSignup}
              onChange={(e) => setDraft((p) => ({ ...p, allowDirectAdvertiserSignup: e.target.checked }))}
              className="accent-[#b91c1c]"
            />
            <span>Allow Self-Service Advertiser Sign-Up (/advertise)</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="space-y-1">
            <label htmlFor="set-disc-en" className="block font-semibold">Disclosure Label (EN)</label>
            <input
              id="set-disc-en"
              disabled={!canEditSettings}
              value={draft.disclosureTextEn}
              onChange={(e) => setDraft((p) => ({ ...p, disclosureTextEn: e.target.value }))}
              className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="set-disc-hi" className="block font-semibold">Disclosure Label (HI)</label>
            <input
              id="set-disc-hi"
              disabled={!canEditSettings}
              value={draft.disclosureTextHi}
              onChange={(e) => setDraft((p) => ({ ...p, disclosureTextHi: e.target.value }))}
              className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="set-retention" className="block font-semibold">Event Retention (Days)</label>
            <input
              id="set-retention"
              type="number"
              min={7}
              max={365}
              disabled={!canEditSettings}
              value={draft.dataRetentionDays}
              onChange={(e) => setDraft((p) => ({ ...p, dataRetentionDays: Number(e.target.value) || 90 }))}
              className="w-full h-9 px-3 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="set-privacy-url" className="block font-semibold">Privacy Policy URL</label>
            <input
              id="set-privacy-url"
              disabled={!canEditSettings}
              value={draft.privacyPolicyUrl}
              onChange={(e) => setDraft((p) => ({ ...p, privacyPolicyUrl: e.target.value }))}
              className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
            />
          </div>
        </div>
      </section>

      {error && (
        <p role="alert" className="text-xs font-semibold text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      {canEditSettings && (
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="h-9 px-5 inline-flex items-center gap-1.5 rgb-accent-bg font-semibold disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{saving ? 'Saving...' : 'Save Ad Network & Privacy Settings'}</span>
          </button>
        </div>
      )}
    </form>
  );
}
