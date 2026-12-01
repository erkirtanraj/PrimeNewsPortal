import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  LayoutTemplate,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  UserCircle2,
} from 'lucide-react';
import type {
  Category,
  EditablePageConfig,
  FooterConfig,
  FooterLinkItem,
  PageContentSection,
  SiteSettings,
  UserAccountPageConfig,
} from '../../types/news';
import {
  buildDefaultFooterConfig,
  buildDefaultSitePages,
  buildDefaultUserAccountPageConfig,
  resolveFooterConfig,
  resolveSitePages,
  resolveUserAccountPageConfig,
} from '../../lib/site-pages';

type EditorSubTab = 'pages' | 'footer' | 'user_info';

interface SitePagesManagerProps {
  settings: SiteSettings;
  categories: Category[];
  onChange: (next: SiteSettings) => void;
  onSave: (next: SiteSettings) => Promise<void>;
}

function slugifyInput(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
}

export function SitePagesManager({
  settings,
  categories,
  onChange,
  onSave,
}: SitePagesManagerProps) {
  const [subTab, setSubTab] = useState<EditorSubTab>('pages');
  const [saving, setSaving] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [formNotice, setFormNotice] = useState<string | null>(null);

  const pages = useMemo(() => resolveSitePages(settings), [settings]);
  const footer = useMemo(() => resolveFooterConfig(settings), [settings]);
  const userInfo = useMemo(() => resolveUserAccountPageConfig(settings), [settings]);

  const [selectedSlug, setSelectedSlug] = useState<string>(() => pages[0]?.slug || 'about');
  const [showNewPageForm, setShowNewPageForm] = useState(false);
  const [newPageDraft, setNewPageDraft] = useState({ titleEn: '', titleHi: '', slug: '' });

  // Footer link add draft states
  const [newSectionLink, setNewSectionLink] = useState({
    labelEn: '',
    labelHi: '',
    to: '',
    highlight: false,
    openInNewTab: false,
  });
  const [newPolicyLink, setNewPolicyLink] = useState({
    labelEn: '',
    labelHi: '',
    to: '',
    highlight: false,
    openInNewTab: false,
  });

  const activePage = useMemo(
    () => pages.find((p) => p.slug === selectedSlug) || pages[0],
    [pages, selectedSlug]
  );

  const updateSettings = (patch: Partial<SiteSettings>) => {
    onChange({
      ...settings,
      ...patch,
    });
  };

  const updatePages = (nextPages: EditablePageConfig[]) => {
    updateSettings({ sitePages: nextPages });
  };

  const updateActivePage = (patch: Partial<EditablePageConfig>) => {
    if (!activePage) return;
    const nextPages = pages.map((p) =>
      p.slug === activePage.slug ? { ...p, ...patch } : p
    );
    updatePages(nextPages);
  };

  const updateSection = (sectionId: string, patch: Partial<PageContentSection>) => {
    if (!activePage) return;
    const nextSections = activePage.sections.map((sec) =>
      sec.id === sectionId ? { ...sec, ...patch } : sec
    );
    updateActivePage({ sections: nextSections });
  };

  const addSectionToActivePage = () => {
    if (!activePage) return;
    const newSec: PageContentSection = {
      id: `${activePage.slug}-sec-${Date.now().toString(36)}`,
      headingEn: 'New Section Heading',
      headingHi: 'नया अनुभाग शीर्षक',
      bodyEn: 'Write clear, reader-friendly information for this section.',
      bodyHi: 'इस अनुभाग के लिए स्पष्ट और उपयोगी जानकारी लिखें।',
    };
    updateActivePage({ sections: [...activePage.sections, newSec] });
  };

  const moveSection = (index: number, delta: -1 | 1) => {
    if (!activePage) return;
    const target = index + delta;
    if (target < 0 || target >= activePage.sections.length) return;
    const list = [...activePage.sections];
    [list[index], list[target]] = [list[target], list[index]];
    updateActivePage({ sections: list });
  };

  const deleteSection = (sectionId: string) => {
    if (!activePage) return;
    updateActivePage({ sections: activePage.sections.filter((s) => s.id !== sectionId) });
  };

  const handleCreateNewPage = (e: React.FormEvent) => {
    e.preventDefault();
    setFormNotice(null);
    const titleEn = newPageDraft.titleEn.trim();
    const titleHi = newPageDraft.titleHi.trim() || titleEn;
    const slug = slugifyInput(newPageDraft.slug || titleEn);
    if (!titleEn || slug.length < 2) {
      setFormNotice('Enter a valid English title and URL slug (at least 2 letters/numbers).');
      return;
    }
    if (pages.some((p) => p.slug === slug)) {
      setFormNotice(`A page with slug "/page/${slug}" already exists.`);
      return;
    }
    const created: EditablePageConfig = {
      slug,
      titleEn,
      titleHi,
      subtitleEn: '',
      subtitleHi: '',
      seoDescription: `${titleEn} — ${settings.brandNameEn}`,
      enabled: true,
      isSystem: false,
      showContactBox: true,
      showContactForm: false,
      sections: [
        {
          id: `${slug}-sec-1`,
          headingEn: 'Overview',
          headingHi: 'परिचय',
          bodyEn: 'Add details for this page.',
          bodyHi: 'इस पृष्ठ के लिए विवरण जोड़ें।',
        },
      ],
    };
    updatePages([...pages, created]);
    setSelectedSlug(slug);
    setNewPageDraft({ titleEn: '', titleHi: '', slug: '' });
    setShowNewPageForm(false);
  };

  const handleDeleteCustomPage = (slug: string) => {
    const remaining = pages.filter((p) => p.slug !== slug);
    if (remaining.length === 0) return;
    updatePages(remaining);
    if (selectedSlug === slug) {
      setSelectedSlug(remaining[0].slug);
    }
  };

  // --- Footer helpers ---
  const updateFooter = (patch: Partial<FooterConfig>) => {
    updateSettings({ footerConfig: { ...footer, ...patch } });
  };

  const updateFooterColumnLinks = (
    column: 'sectionLinks' | 'policyLinks',
    nextLinks: FooterLinkItem[]
  ) => {
    const normalized = nextLinks.map((item, idx) => ({ ...item, order: idx + 1 }));
    updateFooter({ [column]: normalized });
  };

  const addFooterLink = (column: 'sectionLinks' | 'policyLinks') => {
    const draft = column === 'sectionLinks' ? newSectionLink : newPolicyLink;
    const labelEn = draft.labelEn.trim();
    const to = draft.to.trim();
    if (!labelEn || !to) {
      setFormNotice('Enter both a link label and a destination URL (e.g. /page/contact or https://...).');
      return;
    }
    setFormNotice(null);
    const current = footer[column];
    const nextItem: FooterLinkItem = {
      id: `${column}-${Date.now().toString(36)}`,
      labelEn,
      labelHi: draft.labelHi.trim() || labelEn,
      to,
      enabled: true,
      order: current.length + 1,
      highlight: draft.highlight,
      openInNewTab: draft.openInNewTab,
    };
    updateFooterColumnLinks(column, [...current, nextItem]);
    if (column === 'sectionLinks') {
      setNewSectionLink({ labelEn: '', labelHi: '', to: '', highlight: false, openInNewTab: false });
    } else {
      setNewPolicyLink({ labelEn: '', labelHi: '', to: '', highlight: false, openInNewTab: false });
    }
  };

  const moveFooterLink = (
    column: 'sectionLinks' | 'policyLinks',
    index: number,
    delta: -1 | 1
  ) => {
    const list = [...footer[column]].sort((a, b) => a.order - b.order);
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    updateFooterColumnLinks(column, list);
  };

  const updateUserInfo = (patch: Partial<UserAccountPageConfig>) => {
    updateSettings({ userAccountPage: { ...userInfo, ...patch } });
  };

  const handleSaveAll = async () => {
    setSaving(true);
    setFormNotice(null);
    try {
      const payload: SiteSettings = {
        ...settings,
        sitePages: pages,
        footerConfig: footer,
        userAccountPage: userInfo,
      };
      await onSave(payload);
    } finally {
      setSaving(false);
    }
  };

  const handleResetActiveSubTab = () => {
    if (subTab === 'pages') {
      const defaults = buildDefaultSitePages();
      updatePages(defaults);
      setSelectedSlug(defaults[0].slug);
    } else if (subTab === 'footer') {
      updateSettings({ footerConfig: buildDefaultFooterConfig(settings) });
    } else {
      updateSettings({ userAccountPage: buildDefaultUserAccountPageConfig(settings) });
    }
    setConfirmReset(false);
    setFormNotice('Restored defaults in editor. Click "Save All Changes" to publish.');
  };

  const renderFooterLinkEditor = (
    column: 'sectionLinks' | 'policyLinks',
    title: string,
    headingEnField: 'sectionsHeadingEn' | 'policiesHeadingEn',
    headingHiField: 'sectionsHeadingHi' | 'policiesHeadingHi',
    draft: typeof newSectionLink,
    setDraft: React.Dispatch<React.SetStateAction<typeof newSectionLink>>
  ) => {
    const links = [...footer[column]].sort((a, b) => a.order - b.order);
    return (
      <div className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-sm text-neutral-950 dark:text-white">{title}</h3>
          <span className="text-[11px] font-data text-neutral-500 tabular-nums">
            {links.filter((l) => l.enabled !== false).length} active · {links.length} total
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label htmlFor={`footer-${headingEnField}`} className="block font-semibold mb-1">
              Column Heading (English)
            </label>
            <input
              id={`footer-${headingEnField}`}
              value={footer[headingEnField]}
              onChange={(e) => updateFooter({ [headingEnField]: e.target.value })}
              className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
            />
          </div>
          <div>
            <label htmlFor={`footer-${headingHiField}`} className="block font-semibold mb-1">
              Column Heading (Hindi)
            </label>
            <input
              id={`footer-${headingHiField}`}
              value={footer[headingHiField]}
              onChange={(e) => updateFooter({ [headingHiField]: e.target.value })}
              className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
            />
          </div>
        </div>

        {/* Existing Links */}
        <div className="divide-y divide-neutral-200 dark:divide-neutral-800 border border-neutral-200 dark:border-neutral-800">
          {links.map((item, idx) => (
            <div
              key={item.id}
              className="p-3 grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center bg-neutral-50/50 dark:bg-[#0B0E14]/40"
            >
              <input
                aria-label={`${title} link ${idx + 1} English label`}
                value={item.labelEn}
                onChange={(e) => {
                  const next = links.map((l) =>
                    l.id === item.id ? { ...l, labelEn: e.target.value } : l
                  );
                  updateFooterColumnLinks(column, next);
                }}
                placeholder="English label"
                className="lg:col-span-3 h-8 px-2.5 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
              />
              <input
                aria-label={`${title} link ${idx + 1} Hindi label`}
                value={item.labelHi}
                onChange={(e) => {
                  const next = links.map((l) =>
                    l.id === item.id ? { ...l, labelHi: e.target.value } : l
                  );
                  updateFooterColumnLinks(column, next);
                }}
                placeholder="Hindi label"
                className="lg:col-span-3 h-8 px-2.5 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
              />
              <input
                aria-label={`${title} link ${idx + 1} URL`}
                value={item.to}
                onChange={(e) => {
                  const next = links.map((l) =>
                    l.id === item.id ? { ...l, to: e.target.value } : l
                  );
                  updateFooterColumnLinks(column, next);
                }}
                placeholder="/page/contact or https://..."
                className="lg:col-span-3 h-8 px-2.5 font-data bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
              />
              <div className="lg:col-span-3 flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  aria-label={`Move ${item.labelEn} up`}
                  disabled={idx === 0}
                  onClick={() => moveFooterLink(column, idx, -1)}
                  className="p-1.5 border border-neutral-300 dark:border-neutral-700 disabled:opacity-40 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={`Move ${item.labelEn} down`}
                  disabled={idx === links.length - 1}
                  onClick={() => moveFooterLink(column, idx, 1)}
                  className="p-1.5 border border-neutral-300 dark:border-neutral-700 disabled:opacity-40 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={item.enabled === false ? `Show ${item.labelEn}` : `Hide ${item.labelEn}`}
                  onClick={() => {
                    const next = links.map((l) =>
                      l.id === item.id ? { ...l, enabled: item.enabled === false } : l
                    );
                    updateFooterColumnLinks(column, next);
                  }}
                  className={`p-1.5 border border-neutral-300 dark:border-neutral-700 ${
                    item.enabled === false ? 'text-amber-600' : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {item.enabled === false ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${item.labelEn}`}
                  onClick={() =>
                    updateFooterColumnLinks(
                      column,
                      links.filter((l) => l.id !== item.id)
                    )
                  }
                  className="p-1.5 border border-neutral-300 dark:border-neutral-700 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Quick-Add Footer Link */}
        <div className="pt-2 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-neutral-700 dark:text-neutral-300">Add Link to {title}</span>
            <select
              aria-label={`Quick pick page or category for ${title}`}
              value=""
              onChange={(e) => {
                const val = e.target.value;
                if (!val) return;
                const [kind, slug] = val.split(':');
                if (kind === 'page') {
                  const found = pages.find((p) => p.slug === slug);
                  if (found) {
                    setDraft((prev) => ({
                      ...prev,
                      labelEn: found.titleEn,
                      labelHi: found.titleHi,
                      to: `/page/${found.slug}`,
                    }));
                  }
                } else if (kind === 'cat') {
                  const found = categories.find((c) => c.slug === slug);
                  if (found) {
                    setDraft((prev) => ({
                      ...prev,
                      labelEn: found.nameEn,
                      labelHi: found.nameHi,
                      to: `/category/${found.slug}`,
                    }));
                  }
                } else if (kind === 'route') {
                  const map: Record<string, { en: string; hi: string; to: string }> = {
                    account: { en: 'Reader Account', hi: 'पाठक खाता', to: '/account' },
                    advertise: { en: 'Advertise With Us', hi: 'हमारे साथ विज्ञापन दें', to: '/advertise' },
                    live: { en: 'Live Coverage', hi: 'लाइव कवरेज', to: '/live' },
                    video: { en: 'Videos', hi: 'वीडियो', to: '/video' },
                    photos: { en: 'Photo Gallery', hi: 'फोटो गैलरी', to: '/photos' },
                  };
                  const picked = map[slug];
                  if (picked) {
                    setDraft((prev) => ({
                      ...prev,
                      labelEn: picked.en,
                      labelHi: picked.hi,
                      to: picked.to,
                    }));
                  }
                }
              }}
              className="h-8 px-2 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700 text-xs"
            >
              <option value="">Quick pick existing page / category...</option>
              <optgroup label="Site Pages">
                {pages.map((p) => (
                  <option key={p.slug} value={`page:${p.slug}`}>
                    /page/{p.slug} — {p.titleEn}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Portal Routes">
                <option value="route:account">/account — Reader Account</option>
                <option value="route:advertise">/advertise — Advertise With Us</option>
                <option value="route:live">/live — Live Coverage</option>
                <option value="route:video">/video — Videos</option>
                <option value="route:photos">/photos — Photo Gallery</option>
              </optgroup>
              <optgroup label="Categories">
                {categories.map((c) => (
                  <option key={c.slug} value={`cat:${c.slug}`}>
                    /category/{c.slug} — {c.nameEn}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            <input
              aria-label={`New ${title} English label`}
              placeholder="Label (English)"
              value={draft.labelEn}
              onChange={(e) => setDraft((p) => ({ ...p, labelEn: e.target.value }))}
              className="md:col-span-3 h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
            />
            <input
              aria-label={`New ${title} Hindi label`}
              placeholder="Label (Hindi)"
              value={draft.labelHi}
              onChange={(e) => setDraft((p) => ({ ...p, labelHi: e.target.value }))}
              className="md:col-span-3 h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
            />
            <input
              aria-label={`New ${title} destination URL`}
              placeholder="/page/custom or https://..."
              value={draft.to}
              onChange={(e) => setDraft((p) => ({ ...p, to: e.target.value }))}
              className="md:col-span-4 h-9 px-3 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
            />
            <button
              type="button"
              onClick={() => addFooterLink(column)}
              className="md:col-span-2 h-9 px-3 font-semibold text-white bg-neutral-900 dark:bg-neutral-100 dark:text-neutral-950 hover:opacity-90 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Link</span>
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 text-xs">
      {/* Top Action & Sub-Tab Workspace Header */}
      <div className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-editorial text-xl font-bold text-neutral-950 dark:text-white">
              Site Pages, Footer & User Account Manager
            </h2>
            <p className="text-neutral-600 dark:text-neutral-400">
              Edit Contact, Privacy Policy, Terms, About, custom pages, global footer links, newsroom contact details, and Reader Account info.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {confirmReset ? (
              <div className="flex items-center gap-2 border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 px-3 py-1.5">
                <span className="font-semibold text-amber-900 dark:text-amber-200">
                  Reset this tab?
                </span>
                <button
                  type="button"
                  onClick={handleResetActiveSubTab}
                  className="font-bold text-red-700 dark:text-red-400 hover:underline whitespace-nowrap"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="text-neutral-600 dark:text-neutral-300 hover:underline whitespace-nowrap"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="h-9 px-3.5 border border-neutral-300 dark:border-neutral-700 font-semibold text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Defaults</span>
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveAll}
              className="h-9 px-5 font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b] disabled:opacity-60 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save All Changes'}</span>
            </button>
          </div>
        </div>

        {/* Sub-Tab Selector */}
        <div
          role="tablist"
          aria-label="Site Pages and Footer Editor Sections"
          className="flex flex-wrap items-center gap-1 p-1 bg-neutral-100 dark:bg-[#0B0E14] border border-neutral-200 dark:border-neutral-800 w-fit"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'pages'}
            onClick={() => {
              setSubTab('pages');
              setConfirmReset(false);
            }}
            className={`px-3.5 py-2 font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'pages'
                ? 'bg-white dark:bg-[#161C29] text-neutral-950 dark:text-white border border-neutral-200 dark:border-neutral-700'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Site Pages ({pages.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'footer'}
            onClick={() => {
              setSubTab('footer');
              setConfirmReset(false);
            }}
            className={`px-3.5 py-2 font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'footer'
                ? 'bg-white dark:bg-[#161C29] text-neutral-950 dark:text-white border border-neutral-200 dark:border-neutral-700'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
            }`}
          >
            <LayoutTemplate className="w-3.5 h-3.5" />
            <span>Footer & Contact Info</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'user_info'}
            onClick={() => {
              setSubTab('user_info');
              setConfirmReset(false);
            }}
            className={`px-3.5 py-2 font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'user_info'
                ? 'bg-white dark:bg-[#161C29] text-neutral-950 dark:text-white border border-neutral-200 dark:border-neutral-700'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
            }`}
          >
            <UserCircle2 className="w-3.5 h-3.5" />
            <span>User Info & Account Page</span>
          </button>
        </div>

        {formNotice && (
          <p role="status" className="text-xs font-semibold text-amber-700 dark:text-amber-300">
            {formNotice}
          </p>
        )}
      </div>

      {/* TAB 1: SITE PAGES EDITOR */}
      {subTab === 'pages' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Rail: Page Selector + New Page */}
          <div className="lg:col-span-4 bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800">
            <div className="p-4 flex items-center justify-between gap-2">
              <span className="font-bold text-sm text-neutral-950 dark:text-white">
                Editable Portal Pages
              </span>
              <button
                type="button"
                onClick={() => setShowNewPageForm((v) => !v)}
                className="h-8 px-2.5 font-semibold text-white bg-neutral-900 dark:bg-neutral-100 dark:text-neutral-950 inline-flex items-center gap-1 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Page</span>
              </button>
            </div>

            {showNewPageForm && (
              <form onSubmit={handleCreateNewPage} className="p-4 space-y-2.5 bg-neutral-50 dark:bg-[#0B0E14]">
                <p className="font-semibold text-neutral-900 dark:text-neutral-100">Create Custom Page</p>
                <input
                  required
                  aria-label="New page English title"
                  placeholder="Page Title (English), e.g. Careers"
                  value={newPageDraft.titleEn}
                  onChange={(e) =>
                    setNewPageDraft((p) => ({
                      ...p,
                      titleEn: e.target.value,
                      slug: p.slug ? p.slug : slugifyInput(e.target.value),
                    }))
                  }
                  className="w-full h-9 px-3 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
                />
                <input
                  aria-label="New page Hindi title"
                  placeholder="Page Title (Hindi)"
                  value={newPageDraft.titleHi}
                  onChange={(e) => setNewPageDraft((p) => ({ ...p, titleHi: e.target.value }))}
                  className="w-full h-9 px-3 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
                />
                <input
                  required
                  aria-label="New page URL slug"
                  placeholder="URL slug (e.g. careers)"
                  value={newPageDraft.slug}
                  onChange={(e) => setNewPageDraft((p) => ({ ...p, slug: slugifyInput(e.target.value) }))}
                  className="w-full h-9 px-3 font-data bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
                />
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    className="h-8 px-3 font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b]"
                  >
                    Create Page
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowNewPageForm(false)}
                    className="h-8 px-3 border border-neutral-300 dark:border-neutral-700 font-semibold"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {pages.map((p) => {
                const isSelected = p.slug === activePage?.slug;
                return (
                  <button
                    key={p.slug}
                    type="button"
                    onClick={() => setSelectedSlug(p.slug)}
                    className={`w-full text-left p-3.5 transition-colors flex items-start justify-between gap-2 ${
                      isSelected
                        ? 'bg-red-50/70 dark:bg-red-950/25 text-neutral-950 dark:text-white'
                        : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/40 text-neutral-700 dark:text-neutral-300'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-semibold truncate">{p.titleEn}</p>
                      <p className="font-data text-[11px] text-neutral-500 truncate">
                        /page/{p.slug} · {p.sections.length} {p.sections.length === 1 ? 'section' : 'sections'}
                      </p>
                    </div>
                    <span
                      className={`text-[11px] font-semibold shrink-0 ${
                        p.enabled === false
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {p.enabled === false ? 'Hidden' : 'Live'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Workspace: Selected Page Editor */}
          {activePage && (
            <div className="lg:col-span-8 bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-neutral-200 dark:border-neutral-800">
                <div>
                  <h3 className="font-editorial text-lg font-bold text-neutral-950 dark:text-white">
                    Editing: {activePage.titleEn}
                  </h3>
                  <p className="font-data text-[11px] text-neutral-500">
                    Route: /page/{activePage.slug} · {activePage.isSystem ? 'Core Portal Page' : 'Custom Page'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={`/page/${activePage.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-8 px-3 border border-neutral-300 dark:border-neutral-700 font-semibold inline-flex items-center gap-1.5 hover:bg-neutral-50 dark:hover:bg-neutral-800 whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Live Page</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => updateActivePage({ enabled: activePage.enabled === false })}
                    className="h-8 px-3 border border-neutral-300 dark:border-neutral-700 font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    {activePage.enabled === false ? (
                      <>
                        <Eye className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Publish Page</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5 text-amber-600" />
                        <span>Hide Page</span>
                      </>
                    )}
                  </button>
                  {!activePage.isSystem && (
                    <button
                      type="button"
                      onClick={() => handleDeleteCustomPage(activePage.slug)}
                      className="h-8 px-3 border border-red-300 dark:border-red-800 text-red-600 font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Page</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Page Headings & SEO */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="page-title-en" className="block font-semibold mb-1">
                    Page Title (English)
                  </label>
                  <input
                    id="page-title-en"
                    value={activePage.titleEn}
                    onChange={(e) => updateActivePage({ titleEn: e.target.value })}
                    className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                  />
                </div>
                <div>
                  <label htmlFor="page-title-hi" className="block font-semibold mb-1">
                    Page Title (Hindi)
                  </label>
                  <input
                    id="page-title-hi"
                    value={activePage.titleHi}
                    onChange={(e) => updateActivePage({ titleHi: e.target.value })}
                    className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                  />
                </div>
                <div>
                  <label htmlFor="page-subtitle-en" className="block font-semibold mb-1">
                    Page Intro / Subtitle (English)
                  </label>
                  <input
                    id="page-subtitle-en"
                    value={activePage.subtitleEn || ''}
                    onChange={(e) => updateActivePage({ subtitleEn: e.target.value })}
                    placeholder="Short editorial introduction shown in the page masthead"
                    className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                  />
                </div>
                <div>
                  <label htmlFor="page-subtitle-hi" className="block font-semibold mb-1">
                    Page Intro / Subtitle (Hindi)
                  </label>
                  <input
                    id="page-subtitle-hi"
                    value={activePage.subtitleHi || ''}
                    onChange={(e) => updateActivePage({ subtitleHi: e.target.value })}
                    placeholder="पृष्ठ का संक्षिप्त परिचय"
                    className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="page-seo-desc" className="block font-semibold mb-1">
                  SEO Meta Description
                </label>
                <input
                  id="page-seo-desc"
                  value={activePage.seoDescription || ''}
                  onChange={(e) => updateActivePage({ seoDescription: e.target.value })}
                  className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                />
              </div>

              {/* Page Module Toggles */}
              <div className="flex flex-wrap items-center gap-6 py-2 border-y border-neutral-200 dark:border-neutral-800">
                <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activePage.showContactBox !== false}
                    onChange={(e) => updateActivePage({ showContactBox: e.target.checked })}
                    className="accent-[#b91c1c]"
                  />
                  <span>Show Editorial Contact Details Box</span>
                </label>
                <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(activePage.showContactForm)}
                    onChange={(e) => updateActivePage({ showContactForm: e.target.checked })}
                    className="accent-[#b91c1c]"
                  />
                  <span>Show Contact / News Tip Submission Form</span>
                </label>
              </div>

              {activePage.showContactForm && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-neutral-50 dark:bg-[#0B0E14] p-4 border border-neutral-200 dark:border-neutral-800">
                  <div>
                    <label htmlFor="contact-form-heading-en" className="block font-semibold mb-1">
                      Form Heading (English)
                    </label>
                    <input
                      id="contact-form-heading-en"
                      value={activePage.contactFormHeadingEn || ''}
                      onChange={(e) => updateActivePage({ contactFormHeadingEn: e.target.value })}
                      placeholder="Submit a Correction or News Tip"
                      className="w-full h-9 px-3 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-form-heading-hi" className="block font-semibold mb-1">
                      Form Heading (Hindi)
                    </label>
                    <input
                      id="contact-form-heading-hi"
                      value={activePage.contactFormHeadingHi || ''}
                      onChange={(e) => updateActivePage({ contactFormHeadingHi: e.target.value })}
                      placeholder="सुधार अनुरोध या न्यूज़ टिप भेजें"
                      className="w-full h-9 px-3 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-form-success-en" className="block font-semibold mb-1">
                      Form Confirmation Message (English)
                    </label>
                    <input
                      id="contact-form-success-en"
                      value={activePage.contactSuccessMessageEn || ''}
                      onChange={(e) => updateActivePage({ contactSuccessMessageEn: e.target.value })}
                      className="w-full h-9 px-3 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-form-success-hi" className="block font-semibold mb-1">
                      Form Confirmation Message (Hindi)
                    </label>
                    <input
                      id="contact-form-success-hi"
                      value={activePage.contactSuccessMessageHi || ''}
                      onChange={(e) => updateActivePage({ contactSuccessMessageHi: e.target.value })}
                      className="w-full h-9 px-3 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
                    />
                  </div>
                </div>
              )}

              {/* Content Sections */}
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-bold text-sm text-neutral-950 dark:text-white">
                    Page Content Sections ({activePage.sections.length})
                  </h4>
                  <button
                    type="button"
                    onClick={addSectionToActivePage}
                    className="h-8 px-3 font-semibold text-white bg-neutral-900 dark:bg-neutral-100 dark:text-neutral-950 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Content Section</span>
                  </button>
                </div>

                {activePage.sections.length === 0 ? (
                  <p className="text-neutral-500 py-4 text-center border border-dashed border-neutral-300 dark:border-neutral-700">
                    No content sections yet. Click "Add Content Section" to add bilingual copy.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {activePage.sections.map((sec, idx) => (
                      <div
                        key={sec.id}
                        className="p-4 border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#0B0E14]/60 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-data text-[11px] font-semibold text-neutral-500">
                            Section {idx + 1}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-label={`Move section ${idx + 1} up`}
                              disabled={idx === 0}
                              onClick={() => moveSection(idx, -1)}
                              className="p-1 border border-neutral-300 dark:border-neutral-700 disabled:opacity-40"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Move section ${idx + 1} down`}
                              disabled={idx === activePage.sections.length - 1}
                              onClick={() => moveSection(idx, 1)}
                              className="p-1 border border-neutral-300 dark:border-neutral-700 disabled:opacity-40"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Remove section ${idx + 1}`}
                              onClick={() => deleteSection(sec.id)}
                              className="p-1 border border-neutral-300 dark:border-neutral-700 text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <label htmlFor={`sec-head-en-${sec.id}`} className="block font-semibold mb-1">
                              Section Heading (English)
                            </label>
                            <input
                              id={`sec-head-en-${sec.id}`}
                              value={sec.headingEn}
                              onChange={(e) => updateSection(sec.id, { headingEn: e.target.value })}
                              className="w-full h-9 px-3 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
                            />
                          </div>
                          <div>
                            <label htmlFor={`sec-head-hi-${sec.id}`} className="block font-semibold mb-1">
                              Section Heading (Hindi)
                            </label>
                            <input
                              id={`sec-head-hi-${sec.id}`}
                              value={sec.headingHi}
                              onChange={(e) => updateSection(sec.id, { headingHi: e.target.value })}
                              className="w-full h-9 px-3 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <label htmlFor={`sec-body-en-${sec.id}`} className="block font-semibold mb-1">
                              Section Body (English)
                            </label>
                            <textarea
                              id={`sec-body-en-${sec.id}`}
                              rows={4}
                              value={sec.bodyEn}
                              onChange={(e) => updateSection(sec.id, { bodyEn: e.target.value })}
                              className="w-full p-2.5 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700 leading-relaxed"
                            />
                          </div>
                          <div>
                            <label htmlFor={`sec-body-hi-${sec.id}`} className="block font-semibold mb-1">
                              Section Body (Hindi)
                            </label>
                            <textarea
                              id={`sec-body-hi-${sec.id}`}
                              rows={4}
                              value={sec.bodyHi}
                              onChange={(e) => updateSection(sec.id, { bodyHi: e.target.value })}
                              className="w-full p-2.5 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700 leading-relaxed"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: FOOTER & CONTACT INFO BUILDER */}
      {subTab === 'footer' && (
        <div className="space-y-6">
          {/* Newsroom Contact & Social Channels */}
          <div className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-6 space-y-4">
            <h3 className="font-bold text-sm text-neutral-950 dark:text-white">
              Newsroom Contact Details & Social Channels (Footer + Contact Page)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label htmlFor="contact-email" className="block font-semibold mb-1">
                  Editorial Contact Email
                </label>
                <input
                  id="contact-email"
                  type="email"
                  value={settings.contactEmail}
                  onChange={(e) => updateSettings({ contactEmail: e.target.value })}
                  className="w-full h-9 px-3 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                />
              </div>
              <div>
                <label htmlFor="contact-phone" className="block font-semibold mb-1">
                  Editorial Desk Phone
                </label>
                <input
                  id="contact-phone"
                  value={settings.editorialPhone}
                  onChange={(e) => updateSettings({ editorialPhone: e.target.value })}
                  className="w-full h-9 px-3 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                />
              </div>
              <div>
                <label htmlFor="contact-address" className="block font-semibold mb-1">
                  Newsroom Office Address
                </label>
                <input
                  id="contact-address"
                  value={settings.officeAddress}
                  onChange={(e) => updateSettings({ officeAddress: e.target.value })}
                  className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-1">
              {(['x', 'facebook', 'youtube', 'whatsapp'] as const).map((key) => (
                <div key={key}>
                  <label htmlFor={`social-${key}`} className="block font-semibold mb-1 capitalize">
                    {key === 'x' ? 'X (Twitter) URL' : `${key} URL`}
                  </label>
                  <input
                    id={`social-${key}`}
                    value={settings.socialLinks?.[key] || ''}
                    onChange={(e) =>
                      updateSettings({
                        socialLinks: {
                          ...settings.socialLinks,
                          [key]: e.target.value,
                        },
                      })
                    }
                    placeholder={`https://${key}.com/...`}
                    className="w-full h-9 px-3 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Footer Summary, Copyright & Visibility */}
          <div className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-6 space-y-4">
            <h3 className="font-bold text-sm text-neutral-950 dark:text-white">
              Footer Brand Summary, Copyright & Column Options
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label htmlFor="footer-about-en" className="block font-semibold mb-1">
                  Footer Brand Summary (English)
                </label>
                <textarea
                  id="footer-about-en"
                  rows={2}
                  value={footer.aboutTextEn}
                  onChange={(e) => updateFooter({ aboutTextEn: e.target.value })}
                  className="w-full p-2.5 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                />
              </div>
              <div>
                <label htmlFor="footer-about-hi" className="block font-semibold mb-1">
                  Footer Brand Summary (Hindi)
                </label>
                <textarea
                  id="footer-about-hi"
                  rows={2}
                  value={footer.aboutTextHi}
                  onChange={(e) => updateFooter({ aboutTextHi: e.target.value })}
                  className="w-full p-2.5 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                />
              </div>
              <div>
                <label htmlFor="footer-copy-en" className="block font-semibold mb-1">
                  Copyright Line (English · use {'{year}'} for current year)
                </label>
                <input
                  id="footer-copy-en"
                  value={footer.copyrightTextEn}
                  onChange={(e) => updateFooter({ copyrightTextEn: e.target.value })}
                  className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                />
              </div>
              <div>
                <label htmlFor="footer-copy-hi" className="block font-semibold mb-1">
                  Copyright Line (Hindi · use {'{year}'} for current year)
                </label>
                <input
                  id="footer-copy-hi"
                  value={footer.copyrightTextHi}
                  onChange={(e) => updateFooter({ copyrightTextHi: e.target.value })}
                  className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-2">
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={footer.showRegionalDesks}
                  onChange={(e) => updateFooter({ showRegionalDesks: e.target.checked })}
                  className="accent-[#b91c1c]"
                />
                <span>Show Regional State Desks Column</span>
              </label>
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={footer.showSocialLinks}
                  onChange={(e) => updateFooter({ showSocialLinks: e.target.checked })}
                  className="accent-[#b91c1c]"
                />
                <span>Show Social Channel Links</span>
              </label>
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={footer.showUtilityLinks}
                  onChange={(e) => updateFooter({ showUtilityLinks: e.target.checked })}
                  className="accent-[#b91c1c]"
                />
                <span>Show Sitemap, Robots & API Docs Links</span>
              </label>
            </div>
          </div>

          {renderFooterLinkEditor(
            'sectionLinks',
            'Editorial Sections Column',
            'sectionsHeadingEn',
            'sectionsHeadingHi',
            newSectionLink,
            setNewSectionLink
          )}

          {renderFooterLinkEditor(
            'policyLinks',
            'Standards, Policies & Legal Column',
            'policiesHeadingEn',
            'policiesHeadingHi',
            newPolicyLink,
            setNewPolicyLink
          )}
        </div>
      )}

      {/* TAB 3: USER INFO & READER ACCOUNT PAGE */}
      {subTab === 'user_info' && (
        <div className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-neutral-200 dark:border-neutral-800">
            <div>
              <h3 className="font-editorial text-lg font-bold text-neutral-950 dark:text-white">
                Reader Account & User Info Page (/account)
              </h3>
              <p className="text-neutral-600 dark:text-neutral-400">
                Customize the bilingual headings, sign-in description, preferences prompts, and reader privacy/support info card shown on /account.
              </p>
            </div>
            <a
              href="/account"
              target="_blank"
              rel="noopener noreferrer"
              className="h-8 px-3 border border-neutral-300 dark:border-neutral-700 font-semibold inline-flex items-center gap-1.5 hover:bg-neutral-50 dark:hover:bg-neutral-800 whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open /account</span>
            </a>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="acct-kicker-en" className="block font-semibold mb-1">
                Masthead Kicker (English)
              </label>
              <input
                id="acct-kicker-en"
                value={userInfo.kickerEn}
                onChange={(e) => updateUserInfo({ kickerEn: e.target.value })}
                className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
              />
            </div>
            <div>
              <label htmlFor="acct-kicker-hi" className="block font-semibold mb-1">
                Masthead Kicker (Hindi)
              </label>
              <input
                id="acct-kicker-hi"
                value={userInfo.kickerHi}
                onChange={(e) => updateUserInfo({ kickerHi: e.target.value })}
                className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
              />
            </div>
            <div>
              <label htmlFor="acct-title-en" className="block font-semibold mb-1">
                Account Page Heading (English)
              </label>
              <input
                id="acct-title-en"
                value={userInfo.titleEn}
                onChange={(e) => updateUserInfo({ titleEn: e.target.value })}
                className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
              />
            </div>
            <div>
              <label htmlFor="acct-title-hi" className="block font-semibold mb-1">
                Account Page Heading (Hindi)
              </label>
              <input
                id="acct-title-hi"
                value={userInfo.titleHi}
                onChange={(e) => updateUserInfo({ titleHi: e.target.value })}
                className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
              />
            </div>
            <div>
              <label htmlFor="acct-guest-en" className="block font-semibold mb-1">
                Signed-Out Reader Info Subtitle (English)
              </label>
              <textarea
                id="acct-guest-en"
                rows={2}
                value={userInfo.guestSubtitleEn}
                onChange={(e) => updateUserInfo({ guestSubtitleEn: e.target.value })}
                className="w-full p-2.5 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
              />
            </div>
            <div>
              <label htmlFor="acct-guest-hi" className="block font-semibold mb-1">
                Signed-Out Reader Info Subtitle (Hindi)
              </label>
              <textarea
                id="acct-guest-hi"
                rows={2}
                value={userInfo.guestSubtitleHi}
                onChange={(e) => updateUserInfo({ guestSubtitleHi: e.target.value })}
                className="w-full p-2.5 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-neutral-200 dark:border-neutral-800">
            <div>
              <label htmlFor="acct-pref-en" className="block font-semibold mb-1">
                Preferences Heading (English)
              </label>
              <input
                id="acct-pref-en"
                value={userInfo.preferencesHeadingEn}
                onChange={(e) => updateUserInfo({ preferencesHeadingEn: e.target.value })}
                className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
              />
            </div>
            <div>
              <label htmlFor="acct-pref-hi" className="block font-semibold mb-1">
                Preferences Heading (Hindi)
              </label>
              <input
                id="acct-pref-hi"
                value={userInfo.preferencesHeadingHi}
                onChange={(e) => updateUserInfo({ preferencesHeadingHi: e.target.value })}
                className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
              />
            </div>
            <div>
              <label htmlFor="acct-notif-en" className="block font-semibold mb-1">
                Alerts Opt-In Label (English)
              </label>
              <input
                id="acct-notif-en"
                value={userInfo.notificationsLabelEn}
                onChange={(e) => updateUserInfo({ notificationsLabelEn: e.target.value })}
                className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
              />
            </div>
            <div>
              <label htmlFor="acct-notif-hi" className="block font-semibold mb-1">
                Alerts Opt-In Label (Hindi)
              </label>
              <input
                id="acct-notif-hi"
                value={userInfo.notificationsLabelHi}
                onChange={(e) => updateUserInfo({ notificationsLabelHi: e.target.value })}
                className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
              />
            </div>
            <div>
              <label htmlFor="acct-bookmarks-en" className="block font-semibold mb-1">
                Bookmarks Card Heading (English)
              </label>
              <input
                id="acct-bookmarks-en"
                value={userInfo.bookmarksHeadingEn}
                onChange={(e) => updateUserInfo({ bookmarksHeadingEn: e.target.value })}
                className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
              />
            </div>
            <div>
              <label htmlFor="acct-history-en" className="block font-semibold mb-1">
                Reading History Card Heading (English)
              </label>
              <input
                id="acct-history-en"
                value={userInfo.historyHeadingEn}
                onChange={(e) => updateUserInfo({ historyHeadingEn: e.target.value })}
                className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
              />
            </div>
          </div>

          {/* Reader Support / User Information Notice Card */}
          <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-4">
            <label className="inline-flex items-center gap-2 font-bold text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={userInfo.supportBoxEnabled}
                onChange={(e) => updateUserInfo({ supportBoxEnabled: e.target.checked })}
                className="accent-[#b91c1c]"
              />
              <span>Show Reader Account & Privacy Support Info Card on /account</span>
            </label>

            {userInfo.supportBoxEnabled && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-neutral-50 dark:bg-[#0B0E14] p-4 border border-neutral-200 dark:border-neutral-800">
                <div>
                  <label htmlFor="acct-support-title-en" className="block font-semibold mb-1">
                    Support Card Title (English)
                  </label>
                  <input
                    id="acct-support-title-en"
                    value={userInfo.supportTitleEn}
                    onChange={(e) => updateUserInfo({ supportTitleEn: e.target.value })}
                    className="w-full h-9 px-3 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
                  />
                </div>
                <div>
                  <label htmlFor="acct-support-title-hi" className="block font-semibold mb-1">
                    Support Card Title (Hindi)
                  </label>
                  <input
                    id="acct-support-title-hi"
                    value={userInfo.supportTitleHi}
                    onChange={(e) => updateUserInfo({ supportTitleHi: e.target.value })}
                    className="w-full h-9 px-3 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
                  />
                </div>
                <div>
                  <label htmlFor="acct-support-body-en" className="block font-semibold mb-1">
                    Support / User Info Copy (English)
                  </label>
                  <textarea
                    id="acct-support-body-en"
                    rows={3}
                    value={userInfo.supportBodyEn}
                    onChange={(e) => updateUserInfo({ supportBodyEn: e.target.value })}
                    className="w-full p-2.5 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
                  />
                </div>
                <div>
                  <label htmlFor="acct-support-body-hi" className="block font-semibold mb-1">
                    Support / User Info Copy (Hindi)
                  </label>
                  <textarea
                    id="acct-support-body-hi"
                    rows={3}
                    value={userInfo.supportBodyHi}
                    onChange={(e) => updateUserInfo({ supportBodyHi: e.target.value })}
                    className="w-full p-2.5 bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
                  />
                </div>
                <div className="md:col-span-2">
                  <label htmlFor="acct-support-email" className="block font-semibold mb-1">
                    Reader Support Contact Email
                  </label>
                  <input
                    id="acct-support-email"
                    type="email"
                    value={userInfo.supportEmail}
                    onChange={(e) => updateUserInfo({ supportEmail: e.target.value })}
                    className="w-full md:w-1/2 h-9 px-3 font-data bg-white dark:bg-[#121722] border border-neutral-300 dark:border-neutral-700"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
