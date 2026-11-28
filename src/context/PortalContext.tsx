import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  setDoc,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleAuthProvider,
  handleFirestoreError,
  OperationType,
  testFirestoreConnection,
} from '../lib/firebase';
import {
  DEFAULT_ADS,
  DEFAULT_ARTICLES,
  DEFAULT_BREAKING_NEWS,
  DEFAULT_CATEGORIES,
  DEFAULT_GALLERIES,
  DEFAULT_LIVE_EVENTS,
  DEFAULT_SITE_SETTINGS,
  DEFAULT_VIDEOS,
  TRENDING_SEARCH_KEYWORDS,
} from '../data/seedData';
import type {
  AccessLevel,
  Advertisement,
  Article,
  BookmarkRecord,
  BreakingNewsItem,
  Category,
  CmsUserAccess,
  GalleryItem,
  Language,
  LiveEvent,
  PermissionKey,
  ReadingHistoryRecord,
  SiteSettings,
  UserPreferences,
  VideoItem,
} from '../types/news';

export interface AdminSession {
  token: string;
  id?: string;
  name?: string;
  email: string;
  role: string;
  accessLevel?: AccessLevel;
  permissions?: PermissionKey[];
  allowedCategories?: string[];
}

interface PortalContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  loading: boolean;
  error: string | null;
  articles: Article[];
  categories: Category[];
  breakingNews: BreakingNewsItem[];
  liveEvents: LiveEvent[];
  videos: VideoItem[];
  galleries: GalleryItem[];
  ads: Advertisement[];
  settings: SiteSettings;
  trendingSearches: string[];
  refreshCatalog: () => Promise<void>;
  // Auth & reader personalization
  firebaseUser: FirebaseUser | null;
  authReady: boolean;
  isFirebaseAdmin: boolean;
  signInWithGoogle: () => Promise<void>;
  signOutReader: () => Promise<void>;
  bookmarks: BookmarkRecord[];
  toggleBookmark: (article: Article) => Promise<void>;
  isBookmarked: (articleId: string) => boolean;
  readingHistory: ReadingHistoryRecord[];
  recordRead: (article: Article) => void;
  preferences: UserPreferences;
  updatePreferences: (next: Partial<UserPreferences>) => Promise<void>;
  searchHistory: string[];
  addSearchHistory: (term: string) => void;
  // In-memory CMS admin session (never persisted in localStorage)
  adminSession: AdminSession | null;
  setAdminSession: (session: AdminSession | null) => void;
  syncArticleToFirestore: (article: Article) => Promise<void>;
  syncStaffAccessToFirestore: (staff: CmsUserAccess) => Promise<void>;
}

const PortalContext = createContext<PortalContextValue | null>(null);

const BOOKMARKS_FALLBACK_KEY = 'ss_guest_bookmarks_v1';
const HISTORY_KEY = 'ss_reading_history_v1';
const SEARCH_HISTORY_KEY = 'ss_search_history_v1';
const THEME_KEY = 'ss_theme_v1';
const LANG_KEY = 'ss_lang_v1';

