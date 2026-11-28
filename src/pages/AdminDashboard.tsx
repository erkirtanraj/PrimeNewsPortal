import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BarChart3,
  CheckCircle2,
  Copy,
  FileText,
  FolderTree,
  Globe,
  Image as ImageIcon,
  LayoutDashboard,
  LayoutTemplate,
  Lock,
  LogOut,
  Megaphone,
  MessageSquare,
  Plus,
  Radio,
  Settings,
  Shield,
  Users,
  Video,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { UserAccessManager } from '../components/UserAccessManager';
import { usePortal } from '../context/PortalContext';
import { useDocumentSeo } from '../hooks/useDocumentSeo';
import { ACCESS_LEVEL_META, canAccessAdminTab } from '../lib/access-control';
import { generateSlug } from '../lib/editorial';
import type {
  AccessLevel,
  ActivityLog,
  Advertisement,
  Article,
  ArticleStatus,
  BreakingNewsItem,
  Category,
  CmsUserAccess,
  CommentItem,
  EditorialRole,
  HomepageSectionConfig,
  LiveEvent,
  MediaAsset,
  PermissionKey,
  RedirectRule,
  SiteSettings,
  VideoItem,
} from '../types/news';

type AdminTab =
  | 'dashboard'
  | 'articles'
  | 'categories'
  | 'breaking'
  | 'live'
  | 'videos'
  | 'homepage'
  | 'comments'
  | 'ads'
  | 'media'
  | 'seo'
  | 'users'
  | 'settings';

interface OverviewPayload {
  currentUser?: {
    id: string;
    name: string;
    email: string;
    accessLevel: AccessLevel;
    permissions: PermissionKey[];
    allowedCategories: string[];
  };
  stats: {
    totalArticles: number;
    publishedArticles: number;
    draftArticles: number;
    scheduledArticles: number;
    totalViews: number;
    totalVideoViews: number;
    pendingComments: number;
    activeBreaking: number;
  };
  categoryStats: Array<{ name: string; slug: string; articles: number; views: number }>;
  topSearches: Array<{ term: string; count: number }>;
  articles: Article[];
  categories: Category[];
  breakingNews: BreakingNewsItem[];
  liveEvents: LiveEvent[];
  videos: VideoItem[];
  comments: CommentItem[];
  ads: Advertisement[];
  media: MediaAsset[];
  redirects: RedirectRule[];
  settings: SiteSettings;
  activityLogs: ActivityLog[];
  roles: EditorialRole[];
  users?: CmsUserAccess[];
}

