import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Eye,
  EyeOff,
  ListTree,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildDefaultNavigationMenus,
  sanitizeNavigationMenus,
} from '../../lib/header-nav';
import type {
  Category,
  MenuItemConfig,
  MenuSubItemConfig,
  NavigationMenusConfig,
  SiteSettings,
} from '../../types/news';

type MenuSlotKey = keyof NavigationMenusConfig;

interface MenuManagerPanelProps {
  settings: SiteSettings;
  categories: Category[];
  onChange: (nextSettings: SiteSettings) => void;
  onSave: (nextSettings: SiteSettings) => Promise<void> | void;
}

const PORTAL_ROUTE_PRESETS: Array<{ label: string; to: string; labelHi: string }> = [
  { label: 'Home / Front Page', labelHi: 'होम', to: '/' },
  { label: 'Live Coverage', labelHi: 'लाइव कवरेज', to: '/live' },
  { label: 'Live TV', labelHi: 'लाइव टीवी', to: '/live-tv' },
  { label: 'Videos & Reels', labelHi: 'वीडियो', to: '/video' },
  { label: 'E-Paper / Photos', labelHi: 'ई-पेपर', to: '/photos' },
  { label: 'Search News', labelHi: 'खोजें', to: '/search' },
  { label: 'Advertise With Us', labelHi: 'विज्ञापन दें', to: '/advertise' },
  { label: 'Reader Account', labelHi: 'अकाउंट', to: '/account' },
  { label: 'Newsroom CMS', labelHi: 'संपादकीय CMS', to: '/admin' },
  { label: 'About Us', labelHi: 'हमारे बारे में', to: '/page/about' },
  { label: 'Contact Newsroom', labelHi: 'संपर्क करें', to: '/page/contact' },
];

const SLOT_TABS: Array<{ key: MenuSlotKey; label: string; description: string }> = [
  {
    key: 'headerMenu',
    label: 'Primary Header Menu',
    description: 'Main broadcast bar tabs with optional dropdown sub-menus and gold highlight.',
  },
  {
    key: 'topNetworkMenu',
    label: 'Top Utility Strip',
    description: 'Top network & quick desk links displayed above the primary navigation bar.',
  },
  {
    key: 'trendingTopicsMenu',
    label: 'Trending Topic Strip',
    description: 'Scrollable topic chips below the breaking news bar.',
  },
];

