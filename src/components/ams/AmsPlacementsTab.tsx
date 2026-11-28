import { useState } from 'react';
import { Save } from 'lucide-react';
import { formatPlacementGroup, PLACEMENT_GROUPS } from '../../lib/ad-placements';
import type { AdPlacementConfig, PlacementGroup } from '../../types/news';

interface AmsPlacementsTabProps {
  placements: AdPlacementConfig[];
  canEditSettings: boolean;
  authHeaders: () => Record<string, string>;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function AmsPlacementsTab({
  placements,
  canEditSettings,
  authHeaders,
  onRefresh,
  onToast,
}: AmsPlacementsTabProps) {
  const [groupFilter, setGroupFilter] = useState<'all' | PlacementGroup>('all');
  const [drafts, setDrafts] = useState<
    Record<
      string,
      {
        enabled: boolean;
        defaultProviderMode: AdPlacementConfig['defaultProviderMode'];
        adsenseSlotId: string;
        gamAdUnitPath: string;
      }
    >
  >({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const getDraft = (slot: AdPlacementConfig) =>
    drafts[slot.id] || {
      enabled: slot.enabled,
      defaultProviderMode: slot.defaultProviderMode,
      adsenseSlotId: slot.adsenseSlotId || '',
      gamAdUnitPath: slot.gamAdUnitPath || '',
    };

  const updateDraft = (slot: AdPlacementConfig, patch: Partial<ReturnType<typeof getDraft>>) => {
    setDrafts((prev) => ({
      ...prev,
      [slot.id]: { ...getDraft(slot), ...patch },
    }));
  };

  const handleSaveSlot = async (slot: AdPlacementConfig) => {
    const draft = getDraft(slot);
    setSavingId(slot.id);
    try {
      const res = await fetch(`/api/v1/admin/ams/placements/${slot.id}`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify(draft),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        onToast(payload.error || 'Could not save placement settings.');
        return;
      }
      onToast(`Saved placement "${slot.labelEn}".`);
      await onRefresh();
    } finally {
      setSavingId(null);
    }
  };

  const visibleGroups =
    groupFilter === 'all' ? PLACEMENT_GROUPS : PLACEMENT_GROUPS.filter((g) => g === groupFilter);

  return (
    <div className="space-y-5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-4">
        <div>
          <h3 className="font-bold text-sm text-neutral-950 dark:text-white">
            Centralized Placement Registry ({placements.length} Slots)
          </h3>
          <p className="text-[11px] text-neutral-500">
            Toggle individual slots on/off, assign AdSense Slot IDs or Google Ad Manager unit paths, and set fallback priority per placement.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setGroupFilter('all')}
            className={`px-3 py-1.5 font-semibold border ${
              groupFilter === 'all'
                ? 'rgb-accent-solid border-transparent'
                : 'border-neutral-300 dark:border-neutral-700'
            }`}
          >
            All ({placements.length})
          </button>
          {PLACEMENT_GROUPS.map((grp) => (
            <button
              key={grp}
              type="button"
              onClick={() => setGroupFilter(grp)}
              className={`px-3 py-1.5 font-semibold border ${
                groupFilter === grp
                  ? 'rgb-accent-solid border-transparent'
                  : 'border-neutral-300 dark:border-neutral-700'
              }`}
            >
              {formatPlacementGroup(grp)}
            </button>
          ))}
        </div>
      </div>

      {visibleGroups.map((group) => {
        const items = placements.filter((p) => p.group === group);
        if (items.length === 0) return null;
        return (
          <div
            key={group}
            className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 overflow-hidden"
          >
            <div className="px-4 py-2.5 bg-neutral-50 dark:bg-[#161C29] border-b border-neutral-200 dark:border-neutral-800 font-bold text-neutral-900 dark:text-white">
              {formatPlacementGroup(group)} Placements ({items.length})
            </div>
            <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {items.map((slot) => {
                const draft = getDraft(slot);
                return (
                  <div
                    key={slot.id}
                    className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center"
                  >
                    <div className="lg:col-span-4 space-y-0.5">
                      <p className="font-semibold text-neutral-950 dark:text-white flex items-center gap-2">
                        <span>{slot.labelEn}</span>
                        <span
                          className={`font-data text-[10px] uppercase ${
                            draft.enabled ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-600'
                          }`}
                        >
                          {draft.enabled ? 'ENABLED' : 'DISABLED'}
                        </span>
                      </p>
                      <p className="font-data text-[11px] text-neutral-500">
                        {slot.id} · D:{slot.desktopSize} · T:{slot.tabletSize} · M:{slot.mobileSize}
                      </p>
                    </div>

                    <div className="lg:col-span-2">
                      <select
                        aria-label={`Provider mode for ${slot.labelEn}`}
                        disabled={!canEditSettings}
                        value={draft.defaultProviderMode}
                        onChange={(e) =>
                          updateDraft(slot, {
                            defaultProviderMode: e.target.value as AdPlacementConfig['defaultProviderMode'],
                          })
                        }
                        className="w-full h-8 px-2 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                      >
                        <option value="direct_first">Direct First</option>
                        <option value="adsense">AdSense Fallback</option>
                        <option value="gam">GAM Fallback</option>
                      </select>
                    </div>

                    <div className="lg:col-span-2">
                      <input
                        aria-label={`AdSense Slot ID for ${slot.labelEn}`}
                        disabled={!canEditSettings}
                        value={draft.adsenseSlotId}
                        onChange={(e) => updateDraft(slot, { adsenseSlotId: e.target.value })}
                        placeholder="AdSense Slot ID"
                        className="w-full h-8 px-2 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                      />
                    </div>

                    <div className="lg:col-span-2">
                      <input
                        aria-label={`GAM Unit Path for ${slot.labelEn}`}
                        disabled={!canEditSettings}
                        value={draft.gamAdUnitPath}
                        onChange={(e) => updateDraft(slot, { gamAdUnitPath: e.target.value })}
                        placeholder="/net/slot_path"
                        className="w-full h-8 px-2 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                      />
                    </div>

                    <div className="lg:col-span-2 flex items-center justify-end gap-2">
                      <label className="inline-flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!canEditSettings}
                          checked={draft.enabled}
                          onChange={(e) => updateDraft(slot, { enabled: e.target.checked })}
                          className="accent-[#b91c1c]"
                        />
                        <span>On</span>
                      </label>
                      {canEditSettings && (
                        <button
                          type="button"
                          disabled={savingId === slot.id}
                          onClick={() => handleSaveSlot(slot)}
                          className="h-8 px-2.5 inline-flex items-center gap-1 rgb-accent-bg font-semibold disabled:opacity-50"
                        >
                          <Save className="w-3 h-3" aria-hidden="true" />
                          <span>Save</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