export function AdminDashboard() {
  const {
    adminSession,
    setAdminSession,
    refreshCatalog,
    settings: publicSettings,
    syncArticleToFirestore,
    syncStaffAccessToFirestore,
  } = usePortal();

  useDocumentSeo({
    title: `Editorial CMS Dashboard | ${publicSettings.brandNameEn}`,
    description: 'Newsroom Content Management System, publishing workflow, SEO, live blogs, and analytics.',
    canonicalPath: '/admin',
  });

  // Auth gate state
  const [authStatus, setAuthStatus] = useState<{ configured: boolean; envLocked: boolean } | null>(null);
  const [emailInput, setEmailInput] = useState('akinfotekind@gmail.com');
  const [passcodeInput, setPasscodeInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // CMS state
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Article composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingArticleId, setEditingArticleId] = useState<string | null>(null);
  const [artForm, setArtForm] = useState({
    titleEn: '',
    titleHi: '',
    slug: '',
    summaryEn: '',
    summaryHi: '',
    bodyEn: '',
    bodyHi: '',
    categorySlug: 'india-news',
    authorName: 'Ananya Deshmukh',
    authorRole: 'Senior Correspondent',
    tagsText: 'india-news, policy',
    featuredImage: '/src/assets/images/hero_parliament_india_1795855029624.jpg',
    imageAlt: '',
    imageCaption: '',
    imageCredit: 'Samachar Setu Bureau',
    status: 'published' as ArticleStatus,
    scheduledAt: '',
    isBreaking: false,
    isFeatured: false,
    isTrending: false,
    isEditorsPick: false,
    isSponsored: false,
    commentsEnabled: true,
    seoTitle: '',
    seoDescription: '',
    focusKeyword: '',
  });

  // Quick-add & edit form states for all CMS modules
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [newCat, setNewCat] = useState({ nameEn: '', nameHi: '', descriptionEn: '', isRegional: false });

  const [editingBreakingId, setEditingBreakingId] = useState<string | null>(null);
  const [newBreaking, setNewBreaking] = useState({ headlineEn: '', headlineHi: '', priority: 1, expiresInHours: 24, articleSlug: '' });

  const [editingLiveEventId, setEditingLiveEventId] = useState<string | null>(null);
  const [newLiveEvent, setNewLiveEvent] = useState({ titleEn: '', titleHi: '', summaryEn: '', categorySlug: 'politics' });

  const [editingLiveUpdateId, setEditingLiveUpdateId] = useState<string | null>(null);
  const [newLiveUpdate, setNewLiveUpdate] = useState({ eventId: '', headlineEn: '', headlineHi: '', bodyEn: '', isKeyUpdate: true });

  const [editingVideoId, setEditingVideoId] = useState<string | null>(null);
  const [newVideo, setNewVideo] = useState({ titleEn: '', titleHi: '', categorySlug: 'video-news', youtubeId: 'jfKfPfyJRdk', durationSeconds: 240, isShort: false });

  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editCommentDraft, setEditCommentDraft] = useState<{ content: string; status: CommentItem['status'] }>({
    content: '',
    status: 'approved',
  });

  const [editingAdId, setEditingAdId] = useState<string | null>(null);
  const [newAd, setNewAd] = useState({ name: '', placement: 'sidebar', provider: 'adsense', headlineEn: '', targetUrl: '/category/business-news' });

  const [editingMediaId, setEditingMediaId] = useState<string | null>(null);
  const [newMedia, setNewMedia] = useState({ title: '', url: '', folder: 'general', credit: 'Samachar Setu' });

  const [editingRedirectId, setEditingRedirectId] = useState<string | null>(null);
  const [newRedirect, setNewRedirect] = useState({ fromPath: '', toPath: '', statusCode: 301 });

  const [settingsDraft, setSettingsDraft] = useState<SiteSettings | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    fetch('/api/v1/auth/admin-status')
      .then((r) => r.json())
      .then((s) => setAuthStatus({ configured: Boolean(s.configured), envLocked: Boolean(s.envLocked) }))
      .catch(() => setAuthStatus({ configured: false, envLocked: false }));
  }, []);

  const authHeaders = useCallback((): Record<string, string> => {
    if (!adminSession?.token) return { 'Content-Type': 'application/json' };
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminSession.token}`,
    };
  }, [adminSession]);

  const loadOverview = useCallback(async () => {
    if (!adminSession?.token) return;
    setLoading(true);
    try {
      const res = await fetch('/api/v1/admin/overview', { headers: authHeaders() });
      if (res.status === 401) {
        setAdminSession(null);
        return;
      }
      const payload: OverviewPayload = await res.json();
      setData(payload);
      setSettingsDraft(payload.settings);
      if (payload.currentUser) {
        const nextPermsKey = JSON.stringify({
          id: payload.currentUser.id,
          name: payload.currentUser.name,
          accessLevel: payload.currentUser.accessLevel,
          permissions: payload.currentUser.permissions,
          allowedCategories: payload.currentUser.allowedCategories,
        });
        const currPermsKey = JSON.stringify({
          id: adminSession.id,
          name: adminSession.name,
          accessLevel: adminSession.accessLevel,
          permissions: adminSession.permissions,
          allowedCategories: adminSession.allowedCategories,
        });
        if (nextPermsKey !== currPermsKey) {
          setAdminSession({
            ...adminSession,
            id: payload.currentUser.id,
            name: payload.currentUser.name,
            accessLevel: payload.currentUser.accessLevel,
            permissions: payload.currentUser.permissions,
            allowedCategories: payload.currentUser.allowedCategories,
          });
        }
        const tabOrder: AdminTab[] = [
          'dashboard',
          'articles',
          'categories',
          'breaking',
          'live',
          'videos',
          'homepage',
          'comments',
          'ads',
          'media',
          'seo',
          'users',
          'settings',
        ];
        setActiveTab((curr) =>
          canAccessAdminTab(payload.currentUser!.permissions, curr)
            ? curr
            : tabOrder.find((t) => canAccessAdminTab(payload.currentUser!.permissions, t)) || 'dashboard'
        );
      }
      if (payload.liveEvents[0] && !newLiveUpdate.eventId) {
        setNewLiveUpdate((prev) => ({ ...prev, eventId: payload.liveEvents[0].id }));
      }
    } finally {
      setLoading(false);
    }
  }, [adminSession, authHeaders, setAdminSession, newLiveUpdate.eventId]);

  useEffect(() => {
    if (adminSession?.token) {
      loadOverview();
    }
  }, [adminSession, loadOverview]);

  const handleAdminAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const endpoint = authStatus?.configured ? '/api/v1/auth/login' : '/api/v1/auth/claim-admin';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailInput.trim(), passcode: passcodeInput }),
      });
      const body = await res.json();
      if (!res.ok) {
        setAuthError(body.error || 'Authentication failed.');
        return;
      }
      setAdminSession({
        token: body.token,
        id: body.user.id,
        name: body.user.name,
        email: body.user.email,
        role: body.user.role,
        accessLevel: body.user.accessLevel,
        permissions: body.user.permissions || [],
        allowedCategories: body.user.allowedCategories || [],
      });
      setAuthStatus((prev) => ({ configured: true, envLocked: prev?.envLocked || false }));
      setPasscodeInput('');
    } catch {
      setAuthError('Unable to contact editorial auth server.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/v1/auth/logout', { method: 'POST', headers: authHeaders() }).catch(() => {});
    setAdminSession(null);
    setData(null);
    setToast(null);
    setComposerOpen(false);
    setActiveTab('dashboard');
  };

  const effectivePermissions: PermissionKey[] =
    data?.currentUser?.permissions || adminSession?.permissions || [];
  const currentAccessLevel: AccessLevel =
    data?.currentUser?.accessLevel || adminSession?.accessLevel || 'custom';
  const currentAllowedCategories: string[] =
    data?.currentUser?.allowedCategories || adminSession?.allowedCategories || [];

  const isDeskScoped = currentAccessLevel !== 'super_admin' && currentAllowedCategories.length > 0;
  const canCreateArticle = effectivePermissions.includes('articles.create');
  const canPublishArticle = effectivePermissions.includes('articles.publish');
  const canDeleteArticle = effectivePermissions.includes('articles.delete');
  const canManageUsers = effectivePermissions.includes('users.manage');

  const openNewArticleComposer = () => {
    setEditingArticleId(null);
    const defaultCategory = isDeskScoped
      ? currentAllowedCategories[0]
      : data?.categories[0]?.slug || 'india-news';
    setArtForm({
      titleEn: '',
      titleHi: '',
      slug: '',
      summaryEn: '',
      summaryHi: '',
      bodyEn: '',
      bodyHi: '',
      categorySlug: defaultCategory,
      authorName: adminSession?.name || 'Ananya Deshmukh',
      authorRole: ACCESS_LEVEL_META[currentAccessLevel]?.shortLabel || 'Correspondent',
      tagsText: `${defaultCategory}, breaking`,
      featuredImage: data?.media[0]?.url || '/src/assets/images/hero_parliament_india_1795855029624.jpg',
      imageAlt: '',
      imageCaption: '',
      imageCredit: 'Samachar Setu Bureau',
      status: canPublishArticle ? 'published' : 'draft',
      scheduledAt: '',
      isBreaking: false,
      isFeatured: false,
      isTrending: false,
      isEditorsPick: false,
      isSponsored: false,
      commentsEnabled: true,
      seoTitle: '',
      seoDescription: '',
      focusKeyword: '',
    });
    setComposerOpen(true);
  };

  const openEditArticle = (art: Article) => {
    setEditingArticleId(art.id);
    setArtForm({
      titleEn: art.titleEn,
      titleHi: art.titleHi,
      slug: art.slug,
      summaryEn: art.summaryEn,
      summaryHi: art.summaryHi,
      bodyEn: art.bodyEn,
      bodyHi: art.bodyHi,
      categorySlug: art.categorySlug,
      authorName: art.authorName,
      authorRole: art.authorRole,
      tagsText: art.tags.join(', '),
      featuredImage: art.featuredImage,
      imageAlt: art.imageAlt,
      imageCaption: art.imageCaption,
      imageCredit: art.imageCredit,
      status: art.status,
      scheduledAt: art.scheduledAt || '',
      isBreaking: art.isBreaking,
      isFeatured: art.isFeatured,
      isTrending: art.isTrending,
      isEditorsPick: art.isEditorsPick,
      isSponsored: art.isSponsored,
      commentsEnabled: art.commentsEnabled,
      seoTitle: art.seoTitle || '',
      seoDescription: art.seoDescription || '',
      focusKeyword: art.focusKeyword || '',
    });
    setComposerOpen(true);
  };

  const handleSaveArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      ...artForm,
      tags: artForm.tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    };
    const url = editingArticleId
      ? `/api/v1/admin/articles/${editingArticleId}`
      : '/api/v1/admin/articles';
    const method = editingArticleId ? 'PUT' : 'POST';
    const res = await fetch(url, {
      method,
      headers: authHeaders(),
      body: JSON.stringify(payload),
    });
    const result = await res.json();
    if (!res.ok) {
      showToast(result.error || 'Failed to save article.');
      return;
    }
    if (result.data) {
      syncArticleToFirestore(result.data).catch(() => {});
    }
    setComposerOpen(false);
    showToast(editingArticleId ? 'Article updated and revision saved.' : 'Article created successfully.');
    await Promise.all([loadOverview(), refreshCatalog()]);
  };

  const handleArticleAction = async (
    id: string,
    action: 'delete' | 'duplicate' | 'publish' | 'hold' | 'archive'
  ) => {
    if (action === 'delete') {
      const res = await fetch(`/api/v1/admin/articles/${id}`, { method: 'DELETE', headers: authHeaders() });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'Unable to delete article.');
        return;
      }
      showToast('Article deleted.');
    } else if (action === 'duplicate') {
      await fetch(`/api/v1/admin/articles/${id}/duplicate`, { method: 'POST', headers: authHeaders() });
      showToast('Article duplicated as draft.');
    } else {
      const nextStatus: ArticleStatus =
        action === 'publish' ? 'published' : action === 'hold' ? 'on_hold' : 'archived';
      const res = await fetch(`/api/v1/admin/articles/${id}`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'Unable to update article status.');
        return;
      }
      showToast(
        action === 'publish'
          ? 'Article published live.'
          : action === 'hold'
            ? 'Article placed on hold.'
            : 'Article archived.'
      );
    }
    await Promise.all([loadOverview(), refreshCatalog()]);
  };

  const insertMarkdownSnippet = (snippet: string) => {
    setArtForm((prev) => ({ ...prev, bodyEn: `${prev.bodyEn}\n\n${snippet}`.trim() }));
  };

  const moveHomepageSection = (index: number, direction: -1 | 1) => {
    if (!settingsDraft) return;
    const list = [...settingsDraft.homepageSections].sort((a, b) => a.order - b.order);
    const target = index + direction;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    const reordered = list.map((item, idx) => ({ ...item, order: idx + 1 }));
    setSettingsDraft({ ...settingsDraft, homepageSections: reordered });
  };

  const saveSettings = async (nextSettings: SiteSettings) => {
    const res = await fetch('/api/v1/admin/settings', {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify(nextSettings),
    });
    if (res.ok) {
      showToast('Portal settings and homepage configuration saved.');
      await Promise.all([loadOverview(), refreshCatalog()]);
    }
  };

  // --- Auth Gate Screen ---
  if (!adminSession) {
    return (
      <div
        data-page-theme="admin"
        className="min-h-screen rgb-page-canvas flex flex-col items-center justify-center px-4 py-12"
      >
        <div className="w-full max-w-md rgb-page-masthead p-8 space-y-6">
          <div className="space-y-2">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-500 rgb-hover-accent transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Public Portal</span>
            </Link>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider rgb-accent-text">
              <Lock className="w-3.5 h-3.5" />
              <span>Newsroom Editorial CMS</span>
            </div>
            <h1 className="font-editorial text-2xl font-bold text-neutral-950 dark:text-white">
              {authStatus?.configured ? 'Editorial Desk Sign In' : 'First-Run Editorial Admin Setup'}
            </h1>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
              {authStatus?.configured
                ? 'Sign in with your assigned newsroom staff email and passcode. Modules and desk controls adapt automatically to your individual access level.'
                : 'Claim this newsroom desk by choosing an initial Super Admin passcode (minimum 8 characters). You can then create staff accounts with per-user access levels.'}
            </p>
          </div>

          <form onSubmit={handleAdminAuthSubmit} className="space-y-4">
            <div>
              <label htmlFor="cms-email" className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                Editor Email
              </label>
              <input
                id="cms-email"
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
              />
            </div>

            <div>
              <label htmlFor="cms-passcode" className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                {authStatus?.configured ? 'Editorial Passcode' : 'Create Admin Passcode (min 8 chars)'}
              </label>
              <input
                id="cms-passcode"
                type="password"
                required
                minLength={authStatus?.configured ? 4 : 8}
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                placeholder="••••••••••••"
                className="w-full h-10 px-3 text-sm bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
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
              className="w-full h-10 text-sm font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b] disabled:opacity-60"
            >
              {authBusy
                ? 'Verifying...'
                : authStatus?.configured
                  ? 'Unlock Newsroom CMS'
                  : 'Claim Editorial Admin & Enter CMS'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'articles', label: 'News Articles', icon: <FileText className="w-4 h-4" /> },
    { id: 'categories', label: 'Categories', icon: <FolderTree className="w-4 h-4" /> },
    { id: 'breaking', label: 'Breaking News', icon: <Zap className="w-4 h-4" /> },
    { id: 'live', label: 'Live Blog', icon: <Radio className="w-4 h-4" /> },
    { id: 'videos', label: 'Videos & Live TV', icon: <Video className="w-4 h-4" /> },
    { id: 'homepage', label: 'Homepage Builder', icon: <LayoutTemplate className="w-4 h-4" /> },
    { id: 'comments', label: 'Comments', icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'ads', label: 'Advertisements', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'media', label: 'Media Library', icon: <ImageIcon className="w-4 h-4" /> },
    { id: 'seo', label: 'SEO & Redirects', icon: <Globe className="w-4 h-4" /> },
    { id: 'users', label: 'Users & Access', icon: <Users className="w-4 h-4" /> },
    { id: 'settings', label: 'Settings & Roles', icon: <Settings className="w-4 h-4" /> },
  ];

  const visibleNavItems = navItems.filter((item) =>
    effectivePermissions.length === 0 ? item.id === 'dashboard' : canAccessAdminTab(effectivePermissions, item.id)
  );
  const accessBadgeLabel = ACCESS_LEVEL_META[currentAccessLevel]?.shortLabel || adminSession.role;

  return (
    <div
      data-page-theme="admin"
      className="min-h-screen rgb-page-canvas text-neutral-900 dark:text-neutral-100 flex flex-col"
    >
      <div aria-hidden="true" className="rgb-spectrum-rail shrink-0" />
      <div className="flex-1 flex flex-col lg:flex-row">
      {/* Left Sidebar (248px desktop) */}
      <aside className="lg:w-64 shrink-0 bg-white/95 dark:bg-[#0F131C]/95 border-b lg:border-b-0 lg:border-r rgb-accent-border flex flex-col">
        <div className="h-16 px-5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
          <Link to="/" className="font-editorial text-lg font-bold text-neutral-950 dark:text-white rgb-hover-accent transition-colors truncate">
            {publicSettings.brandNameEn}
          </Link>
          <span className="font-data text-[10px] font-semibold rgb-accent-text">CMS</span>
        </div>

        <nav aria-label="CMS Modules" className="p-3 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible">
          {visibleNavItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setComposerOpen(false);
              }}
              className={`flex items-center gap-2.5 px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors text-left ${
                activeTab === item.id
                  ? 'rgb-accent-bg'
                  : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-[#171D2B]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="mt-auto p-4 border-t border-neutral-200 dark:border-neutral-800 hidden lg:block space-y-2 text-xs">
          <div>
            <p className="font-semibold truncate">{adminSession.name || adminSession.email}</p>
            <p className="text-[11px] font-data text-neutral-500 truncate">{adminSession.email}</p>
            <p className="mt-1 text-[10px] font-data uppercase tracking-wider rgb-accent-text">
              {accessBadgeLabel}
              {isDeskScoped ? ` · ${currentAllowedCategories.length} desk${currentAllowedCategories.length > 1 ? 's' : ''}` : ''}
            </p>
          </div>
          <div className="flex items-center justify-between pt-1">
            <Link to="/" className="text-neutral-500 rgb-hover-accent transition-colors">
              View Portal
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 text-red-600 hover:underline"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Contextual Top Bar */}
        <header className="h-16 px-6 rgb-header-bar flex items-center justify-between gap-4">
          <div className="text-xs text-neutral-500 dark:text-neutral-400 flex items-center gap-2 truncate">
            <span>Newsroom CMS</span>
            <span aria-hidden="true">/</span>
            <span className="font-semibold rgb-accent-text capitalize">
              {activeTab === 'users' ? 'Users & Access' : activeTab}
            </span>
            <span className="hidden sm:inline font-data text-[11px] text-neutral-500 dark:text-neutral-400">
              ({accessBadgeLabel} · {effectivePermissions.length} perms)
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {toast && (
              <span role="status" className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                {toast}
              </span>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="lg:hidden inline-flex items-center gap-1 text-xs font-semibold text-red-600"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
            {canCreateArticle && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('articles');
                  openNewArticleComposer();
                }}
                className="h-9 px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b] whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Article</span>
              </button>
            )}
          </div>
        </header>

        <main className="p-6 space-y-8 flex-1 overflow-y-auto">
          {loading && !data ? (
            <div className="text-sm text-neutral-500">Loading newsroom telemetry...</div>
          ) : !data ? null : (
            <>
              {/* 1. DASHBOARD & ANALYTICS */}
              {activeTab === 'dashboard' && (
                <div className="space-y-8">
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    {[
                      { label: 'Total Articles', val: data.stats.totalArticles, sub: `${data.stats.publishedArticles} published` },
                      { label: 'Drafts & Scheduled', val: data.stats.draftArticles + data.stats.scheduledArticles, sub: `${data.stats.scheduledArticles} scheduled` },
                      { label: 'Total Page & Article Views', val: data.stats.totalViews.toLocaleString(), sub: `${data.stats.totalVideoViews.toLocaleString()} video views` },
                      { label: 'Moderation & Alerts', val: data.stats.pendingComments, sub: `${data.stats.activeBreaking} active breaking` },
                    ].map((kpi) => (
                      <div
                        key={kpi.label}
                        className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-5 space-y-1"
                      >
                        <p className="text-xs font-medium text-neutral-500">{kpi.label}</p>
                        <p className="font-data text-2xl font-bold text-neutral-950 dark:text-white tabular-nums">
                          {kpi.val}
                        </p>
                        <p className="text-[11px] font-data text-neutral-500">{kpi.sub}</p>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-8 bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-6 space-y-4">
                      <h2 className="text-sm font-bold flex items-center gap-2">
                        <BarChart3 className="w-4 h-4 text-[#b91c1c]" />
                        <span>Most-Read News Categories (Views)</span>
                      </h2>
                      <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={data.categoryStats} margin={{ top: 8, right: 8, left: 0, bottom: 8 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#374151" opacity={0.2} />
                            <XAxis
                              dataKey="name"
                              interval={0}
                              tick={{ fontSize: 11 }}
                              tickFormatter={(val: string) =>
                                val
                                  .replace(' and Employment', '')
                                  .replace(' News', '')
                                  .replace('Uttar Pradesh', 'UP')
                              }
                            />
                            <YAxis tick={{ fontSize: 11 }} />
                            <Tooltip />
                            <Bar dataKey="views" fill="#b91c1c" />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="lg:col-span-4 bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-6 space-y-4">
                      <h2 className="text-sm font-bold flex items-center gap-2">
                        <Activity className="w-4 h-4 text-[#b91c1c]" />
                        <span>Top Search Queries</span>
                      </h2>
                      <div className="divide-y divide-neutral-200 dark:divide-neutral-800 text-xs">
                        {data.topSearches.map((s) => (
                          <div key={s.term} className="py-2.5 flex items-center justify-between">
                            <span className="font-medium">{s.term}</span>
                            <span className="font-data text-neutral-500">{s.count} queries</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 2. NEWS ARTICLES & EDITORIAL COMPOSER */}
              {activeTab === 'articles' && (
                <div className="space-y-6">
                  {composerOpen ? (
                    <form
                      onSubmit={handleSaveArticle}
                      className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-6 space-y-5"
                    >
                      <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-4">
                        <h2 className="font-editorial text-xl font-bold">
                          {editingArticleId ? 'Edit News Article' : 'Compose New Article'}
                        </h2>
                        <button
                          type="button"
                          onClick={() => setComposerOpen(false)}
                          className="text-xs font-semibold text-neutral-500 hover:text-neutral-900"
                        >
                          Cancel
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label htmlFor="art-title-en" className="block text-xs font-semibold mb-1">
                            English Headline *
                          </label>
                          <input
                            id="art-title-en"
                            required
                            value={artForm.titleEn}
                            onChange={(e) => {
                              const val = e.target.value;
                              setArtForm((p) => ({
                                ...p,
                                titleEn: val,
                                slug: editingArticleId ? p.slug : generateSlug(val),
                              }));
                            }}
                            className="w-full h-10 px-3 text-sm bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                          />
                        </div>
                        <div>
                          <label htmlFor="art-title-hi" className="block text-xs font-semibold mb-1">
                            Hindi Headline (हिन्दी शीर्षक)
                          </label>
                          <input
                            id="art-title-hi"
                            value={artForm.titleHi}
                            onChange={(e) => setArtForm((p) => ({ ...p, titleHi: e.target.value }))}
                            className="w-full h-10 px-3 text-sm bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        <div className="md:col-span-2">
                          <label htmlFor="art-slug" className="block text-xs font-semibold mb-1">
                            URL Slug (auto-creates 301 redirect on rename)
                          </label>
                          <input
                            id="art-slug"
                            value={artForm.slug}
                            onChange={(e) => setArtForm((p) => ({ ...p, slug: e.target.value }))}
                            className="w-full h-10 px-3 text-xs font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                          />
                        </div>
                        <div>
                          <label htmlFor="art-category" className="block text-xs font-semibold mb-1">
                            Category {isDeskScoped ? '(Assigned Desks Only)' : ''}
                          </label>
                          <select
                            id="art-category"
                            value={artForm.categorySlug}
                            onChange={(e) => setArtForm((p) => ({ ...p, categorySlug: e.target.value }))}
                            className="w-full h-10 px-3 text-xs bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                          >
                            {data.categories
                              .filter((c) => !isDeskScoped || currentAllowedCategories.includes(c.slug))
                              .map((c) => (
                                <option key={c.id} value={c.slug}>{c.nameEn} ({c.nameHi})</option>
                              ))}
                          </select>
                        </div>
                        <div>
                          <label htmlFor="art-status" className="block text-xs font-semibold mb-1">
                            Editorial Workflow Status
                          </label>
                          <select
                            id="art-status"
                            value={artForm.status}
                            onChange={(e) => setArtForm((p) => ({ ...p, status: e.target.value as ArticleStatus }))}
                            className="w-full h-10 px-3 text-xs bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                          >
                            <option value="draft">Draft</option>
                            <option value="in_review">In Review</option>
                            <option value="on_hold">On Hold</option>
                            <option value="approved" disabled={!canPublishArticle}>Approved{!canPublishArticle ? ' (Publish perm req.)' : ''}</option>
                            <option value="scheduled" disabled={!canPublishArticle}>Scheduled{!canPublishArticle ? ' (Publish perm req.)' : ''}</option>
                            <option value="published" disabled={!canPublishArticle}>Published{!canPublishArticle ? ' (Publish perm req.)' : ''}</option>
                            <option value="archived" disabled={!canPublishArticle}>Archived</option>
                          </select>
                        </div>
                      </div>

                      {artForm.status === 'scheduled' && (
                        <div>
                          <label htmlFor="art-sched" className="block text-xs font-semibold mb-1">
                            Schedule Publish Date & Time (ISO / Local)
                          </label>
                          <input
                            id="art-sched"
                            type="datetime-local"
                            value={artForm.scheduledAt.slice(0, 16)}
                            onChange={(e) => setArtForm((p) => ({ ...p, scheduledAt: new Date(e.target.value).toISOString() }))}
                            className="h-10 px-3 text-xs font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                          />
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label htmlFor="art-summary-en" className="block text-xs font-semibold mb-1">
                            Summary / Deck (English)
                          </label>
                          <textarea
                            id="art-summary-en"
                            rows={2}
                            value={artForm.summaryEn}
                            onChange={(e) => setArtForm((p) => ({ ...p, summaryEn: e.target.value }))}
                            className="w-full p-3 text-sm bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                          />
                        </div>
                        <div>
                          <label htmlFor="art-summary-hi" className="block text-xs font-semibold mb-1">
                            Summary / Deck (Hindi)
                          </label>
                          <textarea
                            id="art-summary-hi"
                            rows={2}
                            value={artForm.summaryHi}
                            onChange={(e) => setArtForm((p) => ({ ...p, summaryHi: e.target.value }))}
                            className="w-full p-3 text-sm bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                          />
                        </div>
                      </div>

                      {/* Rich Editorial Toolbar & Body */}
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label htmlFor="art-body-en" className="text-xs font-semibold">
                            Article Body (English — supports headings, quotes, lists, and tables)
                          </label>
                          <div className="flex items-center gap-1.5 text-[11px]">
                            <button type="button" onClick={() => insertMarkdownSnippet('## Section Heading')} className="px-2 py-1 border border-neutral-300 dark:border-neutral-700">+ Heading</button>
                            <button type="button" onClick={() => insertMarkdownSnippet('> "Pull quote from verified source."')} className="px-2 py-1 border border-neutral-300 dark:border-neutral-700">+ Quote</button>
                            <button type="button" onClick={() => insertMarkdownSnippet('- Key takeaway one\n- Key takeaway two')} className="px-2 py-1 border border-neutral-300 dark:border-neutral-700">+ List</button>
                            <button type="button" onClick={() => insertMarkdownSnippet('| Metric | Value |\n| :--- | :--- |\n| Budget | ₹10,000 Cr |')} className="px-2 py-1 border border-neutral-300 dark:border-neutral-700">+ Table</button>
                          </div>
                        </div>
                        <textarea
                          id="art-body-en"
                          rows={6}
                          value={artForm.bodyEn}
                          onChange={(e) => setArtForm((p) => ({ ...p, bodyEn: e.target.value }))}
                          className="w-full p-3 text-sm bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                        />
                      </div>

                      <div>
                        <label htmlFor="art-body-hi" className="block text-xs font-semibold mb-1">
                          Article Body (Hindi)
                        </label>
                        <textarea
                          id="art-body-hi"
                          rows={4}
                          value={artForm.bodyHi}
                          onChange={(e) => setArtForm((p) => ({ ...p, bodyHi: e.target.value }))}
                          className="w-full p-3 text-sm bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                        />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                          <label htmlFor="art-img" className="block text-xs font-semibold mb-1">
                            Featured Image (Media Library)
                          </label>
                          <select
                            id="art-img"
                            value={artForm.featuredImage}
                            onChange={(e) => setArtForm((p) => ({ ...p, featuredImage: e.target.value }))}
                            className="w-full h-10 px-3 text-xs bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                          >
                            {data.media.map((m) => (
                              <option key={m.id} value={m.url}>{m.title}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label htmlFor="art-author" className="block text-xs font-semibold mb-1">Author Name</label>
                          <input
                            id="art-author"
                            value={artForm.authorName}
                            onChange={(e) => setArtForm((p) => ({ ...p, authorName: e.target.value }))}
                            className="w-full h-10 px-3 text-xs bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                          />
                        </div>
                        <div>
                          <label htmlFor="art-tags" className="block text-xs font-semibold mb-1">Tags (comma separated)</label>
                          <input
                            id="art-tags"
                            value={artForm.tagsText}
                            onChange={(e) => setArtForm((p) => ({ ...p, tagsText: e.target.value }))}
                            className="w-full h-10 px-3 text-xs bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                          />
                        </div>
                      </div>

                      {/* SEO & Flags */}
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-neutral-200 dark:border-neutral-800">
                        <input
                          placeholder="SEO Title (optional)"
                          value={artForm.seoTitle}
                          onChange={(e) => setArtForm((p) => ({ ...p, seoTitle: e.target.value }))}
                          className="h-9 px-3 text-xs bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                        />
                        <input
                          placeholder="Focus Keyword"
                          value={artForm.focusKeyword}
                          onChange={(e) => setArtForm((p) => ({ ...p, focusKeyword: e.target.value }))}
                          className="h-9 px-3 text-xs bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                        />
                        <input
                          placeholder="Image Credit"
                          value={artForm.imageCredit}
                          onChange={(e) => setArtForm((p) => ({ ...p, imageCredit: e.target.value }))}
                          className="h-9 px-3 text-xs bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                        />
                      </div>

                      <div className="flex flex-wrap gap-5 text-xs">
                        {[
                          { key: 'isFeatured', label: 'Featured Lead' },
                          { key: 'isBreaking', label: 'Breaking' },
                          { key: 'isTrending', label: 'Trending' },
                          { key: 'isEditorsPick', label: 'Editor Pick' },
                          { key: 'isSponsored', label: 'Sponsored Label' },
                          { key: 'commentsEnabled', label: 'Allow Comments' },
                        ].map((flag) => (
                          <label key={flag.key} className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(artForm[flag.key as keyof typeof artForm])}
                              onChange={(e) =>
                                setArtForm((p) => ({ ...p, [flag.key]: e.target.checked }))
                              }
                              className="accent-[#b91c1c]"
                            />
                            <span>{flag.label}</span>
                          </label>
                        ))}
                      </div>

                      <div className="flex items-center gap-3 pt-2">
                        <button
                          type="submit"
                          className="px-5 py-2.5 text-xs font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b]"
                        >
                          {editingArticleId ? 'Update Article' : 'Save & Publish Article'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#161C29]">
                            <th className="px-4 py-3 font-semibold">Headline</th>
                            <th className="px-4 py-3 font-semibold">Category</th>
                            <th className="px-4 py-3 font-semibold">Status</th>
                            <th className="px-4 py-3 font-semibold text-right">Views</th>
                            <th className="px-4 py-3 font-semibold text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                          {data.articles.map((art) => (
                            <tr key={art.id} className="hover:bg-neutral-50 dark:hover:bg-[#161C29]/60">
                              <td className="px-4 py-3 max-w-md">
                                <p className="font-semibold text-neutral-950 dark:text-white truncate">{art.titleEn}</p>
                                <p className="text-[11px] font-data text-neutral-500 truncate">/{art.slug}</p>
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap">{art.categorySlug}</td>
                              <td className="px-4 py-3 whitespace-nowrap font-data uppercase">
                                <span
                                  className={
                                    art.status === 'published'
                                      ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                      : art.status === 'on_hold'
                                        ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                        : art.status === 'scheduled'
                                          ? 'text-blue-700 dark:text-blue-400 font-semibold'
                                          : 'text-neutral-500'
                                  }
                                >
                                  {art.status === 'on_hold' ? 'ON HOLD' : art.status}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right font-data tabular-nums">{art.views.toLocaleString()}</td>
                              <td className="px-4 py-3 text-right whitespace-nowrap space-x-2.5">
                                <button type="button" onClick={() => openEditArticle(art)} className="text-[#b91c1c] font-semibold hover:underline">
                                  Edit
                                </button>
                                {art.status === 'on_hold' ? (
                                  canPublishArticle && (
                                    <button type="button" onClick={() => handleArticleAction(art.id, 'publish')} className="text-emerald-700 dark:text-emerald-400 font-semibold hover:underline">
                                      Resume
                                    </button>
                                  )
                                ) : (
                                  <button type="button" onClick={() => handleArticleAction(art.id, 'hold')} className="text-amber-700 dark:text-amber-400 font-semibold hover:underline">
                                    Hold
                                  </button>
                                )}
                                {art.status !== 'published' && art.status !== 'on_hold' && canPublishArticle && (
                                  <button type="button" onClick={() => handleArticleAction(art.id, 'publish')} className="text-emerald-700 dark:text-emerald-400 font-semibold hover:underline">
                                    Publish
                                  </button>
                                )}
                                {canCreateArticle && (
                                  <button type="button" onClick={() => handleArticleAction(art.id, 'duplicate')} aria-label={`Duplicate ${art.titleEn}`} className="text-neutral-600 dark:text-neutral-400 hover:underline">
                                    <Copy className="w-3.5 h-3.5 inline" />
                                  </button>
                                )}
                                {canDeleteArticle && (
                                  <button type="button" onClick={() => handleArticleAction(art.id, 'delete')} aria-label={`Delete ${art.titleEn}`} className="text-red-600 font-semibold hover:underline">
                                    Delete
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* 3. CATEGORIES */}
              {activeTab === 'categories' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const url = editingCatId
                        ? `/api/v1/admin/categories/${editingCatId}`
                        : '/api/v1/admin/categories';
                      const res = await fetch(url, {
                        method: editingCatId ? 'PUT' : 'POST',
                        headers: authHeaders(),
                        body: JSON.stringify(newCat),
                      });
                      if (res.ok) {
                        setEditingCatId(null);
                        setNewCat({ nameEn: '', nameHi: '', descriptionEn: '', isRegional: false });
                        showToast(editingCatId ? 'Category updated.' : 'Category added.');
                        await Promise.all([loadOverview(), refreshCatalog()]);
                      } else {
                        const err = await res.json().catch(() => ({}));
                        showToast(err.error || 'Failed to save category.');
                      }
                    }}
                    className="lg:col-span-4 bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-5 space-y-3 h-fit"
                  >
                    <div className="flex items-center justify-between">
                      <h2 className="font-bold text-sm">
                        {editingCatId ? 'Edit Category / State Desk' : 'Add News Category / State Desk'}
                      </h2>
                      {editingCatId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCatId(null);
                            setNewCat({ nameEn: '', nameHi: '', descriptionEn: '', isRegional: false });
                          }}
                          className="text-xs text-neutral-500 hover:text-neutral-900"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                    <input required placeholder="English Name (e.g. Madhya Pradesh News)" value={newCat.nameEn} onChange={(e) => setNewCat((p) => ({ ...p, nameEn: e.target.value }))} className="w-full h-9 px-3 text-xs bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700" />
                    <input placeholder="Hindi Name (e.g. मध्य प्रदेश)" value={newCat.nameHi} onChange={(e) => setNewCat((p) => ({ ...p, nameHi: e.target.value }))} className="w-full h-9 px-3 text-xs bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700" />
                    <input placeholder="SEO Description" value={newCat.descriptionEn} onChange={(e) => setNewCat((p) => ({ ...p, descriptionEn: e.target.value }))} className="w-full h-9 px-3 text-xs bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700" />
                    <label className="flex items-center gap-2 text-xs">
                      <input type="checkbox" checked={newCat.isRegional} onChange={(e) => setNewCat((p) => ({ ...p, isRegional: e.target.checked }))} className="accent-[#b91c1c]" />
                      <span>Regional State Desk</span>
                    </label>
                    <button type="submit" className="w-full h-9 text-xs font-semibold text-white bg-[#b91c1c]">
                      {editingCatId ? 'Update Category' : 'Create Category'}
                    </button>
                  </form>

                  <div className="lg:col-span-8 bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800 text-xs">
                    {data.categories.map((cat) => {
                      const isHeld = cat.active === false;
                      return (
                        <div key={cat.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-semibold flex items-center gap-2">
                              <span>{cat.nameEn} · {cat.nameHi}</span>
                              {isHeld && (
                                <span className="font-data text-[10px] uppercase text-amber-700 dark:text-amber-400">
                                  ON HOLD
                                </span>
                              )}
                            </p>
                            <p className="font-data text-[11px] text-neutral-500">
                              /{cat.slug} {cat.isRegional ? '· Regional Desk' : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCatId(cat.id);
                                setNewCat({
                                  nameEn: cat.nameEn,
                                  nameHi: cat.nameHi,
                                  descriptionEn: cat.descriptionEn,
                                  isRegional: cat.isRegional,
                                });
                              }}
                              className="font-semibold text-[#b91c1c] hover:underline"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch(`/api/v1/admin/categories/${cat.id}`, {
                                  method: 'PUT',
                                  headers: authHeaders(),
                                  body: JSON.stringify({ active: isHeld }),
                                });
                                showToast(isHeld ? 'Category resumed.' : 'Category placed on hold.');
                                await Promise.all([loadOverview(), refreshCatalog()]);
                              }}
                              className={`font-semibold hover:underline ${
                                isHeld
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              {isHeld ? 'Resume' : 'Hold'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch(`/api/v1/admin/categories/${cat.id}`, { method: 'DELETE', headers: authHeaders() });
                                if (editingCatId === cat.id) setEditingCatId(null);
                                showToast('Category deleted.');
                                await Promise.all([loadOverview(), refreshCatalog()]);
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
              )}

              {/* 4. BREAKING NEWS */}
              {activeTab === 'breaking' && (
                <div className="space-y-6">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const url = editingBreakingId
                        ? `/api/v1/admin/breaking/${editingBreakingId}`
                        : '/api/v1/admin/breaking';
                      const res = await fetch(url, {
                        method: editingBreakingId ? 'PUT' : 'POST',
                        headers: authHeaders(),
                        body: JSON.stringify(newBreaking),
                      });
                      if (res.ok) {
                        setEditingBreakingId(null);
                        setNewBreaking({ headlineEn: '', headlineHi: '', priority: 1, expiresInHours: 24, articleSlug: '' });
                        showToast(editingBreakingId ? 'Breaking alert updated!' : 'Breaking ticker broadcast via SSE!');
                        await Promise.all([loadOverview(), refreshCatalog()]);
                      }
                    }}
                    className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <h2 className="font-bold text-sm">
                        {editingBreakingId ? 'Edit Breaking News Alert' : 'Push Real-Time Breaking News Alert'}
                      </h2>
                      {editingBreakingId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingBreakingId(null);
                            setNewBreaking({ headlineEn: '', headlineHi: '', priority: 1, expiresInHours: 24, articleSlug: '' });
                          }}
                          className="text-xs text-neutral-500 hover:text-neutral-900"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <input required placeholder="Breaking Headline (English)" value={newBreaking.headlineEn} onChange={(e) => setNewBreaking((p) => ({ ...p, headlineEn: e.target.value }))} className="h-9 px-3 text-xs bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700" />
                      <input placeholder="Breaking Headline (Hindi)" value={newBreaking.headlineHi} onChange={(e) => setNewBreaking((p) => ({ ...p, headlineHi: e.target.value }))} className="h-9 px-3 text-xs bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700" />
                    </div>
                    <div className="flex flex-wrap gap-3 items-center text-xs">
                      <label className="flex items-center gap-1.5">
                        Priority:
                        <input type="number" min={1} max={10} value={newBreaking.priority} onChange={(e) => setNewBreaking((p) => ({ ...p, priority: Number(e.target.value) }))} className="w-16 h-9 px-2 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700" />
                      </label>
                      <label className="flex items-center gap-1.5">
                        Auto-expire (hrs):
                        <input type="number" min={1} max={168} value={newBreaking.expiresInHours} onChange={(e) => setNewBreaking((p) => ({ ...p, expiresInHours: Number(e.target.value) }))} className="w-20 h-9 px-2 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700" />
                      </label>
                      <button type="submit" className="h-9 px-4 font-semibold text-white bg-[#b91c1c]">
                        {editingBreakingId ? 'Update Breaking Alert' : 'Broadcast Breaking Alert'}
                      </button>
                    </div>
                  </form>

                  <div className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800 text-xs">
                    {data.breakingNews.map((item) => (
                      <div key={item.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                        <div className="space-y-1 min-w-0">
                          <p className="font-semibold flex items-center gap-2">
                            <span>P{item.priority} · {item.headlineEn}</span>
                            <span
                              className={`font-data text-[10px] uppercase ${
                                item.active
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              {item.active ? 'LIVE' : 'ON HOLD'}
                            </span>
                          </p>
                          <p className="text-neutral-500 font-data">Expires: {new Date(item.expiresAt).toLocaleString()}</p>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingBreakingId(item.id);
                              setNewBreaking({
                                headlineEn: item.headlineEn,
                                headlineHi: item.headlineHi,
                                priority: item.priority,
                                expiresInHours: 24,
                                articleSlug: item.articleSlug || '',
                              });
                            }}
                            className="font-semibold text-[#b91c1c] hover:underline"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await fetch(`/api/v1/admin/breaking/${item.id}`, {
                                method: 'PUT',
                                headers: authHeaders(),
                                body: JSON.stringify({ active: !item.active }),
                              });
                              showToast(item.active ? 'Breaking alert placed on hold.' : 'Breaking alert resumed.');
                              await Promise.all([loadOverview(), refreshCatalog()]);
                            }}
                            className={`font-semibold hover:underline ${
                              item.active
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {item.active ? 'Hold' : 'Resume'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await fetch(`/api/v1/admin/breaking/${item.id}`, { method: 'DELETE', headers: authHeaders() });
                              if (editingBreakingId === item.id) setEditingBreakingId(null);
                              showToast('Breaking alert deleted.');
                              await Promise.all([loadOverview(), refreshCatalog()]);
                            }}
                            className="text-red-600 font-semibold hover:underline"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 5. LIVE BLOG */}
              {activeTab === 'live' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-6 space-y-5">
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!newLiveUpdate.eventId) return;
                        const url = editingLiveUpdateId
                          ? `/api/v1/admin/live/${newLiveUpdate.eventId}/updates/${editingLiveUpdateId}`
                          : `/api/v1/admin/live/${newLiveUpdate.eventId}/updates`;
                        const res = await fetch(url, {
                          method: editingLiveUpdateId ? 'PUT' : 'POST',
                          headers: authHeaders(),
                          body: JSON.stringify(newLiveUpdate),
                        });
                        if (res.ok) {
                          setEditingLiveUpdateId(null);
                          setNewLiveUpdate((p) => ({ ...p, headlineEn: '', headlineHi: '', bodyEn: '' }));
                          showToast(editingLiveUpdateId ? 'Live dispatch updated!' : 'Timestamped live update published!');
                          await Promise.all([loadOverview(), refreshCatalog()]);
                        }
                      }}
                      className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-5 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <h2 className="font-bold text-sm">
                          {editingLiveUpdateId ? 'Edit Live Dispatch Entry' : 'Push Timestamped Live Blog Entry'}
                        </h2>
                        {editingLiveUpdateId && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingLiveUpdateId(null);
                              setNewLiveUpdate((p) => ({ ...p, headlineEn: '', headlineHi: '', bodyEn: '' }));
                            }}
                            className="text-xs text-neutral-500 hover:text-neutral-900"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                      <select
                        value={newLiveUpdate.eventId}
                        onChange={(e) => {
                          setEditingLiveUpdateId(null);
                          setNewLiveUpdate((p) => ({ ...p, eventId: e.target.value }));
                        }}
                        className="w-full h-9 px-3 text-xs bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                      >
                        {data.liveEvents.map((ev) => (
                          <option key={ev.id} value={ev.id}>
                            [{ev.status === 'on_hold' ? 'ON HOLD' : ev.status.toUpperCase()}] {ev.titleEn}
                          </option>
                        ))}
                      </select>
                      <input required placeholder="Update Headline (English)" value={newLiveUpdate.headlineEn} onChange={(e) => setNewLiveUpdate((p) => ({ ...p, headlineEn: e.target.value }))} className="w-full h-9 px-3 text-xs bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700" />
                      <input placeholder="Update Headline (Hindi)" value={newLiveUpdate.headlineHi} onChange={(e) => setNewLiveUpdate((p) => ({ ...p, headlineHi: e.target.value }))} className="w-full h-9 px-3 text-xs bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700" />
                      <textarea required rows={3} placeholder="Live dispatch details..." value={newLiveUpdate.bodyEn} onChange={(e) => setNewLiveUpdate((p) => ({ ...p, bodyEn: e.target.value }))} className="w-full p-3 text-xs bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700" />
                      <label className="flex items-center gap-2 text-xs">
                        <input type="checkbox" checked={newLiveUpdate.isKeyUpdate} onChange={(e) => setNewLiveUpdate((p) => ({ ...p, isKeyUpdate: e.target.checked }))} className="accent-[#b91c1c]" />
                        <span>Highlight as Key Update</span>
                      </label>
                      <button type="submit" className="h-9 px-4 text-xs font-semibold text-white bg-[#b91c1c]">
                        {editingLiveUpdateId ? 'Update Live Entry' : 'Post Live Update'}
                      </button>
                    </form>

                    {/* Existing Dispatches for Selected Live Event */}
                    {(() => {
                      const activeEv = data.liveEvents.find((e) => e.id === newLiveUpdate.eventId) || data.liveEvents[0];
                      if (!activeEv) return null;
                      return (
                        <div className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800 text-xs">
                          <div className="px-4 py-2.5 bg-neutral-50 dark:bg-[#161C29] font-semibold">
                            Live Dispatches ({activeEv.updates.length}) · {activeEv.titleEn}
                          </div>
                          {activeEv.updates.length === 0 ? (
                            <p className="p-4 text-neutral-500">No dispatches posted yet.</p>
                          ) : (
                            activeEv.updates.map((upd) => (
                              <div key={upd.id} className="p-3.5 flex flex-wrap items-start justify-between gap-3">
                                <div className="space-y-0.5 min-w-0 flex-1">
                                  <p className="font-semibold flex items-center gap-2">
                                    <span className="truncate">{upd.headlineEn}</span>
                                    {upd.onHold && (
                                      <span className="font-data text-[10px] uppercase text-amber-700 dark:text-amber-400">
                                        ON HOLD
                                      </span>
                                    )}
                                  </p>
                                  <p className="text-[11px] text-neutral-500 line-clamp-2">{upd.bodyEn}</p>
                                </div>
                                <div className="flex items-center gap-2.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingLiveUpdateId(upd.id);
                                      setNewLiveUpdate({
                                        eventId: activeEv.id,
                                        headlineEn: upd.headlineEn,
                                        headlineHi: upd.headlineHi,
                                        bodyEn: upd.bodyEn,
                                        isKeyUpdate: upd.isKeyUpdate,
                                      });
                                    }}
                                    className="font-semibold text-[#b91c1c] hover:underline"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await fetch(`/api/v1/admin/live/${activeEv.id}/updates/${upd.id}`, {
                                        method: 'PUT',
                                        headers: authHeaders(),
                                        body: JSON.stringify({ onHold: !upd.onHold }),
                                      });
                                      showToast(upd.onHold ? 'Live dispatch resumed.' : 'Live dispatch placed on hold.');
                                      await Promise.all([loadOverview(), refreshCatalog()]);
                                    }}
                                    className={`font-semibold hover:underline ${
                                      upd.onHold
                                        ? 'text-emerald-700 dark:text-emerald-400'
                                        : 'text-amber-700 dark:text-amber-400'
                                    }`}
                                  >
                                    {upd.onHold ? 'Resume' : 'Hold'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await fetch(`/api/v1/admin/live/${activeEv.id}/updates/${upd.id}`, {
                                        method: 'DELETE',
                                        headers: authHeaders(),
                                      });
                                      if (editingLiveUpdateId === upd.id) setEditingLiveUpdateId(null);
                                      showToast('Live dispatch deleted.');
                                      await Promise.all([loadOverview(), refreshCatalog()]);
                                    }}
                                    className="text-red-600 font-semibold hover:underline"
                                  >
                                    Delete
                                  </button>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const url = editingLiveEventId
                        ? `/api/v1/admin/live/${editingLiveEventId}`
                        : '/api/v1/admin/live';
                      const res = await fetch(url, {
                        method: editingLiveEventId ? 'PUT' : 'POST',
                        headers: authHeaders(),
                        body: JSON.stringify(newLiveEvent),
                      });
                      if (res.ok) {
                        setEditingLiveEventId(null);
                        setNewLiveEvent({ titleEn: '', titleHi: '', summaryEn: '', categorySlug: 'politics' });
                        showToast(editingLiveEventId ? 'Live coverage event updated.' : 'New live coverage event started.');
                        await Promise.all([loadOverview(), refreshCatalog()]);
                      }
                    }}
                    className="lg:col-span-6 bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-5 space-y-3 h-fit"
                  >
                    <div className="flex items-center justify-between">
                      <h2 className="font-bold text-sm">
                        {editingLiveEventId ? 'Edit Live Coverage Event' : 'Start New Live Coverage Event'}
                      </h2>
                      {editingLiveEventId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingLiveEventId(null);
                            setNewLiveEvent({ titleEn: '', titleHi: '', summaryEn: '', categorySlug: 'politics' });
                          }}
                          className="text-xs text-neutral-500 hover:text-neutral-900"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                    <input required placeholder="Live Event Title (English)" value={newLiveEvent.titleEn} onChange={(e) => setNewLiveEvent((p) => ({ ...p, titleEn: e.target.value }))} className="w-full h-9 px-3 text-xs bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700" />
                    <input placeholder="Live Event Title (Hindi)" value={newLiveEvent.titleHi} onChange={(e) => setNewLiveEvent((p) => ({ ...p, titleHi: e.target.value }))} className="w-full h-9 px-3 text-xs bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700" />
                    <textarea rows={2} placeholder="Event coverage summary..." value={newLiveEvent.summaryEn} onChange={(e) => setNewLiveEvent((p) => ({ ...p, summaryEn: e.target.value }))} className="w-full p-3 text-xs bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700" />
                    <button type="submit" className="h-9 px-4 text-xs font-semibold text-white bg-neutral-900 dark:bg-[#b91c1c]">
                      {editingLiveEventId ? 'Update Live Event' : 'Launch Live Blog'}
                    </button>

                    <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800 text-xs">
                      {data.liveEvents.map((ev) => (
                        <div key={ev.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-semibold">{ev.titleEn}</p>
                            <p className="font-data text-[10px] uppercase text-neutral-500">
                              Status:{' '}
                              <span
                                className={
                                  ev.status === 'live'
                                    ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                    : ev.status === 'on_hold'
                                      ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                      : 'text-neutral-500'
                                }
                              >
                                {ev.status === 'on_hold' ? 'ON HOLD' : ev.status}
                              </span>
                            </p>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingLiveEventId(ev.id);
                                setNewLiveEvent({
                                  titleEn: ev.titleEn,
                                  titleHi: ev.titleHi,
                                  summaryEn: ev.summaryEn,
                                  categorySlug: ev.categorySlug,
                                });
                              }}
                              className="text-[#b91c1c] font-semibold hover:underline"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const nextStatus = ev.status === 'on_hold' ? 'live' : 'on_hold';
                                await fetch(`/api/v1/admin/live/${ev.id}`, {
                                  method: 'PUT',
                                  headers: authHeaders(),
                                  body: JSON.stringify({ status: nextStatus }),
                                });
                                showToast(nextStatus === 'on_hold' ? 'Live coverage placed on hold.' : 'Live coverage resumed.');
                                await Promise.all([loadOverview(), refreshCatalog()]);
                              }}
                              className={`font-semibold hover:underline ${
                                ev.status === 'on_hold'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              {ev.status === 'on_hold' ? 'Resume' : 'Hold'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch(`/api/v1/admin/live/${ev.id}`, {
                                  method: 'PUT',
                                  headers: authHeaders(),
                                  body: JSON.stringify({ status: ev.status === 'completed' ? 'live' : 'completed' }),
                                });
                                await Promise.all([loadOverview(), refreshCatalog()]);
                              }}
                              className="text-neutral-600 dark:text-neutral-400 font-semibold hover:underline"
                            >
                              {ev.status === 'completed' ? 'Reopen' : 'Complete'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch(`/api/v1/admin/live/${ev.id}`, { method: 'DELETE', headers: authHeaders() });
                                if (editingLiveEventId === ev.id) setEditingLiveEventId(null);
                                showToast('Live coverage event deleted.');
                                await Promise.all([loadOverview(), refreshCatalog()]);
                              }}
                              className="text-red-600 font-semibold hover:underline"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </form>
                </div>
              )}

              {/* 6. VIDEOS & LIVE TV */}
              {activeTab === 'videos' && (
                <div className="space-y-6">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const url = editingVideoId
                        ? `/api/v1/admin/videos/${editingVideoId}`
                        : '/api/v1/admin/videos';
                      const res = await fetch(url, {
                        method: editingVideoId ? 'PUT' : 'POST',
                        headers: authHeaders(),
                        body: JSON.stringify(newVideo),
                      });
                      if (res.ok) {
                        setEditingVideoId(null);
                        setNewVideo({ titleEn: '', titleHi: '', categorySlug: 'video-news', youtubeId: 'jfKfPfyJRdk', durationSeconds: 240, isShort: false });
                        showToast(editingVideoId ? 'Video report updated.' : 'Video report added.');
                        await Promise.all([loadOverview(), refreshCatalog()]);
                      }
                    }}
                    className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <h2 className="font-bold text-sm">
                        {editingVideoId ? 'Edit Video Report or Reel' : 'Publish Video Report or Short Reel'}
                      </h2>
                      {editingVideoId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingVideoId(null);
                            setNewVideo({ titleEn: '', titleHi: '', categorySlug: 'video-news', youtubeId: 'jfKfPfyJRdk', durationSeconds: 240, isShort: false });
                          }}
                          className="text-xs text-neutral-500 hover:text-neutral-900"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <input required placeholder="Video Title (English)" value={newVideo.titleEn} onChange={(e) => setNewVideo((p) => ({ ...p, titleEn: e.target.value }))} className="h-9 px-3 text-xs bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700" />
                      <input placeholder="Video Title (Hindi)" value={newVideo.titleHi} onChange={(e) => setNewVideo((p) => ({ ...p, titleHi: e.target.value }))} className="h-9 px-3 text-xs bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700" />
                      <input placeholder="YouTube Video ID" value={newVideo.youtubeId} onChange={(e) => setNewVideo((p) => ({ ...p, youtubeId: e.target.value }))} className="h-9 px-3 text-xs font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700" />
                    </div>
                    <div className="flex items-center gap-4 text-xs">
                      <label className="flex items-center gap-1.5">
                        <input type="checkbox" checked={newVideo.isShort} onChange={(e) => setNewVideo((p) => ({ ...p, isShort: e.target.checked }))} className="accent-[#b91c1c]" />
                        <span>Short Vertical Reel</span>
                      </label>
                      <button type="submit" className="h-9 px-4 font-semibold text-white bg-[#b91c1c]">
                        {editingVideoId ? 'Update Video' : 'Add Video'}
                      </button>
                    </div>
                  </form>

                  <div className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800 text-xs">
                    {data.videos.map((v) => {
                      const isHeld = v.active === false;
                      return (
                        <div key={v.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                          <div>
                            <p className="font-semibold flex items-center gap-2">
                              <span>{v.titleEn}</span>
                              {isHeld && (
                                <span className="font-data text-[10px] uppercase text-amber-700 dark:text-amber-400">
                                  ON HOLD
                                </span>
                              )}
                            </p>
                            <p className="font-data text-neutral-500">{v.playlist} · {v.views.toLocaleString()} views</p>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingVideoId(v.id);
                                setNewVideo({
                                  titleEn: v.titleEn,
                                  titleHi: v.titleHi,
                                  categorySlug: v.categorySlug,
                                  youtubeId: v.youtubeId || 'jfKfPfyJRdk',
                                  durationSeconds: v.durationSeconds,
                                  isShort: v.isShort,
                                });
                              }}
                              className="font-semibold text-[#b91c1c] hover:underline"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch(`/api/v1/admin/videos/${v.id}`, {
                                  method: 'PUT',
                                  headers: authHeaders(),
                                  body: JSON.stringify({ active: isHeld }),
                                });
                                showToast(isHeld ? 'Video resumed.' : 'Video placed on hold.');
                                await Promise.all([loadOverview(), refreshCatalog()]);
                              }}
                              className={`font-semibold hover:underline ${
                                isHeld
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              {isHeld ? 'Resume' : 'Hold'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch(`/api/v1/admin/videos/${v.id}`, { method: 'DELETE', headers: authHeaders() });
                                if (editingVideoId === v.id) setEditingVideoId(null);
                                showToast('Video deleted.');
                                await Promise.all([loadOverview(), refreshCatalog()]);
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
              )}

              {/* 7. HOMEPAGE BUILDER */}
              {activeTab === 'homepage' && settingsDraft && (
                <div className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-editorial text-xl font-bold">Dynamic Homepage Builder</h2>
                      <p className="text-xs text-neutral-500">Edit titles and limits, reorder sections, hold/resume visibility, or delete sections, then click Update Homepage Layout.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => saveSettings(settingsDraft)}
                      className="h-9 px-4 text-xs font-semibold text-white bg-[#b91c1c]"
                    >
                      Update Homepage Layout
                    </button>
                  </div>

                  <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                    {[...settingsDraft.homepageSections]
                      .sort((a, b) => a.order - b.order)
                      .map((sec: HomepageSectionConfig, idx: number) => (
                        <div key={sec.id} className="py-4 flex flex-wrap items-center justify-between gap-4 text-xs">
                          <div className="flex items-center gap-3 flex-1 min-w-[260px]">
                            <span
                              className={`font-data text-[10px] uppercase w-16 shrink-0 ${
                                sec.enabled
                                  ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                  : 'text-amber-700 dark:text-amber-400 font-semibold'
                              }`}
                            >
                              {sec.enabled ? 'ACTIVE' : 'ON HOLD'}
                            </span>
                            <input
                              value={sec.titleEn}
                              onChange={(e) => {
                                const updated = settingsDraft.homepageSections.map((s) =>
                                  s.id === sec.id ? { ...s, titleEn: e.target.value } : s
                                );
                                setSettingsDraft({ ...settingsDraft, homepageSections: updated });
                              }}
                              aria-label="Section English title"
                              className="flex-1 h-9 px-2.5 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700 font-semibold"
                            />
                            <input
                              value={sec.titleHi}
                              onChange={(e) => {
                                const updated = settingsDraft.homepageSections.map((s) =>
                                  s.id === sec.id ? { ...s, titleHi: e.target.value } : s
                                );
                                setSettingsDraft({ ...settingsDraft, homepageSections: updated });
                              }}
                              aria-label="Section Hindi title"
                              className="w-40 h-9 px-2.5 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                            />
                            <input
                              type="number"
                              min={1}
                              max={12}
                              value={sec.limit}
                              onChange={(e) => {
                                const updated = settingsDraft.homepageSections.map((s) =>
                                  s.id === sec.id ? { ...s, limit: Number(e.target.value) } : s
                                );
                                setSettingsDraft({ ...settingsDraft, homepageSections: updated });
                              }}
                              className="w-16 h-9 px-2 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                              aria-label="Items count"
                            />
                          </div>
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => {
                                const updated = settingsDraft.homepageSections.map((s) =>
                                  s.id === sec.id ? { ...s, enabled: !s.enabled } : s
                                );
                                setSettingsDraft({ ...settingsDraft, homepageSections: updated });
                              }}
                              className={`font-semibold hover:underline ${
                                sec.enabled
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {sec.enabled ? 'Hold' : 'Resume'}
                            </button>
                            <button type="button" onClick={() => moveHomepageSection(idx, -1)} aria-label="Move section up" className="p-2 border border-neutral-300 dark:border-neutral-700 hover:border-[#b91c1c]">
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button type="button" onClick={() => moveHomepageSection(idx, 1)} aria-label="Move section down" className="p-2 border border-neutral-300 dark:border-neutral-700 hover:border-[#b91c1c]">
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const remaining = settingsDraft.homepageSections
                                  .filter((s) => s.id !== sec.id)
                                  .map((s, i) => ({ ...s, order: i + 1 }));
                                setSettingsDraft({ ...settingsDraft, homepageSections: remaining });
                              }}
                              className="text-red-600 font-semibold hover:underline"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* 8. COMMENTS MODERATION */}
              {activeTab === 'comments' && (
                <div className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800 text-xs">
                  {data.comments.map((cmt) => {
                    const isEditing = editingCommentId === cmt.id;
                    const isHeld = cmt.status === 'on_hold';
                    return (
                      <div key={cmt.id} className="p-4 flex flex-col gap-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="space-y-1 flex-1 min-w-0">
                            <p className="font-semibold">
                              {cmt.userName} ·{' '}
                              <span
                                className={`font-data uppercase ${
                                  cmt.status === 'approved'
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : isHeld
                                      ? 'text-amber-700 dark:text-amber-400'
                                      : 'text-[#b91c1c]'
                                }`}
                              >
                                {isHeld ? 'ON HOLD' : cmt.status}
                              </span>
                            </p>
                            {!isEditing && (
                              <p className="text-neutral-700 dark:text-neutral-300">{cmt.content}</p>
                            )}
                            <p className="text-[11px] font-data text-neutral-500">Article: /{cmt.articleSlug}</p>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                if (isEditing) {
                                  setEditingCommentId(null);
                                } else {
                                  setEditingCommentId(cmt.id);
                                  setEditCommentDraft({ content: cmt.content, status: cmt.status });
                                }
                              }}
                              className="text-[#b91c1c] font-semibold hover:underline"
                            >
                              {isEditing ? 'Cancel' : 'Edit'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch(`/api/v1/admin/comments/${cmt.id}`, {
                                  method: 'PATCH',
                                  headers: authHeaders(),
                                  body: JSON.stringify({ status: 'approved' }),
                                });
                                showToast('Comment approved.');
                                await loadOverview();
                              }}
                              className="text-emerald-700 dark:text-emerald-400 font-semibold hover:underline"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const nextStatus = isHeld ? 'approved' : 'on_hold';
                                await fetch(`/api/v1/admin/comments/${cmt.id}`, {
                                  method: 'PATCH',
                                  headers: authHeaders(),
                                  body: JSON.stringify({ status: nextStatus }),
                                });
                                showToast(isHeld ? 'Comment resumed & approved.' : 'Comment placed on hold.');
                                await loadOverview();
                              }}
                              className={`font-semibold hover:underline ${
                                isHeld
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              {isHeld ? 'Resume' : 'Hold'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch(`/api/v1/admin/comments/${cmt.id}`, {
                                  method: 'PATCH',
                                  headers: authHeaders(),
                                  body: JSON.stringify({ status: 'rejected' }),
                                });
                                showToast('Comment rejected.');
                                await loadOverview();
                              }}
                              className="text-neutral-600 dark:text-neutral-400 font-semibold hover:underline"
                            >
                              Reject
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch(`/api/v1/admin/comments/${cmt.id}`, { method: 'DELETE', headers: authHeaders() });
                                if (editingCommentId === cmt.id) setEditingCommentId(null);
                                showToast('Comment deleted.');
                                await loadOverview();
                              }}
                              className="text-red-600 font-semibold hover:underline"
                            >
                              Delete
                            </button>
                          </div>
                        </div>

                        {isEditing && (
                          <form
                            onSubmit={async (e) => {
                              e.preventDefault();
                              const res = await fetch(`/api/v1/admin/comments/${cmt.id}`, {
                                method: 'PUT',
                                headers: authHeaders(),
                                body: JSON.stringify(editCommentDraft),
                              });
                              if (res.ok) {
                                setEditingCommentId(null);
                                showToast('Comment updated.');
                                await loadOverview();
                              }
                            }}
                            className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-neutral-200 dark:border-neutral-800"
                          >
                            <input
                              required
                              value={editCommentDraft.content}
                              onChange={(e) => setEditCommentDraft((p) => ({ ...p, content: e.target.value }))}
                              className="flex-1 h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                            />
                            <select
                              value={editCommentDraft.status}
                              onChange={(e) =>
                                setEditCommentDraft((p) => ({
                                  ...p,
                                  status: e.target.value as CommentItem['status'],
                                }))
                              }
                              className="h-9 px-2 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                            >
                              <option value="approved">Approved</option>
                              <option value="pending">Pending</option>
                              <option value="on_hold">On Hold</option>
                              <option value="rejected">Rejected</option>
                            </select>
                            <button type="submit" className="h-9 px-4 font-semibold text-white bg-[#b91c1c]">
                              Update Comment
                            </button>
                          </form>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 9. ADVERTISEMENTS */}
              {activeTab === 'ads' && (
                <div className="space-y-6">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const url = editingAdId ? `/api/v1/admin/ads/${editingAdId}` : '/api/v1/admin/ads';
                      const res = await fetch(url, {
                        method: editingAdId ? 'PUT' : 'POST',
                        headers: authHeaders(),
                        body: JSON.stringify(newAd),
                      });
                      if (res.ok) {
                        setEditingAdId(null);
                        setNewAd({ name: '', placement: 'sidebar', provider: 'adsense', headlineEn: '', targetUrl: '/category/business-news' });
                        showToast(editingAdId ? 'Ad placement updated.' : 'Ad unit created.');
                        await Promise.all([loadOverview(), refreshCatalog()]);
                      }
                    }}
                    className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-5 space-y-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <h2 className="font-bold text-sm">
                        {editingAdId ? 'Edit Advertisement Placement' : 'Create Advertisement Placement'}
                      </h2>
                      {editingAdId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAdId(null);
                            setNewAd({ name: '', placement: 'sidebar', provider: 'adsense', headlineEn: '', targetUrl: '/category/business-news' });
                          }}
                          className="text-xs text-neutral-500 hover:text-neutral-900"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                      <input required placeholder="Ad Unit Name" value={newAd.name} onChange={(e) => setNewAd((p) => ({ ...p, name: e.target.value }))} className="h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700" />
                      <select value={newAd.placement} onChange={(e) => setNewAd((p) => ({ ...p, placement: e.target.value }))} className="h-9 px-2 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700">
                        <option value="header">Header</option>
                        <option value="sidebar">Sidebar</option>
                        <option value="in_article">In-Article</option>
                        <option value="homepage">Homepage</option>
                        <option value="video">Video</option>
                        <option value="footer">Footer</option>
                        <option value="mobile_sticky">Mobile Sticky</option>
                      </select>
                      <select value={newAd.provider} onChange={(e) => setNewAd((p) => ({ ...p, provider: e.target.value }))} className="h-9 px-2 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700">
                        <option value="adsense">Google AdSense</option>
                        <option value="gam">Google Ad Manager</option>
                        <option value="direct">Direct Sponsor</option>
                      </select>
                      <input required placeholder="Headline" value={newAd.headlineEn} onChange={(e) => setNewAd((p) => ({ ...p, headlineEn: e.target.value }))} className="h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700" />
                      <button type="submit" className="h-9 font-semibold text-white bg-[#b91c1c]">
                        {editingAdId ? 'Update Placement' : 'Create Placement'}
                      </button>
                    </div>
                  </form>

                  <div className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800 text-xs">
                    {data.ads.map((ad) => (
                      <div key={ad.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                        <div className="space-y-0.5">
                          <p className="font-semibold flex items-center gap-2">
                            <span>{ad.name} ({ad.placement})</span>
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
                            {ad.provider.toUpperCase()} · {ad.impressions.toLocaleString()} impr · {ad.clicks.toLocaleString()} clicks
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingAdId(ad.id);
                              setNewAd({
                                name: ad.name,
                                placement: ad.placement,
                                provider: ad.provider,
                                headlineEn: ad.headlineEn,
                                targetUrl: ad.targetUrl,
                              });
                            }}
                            className="font-semibold text-[#b91c1c] hover:underline"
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
                              showToast(ad.active ? 'Ad placement placed on hold.' : 'Ad placement resumed.');
                              await Promise.all([loadOverview(), refreshCatalog()]);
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
                              await fetch(`/api/v1/admin/ads/${ad.id}`, { method: 'DELETE', headers: authHeaders() });
                              if (editingAdId === ad.id) setEditingAdId(null);
                              showToast('Ad placement deleted.');
                              await Promise.all([loadOverview(), refreshCatalog()]);
                            }}
                            className="text-red-600 font-semibold hover:underline"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 10. MEDIA LIBRARY */}
              {activeTab === 'media' && (
                <div className="space-y-6">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const url = editingMediaId ? `/api/v1/admin/media/${editingMediaId}` : '/api/v1/admin/media';
                      const res = await fetch(url, {
                        method: editingMediaId ? 'PUT' : 'POST',
                        headers: authHeaders(),
                        body: JSON.stringify(newMedia),
                      });
                      if (res.ok) {
                        setEditingMediaId(null);
                        setNewMedia({ title: '', url: '', folder: 'general', credit: 'Samachar Setu' });
                        showToast(editingMediaId ? 'Media asset updated.' : 'Media asset registered.');
                        await loadOverview();
                      }
                    }}
                    className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-5 space-y-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <h2 className="font-bold text-sm">
                        {editingMediaId ? 'Edit Media Asset' : 'Register Media Asset'}
                      </h2>
                      {editingMediaId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMediaId(null);
                            setNewMedia({ title: '', url: '', folder: 'general', credit: 'Samachar Setu' });
                          }}
                          className="text-xs text-neutral-500 hover:text-neutral-900"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                      <input required placeholder="Asset Title" value={newMedia.title} onChange={(e) => setNewMedia((p) => ({ ...p, title: e.target.value }))} className="h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700" />
                      <input required placeholder="Image URL (/src/assets/... or https://...)" value={newMedia.url} onChange={(e) => setNewMedia((p) => ({ ...p, url: e.target.value }))} className="h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700" />
                      <input placeholder="Folder" value={newMedia.folder} onChange={(e) => setNewMedia((p) => ({ ...p, folder: e.target.value }))} className="h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700" />
                      <input placeholder="Photographer Credit" value={newMedia.credit} onChange={(e) => setNewMedia((p) => ({ ...p, credit: e.target.value }))} className="h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700" />
                      <button type="submit" className="h-9 font-semibold text-white bg-[#b91c1c]">
                        {editingMediaId ? 'Update Asset' : 'Register Asset'}
                      </button>
                    </div>
                  </form>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    {data.media.map((m) => {
                      const isHeld = m.active === false;
                      return (
                        <div key={m.id} className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 overflow-hidden flex flex-col">
                          <div className="aspect-[16/10] bg-neutral-900 overflow-hidden relative">
                            <img
                              src={m.url}
                              alt={m.altEn}
                              className={`w-full h-full object-cover ${isHeld ? 'opacity-50 grayscale' : ''}`}
                              referrerPolicy="no-referrer"
                            />
                            {isHeld && (
                              <span className="absolute top-2 right-2 px-2 py-0.5 text-[10px] font-data font-bold uppercase bg-amber-600 text-white">
                                ON HOLD
                              </span>
                            )}
                          </div>
                          <div className="p-3 space-y-2 text-xs flex-1 flex flex-col justify-between">
                            <div>
                              <p className="font-semibold truncate">{m.title}</p>
                              <p className="text-[11px] font-data text-neutral-500">{m.folder} · {m.credit}</p>
                            </div>
                            <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMediaId(m.id);
                                  setNewMedia({
                                    title: m.title,
                                    url: m.url,
                                    folder: m.folder,
                                    credit: m.credit,
                                  });
                                }}
                                className="font-semibold text-[#b91c1c] hover:underline"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await fetch(`/api/v1/admin/media/${m.id}`, {
                                    method: 'PUT',
                                    headers: authHeaders(),
                                    body: JSON.stringify({ active: isHeld }),
                                  });
                                  showToast(isHeld ? 'Media asset resumed.' : 'Media asset placed on hold.');
                                  await loadOverview();
                                }}
                                className={`font-semibold hover:underline ${
                                  isHeld
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-amber-700 dark:text-amber-400'
                                }`}
                              >
                                {isHeld ? 'Resume' : 'Hold'}
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await fetch(`/api/v1/admin/media/${m.id}`, { method: 'DELETE', headers: authHeaders() });
                                  if (editingMediaId === m.id) setEditingMediaId(null);
                                  showToast('Media asset deleted.');
                                  await loadOverview();
                                }}
                                className="text-red-600 font-semibold hover:underline ml-auto"
                              >
                                Delete
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 11. SEO, SITEMAPS & REDIRECTS */}
              {activeTab === 'seo' && (
                <div className="space-y-6">
                  <div className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-6 space-y-3 text-xs">
                    <h2 className="font-bold text-sm">Technical SEO & Google News Endpoints</h2>
                    <div className="flex flex-wrap gap-4">
                      <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" className="font-data text-[#b91c1c] hover:underline">/sitemap.xml</a>
                      <a href="/sitemap-news.xml" target="_blank" rel="noopener noreferrer" className="font-data text-[#b91c1c] hover:underline">/sitemap-news.xml</a>
                      <a href="/sitemap-images.xml" target="_blank" rel="noopener noreferrer" className="font-data text-[#b91c1c] hover:underline">/sitemap-images.xml</a>
                      <a href="/robots.txt" target="_blank" rel="noopener noreferrer" className="font-data text-[#b91c1c] hover:underline">/robots.txt</a>
                      <a href="/api/v1/docs" target="_blank" rel="noopener noreferrer" className="font-data text-[#b91c1c] hover:underline">/api/v1/docs (OpenAPI)</a>
                    </div>
                  </div>

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const url = editingRedirectId
                        ? `/api/v1/admin/redirects/${editingRedirectId}`
                        : '/api/v1/admin/redirects';
                      const res = await fetch(url, {
                        method: editingRedirectId ? 'PUT' : 'POST',
                        headers: authHeaders(),
                        body: JSON.stringify(newRedirect),
                      });
                      if (res.ok) {
                        setEditingRedirectId(null);
                        setNewRedirect({ fromPath: '', toPath: '', statusCode: 301 });
                        showToast(editingRedirectId ? 'Redirect rule updated.' : 'Redirect rule created.');
                        await loadOverview();
                      }
                    }}
                    className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-5 space-y-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <h2 className="font-bold text-sm">
                        {editingRedirectId ? 'Edit URL Redirect Rule' : 'Add URL Redirect Rule'}
                      </h2>
                      {editingRedirectId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRedirectId(null);
                            setNewRedirect({ fromPath: '', toPath: '', statusCode: 301 });
                          }}
                          className="text-xs text-neutral-500 hover:text-neutral-900"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                      <input required placeholder="From path (/old-slug)" value={newRedirect.fromPath} onChange={(e) => setNewRedirect((p) => ({ ...p, fromPath: e.target.value }))} className="h-9 px-3 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700" />
                      <input required placeholder="To path (/news/india-news/...)" value={newRedirect.toPath} onChange={(e) => setNewRedirect((p) => ({ ...p, toPath: e.target.value }))} className="h-9 px-3 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700" />
                      <select value={newRedirect.statusCode} onChange={(e) => setNewRedirect((p) => ({ ...p, statusCode: Number(e.target.value) }))} className="h-9 px-2 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700">
                        <option value={301}>301 Permanent</option>
                        <option value={302}>302 Temporary</option>
                      </select>
                      <button type="submit" className="h-9 font-semibold text-white bg-[#b91c1c]">
                        {editingRedirectId ? 'Update Redirect' : 'Add Redirect'}
                      </button>
                    </div>
                  </form>

                  <div className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800 text-xs font-data">
                    {data.redirects.map((r) => {
                      const isHeld = r.active === false;
                      return (
                        <div key={r.id} className="p-3.5 flex flex-wrap items-center justify-between gap-4">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="truncate">[{r.statusCode}] {r.fromPath} → {r.toPath}</span>
                            {isHeld && (
                              <span className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400 shrink-0">
                                ON HOLD
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-3 font-sans shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingRedirectId(r.id);
                                setNewRedirect({
                                  fromPath: r.fromPath,
                                  toPath: r.toPath,
                                  statusCode: r.statusCode,
                                });
                              }}
                              className="font-semibold text-[#b91c1c] hover:underline"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch(`/api/v1/admin/redirects/${r.id}`, {
                                  method: 'PUT',
                                  headers: authHeaders(),
                                  body: JSON.stringify({ active: isHeld }),
                                });
                                showToast(isHeld ? 'Redirect rule resumed.' : 'Redirect rule placed on hold.');
                                await loadOverview();
                              }}
                              className={`font-semibold hover:underline ${
                                isHeld
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              {isHeld ? 'Resume' : 'Hold'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch(`/api/v1/admin/redirects/${r.id}`, { method: 'DELETE', headers: authHeaders() });
                                if (editingRedirectId === r.id) setEditingRedirectId(null);
                                showToast('Redirect rule deleted.');
                                await loadOverview();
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
              )}

              {/* 12. USER-BY-USER ACCESS LEVEL MANAGEMENT */}
              {activeTab === 'users' && canManageUsers && (
                <UserAccessManager
                  users={data.users || []}
                  categories={data.categories}
                  currentUserEmail={adminSession.email}
                  authHeaders={authHeaders}
                  onUsersUpdated={async (syncedUser) => {
                    if (syncedUser) {
                      syncStaffAccessToFirestore(syncedUser).catch(() => {});
                    }
                    await loadOverview();
                  }}
                  onToast={showToast}
                />
              )}

              {/* 13. SITE SETTINGS, ROLES & ACTIVITY LOGS */}
              {activeTab === 'settings' && settingsDraft && (
                <div className="space-y-6">
                  <div className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-6 space-y-4 text-xs">
                    <h2 className="font-editorial text-xl font-bold">Configurable Brand Identity & Live TV</h2>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label className="block font-semibold mb-1">Portal Name (English)</label>
                        <input value={settingsDraft.brandNameEn} onChange={(e) => setSettingsDraft({ ...settingsDraft, brandNameEn: e.target.value })} className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700" />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Portal Name (Hindi)</label>
                        <input value={settingsDraft.brandNameHi} onChange={(e) => setSettingsDraft({ ...settingsDraft, brandNameHi: e.target.value })} className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700" />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Brand Accent Color</label>
                        <input type="color" value={settingsDraft.accentColor} onChange={(e) => setSettingsDraft({ ...settingsDraft, accentColor: e.target.value })} className="w-20 h-9 border border-neutral-300 dark:border-neutral-700" />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block font-semibold mb-1">Authorized Live TV Stream Embed URL</label>
                        <input value={settingsDraft.liveTvStreamUrl} onChange={(e) => setSettingsDraft({ ...settingsDraft, liveTvStreamUrl: e.target.value })} className="w-full h-9 px-3 font-data bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700" />
                      </div>
                      <div>
                        <label className="block font-semibold mb-1">Live TV Headline</label>
                        <input value={settingsDraft.liveTvTitleEn} onChange={(e) => setSettingsDraft({ ...settingsDraft, liveTvTitleEn: e.target.value })} className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700" />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => saveSettings(settingsDraft)}
                      className="h-9 px-5 font-semibold text-white bg-[#b91c1c]"
                    >
                      Save Portal Settings
                    </button>
                  </div>

                  {/* RBAC Roles & Audit Logs */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-5 space-y-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-bold text-sm flex items-center gap-2">
                          <Shield className="w-4 h-4 text-[#b91c1c]" />
                          <span>Roles & Editorial Permissions (RBAC)</span>
                        </h3>
                        {canManageUsers && (
                          <button
                            type="button"
                            onClick={() => setActiveTab('users')}
                            className="text-xs font-semibold text-[#b91c1c] hover:underline"
                          >
                            Manage Per-User Access →
                          </button>
                        )}
                      </div>
                      <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                        {data.roles.map((r) => (
                          <div key={r.id} className="py-3 space-y-1">
                            <p className="font-semibold">{r.name} · <span className="font-data text-neutral-500">{r.membersCount} accounts</span></p>
                            <p className="text-[11px] font-data text-neutral-500">{r.permissions.join(', ')}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-5 space-y-3 text-xs">
                      <h3 className="font-bold text-sm flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#b91c1c]" />
                        <span>Editorial Activity Audit Logs</span>
                      </h3>
                      <div className="divide-y divide-neutral-200 dark:divide-neutral-800 max-h-72 overflow-y-auto">
                        {data.activityLogs.map((log) => (
                          <div key={log.id} className="py-2.5 space-y-0.5">
                            <p className="font-semibold">{log.action} · <span className="font-normal text-neutral-500">{log.actorEmail}</span></p>
                            <p className="text-neutral-700 dark:text-neutral-300">{log.summary}</p>
                            <p className="text-[10px] font-data text-neutral-500">{new Date(log.createdAt).toLocaleString()}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>
      </div>
    </div>
  );
}