export function MenuManagerPanel({
  settings,
  categories,
  onChange,
  onSave,
}: MenuManagerPanelProps) {
  const defaultMenus = useMemo(
    () => buildDefaultNavigationMenus(settings.brandNameEn, settings.brandNameHi, categories),
    [settings.brandNameEn, settings.brandNameHi, categories]
  );

  const currentMenus: NavigationMenusConfig = useMemo(() => {
    if (!settings.navigationMenus) return defaultMenus;
    return {
      headerMenu:
        settings.navigationMenus.headerMenu && settings.navigationMenus.headerMenu.length > 0
          ? settings.navigationMenus.headerMenu
          : defaultMenus.headerMenu,
      topNetworkMenu:
        settings.navigationMenus.topNetworkMenu && settings.navigationMenus.topNetworkMenu.length > 0
          ? settings.navigationMenus.topNetworkMenu
          : defaultMenus.topNetworkMenu,
      trendingTopicsMenu:
        settings.navigationMenus.trendingTopicsMenu &&
        settings.navigationMenus.trendingTopicsMenu.length > 0
          ? settings.navigationMenus.trendingTopicsMenu
          : defaultMenus.trendingTopicsMenu,
    };
  }, [settings.navigationMenus, defaultMenus]);

  const [activeSlot, setActiveSlot] = useState<MenuSlotKey>('headerMenu');
  const [saving, setSaving] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Add / Edit Top-Level Item Form
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [labelEn, setLabelEn] = useState('');
  const [labelHi, setLabelHi] = useState('');
  const [toUrl, setToUrl] = useState('');
  const [highlightGold, setHighlightGold] = useState(false);
  const [isBrand, setIsBrand] = useState(false);
  const [openInNewTab, setOpenInNewTab] = useState(false);

  // Expanded dropdown sub-menu editor (for headerMenu items)
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [subLabelEn, setSubLabelEn] = useState('');
  const [subLabelHi, setSubLabelHi] = useState('');
  const [subToUrl, setSubToUrl] = useState('');
  const [subNewTab, setSubNewTab] = useState(false);
  const [editingSubId, setEditingSubId] = useState<string | null>(null);

  const items = currentMenus[activeSlot];

  const updateSlotItems = (nextItems: MenuItemConfig[]) => {
    const normalized = nextItems.map((item, idx) => ({ ...item, order: idx + 1 }));
    const nextMenus: NavigationMenusConfig = {
      ...currentMenus,
      [activeSlot]: normalized,
    };
    onChange({
      ...settings,
      navigationMenus: nextMenus,
    });
  };

  const resetItemForm = () => {
    setEditingItemId(null);
    setLabelEn('');
    setLabelHi('');
    setToUrl('');
    setHighlightGold(false);
    setIsBrand(false);
    setOpenInNewTab(false);
    setErrorMsg('');
  };

  const resetSubForm = () => {
    setEditingSubId(null);
    setSubLabelEn('');
    setSubLabelHi('');
    setSubToUrl('');
    setSubNewTab(false);
  };

  const applyPresetToForm = (presetValue: string, isSub = false) => {
    if (!presetValue) return;
    if (presetValue.startsWith('cat:')) {
      const slug = presetValue.slice(4);
      const cat = categories.find((c) => c.slug === slug);
      if (!cat) return;
      if (isSub) {
        if (!subLabelEn) setSubLabelEn(cat.nameEn);
        if (!subLabelHi) setSubLabelHi(cat.nameHi);
        setSubToUrl(`/category/${cat.slug}`);
      } else {
        if (!labelEn) setLabelEn(cat.nameEn);
        if (!labelHi) setLabelHi(cat.nameHi);
        setToUrl(`/category/${cat.slug}`);
      }
      return;
    }
    const route = PORTAL_ROUTE_PRESETS.find((r) => r.to === presetValue);
    if (!route) return;
    if (isSub) {
      if (!subLabelEn) setSubLabelEn(route.label);
      if (!subLabelHi) setSubLabelHi(route.labelHi);
      setSubToUrl(route.to);
    } else {
      if (!labelEn) setLabelEn(route.label);
      if (!labelHi) setLabelHi(route.labelHi);
      setToUrl(route.to);
    }
  };

  const handleSubmitItem = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanEn = labelEn.trim();
    const cleanHi = labelHi.trim() || cleanEn;
    const cleanTo = toUrl.trim();
    if (!cleanEn) {
      setErrorMsg('Please enter an English menu label.');
      return;
    }
    if (!cleanTo || (!cleanTo.startsWith('/') && !/^https?:\/\//i.test(cleanTo))) {
      setErrorMsg('Target URL must start with "/" (internal route) or "https://" (external link).');
      return;
    }

    if (editingItemId) {
      const updated = items.map((item) =>
        item.id === editingItemId
          ? {
              ...item,
              labelEn: cleanEn.slice(0, 60),
              labelHi: cleanHi.slice(0, 60),
              to: cleanTo.slice(0, 300),
              highlightGold: activeSlot === 'headerMenu' ? highlightGold : false,
              isBrand: activeSlot === 'topNetworkMenu' ? isBrand : false,
              openInNewTab,
            }
          : item
      );
      updateSlotItems(updated);
    } else {
      const newId = `menu-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const newItem: MenuItemConfig = {
        id: newId,
        labelEn: cleanEn.slice(0, 60),
        labelHi: cleanHi.slice(0, 60),
        to: cleanTo.slice(0, 300),
        enabled: true,
        order: items.length + 1,
        highlightGold: activeSlot === 'headerMenu' ? highlightGold : false,
        isBrand: activeSlot === 'topNetworkMenu' ? isBrand : false,
        openInNewTab,
        children: activeSlot === 'headerMenu' ? [] : undefined,
      };
      updateSlotItems([...items, newItem]);
    }
    resetItemForm();
  };

  const startEditItem = (item: MenuItemConfig) => {
    setEditingItemId(item.id);
    setLabelEn(item.labelEn);
    setLabelHi(item.labelHi);
    setToUrl(item.to);
    setHighlightGold(Boolean(item.highlightGold));
    setIsBrand(Boolean(item.isBrand));
    setOpenInNewTab(Boolean(item.openInNewTab));
    setErrorMsg('');
  };

  const moveItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    const copy = [...items];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    updateSlotItems(copy);
  };

  const toggleItemEnabled = (id: string) => {
    updateSlotItems(
      items.map((item) => (item.id === id ? { ...item, enabled: !item.enabled } : item))
    );
  };

  const deleteItem = (id: string) => {
    if (editingItemId === id) resetItemForm();
    if (expandedItemId === id) {
      setExpandedItemId(null);
      resetSubForm();
    }
    updateSlotItems(items.filter((item) => item.id !== id));
  };

  // --- Sub-menu helpers (Primary Header Menu only) ---
  const handleSubmitSubItem = (parentId: string, e: React.FormEvent) => {
    e.preventDefault();
    const cleanEn = subLabelEn.trim();
    const cleanHi = subLabelHi.trim() || cleanEn;
    const cleanTo = subToUrl.trim();
    if (!cleanEn || !cleanTo || (!cleanTo.startsWith('/') && !/^https?:\/\//i.test(cleanTo))) {
      setErrorMsg('Sub-menu item requires a valid label and URL starting with "/" or "https://".');
      return;
    }
    setErrorMsg('');

    updateSlotItems(
      items.map((item) => {
        if (item.id !== parentId) return item;
        const existingChildren = item.children || [];
        if (editingSubId) {
          return {
            ...item,
            children: existingChildren.map((child) =>
              child.id === editingSubId
                ? {
                    ...child,
                    labelEn: cleanEn.slice(0, 60),
                    labelHi: cleanHi.slice(0, 60),
                    to: cleanTo.slice(0, 300),
                    openInNewTab: subNewTab,
                  }
                : child
            ),
          };
        }
        const nextChild: MenuSubItemConfig = {
          id: `sub-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
          labelEn: cleanEn.slice(0, 60),
          labelHi: cleanHi.slice(0, 60),
          to: cleanTo.slice(0, 300),
          enabled: true,
          openInNewTab: subNewTab,
        };
        return {
          ...item,
          children: [...existingChildren, nextChild],
        };
      })
    );
    resetSubForm();
  };

  const moveSubItem = (parentId: string, subIndex: number, delta: -1 | 1) => {
    updateSlotItems(
      items.map((item) => {
        if (item.id !== parentId) return item;
        const list = [...(item.children || [])];
        const target = subIndex + delta;
        if (target < 0 || target >= list.length) return item;
        [list[subIndex], list[target]] = [list[target], list[subIndex]];
        return { ...item, children: list };
      })
    );
  };

  const toggleSubItem = (parentId: string, subId: string) => {
    updateSlotItems(
      items.map((item) => {
        if (item.id !== parentId) return item;
        return {
          ...item,
          children: (item.children || []).map((child) =>
            child.id === subId ? { ...child, enabled: !child.enabled } : child
          ),
        };
      })
    );
  };

  const deleteSubItem = (parentId: string, subId: string) => {
    if (editingSubId === subId) resetSubForm();
    updateSlotItems(
      items.map((item) => {
        if (item.id !== parentId) return item;
        return {
          ...item,
          children: (item.children || []).filter((child) => child.id !== subId),
        };
      })
    );
  };

  const handleResetDefaults = () => {
    const nextMenus: NavigationMenusConfig = {
      ...currentMenus,
      [activeSlot]: defaultMenus[activeSlot],
    };
    onChange({
      ...settings,
      navigationMenus: nextMenus,
    });
    setConfirmReset(false);
    resetItemForm();
    resetSubForm();
    setExpandedItemId(null);
  };

  const handleSaveMenus = async () => {
    setSaving(true);
    setErrorMsg('');
    try {
      const sanitized = sanitizeNavigationMenus(currentMenus, defaultMenus);
      const nextSettings: SiteSettings = {
        ...settings,
        navigationMenus: sanitized,
      };
      onChange(nextSettings);
      await onSave(nextSettings);
    } finally {
      setSaving(false);
    }
  };

  const activeItems = items.filter((item) => item.enabled !== false);
  const activeSlotMeta = SLOT_TABS.find((t) => t.key === activeSlot)!;

  return (
    <section
      aria-label="Navigation Menu Manager"
      className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-6 space-y-5 text-xs"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ListTree className="w-4 h-4 text-[#b91c1c]" aria-hidden="true" />
            <h2 className="font-editorial text-xl font-bold text-neutral-950 dark:text-white">
              Navigation Menu Manager
            </h2>
          </div>
          <p className="text-neutral-600 dark:text-neutral-400">
            Add, edit, reorder, hold, or remove header tabs, dropdown sub-menus, top utility links,
            and trending topic chips in both English and Hindi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {confirmReset ? (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700">
              <span className="font-semibold text-amber-800 dark:text-amber-300">
                Reset this menu to defaults?
              </span>
              <button
                type="button"
                onClick={handleResetDefaults}
                className="px-2.5 py-1 font-bold text-white bg-amber-600 hover:bg-amber-700"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-1 font-semibold border border-neutral-300 dark:border-neutral-700"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="h-9 px-3.5 inline-flex items-center gap-1.5 font-semibold border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-[#1A2130]"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset Default</span>
            </button>
          )}

          <button
            type="button"
            disabled={saving}
            onClick={handleSaveMenus}
            className="h-9 px-5 inline-flex items-center gap-1.5 font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b] disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{saving ? 'Saving Menus…' : 'Save Menu Changes'}</span>
          </button>
        </div>
      </div>

      {/* Menu Slot Selector Tabs */}
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Menu locations">
        {SLOT_TABS.map((slot) => {
          const isActive = activeSlot === slot.key;
          const count = currentMenus[slot.key].length;
          return (
            <button
              key={slot.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => {
                setActiveSlot(slot.key);
                resetItemForm();
                resetSubForm();
                setExpandedItemId(null);
                setConfirmReset(false);
              }}
              className={`px-3.5 py-2 font-semibold border transition-colors ${
                isActive
                  ? 'bg-[#0F2453] text-white border-[#0F2453]'
                  : 'bg-neutral-50 dark:bg-[#0B0E14] text-neutral-700 dark:text-neutral-300 border-neutral-200 dark:border-neutral-700 hover:border-neutral-400'
              }`}
            >
              {slot.label}{' '}
              <span className="font-data opacity-80">({count})</span>
            </button>
          );
        })}
      </div>

      <p className="text-neutral-600 dark:text-neutral-400">{activeSlotMeta.description}</p>

      {/* Live Preview Strip */}
      <div className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#0B0E14] p-3 space-y-2">
        <div className="flex items-center justify-between text-[11px] font-semibold text-neutral-500">
          <span>
            LIVE PREVIEW ({activeItems.length} active of {items.length} items)
          </span>
          <span className="font-data">Changes go live on Save</span>
        </div>
        <div
          className={`flex flex-wrap items-center gap-3 px-3 py-2 ${
            activeSlot === 'headerMenu'
              ? 'bg-[#0B1D47] text-white'
              : 'bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-700'
          }`}
        >
          {activeItems.length === 0 ? (
            <span className="text-neutral-400 italic">No active links in this menu.</span>
          ) : (
            activeItems.map((item) => (
              <span
                key={item.id}
                className={`inline-flex items-center gap-1 font-bold ${
                  activeSlot === 'headerMenu'
                    ? item.highlightGold
                      ? 'text-[#FACC15]'
                      : 'text-white'
                    : activeSlot === 'trendingTopicsMenu'
                      ? 'px-2.5 py-1 border border-neutral-300 dark:border-neutral-700 rounded-md'
                      : item.isBrand
                        ? 'text-neutral-950 dark:text-white underline'
                        : 'text-neutral-700 dark:text-neutral-300'
                }`}
              >
                <span>{item.labelEn}</span>
                {activeSlot === 'headerMenu' &&
                  (item.children || []).filter((c) => c.enabled !== false).length > 0 && (
                    <ChevronDown className="w-3 h-3 opacity-80" aria-hidden="true" />
                  )}
              </span>
            ))
          )}
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="px-3.5 py-2.5 bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 font-medium"
        >
          {errorMsg}
        </div>
      )}

      {/* Add / Edit Item Form */}
      <form
        onSubmit={handleSubmitItem}
        className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#0B0E14] p-4 space-y-3"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm text-neutral-900 dark:text-white">
            {editingItemId ? 'Edit Menu Item' : `Add Item to ${activeSlotMeta.label}`}
          </h3>
          {editingItemId && (
            <button
              type="button"
              onClick={resetItemForm}
              className="inline-flex items-center gap-1 text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Cancel Edit</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label htmlFor="menu-quick-pick" className="block font-semibold mb-1">
              Quick Link Picker
            </label>
            <select
              id="menu-quick-pick"
              defaultValue=""
              onChange={(e) => {
                applyPresetToForm(e.target.value, false);
                e.currentTarget.value = '';
              }}
              className="w-full h-9 px-2.5 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
            >
              <option value="">Select page or category…</option>
              <optgroup label="Portal Pages">
                {PORTAL_ROUTE_PRESETS.map((route) => (
                  <option key={route.to} value={route.to}>
                    {route.label} ({route.to})
                  </option>
                ))}
              </optgroup>
              <optgroup label="Categories">
                {categories.map((cat) => (
                  <option key={cat.id} value={`cat:${cat.slug}`}>
                    {cat.nameEn} — {cat.nameHi}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <div>
            <label htmlFor="menu-label-en" className="block font-semibold mb-1">
              Label (English) *
            </label>
            <input
              id="menu-label-en"
              type="text"
              value={labelEn}
              onChange={(e) => setLabelEn(e.target.value)}
              placeholder="e.g. Budget 2026"
              maxLength={60}
              className="w-full h-9 px-3 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
            />
          </div>

          <div>
            <label htmlFor="menu-label-hi" className="block font-semibold mb-1">
              Label (Hindi)
            </label>
            <input
              id="menu-label-hi"
              type="text"
              value={labelHi}
              onChange={(e) => setLabelHi(e.target.value)}
              placeholder="जैसे: बजट 2026"
              maxLength={60}
              className="w-full h-9 px-3 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
            />
          </div>

          <div>
            <label htmlFor="menu-target-url" className="block font-semibold mb-1">
              Target Route / URL *
            </label>
            <input
              id="menu-target-url"
              type="text"
              value={toUrl}
              onChange={(e) => setToUrl(e.target.value)}
              placeholder="/category/business-news or https://..."
              maxLength={300}
              className="w-full h-9 px-3 font-data bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-4">
            {activeSlot === 'headerMenu' && (
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={highlightGold}
                  onChange={(e) => setHighlightGold(e.target.checked)}
                />
                <Sparkles className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
                <span>Gold Highlight Tab</span>
              </label>
            )}
            {activeSlot === 'topNetworkMenu' && (
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isBrand}
                  onChange={(e) => setIsBrand(e.target.checked)}
                />
                <span>Bold Brand Emphasis</span>
              </label>
            )}
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={openInNewTab}
                onChange={(e) => setOpenInNewTab(e.target.checked)}
              />
              <ExternalLink className="w-3.5 h-3.5 text-neutral-500" aria-hidden="true" />
              <span>Open in New Tab</span>
            </label>
          </div>

          <button
            type="submit"
            className="h-9 px-4 inline-flex items-center gap-1.5 font-semibold text-white bg-[#0F2453] hover:bg-[#173578]"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{editingItemId ? 'Update Menu Item' : 'Add Menu Item'}</span>
          </button>
        </div>
      </form>

      {/* Menu Items List */}
      <div className="divide-y divide-neutral-200 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800">
        {items.length === 0 ? (
          <div className="p-6 text-center text-neutral-500">
            No menu items yet. Add one above or click Reset Default.
          </div>
        ) : (
          items.map((item, idx) => {
            const isExpanded = expandedItemId === item.id;
            const subCount = item.children?.length || 0;
            return (
              <div
                key={item.id}
                className={`p-3.5 space-y-3 ${
                  item.enabled === false
                    ? 'bg-neutral-50/80 dark:bg-[#0D1119] opacity-75'
                    : 'bg-white dark:bg-[#121722]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-data text-[11px] font-bold text-neutral-400 w-5 text-center shrink-0">
                      {idx + 1}
                    </span>

                    {activeSlot === 'headerMenu' && (
                      <button
                        type="button"
                        onClick={() => {
                          setExpandedItemId(isExpanded ? null : item.id);
                          resetSubForm();
                        }}
                        aria-label={`Manage sub-menu for ${item.labelEn}`}
                        aria-expanded={isExpanded}
                        className="p-1 border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-[#1A2234]"
                        title="Manage dropdown sub-menu"
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-neutral-950 dark:text-white">
                          {item.labelEn}
                        </span>
                        <span className="text-neutral-500">/ {item.labelHi}</span>
                        {item.enabled === false ? (
                          <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                            On Hold
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300">
                            Active
                          </span>
                        )}
                        {item.highlightGold && (
                          <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase bg-yellow-100 dark:bg-yellow-950/60 text-yellow-800 dark:text-yellow-300">
                            Gold
                          </span>
                        )}
                        {activeSlot === 'headerMenu' && subCount > 0 && (
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-neutral-100 dark:bg-[#1A2234] text-neutral-600 dark:text-neutral-300">
                            {subCount} sub-items
                          </span>
                        )}
                      </div>
                      <p className="font-data text-[11px] text-neutral-500 truncate mt-0.5">
                        {item.to}
                        {item.openInNewTab ? ' · opens in new tab' : ''}
                      </p>
                    </div>
                  </div>

                  {/* Row Actions */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveItem(idx, -1)}
                      aria-label={`Move ${item.labelEn} up`}
                      className="h-7 w-7 inline-flex items-center justify-center border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-[#1A2234] disabled:opacity-35"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === items.length - 1}
                      onClick={() => moveItem(idx, 1)}
                      aria-label={`Move ${item.labelEn} down`}
                      className="h-7 w-7 inline-flex items-center justify-center border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-[#1A2234] disabled:opacity-35"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>

                    {activeSlot === 'headerMenu' && (
                      <button
                        type="button"
                        onClick={() => {
                          setExpandedItemId(isExpanded ? null : item.id);
                          resetSubForm();
                        }}
                        className="h-7 px-2.5 inline-flex items-center gap-1 border border-neutral-200 dark:border-neutral-700 font-semibold hover:bg-neutral-100 dark:hover:bg-[#1A2234]"
                      >
                        <span>Sub-menu ({subCount})</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => startEditItem(item)}
                      aria-label={`Edit ${item.labelEn}`}
                      className="h-7 px-2.5 inline-flex items-center gap-1 border border-neutral-200 dark:border-neutral-700 font-semibold hover:bg-neutral-100 dark:hover:bg-[#1A2234]"
                    >
                      <Pencil className="w-3 h-3" aria-hidden="true" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleItemEnabled(item.id)}
                      aria-label={item.enabled === false ? `Show ${item.labelEn}` : `Hold ${item.labelEn}`}
                      className="h-7 px-2.5 inline-flex items-center gap-1 border border-neutral-200 dark:border-neutral-700 font-semibold hover:bg-neutral-100 dark:hover:bg-[#1A2234]"
                    >
                      {item.enabled === false ? (
                        <>
                          <Eye className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                          <span>Show</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3 h-3 text-amber-600" aria-hidden="true" />
                          <span>Hold</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => deleteItem(item.id)}
                      aria-label={`Delete ${item.labelEn}`}
                      className="h-7 px-2.5 inline-flex items-center gap-1 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 font-semibold hover:bg-red-50 dark:hover:bg-red-950/40"
                    >
                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>

                {/* Nested Dropdown Sub-Menu Manager */}
                {activeSlot === 'headerMenu' && isExpanded && (
                  <div className="ml-8 pl-4 border-l-2 border-[#b91c1c]/40 space-y-3 pt-1">
                    <p className="font-bold text-[11px] uppercase tracking-wider text-neutral-500">
                      Dropdown Sub-Menu Links for &ldquo;{item.labelEn}&rdquo;
                    </p>

                    <form
                      onSubmit={(e) => handleSubmitSubItem(item.id, e)}
                      className="grid grid-cols-1 md:grid-cols-5 gap-2 bg-neutral-50 dark:bg-[#0B0E14] p-3 border border-neutral-200 dark:border-neutral-800"
                    >
                      <select
                        aria-label="Quick link picker for sub-menu"
                        defaultValue=""
                        onChange={(e) => {
                          applyPresetToForm(e.target.value, true);
                          e.currentTarget.value = '';
                        }}
                        className="h-8 px-2 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
                      >
                        <option value="">Quick pick…</option>
                        <optgroup label="Categories">
                          {categories.map((cat) => (
                            <option key={cat.id} value={`cat:${cat.slug}`}>
                              {cat.nameEn}
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label="Portal Pages">
                          {PORTAL_ROUTE_PRESETS.map((r) => (
                            <option key={r.to} value={r.to}>
                              {r.label}
                            </option>
                          ))}
                        </optgroup>
                      </select>

                      <input
                        type="text"
                        aria-label="Sub-item English label"
                        value={subLabelEn}
                        onChange={(e) => setSubLabelEn(e.target.value)}
                        placeholder="Sub-link (English)"
                        maxLength={60}
                        className="h-8 px-2.5 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
                      />
                      <input
                        type="text"
                        aria-label="Sub-item Hindi label"
                        value={subLabelHi}
                        onChange={(e) => setSubLabelHi(e.target.value)}
                        placeholder="उप-लिंक (हिन्दी)"
                        maxLength={60}
                        className="h-8 px-2.5 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
                      />
                      <input
                        type="text"
                        aria-label="Sub-item target URL"
                        value={subToUrl}
                        onChange={(e) => setSubToUrl(e.target.value)}
                        placeholder="/category/politics"
                        maxLength={300}
                        className="h-8 px-2.5 font-data bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="submit"
                          className="flex-1 h-8 px-3 font-semibold text-white bg-[#0F2453] hover:bg-[#173578]"
                        >
                          {editingSubId ? 'Update' : 'Add Sub-link'}
                        </button>
                        {editingSubId && (
                          <button
                            type="button"
                            onClick={resetSubForm}
                            aria-label="Cancel editing sub-link"
                            className="h-8 px-2 border border-neutral-300 dark:border-neutral-700"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </form>

                    {(item.children || []).length === 0 ? (
                      <p className="text-neutral-500 italic">
                        No dropdown links — this tab will render as a direct link.
                      </p>
                    ) : (
                      <div className="divide-y divide-neutral-200 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800">
                        {(item.children || []).map((child, childIdx) => (
                          <div
                            key={child.id}
                            className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#121722]"
                          >
                            <div className="min-w-0">
                              <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                                {child.labelEn}
                              </span>{' '}
                              <span className="text-neutral-500">/ {child.labelHi}</span>
                              <span className="ml-2 font-data text-[11px] text-neutral-500">
                                ({child.to})
                              </span>
                              {child.enabled === false && (
                                <span className="ml-2 px-1.5 py-0.5 text-[10px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                                  On Hold
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={childIdx === 0}
                                onClick={() => moveSubItem(item.id, childIdx, -1)}
                                aria-label={`Move sub-link ${child.labelEn} up`}
                                className="h-6 w-6 inline-flex items-center justify-center border border-neutral-200 dark:border-neutral-700 disabled:opacity-35"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={childIdx === (item.children?.length || 1) - 1}
                                onClick={() => moveSubItem(item.id, childIdx, 1)}
                                aria-label={`Move sub-link ${child.labelEn} down`}
                                className="h-6 w-6 inline-flex items-center justify-center border border-neutral-200 dark:border-neutral-700 disabled:opacity-35"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingSubId(child.id);
                                  setSubLabelEn(child.labelEn);
                                  setSubLabelHi(child.labelHi);
                                  setSubToUrl(child.to);
                                  setSubNewTab(Boolean(child.openInNewTab));
                                }}
                                aria-label={`Edit sub-link ${child.labelEn}`}
                                className="h-6 px-2 border border-neutral-200 dark:border-neutral-700 font-semibold"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleSubItem(item.id, child.id)}
                                className="h-6 px-2 border border-neutral-200 dark:border-neutral-700 font-semibold"
                              >
                                {child.enabled === false ? 'Show' : 'Hold'}
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteSubItem(item.id, child.id)}
                                aria-label={`Delete sub-link ${child.labelEn}`}
                                className="h-6 px-2 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 font-semibold"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