export function PortalProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => {
    try {
      const saved = window.localStorage.getItem(LANG_KEY);
      return saved === 'hi' ? 'hi' : 'en';
    } catch {
      return 'en';
    }
  });

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = window.localStorage.getItem(THEME_KEY);
      return saved === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [articles, setArticles] = useState<Article[]>(
    DEFAULT_ARTICLES.filter((a) => a.status === 'published')
  );
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [breakingNews, setBreakingNews] = useState<BreakingNewsItem[]>(DEFAULT_BREAKING_NEWS);
  const [liveEvents, setLiveEvents] = useState<LiveEvent[]>(DEFAULT_LIVE_EVENTS);
  const [videos, setVideos] = useState<VideoItem[]>(DEFAULT_VIDEOS);
  const [galleries, setGalleries] = useState<GalleryItem[]>(DEFAULT_GALLERIES);
  const [ads, setAds] = useState<Advertisement[]>(DEFAULT_ADS);
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [trendingSearches, setTrendingSearches] = useState<string[]>(TRENDING_SEARCH_KEYWORDS);

  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [adminSession, setAdminSession] = useState<AdminSession | null>(null);

  const [bookmarks, setBookmarks] = useState<BookmarkRecord[]>(() => {
    try {
      const raw = window.localStorage.getItem(BOOKMARKS_FALLBACK_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [readingHistory, setReadingHistory] = useState<ReadingHistoryRecord[]>(() => {
    try {
      const raw = window.localStorage.getItem(HISTORY_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [searchHistory, setSearchHistory] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(SEARCH_HISTORY_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [preferences, setPreferences] = useState<UserPreferences>({
    preferredLanguage: lang,
    preferredCategories: ['india-news', 'cricket', 'business-news', 'technology'],
    notificationsEnabled: true,
  });

  const connectionTestedRef = useRef(false);

  // Apply theme class to <html> and sync CSS variable accent
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.style.setProperty('--brand-accent', settings.accentColor || '#b91c1c');
  }, [settings.accentColor]);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    document.documentElement.lang = next === 'hi' ? 'hi' : 'en';
    try {
      window.localStorage.setItem(LANG_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const refreshCatalog = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/bootstrap');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setArticles(data.articles || []);
      setCategories(data.categories || []);
      setBreakingNews(data.breakingNews || []);
      setLiveEvents(data.liveEvents || []);
      setVideos(data.videos || []);
      setGalleries(data.galleries || []);
      setAds(data.ads || []);
      if (data.settings) setSettings(data.settings);
      if (data.trendingSearches) setTrendingSearches(data.trendingSearches);
      setError(null);
    } catch (err) {
      console.error('Failed to bootstrap news catalog:', err);
      setError('Unable to reach live newsroom API. Displaying cached headlines.');
    } finally {
      setLoading(false);
    }
  }, []);

  // Boot Firestore connectivity check + initial catalog fetch + SSE live stream
  useEffect(() => {
    if (!connectionTestedRef.current) {
      connectionTestedRef.current = true;
      testFirestoreConnection();
    }
    refreshCatalog();

    let sse: EventSource | null = null;
    try {
      sse = new EventSource('/api/v1/events/stream');
      sse.addEventListener('breaking_news', (ev) => {
        try {
          const parsed = JSON.parse((ev as MessageEvent).data);
          if (Array.isArray(parsed)) setBreakingNews(parsed);
        } catch {
          // ignore
        }
      });
      sse.addEventListener('catalog_updated', () => {
        refreshCatalog();
      });
      sse.addEventListener('live_update', () => {
        refreshCatalog();
      });
      sse.addEventListener('settings_updated', (ev) => {
        try {
          const parsed = JSON.parse((ev as MessageEvent).data);
          if (parsed?.brandNameEn) setSettings(parsed);
        } catch {
          // ignore
        }
      });
    } catch {
      // SSE optional fallback
    }

    return () => {
      sse?.close();
    };
  }, [refreshCatalog]);

  // Firebase Auth state listener & Firestore reader profile/bookmarks sync
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) return;

      // Sync owner profile and private PII doc in Firestore
      const now = new Date().toISOString();
      try {
        await setDoc(
          doc(db, 'users', user.uid),
          {
            uid: user.uid,
            displayName: (user.displayName || 'Reader').slice(0, 100),
            preferredLanguage: lang,
            preferredCategories: preferences.preferredCategories.slice(0, 26),
            notificationsEnabled: preferences.notificationsEnabled,
            updatedAt: now,
          },
          { merge: true }
        );
        if (user.email) {
          await setDoc(
            doc(db, 'users', user.uid, 'private', 'info'),
            {
              email: user.email.slice(0, 200),
              updatedAt: now,
            },
            { merge: true }
          );
        }
        // Load user's Firestore bookmarks
        const bmSnap = await getDocs(collection(db, 'users', user.uid, 'bookmarks'));
        const cloudBookmarks: BookmarkRecord[] = bmSnap.docs.map((d) => {
          const v = d.data();
          return {
            articleId: String(v.articleId || d.id),
            slug: String(v.slug || ''),
            categorySlug: String(v.categorySlug || 'india-news'),
            titleEn: String(v.titleEn || ''),
            titleHi: String(v.titleHi || v.titleEn || ''),
            featuredImage: '',
            savedAt: String(v.savedAt || now),
          };
        });
        if (cloudBookmarks.length > 0) {
          setBookmarks(cloudBookmarks);
        }
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
        } catch {
          // Logged with full FirestoreErrorInfo context
        }
      }
    });
    return () => unsub();
  }, []);

  const isFirebaseAdmin = useMemo(() => {
    return Boolean(
      firebaseUser &&
        firebaseUser.emailVerified &&
        firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
    );
  }, [firebaseUser]);

  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleAuthProvider);
  }, []);

  const signOutReader = useCallback(async () => {
    await signOut(auth);
  }, []);

  const isBookmarked = useCallback(
    (articleId: string) => bookmarks.some((b) => b.articleId === articleId),
    [bookmarks]
  );

  const toggleBookmark = useCallback(
    async (article: Article) => {
      const exists = bookmarks.some((b) => b.articleId === article.id);
      const next = exists
        ? bookmarks.filter((b) => b.articleId !== article.id)
        : [
            {
              articleId: article.id,
              slug: article.slug,
              categorySlug: article.categorySlug,
              titleEn: article.titleEn,
              titleHi: article.titleHi,
              featuredImage: article.featuredImage,
              savedAt: new Date().toISOString(),
            },
            ...bookmarks,
          ];
      setBookmarks(next);
      try {
        window.localStorage.setItem(BOOKMARKS_FALLBACK_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }

      if (firebaseUser) {
        const path = `users/${firebaseUser.uid}/bookmarks/${article.id}`;
        try {
          if (exists) {
            await deleteDoc(doc(db, 'users', firebaseUser.uid, 'bookmarks', article.id));
          } else {
            await setDoc(doc(db, 'users', firebaseUser.uid, 'bookmarks', article.id), {
              articleId: article.id,
              slug: article.slug.slice(0, 160),
              titleEn: article.titleEn.slice(0, 240),
              titleHi: article.titleHi.slice(0, 240),
              categorySlug: article.categorySlug.slice(0, 80),
              savedAt: new Date().toISOString(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, exists ? OperationType.DELETE : OperationType.WRITE, path);
        }
      }
    },
    [bookmarks, firebaseUser]
  );

  const recordRead = useCallback((article: Article) => {
    setReadingHistory((prev) => {
      const filtered = prev.filter((item) => item.articleId !== article.id);
      const next: ReadingHistoryRecord[] = [
        {
          articleId: article.id,
          slug: article.slug,
          categorySlug: article.categorySlug,
          titleEn: article.titleEn,
          titleHi: article.titleHi,
          readAt: new Date().toISOString(),
        },
        ...filtered,
      ].slice(0, 25);
      try {
        window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const updatePreferences = useCallback(
    async (partial: Partial<UserPreferences>) => {
      const merged = { ...preferences, ...partial };
      setPreferences(merged);
      if (partial.preferredLanguage) {
        setLang(partial.preferredLanguage);
      }
      if (firebaseUser) {
        const path = `users/${firebaseUser.uid}`;
        try {
          await setDoc(
            doc(db, 'users', firebaseUser.uid),
            {
              uid: firebaseUser.uid,
              displayName: (firebaseUser.displayName || 'Reader').slice(0, 100),
              preferredLanguage: merged.preferredLanguage,
              preferredCategories: merged.preferredCategories.slice(0, 26),
              notificationsEnabled: merged.notificationsEnabled,
              updatedAt: new Date().toISOString(),
            },
            { merge: true }
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      }
    },
    [firebaseUser, preferences, setLang]
  );

  const addSearchHistory = useCallback((term: string) => {
    const clean = term.trim();
    if (clean.length < 2) return;
    setSearchHistory((prev) => {
      const next = [clean, ...prev.filter((t) => t.toLowerCase() !== clean.toLowerCase())].slice(0, 10);
      try {
        window.localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const syncArticleToFirestore = useCallback(
    async (article: Article) => {
      if (!isFirebaseAdmin) return;
      const path = `articles/${article.id}`;
      try {
        await setDoc(doc(db, 'articles', article.id), {
          slug: article.slug.slice(0, 160),
          titleEn: article.titleEn.slice(0, 240),
          titleHi: article.titleHi.slice(0, 240),
          summaryEn: article.summaryEn.slice(0, 600),
          summaryHi: article.summaryHi.slice(0, 600),
          bodyEn: article.bodyEn.slice(0, 35000),
          bodyHi: article.bodyHi.slice(0, 35000),
          categorySlug: article.categorySlug.slice(0, 80),
          tags: article.tags.slice(0, 10),
          authorName: article.authorName.slice(0, 100),
          authorRole: article.authorRole.slice(0, 100),
          featuredImage: article.featuredImage.slice(0, 500),
          imageAlt: article.imageAlt.slice(0, 240),
          imageCaption: article.imageCaption.slice(0, 300),
          imageCredit: article.imageCredit.slice(0, 140),
          status: article.status,
          language: article.language,
          isBreaking: article.isBreaking,
          isFeatured: article.isFeatured,
          isTrending: article.isTrending,
          isEditorsPick: article.isEditorsPick,
          isSponsored: article.isSponsored,
          commentsEnabled: article.commentsEnabled,
          homepagePriority: article.homepagePriority,
          views: article.views,
          readTimeMinutes: article.readTimeMinutes,
          publishedAt: article.publishedAt,
          createdAt: article.createdAt,
          updatedAt: article.updatedAt,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [isFirebaseAdmin]
  );

  const syncStaffAccessToFirestore = useCallback(
    async (staff: CmsUserAccess) => {
      if (!isFirebaseAdmin) return;
      const path = `staff_access/${staff.id}`;
      try {
        await setDoc(doc(db, 'staff_access', staff.id), {
          name: staff.name.slice(0, 100),
          email: staff.email.slice(0, 200),
          deskTitle: staff.deskTitle.slice(0, 100),
          accessLevel: staff.accessLevel,
          grantedPermissions: staff.grantedPermissions.slice(0, 20),
          revokedPermissions: staff.revokedPermissions.slice(0, 20),
          allowedCategories: staff.allowedCategories.slice(0, 30),
          status: staff.status,
          createdAt: staff.createdAt,
          updatedAt: staff.updatedAt,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [isFirebaseAdmin]
  );

  const value: PortalContextValue = {
    lang,
    setLang,
    theme,
    toggleTheme,
    loading,
    error,
    articles,
    categories,
    breakingNews,
    liveEvents,
    videos,
    galleries,
    ads,
    settings,
    trendingSearches,
    refreshCatalog,
    firebaseUser,
    authReady,
    isFirebaseAdmin,
    signInWithGoogle,
    signOutReader,
    bookmarks,
    toggleBookmark,
    isBookmarked,
    readingHistory,
    recordRead,
    preferences,
    updatePreferences,
    searchHistory,
    addSearchHistory,
    adminSession,
    setAdminSession,
    syncArticleToFirestore,
    syncStaffAccessToFirestore,
  };

  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>;
}

export function usePortal() {
  const ctx = useContext(PortalContext);
  if (!ctx) throw new Error('usePortal must be used within PortalProvider');
  return ctx;
}
