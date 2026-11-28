import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  DEFAULT_ACTIVITY_LOGS,
  DEFAULT_ADS,
  DEFAULT_ARTICLES,
  DEFAULT_BREAKING_NEWS,
  DEFAULT_CATEGORIES,
  DEFAULT_CMS_USERS,
  DEFAULT_COMMENTS,
  DEFAULT_GALLERIES,
  DEFAULT_LIVE_EVENTS,
  DEFAULT_MEDIA_ASSETS,
  DEFAULT_REDIRECTS,
  DEFAULT_ROLES,
  DEFAULT_SITE_SETTINGS,
  DEFAULT_VIDEOS,
  TRENDING_SEARCH_KEYWORDS,
} from './src/data/seedData.ts';
import {
  canAccessCategoryDesk,
  hasEffectivePermission,
  isValidAccessLevel,
  resolveEffectivePermissions,
  sanitizePermissionList,
  validateUserAccessMutation,
} from './src/lib/access-control.ts';
import {
  estimateReadingTime,
  generateSlug,
  getActiveBreakingNews,
  moderateCommentContent,
  sanitizeSafeUrl,
  searchArticles,
} from './src/lib/editorial.ts';
import {
  normalizeAdCode,
  normalizeAdCodeHeight,
  normalizeAdCreativeType,
  sanitizeAdImageUrl,
  validateAdCreativeInput,
} from './src/lib/ad-creative.ts';
import {
  generateImageSitemapXml,
  generateNewsSitemapXml,
  generateRobotsTxt,
  generateSitemapIndexXml,
} from './src/lib/seo-xml.ts';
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
  GalleryItem,
  LiveEvent,
  LiveUpdate,
  MediaAsset,
  PermissionKey,
  RedirectRule,
  SiteSettings,
  VideoItem,
} from './src/types/news.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface StoredHash {
  salt: string;
  derivedHex: string;
  claimedBy: string;
}

interface CmsUserRecord extends CmsUserAccess {
  passcodeHash?: { salt: string; derivedHex: string };
}

interface ResolvedAdminSession {
  token: string;
  userId: string;
  name: string;
  email: string;
  accessLevel: AccessLevel;
  permissions: PermissionKey[];
  allowedCategories: string[];
  expiresAt: number;
}

type AuthedRequest = Request & { adminSession?: ResolvedAdminSession };

// --- Editorial Server State (hydrated with bilingual seed catalog & synced with CMS + Firestore) ---
const store = {
  articles: structuredClone(DEFAULT_ARTICLES) as Article[],
  categories: structuredClone(DEFAULT_CATEGORIES) as Category[],
  breakingNews: structuredClone(DEFAULT_BREAKING_NEWS) as BreakingNewsItem[],
  liveEvents: structuredClone(DEFAULT_LIVE_EVENTS) as LiveEvent[],
  videos: structuredClone(DEFAULT_VIDEOS) as VideoItem[],
  galleries: structuredClone(DEFAULT_GALLERIES) as GalleryItem[],
  comments: structuredClone(DEFAULT_COMMENTS) as CommentItem[],
  ads: structuredClone(DEFAULT_ADS) as Advertisement[],
  media: structuredClone(DEFAULT_MEDIA_ASSETS) as MediaAsset[],
  redirects: structuredClone(DEFAULT_REDIRECTS) as RedirectRule[],
  activityLogs: structuredClone(DEFAULT_ACTIVITY_LOGS) as ActivityLog[],
  settings: structuredClone(DEFAULT_SITE_SETTINGS) as SiteSettings,
  cmsUsers: structuredClone(DEFAULT_CMS_USERS) as CmsUserRecord[],
  searchQueries: new Map<string, number>([
    ['Parliament Bill', 184],
    ['Railway Recruitment', 246],
    ['Vande Bharat Sleeper', 142],
    ['Pink Ball Test', 219],
    ['RBI UPI', 98],
  ]),
  pageViews: 148290,
};

function toPublicUserAccess(user: CmsUserRecord): CmsUserAccess {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    deskTitle: user.deskTitle,
    accessLevel: user.accessLevel,
    grantedPermissions: [...user.grantedPermissions],
    revokedPermissions: [...user.revokedPermissions],
    allowedCategories: [...user.allowedCategories],
    status: user.status,
    hasPasscode: Boolean(user.passcodeHash) || user.accessLevel === 'super_admin',
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

// --- Multi-User Editorial Authentication (scrypt + timing-safe compare + in-memory HMAC Bearer sessions) ---
let claimedAdminHash: StoredHash | null = null;
const activeSessions = new Map<string, { userId: string; email: string; expiresAt: number }>();

function hashPasscode(passcode: string, salt?: string): { salt: string; derivedHex: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, actualSalt, 64).toString('hex');
  return { salt: actualSalt, derivedHex: derived };
}

function verifyPasscode(passcode: string, expected: { salt: string; derivedHex: string }): boolean {
  const candidate = crypto.scryptSync(passcode, expected.salt, 64);
  const target = Buffer.from(expected.derivedHex, 'hex');
  if (candidate.length !== target.length) return false;
  return crypto.timingSafeEqual(candidate, target);
}

function verifyEnvPasscode(input: string, envPasscode: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(envPasscode).digest();
  return crypto.timingSafeEqual(a, b);
}

function revokeUserSessions(userId: string) {
  for (const [token, sess] of activeSessions.entries()) {
    if (sess.userId === userId) {
      activeSessions.delete(token);
    }
  }
}

function issueSessionToken(user: CmsUserRecord): string {
  const raw = crypto.randomBytes(24).toString('hex');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(raw).digest('hex');
  const token = `${raw}.${sig}`;
  activeSessions.set(token, {
    userId: user.id,
    email: user.email,
    expiresAt: Date.now() + 1000 * 60 * 60 * 12,
  });
  return token;
}

function getSessionFromHeader(req: Request): ResolvedAdminSession | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  const session = activeSessions.get(token);
  if (!session) return null;
  if (session.expiresAt < Date.now()) {
    activeSessions.delete(token);
    return null;
  }
  // Always resolve live user record so suspension or permission revocation applies immediately
  const liveUser = store.cmsUsers.find((u) => u.id === session.userId);
  if (!liveUser || liveUser.status !== 'active') {
    activeSessions.delete(token);
    return null;
  }
  return {
    token,
    userId: liveUser.id,
    name: liveUser.name,
    email: liveUser.email,
    accessLevel: liveUser.accessLevel,
    permissions: resolveEffectivePermissions(liveUser),
    allowedCategories: [...liveUser.allowedCategories],
    expiresAt: session.expiresAt,
  };
}

function requireAdminAuth(req: Request, res: Response, next: NextFunction) {
  const session = getSessionFromHeader(req);
  if (!session) {
    return res.status(401).json({ error: 'Authentication required for editorial CMS access.' });
  }
  (req as AuthedRequest).adminSession = session;
  next();
}

function requirePermission(...anyOf: PermissionKey[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const session = getSessionFromHeader(req);
    if (!session) {
      return res.status(401).json({ error: 'Authentication required for editorial CMS access.' });
    }
    (req as AuthedRequest).adminSession = session;
    if (anyOf.length > 0 && !anyOf.some((perm) => session.permissions.includes(perm))) {
      return res.status(403).json({
        error: `Access denied. Required permission: ${anyOf.join(' or ')}.`,
      });
    }
    next();
  };
}

// --- Simple Sliding-Window Rate Limiter ---
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'local'}:${req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (bucket.count >= maxRequests) {
      return res.status(429).json({ error: 'Too many requests. Please try again shortly.' });
    }
    bucket.count += 1;
    next();
  };
}

// --- Real-Time SSE Clients (Breaking News & Live Blog Broadcasts) ---
const sseClients = new Set<Response>();
function broadcastEvent(event: string, payload: unknown) {
  const data = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(data);
    } catch {
      sseClients.delete(client);
    }
  }
}

function recordAudit(actorEmail: string, action: string, entityType: string, entityId: string, summary: string) {
  store.activityLogs.unshift({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actorEmail,
    action,
    entityType,
    entityId,
    summary: summary.slice(0, 300),
    createdAt: new Date().toISOString(),
  });
  if (store.activityLogs.length > 150) {
    store.activityLogs.length = 150;
  }
}

// --- Scheduled Publishing Background Worker (runs every 30s) ---
function processScheduledArticles() {
  const nowMs = Date.now();
  let publishedAny = false;
  for (const article of store.articles) {
    if (article.status === 'scheduled' && article.scheduledAt) {
      const schedMs = Date.parse(article.scheduledAt);
      if (!Number.isNaN(schedMs) && schedMs <= nowMs) {
        article.status = 'published';
        article.publishedAt = new Date().toISOString();
        article.updatedAt = article.publishedAt;
        publishedAny = true;
        recordAudit(
          'scheduler@samacharsetu.in',
          'SCHEDULED_PUBLISHED',
          'article',
          article.id,
          `Auto-published scheduled article: ${article.titleEn}`
        );
      }
    }
  }
  if (publishedAny) {
    broadcastEvent('catalog_updated', { updatedAt: new Date().toISOString() });
  }
}
setInterval(processScheduledArticles, 30_000).unref();

function getRequestOrigin(req: Request): string {
  if (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL') {
    return process.env.APP_URL.replace(/\/$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Security headers (iframe-safe for AI Studio preview)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // Dynamic Redirect Middleware (301/302 for renamed article slugs)
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api/')) {
      const rule = store.redirects.find((r) => r.fromPath === req.path && r.active !== false);
      if (rule) {
        return res.redirect(rule.statusCode, rule.toPath);
      }
    }
    next();
  });

  // --- Technical SEO Routes ---
  app.get('/robots.txt', (req, res) => {
    res.type('text/plain; charset=utf-8').send(generateRobotsTxt(getRequestOrigin(req)));
  });

  app.get('/sitemap.xml', (req, res) => {
    res
      .type('application/xml; charset=utf-8')
      .send(generateSitemapIndexXml(getRequestOrigin(req), store.articles, store.categories));
  });

  app.get('/sitemap-news.xml', (req, res) => {
    res
      .type('application/xml; charset=utf-8')
      .send(generateNewsSitemapXml(getRequestOrigin(req), store.articles, store.settings));
  });

  app.get('/sitemap-images.xml', (req, res) => {
    res
      .type('application/xml; charset=utf-8')
      .send(generateImageSitemapXml(getRequestOrigin(req), store.articles));
  });

  // --- Health & OpenAPI Documentation ---
  app.get('/api/v1/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: store.settings.brandNameEn,
      publishedArticles: store.articles.filter((a) => a.status === 'published').length,
      categories: store.categories.length,
      liveEvents: store.liveEvents.length,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/v1/docs', (req, res) => {
    const origin = getRequestOrigin(req);
    res.json({
      openapi: '3.0.3',
      info: {
        title: `${store.settings.brandNameEn} News Portal REST API`,
        version: '1.0.0',
        description: 'Documented REST API for bilingual Hindi/English news, categories, live blogs, videos, photo stories, search, and protected CMS operations.',
      },
      servers: [{ url: `${origin}/api/v1` }],
      paths: {
        '/news': { get: { summary: 'List published news articles with pagination & filters' } },
        '/news/latest': { get: { summary: 'Get latest published news articles' } },
        '/news/trending': { get: { summary: 'Get trending & most-read news articles' } },
        '/news/featured': { get: { summary: 'Get featured lead stories' } },
        '/news/{slug}': { get: { summary: 'Get single article detail by slug, related articles, and approved comments' } },
        '/categories': { get: { summary: 'List all categories and regional state desks' } },
        '/categories/{slug}/news': { get: { summary: 'List news articles inside a category or state' } },
        '/breaking': { get: { summary: 'Get active non-expired priority breaking news' } },
        '/live': { get: { summary: 'List live coverage events' } },
        '/live/{slug}': { get: { summary: 'Get single live blog with timestamped updates' } },
        '/videos': { get: { summary: 'List video news reports and short vertical reels' } },
        '/videos/{slug}': { get: { summary: 'Get video detail and related videos' } },
        '/photos': { get: { summary: 'List photo galleries and full-screen visual stories' } },
        '/search': { get: { summary: 'Full-text bilingual search across articles, videos, and galleries' } },
        '/events/stream': { get: { summary: 'Server-Sent Events stream for real-time breaking & live blog updates' } },
        '/admin/articles': { post: { summary: 'Create a new article (Bearer auth required)' } },
      },
    });
  });

  // --- SSE Real-Time Stream ---
  app.get('/api/v1/events/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();
    res.write(`event: connected\ndata: ${JSON.stringify({ status: 'live', time: new Date().toISOString() })}\n\n`);
    sseClients.add(res);
    const keepAlive = setInterval(() => {
      try {
        res.write(': heartbeat\n\n');
      } catch {
        clearInterval(keepAlive);
      }
    }, 25000);
    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  // --- Public Bootstrap & Content APIs ---
  app.get('/api/v1/bootstrap', (_req, res) => {
    processScheduledArticles();
    const publishedArticles = store.articles
      .filter((a) => a.status === 'published')
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));

    res.json({
      articles: publishedArticles,
      categories: store.categories.filter((c) => c.active !== false).sort((a, b) => a.order - b.order),
      breakingNews: getActiveBreakingNews(store.breakingNews),
      liveEvents: store.liveEvents
        .filter((e) => e.status !== 'on_hold')
        .map((e) => ({ ...e, updates: e.updates.filter((u) => !u.onHold) })),
      videos: store.videos.filter((v) => v.active !== false),
      galleries: store.galleries,
      ads: store.ads.filter((ad) => ad.active),
      settings: store.settings,
      trendingSearches: TRENDING_SEARCH_KEYWORDS,
    });
  });

  app.get('/api/v1/news', (req, res) => {
    processScheduledArticles();
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 12)));
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    let items = store.articles.filter((a) => a.status === 'published');
    if (category) {
      items = items.filter((a) => a.categorySlug === category || a.subcategorySlug === category);
    }
    items.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    const total = items.length;
    const data = items.slice((page - 1) * limit, page * limit);
    res.json({ data, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  });

  app.get('/api/v1/news/latest', (_req, res) => {
    const data = store.articles
      .filter((a) => a.status === 'published')
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
      .slice(0, 10);
    res.json({ data });
  });

  app.get('/api/v1/news/trending', (_req, res) => {
    const data = store.articles
      .filter((a) => a.status === 'published')
      .sort((a, b) => b.views - a.views)
      .slice(0, 8);
    res.json({ data });
  });

  app.get('/api/v1/news/featured', (_req, res) => {
    const data = store.articles
      .filter((a) => a.status === 'published' && a.isFeatured)
      .sort((a, b) => a.homepagePriority - b.homepagePriority);
    res.json({ data });
  });

  app.get('/api/v1/news/:slug', (req, res) => {
    const article = store.articles.find(
      (a) => a.slug === req.params.slug && a.status === 'published'
    );
    if (!article) {
      return res.status(404).json({ error: 'Article not found' });
    }
    article.views += 1;
    store.pageViews += 1;
    const related = store.articles
      .filter(
        (a) =>
          a.status === 'published' &&
          a.id !== article.id &&
          (a.categorySlug === article.categorySlug ||
            a.tags.some((t) => article.tags.includes(t)))
      )
      .slice(0, 4);
    const comments = store.comments.filter(
      (c) => c.articleId === article.id && c.status === 'approved'
    );
    res.json({ data: article, related, comments });
  });

  app.get('/api/v1/categories', (_req, res) => {
    res.json({
      data: store.categories.filter((c) => c.active !== false).sort((a, b) => a.order - b.order),
    });
  });

  app.get('/api/v1/categories/:slug/news', (req, res) => {
    const category = store.categories.find((c) => c.slug === req.params.slug && c.active !== false);
    if (!category) return res.status(404).json({ error: 'Category not found' });
    const data = store.articles
      .filter(
        (a) =>
          a.status === 'published' &&
          (a.categorySlug === category.slug || a.subcategorySlug === category.slug)
      )
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    res.json({ category, data });
  });

  app.get('/api/v1/breaking', (_req, res) => {
    res.json({ data: getActiveBreakingNews(store.breakingNews) });
  });

  app.get('/api/v1/live', (_req, res) => {
    res.json({
      data: store.liveEvents
        .filter((e) => e.status !== 'on_hold')
        .map((e) => ({ ...e, updates: e.updates.filter((u) => !u.onHold) })),
    });
  });

  app.get('/api/v1/live/:slug', (req, res) => {
    const event = store.liveEvents.find((e) => e.slug === req.params.slug && e.status !== 'on_hold');
    if (!event) return res.status(404).json({ error: 'Live coverage event not found' });
    res.json({ data: { ...event, updates: event.updates.filter((u) => !u.onHold) } });
  });

  app.get('/api/v1/videos', (req, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const activeVideos = store.videos.filter((v) => v.active !== false);
    const list = category
      ? activeVideos.filter((v) => v.categorySlug === category)
      : activeVideos;
    res.json({ data: list });
  });

  app.get('/api/v1/videos/:slug', (req, res) => {
    const video = store.videos.find((v) => v.slug === req.params.slug && v.active !== false);
    if (!video) return res.status(404).json({ error: 'Video not found' });
    video.views += 1;
    const related = store.videos.filter((v) => v.id !== video.id && v.active !== false).slice(0, 4);
    res.json({ data: video, related });
  });

  app.get('/api/v1/photos', (_req, res) => {
    res.json({ data: store.galleries });
  });

  app.get('/api/v1/photos/:slug', (req, res) => {
    const gallery = store.galleries.find((g) => g.slug === req.params.slug);
    if (!gallery) return res.status(404).json({ error: 'Photo story not found' });
    res.json({ data: gallery });
  });

  app.get('/api/v1/search', rateLimit(80, 60_000), (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : '';
    const categorySlug = typeof req.query.category === 'string' ? req.query.category : 'all';
    const language = (typeof req.query.lang === 'string' ? req.query.lang : 'all') as 'all' | 'en' | 'hi';
    const dateRange = (typeof req.query.date === 'string' ? req.query.date : 'all') as 'all' | '24h' | '7d' | '30d';

    if (query.trim().length >= 2) {
      const normalized = query.trim();
      store.searchQueries.set(normalized, (store.searchQueries.get(normalized) || 0) + 1);
    }

    const articles = searchArticles(store.articles, { query, categorySlug, language, dateRange });
    const qLower = query.trim().toLowerCase();
    const activeVideos = store.videos.filter((v) => v.active !== false);
    const videos = qLower
      ? activeVideos.filter((v) =>
          `${v.titleEn} ${v.titleHi} ${v.descriptionEn} ${v.categorySlug}`.toLowerCase().includes(qLower)
        )
      : activeVideos.slice(0, 3);
    const galleries = qLower
      ? store.galleries.filter((g) =>
          `${g.titleEn} ${g.titleHi} ${g.descriptionEn}`.toLowerCase().includes(qLower)
        )
      : store.galleries.slice(0, 2);

    res.json({
      query,
      articles,
      videos,
      galleries,
      trendingSearches: TRENDING_SEARCH_KEYWORDS,
    });
  });

  // --- Comments Community API ---
  app.get('/api/v1/comments', (req, res) => {
    const articleId = typeof req.query.articleId === 'string' ? req.query.articleId : '';
    const list = store.comments.filter(
      (c) => (!articleId || c.articleId === articleId) && c.status === 'approved'
    );
    res.json({ data: list });
  });

  app.post('/api/v1/comments', rateLimit(20, 60_000), (req, res) => {
    const { articleId, userName, content, userId } = req.body || {};
    if (typeof articleId !== 'string' || typeof content !== 'string') {
      return res.status(400).json({ error: 'articleId and content are required.' });
    }
    const article = store.articles.find((a) => a.id === articleId);
    if (!article || !article.commentsEnabled) {
      return res.status(403).json({ error: 'Comments are closed on this article.' });
    }
    const moderation = moderateCommentContent(content);
    if (!moderation.allowed) {
      return res.status(400).json({ error: moderation.reason || 'Comment blocked by moderation filter.' });
    }
    const cleanName = typeof userName === 'string' && userName.trim().length >= 2
      ? userName.trim().slice(0, 80)
      : 'Verified Reader';
    const item: CommentItem = {
      id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      articleId: article.id,
      articleSlug: article.slug,
      userId: typeof userId === 'string' && userId ? userId.slice(0, 120) : `guest-${Date.now()}`,
      userName: cleanName,
      content: content.trim(),
      status: moderation.autoStatus,
      likes: 0,
      dislikes: 0,
      reportCount: 0,
      replies: [],
      createdAt: new Date().toISOString(),
    };
    store.comments.unshift(item);
    res.status(201).json({
      data: item,
      message:
        item.status === 'pending'
          ? 'Your comment has been queued for editorial review.'
          : 'Comment posted.',
    });
  });

  app.post('/api/v1/comments/:id/react', rateLimit(40, 60_000), (req, res) => {
    const comment = store.comments.find((c) => c.id === req.params.id);
    if (!comment) return res.status(404).json({ error: 'Comment not found' });
    const action = req.body?.action;
    if (action === 'like') comment.likes += 1;
    else if (action === 'dislike') comment.dislikes += 1;
    else if (action === 'report') {
      comment.reportCount += 1;
      if (comment.reportCount >= 2) comment.status = 'reported';
    } else {
      return res.status(400).json({ error: 'Invalid reaction action.' });
    }
    res.json({ data: comment });
  });

  app.post('/api/v1/comments/:id/reply', rateLimit(20, 60_000), (req, res) => {
    const comment = store.comments.find((c) => c.id === req.params.id);
    if (!comment) return res.status(404).json({ error: 'Comment not found' });
    const { userName, content, userId } = req.body || {};
    if (typeof content !== 'string') return res.status(400).json({ error: 'Reply content required.' });
    const moderation = moderateCommentContent(content);
    if (!moderation.allowed) return res.status(400).json({ error: moderation.reason });
    const reply = {
      id: `rep-${Date.now()}`,
      userId: typeof userId === 'string' && userId ? userId : `guest-${Date.now()}`,
      userName: typeof userName === 'string' && userName.trim() ? userName.trim().slice(0, 80) : 'Reader',
      content: content.trim(),
      createdAt: new Date().toISOString(),
    };
    comment.replies.push(reply);
    res.status(201).json({ data: comment });
  });

  // --- Ads Tracking ---
  app.get('/api/v1/ads', (_req, res) => {
    res.json({ data: store.ads.filter((a) => a.active) });
  });

  app.post('/api/v1/ads/:id/track', (req, res) => {
    const ad = store.ads.find((a) => a.id === req.params.id);
    if (!ad) return res.status(404).json({ error: 'Ad slot not found' });
    if (req.body?.type === 'click') ad.clicks += 1;
    else ad.impressions += 1;
    res.json({ data: ad });
  });

  app.get('/api/v1/settings', (_req, res) => {
    res.json({ data: store.settings });
  });

  // --- Editorial Auth Endpoints (scrypt + First-Run Claim + Per-User Login + Bearer Sessions) ---
  app.get('/api/v1/auth/admin-status', (req, res) => {
    const envConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length >= 4);
    const session = getSessionFromHeader(req);
    res.json({
      configured: envConfigured || Boolean(claimedAdminHash),
      envLocked: envConfigured,
      authenticated: Boolean(session),
      user: session
        ? {
            id: session.userId,
            name: session.name,
            email: session.email,
            role: session.accessLevel,
            accessLevel: session.accessLevel,
            permissions: session.permissions,
            allowedCategories: session.allowedCategories,
          }
        : null,
    });
  });

  app.post('/api/v1/auth/claim-admin', rateLimit(10, 60_000), (req, res) => {
    const envConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length >= 4);
    if (envConfigured || claimedAdminHash) {
      return res.status(409).json({ error: 'Editorial admin passcode is already configured. Please sign in.' });
    }
    const { passcode, email } = req.body || {};
    if (typeof passcode !== 'string' || passcode.trim().length < 8) {
      return res.status(400).json({ error: 'Choose an editorial passcode of at least 8 characters.' });
    }
    const adminEmail =
      typeof email === 'string' && email.includes('@')
        ? email.trim().toLowerCase().slice(0, 120)
        : 'akinfotekind@gmail.com';
    const hashed = hashPasscode(passcode.trim());
    claimedAdminHash = { ...hashed, claimedBy: adminEmail };

    const now = new Date().toISOString();
    let adminUser = store.cmsUsers.find((u) => u.email.toLowerCase() === adminEmail);
    if (!adminUser) {
      adminUser = {
        id: `usr-${Date.now()}`,
        name: 'Chief Editorial Admin',
        email: adminEmail,
        deskTitle: 'Editor-in-Chief',
        accessLevel: 'super_admin',
        grantedPermissions: [],
        revokedPermissions: [],
        allowedCategories: [],
        status: 'active',
        passcodeHash: hashed,
        lastLoginAt: now,
        createdAt: now,
        updatedAt: now,
      };
      store.cmsUsers.unshift(adminUser);
    } else {
      adminUser.accessLevel = 'super_admin';
      adminUser.status = 'active';
      adminUser.passcodeHash = hashed;
      adminUser.lastLoginAt = now;
      adminUser.updatedAt = now;
    }

    const token = issueSessionToken(adminUser);
    const permissions = resolveEffectivePermissions(adminUser);
    recordAudit(adminUser.email, 'ADMIN_CLAIMED', 'auth', adminUser.id, 'Initialized first-run editorial CMS passcode');
    res.status(201).json({
      token,
      user: {
        id: adminUser.id,
        name: adminUser.name,
        email: adminUser.email,
        role: adminUser.accessLevel,
        accessLevel: adminUser.accessLevel,
        permissions,
        allowedCategories: adminUser.allowedCategories,
      },
    });
  });

  app.post('/api/v1/auth/login', rateLimit(15, 60_000), (req, res) => {
    const { passcode, email } = req.body || {};
    if (typeof passcode !== 'string' || !passcode.trim()) {
      return res.status(400).json({ error: 'Editorial passcode is required.' });
    }
    const cleanPasscode = passcode.trim();
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();

    // 1. Check individual staff account with per-user scrypt hash
    const matchedUser = normalizedEmail
      ? store.cmsUsers.find((u) => u.email.toLowerCase() === normalizedEmail)
      : undefined;

    if (matchedUser && matchedUser.passcodeHash) {
      if (matchedUser.status === 'suspended') {
        return res.status(403).json({ error: 'This staff account is currently suspended. Contact your Super Admin.' });
      }
      if (!verifyPasscode(cleanPasscode, matchedUser.passcodeHash)) {
        return res.status(401).json({ error: 'Invalid email or editorial passcode.' });
      }
      matchedUser.lastLoginAt = new Date().toISOString();
      const token = issueSessionToken(matchedUser);
      const permissions = resolveEffectivePermissions(matchedUser);
      recordAudit(
        matchedUser.email,
        'STAFF_LOGIN',
        'auth',
        matchedUser.id,
        `Signed in (${matchedUser.accessLevel}, ${permissions.length} permissions)`
      );
      return res.json({
        token,
        user: {
          id: matchedUser.id,
          name: matchedUser.name,
          email: matchedUser.email,
          role: matchedUser.accessLevel,
          accessLevel: matchedUser.accessLevel,
          permissions,
          allowedCategories: matchedUser.allowedCategories,
        },
      });
    }

    // 2. Fallback to environment ADMIN_PASSCODE or claimed Super Admin passcode
    let valid = false;
    let targetAdmin = store.cmsUsers.find((u) => u.accessLevel === 'super_admin' && u.status === 'active');

    if (envPasscode && envPasscode.length >= 4) {
      valid = verifyEnvPasscode(cleanPasscode, envPasscode);
      if (valid && matchedUser && matchedUser.status === 'active' && matchedUser.accessLevel === 'super_admin') {
        targetAdmin = matchedUser;
      }
    } else if (claimedAdminHash) {
      if (!normalizedEmail || normalizedEmail === claimedAdminHash.claimedBy.toLowerCase()) {
        valid = verifyPasscode(cleanPasscode, claimedAdminHash);
        targetAdmin = store.cmsUsers.find(
          (u) => u.email.toLowerCase() === claimedAdminHash!.claimedBy.toLowerCase()
        ) || targetAdmin;
      }
    } else {
      return res.status(400).json({ error: 'No editorial passcode configured yet. Complete first-run setup.' });
    }

    if (!valid || !targetAdmin) {
      return res.status(401).json({ error: 'Invalid email or editorial passcode.' });
    }
    if (targetAdmin.status === 'suspended') {
      return res.status(403).json({ error: 'This account is suspended.' });
    }

    targetAdmin.lastLoginAt = new Date().toISOString();
    const token = issueSessionToken(targetAdmin);
    const permissions = resolveEffectivePermissions(targetAdmin);
    recordAudit(targetAdmin.email, 'ADMIN_LOGIN', 'auth', targetAdmin.id, `Signed in to CMS (${targetAdmin.accessLevel})`);
    res.json({
      token,
      user: {
        id: targetAdmin.id,
        name: targetAdmin.name,
        email: targetAdmin.email,
        role: targetAdmin.accessLevel,
        accessLevel: targetAdmin.accessLevel,
        permissions,
        allowedCategories: targetAdmin.allowedCategories,
      },
    });
  });

  app.post('/api/v1/auth/logout', (req, res) => {
    const session = getSessionFromHeader(req);
    if (session) activeSessions.delete(session.token);
    res.json({ ok: true });
  });

  // --- Protected CMS Admin APIs (Per-User Permission Enforced) ---
  app.get('/api/v1/admin/overview', requireAdminAuth, (req, res) => {
    processScheduledArticles();
    const session = (req as AuthedRequest).adminSession!;
    const canManageUsers = session.permissions.includes('users.manage');

    const visibleArticles =
      session.allowedCategories.length > 0 && session.accessLevel !== 'super_admin'
        ? store.articles.filter((a) => session.allowedCategories.includes(a.categorySlug))
        : store.articles;

    const published = visibleArticles.filter((a) => a.status === 'published');
    const drafts = visibleArticles.filter((a) => a.status === 'draft' || a.status === 'in_review');
    const scheduled = visibleArticles.filter((a) => a.status === 'scheduled');
    const totalArticleViews = visibleArticles.reduce((sum, a) => sum + a.views, 0);
    const totalVideoViews = store.videos.reduce((sum, v) => sum + v.views, 0);

    const categoryStats = store.categories
      .map((cat) => {
        const catArticles = visibleArticles.filter((a) => a.categorySlug === cat.slug);
        return {
          name: cat.nameEn,
          slug: cat.slug,
          articles: catArticles.length,
          views: catArticles.reduce((s, a) => s + a.views, 0),
        };
      })
      .filter((c) => c.articles > 0)
      .sort((a, b) => b.views - a.views)
      .slice(0, 8);

    const topSearches = Array.from(store.searchQueries.entries())
      .map(([term, count]) => ({ term, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    const computedRoles = [
      {
        id: 'role-admin',
        name: 'Admin' as const,
        permissions: ['super_admin', 'users.manage', 'settings.manage', 'articles.publish', 'articles.delete'],
        membersCount: store.cmsUsers.filter((u) => u.accessLevel === 'super_admin').length,
      },
      {
        id: 'role-editor',
        name: 'Editor' as const,
        permissions: ['managing_editor', 'desk_editor', 'articles.publish', 'breaking.manage', 'live_blog.manage'],
        membersCount: store.cmsUsers.filter((u) => u.accessLevel === 'managing_editor' || u.accessLevel === 'desk_editor').length,
      },
      {
        id: 'role-reporter',
        name: 'Reporter' as const,
        permissions: ['articles.create', 'media.manage', 'desk_scoped'],
        membersCount: store.cmsUsers.filter((u) => u.accessLevel === 'reporter').length,
      },
      {
        id: 'role-reader',
        name: 'Reader' as const,
        permissions: DEFAULT_ROLES[3]?.permissions || ['read_public_news'],
        membersCount: 1240,
      },
    ];

    res.json({
      currentUser: {
        id: session.userId,
        name: session.name,
        email: session.email,
        accessLevel: session.accessLevel,
        permissions: session.permissions,
        allowedCategories: session.allowedCategories,
      },
      stats: {
        totalArticles: visibleArticles.length,
        publishedArticles: published.length,
        draftArticles: drafts.length,
        scheduledArticles: scheduled.length,
        totalViews: totalArticleViews + store.pageViews,
        totalVideoViews,
        pendingComments: store.comments.filter((c) => c.status === 'pending' || c.status === 'reported').length,
        activeBreaking: getActiveBreakingNews(store.breakingNews).length,
      },
      categoryStats,
      topSearches,
      articles: visibleArticles,
      categories: [...store.categories].sort((a, b) => a.order - b.order),
      breakingNews: store.breakingNews,
      liveEvents: store.liveEvents,
      videos: store.videos,
      galleries: store.galleries,
      comments: store.comments,
      ads: store.ads,
      media: store.media,
      redirects: store.redirects,
      settings: store.settings,
      activityLogs: store.activityLogs,
      roles: computedRoles,
      users: canManageUsers ? store.cmsUsers.map(toPublicUserAccess) : [],
    });
  });

  // --- User-by-User Access Control APIs (Super Admin / users.manage only) ---
  app.get('/api/v1/admin/users', requirePermission('users.manage'), (_req, res) => {
    res.json({ data: store.cmsUsers.map(toPublicUserAccess) });
  });

  app.post('/api/v1/admin/users', requirePermission('users.manage'), (req, res) => {
    const session = (req as AuthedRequest).adminSession!;
    const body = req.body || {};
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 100) : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 160) : '';
    const deskTitle = typeof body.deskTitle === 'string' ? body.deskTitle.trim().slice(0, 100) : 'Editorial Staff';
    const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';

    if (name.length < 2) {
      return res.status(400).json({ error: 'Staff full name must be at least 2 characters.' });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'A valid staff email address is required.' });
    }
    if (store.cmsUsers.some((u) => u.email.toLowerCase() === email)) {
      return res.status(409).json({ error: 'A staff account with this email already exists.' });
    }
    if (!isValidAccessLevel(body.accessLevel)) {
      return res.status(400).json({ error: 'Select a valid access level preset.' });
    }
    if (passcode.length < 8) {
      return res.status(400).json({ error: 'Initial staff passcode must be at least 8 characters.' });
    }

    const grantedPermissions = sanitizePermissionList(body.grantedPermissions);
    const revokedPermissions = sanitizePermissionList(body.revokedPermissions).filter(
      (p) => !grantedPermissions.includes(p)
    );
    const validCatSet = new Set(store.categories.map((c) => c.slug));
    const allowedCategories = Array.isArray(body.allowedCategories)
      ? Array.from(new Set(body.allowedCategories.filter((c: unknown) => typeof c === 'string' && validCatSet.has(c))))
      : [];

    const now = new Date().toISOString();
    const record: CmsUserRecord = {
      id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      email,
      deskTitle: deskTitle || 'Editorial Desk',
      accessLevel: body.accessLevel,
      grantedPermissions,
      revokedPermissions,
      allowedCategories: allowedCategories as string[],
      status: body.status === 'suspended' ? 'suspended' : 'active',
      passcodeHash: hashPasscode(passcode),
      createdAt: now,
      updatedAt: now,
    };

    store.cmsUsers.push(record);
    recordAudit(
      session.email,
      'USER_ACCESS_CREATED',
      'user_access',
      record.id,
      `Provisioned ${record.email} as ${record.accessLevel} (${resolveEffectivePermissions(record).length} permissions)`
    );
    res.status(201).json({ data: toPublicUserAccess(record) });
  });

  app.put('/api/v1/admin/users/:id', requirePermission('users.manage'), (req, res) => {
    const session = (req as AuthedRequest).adminSession!;
    const target = store.cmsUsers.find((u) => u.id === req.params.id);
    if (!target) return res.status(404).json({ error: 'Staff user not found.' });

    const body = req.body || {};
    const nextLevel: AccessLevel = isValidAccessLevel(body.accessLevel) ? body.accessLevel : target.accessLevel;
    const nextStatus: 'active' | 'suspended' =
      body.status === 'active' || body.status === 'suspended' ? body.status : target.status;
    const nextGranted =
      body.grantedPermissions !== undefined
        ? sanitizePermissionList(body.grantedPermissions)
        : target.grantedPermissions;
    const nextRevoked =
      body.revokedPermissions !== undefined
        ? sanitizePermissionList(body.revokedPermissions).filter((p) => !nextGranted.includes(p))
        : target.revokedPermissions;

    const governance = validateUserAccessMutation(
      session.email,
      session.permissions,
      target,
      {
        accessLevel: nextLevel,
        status: nextStatus,
        grantedPermissions: nextGranted,
        revokedPermissions: nextRevoked,
      },
      store.cmsUsers,
      false
    );
    if (!governance.allowed) {
      return res.status(403).json({ error: governance.reason || 'Access update rejected.' });
    }

    if (typeof body.name === 'string' && body.name.trim().length >= 2) {
      target.name = body.name.trim().slice(0, 100);
    }
    if (typeof body.deskTitle === 'string') {
      target.deskTitle = body.deskTitle.trim().slice(0, 100);
    }
    target.accessLevel = nextLevel;
    target.status = nextStatus;
    target.grantedPermissions = nextGranted;
    target.revokedPermissions = nextRevoked;

    if (Array.isArray(body.allowedCategories)) {
      const validCatSet = new Set(store.categories.map((c) => c.slug));
      target.allowedCategories = Array.from(
        new Set(body.allowedCategories.filter((c: unknown) => typeof c === 'string' && validCatSet.has(c)))
      ) as string[];
    }
    target.updatedAt = new Date().toISOString();

    if (target.status === 'suspended') {
      revokeUserSessions(target.id);
    }

    recordAudit(
      session.email,
      'USER_ACCESS_UPDATED',
      'user_access',
      target.id,
      `Updated ${target.email}: level=${target.accessLevel}, status=${target.status}, effective=${resolveEffectivePermissions(target).length} perms`
    );
    res.json({ data: toPublicUserAccess(target) });
  });

  app.post('/api/v1/admin/users/:id/reset-passcode', requirePermission('users.manage'), (req, res) => {
    const session = (req as AuthedRequest).adminSession!;
    const target = store.cmsUsers.find((u) => u.id === req.params.id);
    if (!target) return res.status(404).json({ error: 'Staff user not found.' });
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 8) {
      return res.status(400).json({ error: 'New passcode must be at least 8 characters.' });
    }
    target.passcodeHash = hashPasscode(passcode);
    target.updatedAt = new Date().toISOString();
    revokeUserSessions(target.id);
    recordAudit(
      session.email,
      'USER_PASSCODE_RESET',
      'user_access',
      target.id,
      `Rotated CMS passcode and invalidated active sessions for ${target.email}`
    );
    res.json({ data: toPublicUserAccess(target) });
  });

  app.delete('/api/v1/admin/users/:id', requirePermission('users.manage'), (req, res) => {
    const session = (req as AuthedRequest).adminSession!;
    const idx = store.cmsUsers.findIndex((u) => u.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Staff user not found.' });
    const target = store.cmsUsers[idx];

    const governance = validateUserAccessMutation(
      session.email,
      session.permissions,
      target,
      {},
      store.cmsUsers,
      true
    );
    if (!governance.allowed) {
      return res.status(403).json({ error: governance.reason || 'Cannot delete user.' });
    }

    store.cmsUsers.splice(idx, 1);
    revokeUserSessions(target.id);
    recordAudit(session.email, 'USER_ACCESS_DELETED', 'user_access', target.id, `Removed staff account: ${target.email}`);
    res.json({ ok: true });
  });

  app.post('/api/v1/admin/articles', requirePermission('articles.create'), (req, res) => {
    const session = (req as AuthedRequest).adminSession!;
    const actor = session.email;
    const body = req.body || {};
    if (typeof body.titleEn !== 'string' || body.titleEn.trim().length < 4) {
      return res.status(400).json({ error: 'English headline must be at least 4 characters.' });
    }
    const categorySlug = typeof body.categorySlug === 'string' && body.categorySlug ? body.categorySlug : 'india-news';
    if (!canAccessCategoryDesk({ accessLevel: session.accessLevel, allowedCategories: session.allowedCategories, status: 'active' }, categorySlug)) {
      return res.status(403).json({ error: `Your account is not authorized to publish under category "${categorySlug}".` });
    }

    const requestedStatus: ArticleStatus = ['draft', 'in_review', 'approved', 'scheduled', 'published', 'on_hold', 'archived'].includes(body.status)
      ? body.status
      : 'draft';
    if (['approved', 'scheduled', 'published'].includes(requestedStatus) && !session.permissions.includes('articles.publish')) {
      return res.status(403).json({
        error: 'Your access level does not include direct publish rights. Save as Draft, In Review, or On Hold instead.',
      });
    }

    const now = new Date().toISOString();
    const rawSlug = typeof body.slug === 'string' && body.slug.trim() ? generateSlug(body.slug) : generateSlug(body.titleEn);
    const uniqueSlug = store.articles.some((a) => a.slug === rawSlug)
      ? `${rawSlug}-${Date.now().toString().slice(-4)}`
      : rawSlug;
    const status: ArticleStatus = requestedStatus;

    const newArticle: Article = {
      id: `art-${Date.now()}`,
      slug: uniqueSlug,
      titleEn: body.titleEn.trim().slice(0, 240),
      titleHi: (typeof body.titleHi === 'string' && body.titleHi.trim() ? body.titleHi : body.titleEn).trim().slice(0, 240),
      summaryEn: String(body.summaryEn || '').trim().slice(0, 600),
      summaryHi: String(body.summaryHi || body.summaryEn || '').trim().slice(0, 600),
      bodyEn: String(body.bodyEn || '').trim().slice(0, 35000),
      bodyHi: String(body.bodyHi || body.bodyEn || '').trim().slice(0, 35000),
      categorySlug,
      subcategorySlug: typeof body.subcategorySlug === 'string' ? body.subcategorySlug : undefined,
      tags: Array.isArray(body.tags)
        ? body.tags.map((t: unknown) => String(t).trim()).filter(Boolean).slice(0, 10)
        : [],
      authorId: session.userId,
      authorName: String(body.authorName || session.name || 'Samachar Setu Bureau').trim().slice(0, 100),
      authorRole: String(body.authorRole || 'Editorial Desk').trim().slice(0, 100),
      featuredImage: sanitizeSafeUrl(body.featuredImage) !== '#' ? sanitizeSafeUrl(body.featuredImage) : store.media[0]?.url || '',
      imageAlt: String(body.imageAlt || body.titleEn).trim().slice(0, 240),
      imageCaption: String(body.imageCaption || '').trim().slice(0, 300),
      imageCredit: String(body.imageCredit || 'Samachar Setu Bureau').trim().slice(0, 140),
      status,
      language: ['both', 'hi', 'en'].includes(body.language) ? body.language : 'both',
      isBreaking: Boolean(body.isBreaking),
      isFeatured: Boolean(body.isFeatured),
      isTrending: Boolean(body.isTrending),
      isEditorsPick: Boolean(body.isEditorsPick),
      isSponsored: Boolean(body.isSponsored),
      commentsEnabled: body.commentsEnabled !== false,
      homepagePriority: Number(body.homepagePriority || 10),
      views: 0,
      readTimeMinutes: estimateReadingTime(String(body.bodyEn || body.summaryEn || '')),
      seoTitle: String(body.seoTitle || body.titleEn).trim().slice(0, 160),
      seoDescription: String(body.seoDescription || body.summaryEn || '').trim().slice(0, 320),
      focusKeyword: String(body.focusKeyword || '').trim().slice(0, 100),
      publishedAt: status === 'published' ? now : String(body.scheduledAt || now),
      scheduledAt: status === 'scheduled' ? String(body.scheduledAt || now) : undefined,
      createdAt: now,
      updatedAt: now,
      revisions: [],
    };

    store.articles.unshift(newArticle);
    recordAudit(actor, 'ARTICLE_CREATED', 'article', newArticle.id, `Created (${status}): ${newArticle.titleEn}`);
    if (status === 'published') {
      broadcastEvent('catalog_updated', { articleId: newArticle.id, slug: newArticle.slug });
    }
    res.status(201).json({ data: newArticle });
  });

  app.put('/api/v1/admin/articles/:id', requirePermission('articles.edit_all', 'articles.create'), (req, res) => {
    const session = (req as AuthedRequest).adminSession!;
    const actor = session.email;
    const article = store.articles.find((a) => a.id === req.params.id);
    if (!article) return res.status(404).json({ error: 'Article not found' });

    if (!session.permissions.includes('articles.edit_all') && article.authorId !== session.userId) {
      return res.status(403).json({ error: 'You can only edit drafts you authored unless granted Edit Any Article permission.' });
    }

    const body = req.body || {};
    const targetCategory = typeof body.categorySlug === 'string' && body.categorySlug ? body.categorySlug : article.categorySlug;
    if (!canAccessCategoryDesk({ accessLevel: session.accessLevel, allowedCategories: session.allowedCategories, status: 'active' }, targetCategory)) {
      return res.status(403).json({ error: `Your account is not authorized for category "${targetCategory}".` });
    }
    if (
      typeof body.status === 'string' &&
      ['approved', 'scheduled', 'published'].includes(body.status) &&
      body.status !== article.status &&
      !session.permissions.includes('articles.publish')
    ) {
      return res.status(403).json({ error: 'Your access level does not include publishing or approval rights.' });
    }

    const now = new Date().toISOString();

    // Save previous revision before modifying
    article.revisions = article.revisions || [];
    article.revisions.unshift({
      id: `rev-${Date.now()}`,
      titleEn: article.titleEn,
      titleHi: article.titleHi,
      summaryEn: article.summaryEn,
      summaryHi: article.summaryHi,
      bodyEn: article.bodyEn,
      bodyHi: article.bodyHi,
      editedBy: actor,
      editedAt: now,
      note: 'Auto-saved before edit',
    });
    if (article.revisions.length > 10) article.revisions.length = 10;

    // Auto-create 301 redirect if published article slug changed
    if (typeof body.slug === 'string' && body.slug.trim()) {
      const nextSlug = generateSlug(body.slug);
      if (nextSlug !== article.slug && article.status === 'published') {
        store.redirects.unshift({
          id: `red-${Date.now()}`,
          fromPath: `/news/${article.categorySlug}/${article.slug}`,
          toPath: `/news/${body.categorySlug || article.categorySlug}/${nextSlug}`,
          statusCode: 301,
          createdAt: now,
        });
      }
      article.slug = nextSlug;
    }

    if (typeof body.titleEn === 'string' && body.titleEn.trim()) article.titleEn = body.titleEn.trim().slice(0, 240);
    if (typeof body.titleHi === 'string' && body.titleHi.trim()) article.titleHi = body.titleHi.trim().slice(0, 240);
    if (typeof body.summaryEn === 'string') article.summaryEn = body.summaryEn.trim().slice(0, 600);
    if (typeof body.summaryHi === 'string') article.summaryHi = body.summaryHi.trim().slice(0, 600);
    if (typeof body.bodyEn === 'string') {
      article.bodyEn = body.bodyEn.trim().slice(0, 35000);
      article.readTimeMinutes = estimateReadingTime(article.bodyEn);
    }
    if (typeof body.bodyHi === 'string') article.bodyHi = body.bodyHi.trim().slice(0, 35000);
    if (typeof body.categorySlug === 'string' && body.categorySlug) article.categorySlug = body.categorySlug;
    if (Array.isArray(body.tags)) {
      article.tags = body.tags.map((t: unknown) => String(t).trim()).filter(Boolean).slice(0, 10);
    }
    if (typeof body.authorName === 'string' && body.authorName.trim()) article.authorName = body.authorName.trim().slice(0, 100);
    if (typeof body.featuredImage === 'string' && sanitizeSafeUrl(body.featuredImage) !== '#') {
      article.featuredImage = sanitizeSafeUrl(body.featuredImage);
    }
    if (typeof body.imageCaption === 'string') article.imageCaption = body.imageCaption.slice(0, 300);
    if (typeof body.imageCredit === 'string') article.imageCredit = body.imageCredit.slice(0, 140);
    if (['draft', 'in_review', 'approved', 'scheduled', 'published', 'on_hold', 'archived'].includes(body.status)) {
      article.status = body.status;
      if (body.status === 'published' && !article.publishedAt) article.publishedAt = now;
    }
    if (typeof body.scheduledAt === 'string') article.scheduledAt = body.scheduledAt;
    if (typeof body.isBreaking === 'boolean') article.isBreaking = body.isBreaking;
    if (typeof body.isFeatured === 'boolean') article.isFeatured = body.isFeatured;
    if (typeof body.isTrending === 'boolean') article.isTrending = body.isTrending;
    if (typeof body.isEditorsPick === 'boolean') article.isEditorsPick = body.isEditorsPick;
    if (typeof body.isSponsored === 'boolean') article.isSponsored = body.isSponsored;
    if (typeof body.commentsEnabled === 'boolean') article.commentsEnabled = body.commentsEnabled;
    if (typeof body.seoTitle === 'string') article.seoTitle = body.seoTitle.slice(0, 160);
    if (typeof body.seoDescription === 'string') article.seoDescription = body.seoDescription.slice(0, 320);
    if (typeof body.focusKeyword === 'string') article.focusKeyword = body.focusKeyword.slice(0, 100);
    article.updatedAt = now;

    recordAudit(actor, 'ARTICLE_UPDATED', 'article', article.id, `Updated (${article.status}): ${article.titleEn}`);
    broadcastEvent('catalog_updated', { articleId: article.id });
    res.json({ data: article });
  });

  app.post('/api/v1/admin/articles/:id/duplicate', requirePermission('articles.create'), (req, res) => {
    const session = (req as AuthedRequest).adminSession!;
    const source = store.articles.find((a) => a.id === req.params.id);
    if (!source) return res.status(404).json({ error: 'Article not found' });
    const now = new Date().toISOString();
    const copy: Article = {
      ...structuredClone(source),
      id: `art-${Date.now()}`,
      slug: `${source.slug}-copy-${Date.now().toString().slice(-4)}`,
      titleEn: `${source.titleEn} (Copy)`,
      authorId: session.userId,
      status: 'draft',
      views: 0,
      createdAt: now,
      updatedAt: now,
    };
    store.articles.unshift(copy);
    recordAudit(session.email, 'ARTICLE_DUPLICATED', 'article', copy.id, `Duplicated ${source.titleEn}`);
    res.status(201).json({ data: copy });
  });

  app.delete('/api/v1/admin/articles/:id', requirePermission('articles.delete'), (req, res) => {
    const session = (req as AuthedRequest).adminSession!;
    const idx = store.articles.findIndex((a) => a.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Article not found' });
    const [removed] = store.articles.splice(idx, 1);
    recordAudit(session.email, 'ARTICLE_DELETED', 'article', removed.id, `Deleted: ${removed.titleEn}`);
    res.json({ ok: true });
  });

  // Categories CRUD
  app.post('/api/v1/admin/categories', requirePermission('categories.manage'), (req, res) => {
    const actor = (req as AuthedRequest).adminSession!.email;
    const { nameEn, nameHi, descriptionEn, descriptionHi, isRegional, parentSlug } = req.body || {};
    if (typeof nameEn !== 'string' || nameEn.trim().length < 2) {
      return res.status(400).json({ error: 'Category English name is required.' });
    }
    const slug = generateSlug(nameEn);
    if (store.categories.some((c) => c.slug === slug)) {
      return res.status(409).json({ error: 'Category slug already exists.' });
    }
    const category: Category = {
      id: `cat-${Date.now()}`,
      slug,
      nameEn: nameEn.trim().slice(0, 80),
      nameHi: (typeof nameHi === 'string' && nameHi.trim() ? nameHi : nameEn).trim().slice(0, 80),
      parentSlug: typeof parentSlug === 'string' && parentSlug ? parentSlug : undefined,
      descriptionEn: String(descriptionEn || '').slice(0, 320),
      descriptionHi: String(descriptionHi || '').slice(0, 320),
      isRegional: Boolean(isRegional),
      commentsEnabled: true,
      active: true,
      order: store.categories.length + 1,
    };
    store.categories.push(category);
    recordAudit(actor, 'CATEGORY_CREATED', 'category', category.id, `Created category: ${category.nameEn}`);
    res.status(201).json({ data: category });
  });

  app.put('/api/v1/admin/categories/:id', requirePermission('categories.manage'), (req, res) => {
    const actor = (req as AuthedRequest).adminSession!.email;
    const category = store.categories.find((c) => c.id === req.params.id);
    if (!category) return res.status(404).json({ error: 'Category not found' });
    const { nameEn, nameHi, descriptionEn, descriptionHi, isRegional, commentsEnabled, active, order } = req.body || {};
    if (typeof nameEn === 'string' && nameEn.trim().length >= 2) {
      category.nameEn = nameEn.trim().slice(0, 80);
    }
    if (typeof nameHi === 'string' && nameHi.trim().length >= 1) {
      category.nameHi = nameHi.trim().slice(0, 80);
    }
    if (typeof descriptionEn === 'string') category.descriptionEn = descriptionEn.trim().slice(0, 320);
    if (typeof descriptionHi === 'string') category.descriptionHi = descriptionHi.trim().slice(0, 320);
    if (typeof isRegional === 'boolean') category.isRegional = isRegional;
    if (typeof commentsEnabled === 'boolean') category.commentsEnabled = commentsEnabled;
    if (typeof active === 'boolean') category.active = active;
    if (typeof order === 'number' && Number.isFinite(order)) category.order = Math.max(0, Math.min(500, order));
    recordAudit(
      actor,
      'CATEGORY_UPDATED',
      'category',
      category.id,
      `Updated category: ${category.nameEn} (${category.active === false ? 'on hold' : 'active'})`
    );
    broadcastEvent('catalog_updated', { categoryId: category.id });
    res.json({ data: category });
  });

  app.delete('/api/v1/admin/categories/:id', requirePermission('categories.manage'), (req, res) => {
    const actor = (req as AuthedRequest).adminSession!.email;
    const idx = store.categories.findIndex((c) => c.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Category not found' });
    const [removed] = store.categories.splice(idx, 1);
    recordAudit(actor, 'CATEGORY_DELETED', 'category', removed.id, `Deleted category: ${removed.nameEn}`);
    res.json({ ok: true });
  });

  // Breaking News CRUD + SSE Broadcast
  app.post('/api/v1/admin/breaking', requirePermission('breaking.manage'), (req, res) => {
    const actor = (req as AuthedRequest).adminSession!.email;
    const { headlineEn, headlineHi, articleSlug, categorySlug, priority, expiresInHours } = req.body || {};
    if (typeof headlineEn !== 'string' || headlineEn.trim().length < 4) {
      return res.status(400).json({ error: 'Breaking headline is required.' });
    }
    const hours = Math.min(168, Math.max(1, Number(expiresInHours || 24)));
    const item: BreakingNewsItem = {
      id: `brk-${Date.now()}`,
      headlineEn: headlineEn.trim().slice(0, 220),
      headlineHi: (typeof headlineHi === 'string' && headlineHi.trim() ? headlineHi : headlineEn).trim().slice(0, 220),
      articleSlug: typeof articleSlug === 'string' && articleSlug ? articleSlug : undefined,
      categorySlug: typeof categorySlug === 'string' && categorySlug ? categorySlug : 'india-news',
      priority: Math.min(100, Math.max(1, Number(priority || 1))),
      active: true,
      expiresAt: new Date(Date.now() + hours * 3600_000).toISOString(),
      createdAt: new Date().toISOString(),
    };
    store.breakingNews.unshift(item);
    recordAudit(actor, 'BREAKING_CREATED', 'breaking_news', item.id, `Added breaking alert: ${item.headlineEn}`);
    broadcastEvent('breaking_news', getActiveBreakingNews(store.breakingNews));
    res.status(201).json({ data: item });
  });

  app.put('/api/v1/admin/breaking/:id', requirePermission('breaking.manage'), (req, res) => {
    const actor = (req as AuthedRequest).adminSession!.email;
    const item = store.breakingNews.find((b) => b.id === req.params.id);
    if (!item) return res.status(404).json({ error: 'Breaking item not found' });
    const body = req.body || {};
    if (typeof body.headlineEn === 'string' && body.headlineEn.trim().length >= 4) {
      item.headlineEn = body.headlineEn.trim().slice(0, 220);
    }
    if (typeof body.headlineHi === 'string' && body.headlineHi.trim()) {
      item.headlineHi = body.headlineHi.trim().slice(0, 220);
    }
    if (typeof body.articleSlug === 'string') {
      item.articleSlug = body.articleSlug.trim() || undefined;
    }
    if (typeof body.categorySlug === 'string' && body.categorySlug) {
      item.categorySlug = body.categorySlug.slice(0, 80);
    }
    if (typeof body.active === 'boolean') item.active = body.active;
    if (typeof body.priority === 'number' && Number.isFinite(body.priority)) {
      item.priority = Math.min(100, Math.max(1, body.priority));
    }
    if (typeof body.expiresInHours === 'number' && Number.isFinite(body.expiresInHours) && body.expiresInHours > 0) {
      const hours = Math.min(168, Math.max(1, body.expiresInHours));
      item.expiresAt = new Date(Date.now() + hours * 3600_000).toISOString();
    }
    recordAudit(
      actor,
      'BREAKING_UPDATED',
      'breaking_news',
      item.id,
      `Updated breaking alert (${item.active ? 'active' : 'on hold'}): ${item.headlineEn}`
    );
    broadcastEvent('breaking_news', getActiveBreakingNews(store.breakingNews));
    res.json({ data: item });
  });

  app.delete('/api/v1/admin/breaking/:id', requirePermission('breaking.manage'), (req, res) => {
    const actor = (req as AuthedRequest).adminSession!.email;
    const idx = store.breakingNews.findIndex((b) => b.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Breaking item not found' });
    const [removed] = store.breakingNews.splice(idx, 1);
    recordAudit(actor, 'BREAKING_DELETED', 'breaking_news', removed.id, `Deleted breaking alert: ${removed.headlineEn}`);
    broadcastEvent('breaking_news', getActiveBreakingNews(store.breakingNews));
    res.json({ ok: true });
  });

  // Live Blog CRUD + SSE Broadcast
  app.post('/api/v1/admin/live', requirePermission('live_blog.manage'), (req, res) => {
    const actor = (req as AuthedRequest).adminSession!.email;
    const { titleEn, titleHi, summaryEn, summaryHi, categorySlug, featuredImage } = req.body || {};
    if (typeof titleEn !== 'string' || titleEn.trim().length < 4) {
      return res.status(400).json({ error: 'Live event title is required.' });
    }
    const now = new Date().toISOString();
    const event: LiveEvent = {
      id: `live-${Date.now()}`,
      slug: generateSlug(titleEn, String(Date.now()).slice(-4)),
      titleEn: titleEn.trim().slice(0, 220),
      titleHi: (typeof titleHi === 'string' && titleHi.trim() ? titleHi : titleEn).trim().slice(0, 220),
      summaryEn: String(summaryEn || '').slice(0, 500),
      summaryHi: String(summaryHi || summaryEn || '').slice(0, 500),
      status: 'live',
      categorySlug: typeof categorySlug === 'string' && categorySlug ? categorySlug : 'india-news',
      featuredImage: sanitizeSafeUrl(featuredImage) !== '#' ? sanitizeSafeUrl(featuredImage) : store.media[0]?.url || '',
      startedAt: now,
      updatedAt: now,
      updates: [],
    };
    store.liveEvents.unshift(event);
    recordAudit(actor, 'LIVE_EVENT_CREATED', 'live_event', event.id, `Started live coverage: ${event.titleEn}`);
    broadcastEvent('live_update', { eventId: event.id, slug: event.slug });
    res.status(201).json({ data: event });
  });

  app.put('/api/v1/admin/live/:id', requirePermission('live_blog.manage'), (req, res) => {
    const actor = (req as AuthedRequest).adminSession!.email;
    const event = store.liveEvents.find((e) => e.id === req.params.id);
    if (!event) return res.status(404).json({ error: 'Live event not found' });
    const body = req.body || {};
    if (typeof body.titleEn === 'string' && body.titleEn.trim().length >= 4) {
      event.titleEn = body.titleEn.trim().slice(0, 220);
    }
    if (typeof body.titleHi === 'string' && body.titleHi.trim()) {
      event.titleHi = body.titleHi.trim().slice(0, 220);
    }
    if (typeof body.summaryEn === 'string') event.summaryEn = body.summaryEn.slice(0, 500);
    if (typeof body.summaryHi === 'string') event.summaryHi = body.summaryHi.slice(0, 500);
    if (typeof body.categorySlug === 'string' && body.categorySlug) event.categorySlug = body.categorySlug.slice(0, 80);
    if (body.status === 'live' || body.status === 'on_hold' || body.status === 'completed') {
      event.status = body.status;
    }
    event.updatedAt = new Date().toISOString();
    recordAudit(actor, 'LIVE_EVENT_UPDATED', 'live_event', event.id, `Updated live event (${event.status}): ${event.titleEn}`);
    broadcastEvent('live_update', { eventId: event.id, slug: event.slug, status: event.status });
    res.json({ data: event });
  });

  app.delete('/api/v1/admin/live/:id', requirePermission('live_blog.manage'), (req, res) => {
    const actor = (req as AuthedRequest).adminSession!.email;
    const idx = store.liveEvents.findIndex((e) => e.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Live event not found' });
    const [removed] = store.liveEvents.splice(idx, 1);
    recordAudit(actor, 'LIVE_EVENT_DELETED', 'live_event', removed.id, `Deleted live coverage event: ${removed.titleEn}`);
    broadcastEvent('live_update', { deletedEventId: removed.id });
    res.json({ ok: true });
  });

  app.post('/api/v1/admin/live/:id/updates', requirePermission('live_blog.manage'), (req, res) => {
    const actor = (req as AuthedRequest).adminSession!.email;
    const event = store.liveEvents.find((e) => e.id === req.params.id);
    if (!event) return res.status(404).json({ error: 'Live event not found' });
    const { headlineEn, headlineHi, bodyEn, bodyHi, isKeyUpdate, authorName } = req.body || {};
    if (typeof headlineEn !== 'string' || headlineEn.trim().length < 3) {
      return res.status(400).json({ error: 'Live update headline is required.' });
    }
    const now = new Date().toISOString();
    const update: LiveUpdate = {
      id: `upd-${Date.now()}`,
      eventId: event.id,
      headlineEn: headlineEn.trim().slice(0, 220),
      headlineHi: (typeof headlineHi === 'string' && headlineHi.trim() ? headlineHi : headlineEn).trim().slice(0, 220),
      bodyEn: String(bodyEn || '').trim().slice(0, 4000),
      bodyHi: String(bodyHi || bodyEn || '').trim().slice(0, 4000),
      isKeyUpdate: Boolean(isKeyUpdate),
      onHold: false,
      authorName: String(authorName || 'Live Desk').slice(0, 100),
      createdAt: now,
    };
    event.updates.unshift(update);
    event.updatedAt = now;
    recordAudit(actor, 'LIVE_UPDATE_ADDED', 'live_event', event.id, `Added live update: ${update.headlineEn}`);
    broadcastEvent('live_update', { eventId: event.id, slug: event.slug, update });
    res.status(201).json({ data: update });
  });

  app.put('/api/v1/admin/live/:id/updates/:updateId', requirePermission('live_blog.manage'), (req, res) => {
    const actor = (req as AuthedRequest).adminSession!.email;
    const event = store.liveEvents.find((e) => e.id === req.params.id);
    if (!event) return res.status(404).json({ error: 'Live event not found' });
    const update = event.updates.find((u) => u.id === req.params.updateId);
    if (!update) return res.status(404).json({ error: 'Live update entry not found' });
    const body = req.body || {};
    if (typeof body.headlineEn === 'string' && body.headlineEn.trim().length >= 3) {
      update.headlineEn = body.headlineEn.trim().slice(0, 220);
    }
    if (typeof body.headlineHi === 'string' && body.headlineHi.trim()) {
      update.headlineHi = body.headlineHi.trim().slice(0, 220);
    }
    if (typeof body.bodyEn === 'string') update.bodyEn = body.bodyEn.trim().slice(0, 4000);
    if (typeof body.bodyHi === 'string') update.bodyHi = body.bodyHi.trim().slice(0, 4000);
    if (typeof body.isKeyUpdate === 'boolean') update.isKeyUpdate = body.isKeyUpdate;
    if (typeof body.onHold === 'boolean') update.onHold = body.onHold;
    event.updatedAt = new Date().toISOString();
    recordAudit(
      actor,
      'LIVE_UPDATE_UPDATED',
      'live_update',
      update.id,
      `Updated live dispatch (${update.onHold ? 'on hold' : 'active'}): ${update.headlineEn}`
    );
    broadcastEvent('live_update', { eventId: event.id, slug: event.slug, updateId: update.id });
    res.json({ data: update });
  });

  app.delete('/api/v1/admin/live/:id/updates/:updateId', requirePermission('live_blog.manage'), (req, res) => {
    const actor = (req as AuthedRequest).adminSession!.email;
    const event = store.liveEvents.find((e) => e.id === req.params.id);
    if (!event) return res.status(404).json({ error: 'Live event not found' });
    const idx = event.updates.findIndex((u) => u.id === req.params.updateId);
    if (idx === -1) return res.status(404).json({ error: 'Live update entry not found' });
    const [removed] = event.updates.splice(idx, 1);
    event.updatedAt = new Date().toISOString();
    recordAudit(actor, 'LIVE_UPDATE_DELETED', 'live_update', removed.id, `Deleted live dispatch: ${removed.headlineEn}`);
    broadcastEvent('live_update', { eventId: event.id, deletedUpdateId: removed.id });
    res.json({ ok: true });
  });

  // Comments Moderation (Edit, Update, Hold, Approve, Reject, Delete)
  const handleUpdateComment = (req: Request, res: Response) => {
    const actor = (req as AuthedRequest).adminSession!.email;
    const comment = store.comments.find((c) => c.id === req.params.id);
    if (!comment) return res.status(404).json({ error: 'Comment not found' });
    const body = req.body || {};
    if (['approved', 'pending', 'on_hold', 'rejected', 'reported'].includes(body.status)) {
      comment.status = body.status;
    }
    if (typeof body.content === 'string' && body.content.trim().length >= 2) {
      comment.content = body.content.trim().slice(0, 1500);
    }
    if (typeof body.userName === 'string' && body.userName.trim().length >= 2) {
      comment.userName = body.userName.trim().slice(0, 100);
    }
    recordAudit(actor, 'COMMENT_UPDATED', 'comment', comment.id, `Updated comment (${comment.status}) by ${comment.userName}`);
    res.json({ data: comment });
  };
  app.patch('/api/v1/admin/comments/:id', requirePermission('comments.moderate'), handleUpdateComment);
  app.put('/api/v1/admin/comments/:id', requirePermission('comments.moderate'), handleUpdateComment);

  app.delete('/api/v1/admin/comments/:id', requirePermission('comments.moderate'), (req, res) => {
    const actor = (req as AuthedRequest).adminSession!.email;
    const idx = store.comments.findIndex((c) => c.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Comment not found' });
    const [removed] = store.comments.splice(idx, 1);
    recordAudit(actor, 'COMMENT_DELETED', 'comment', removed.id, `Deleted comment by ${removed.userName}`);
    res.json({ ok: true });
  });

  // Videos & Galleries
  app.post('/api/v1/admin/videos', requirePermission('videos.manage'), (req, res) => {
    const actor = (req as AuthedRequest).adminSession!.email;
    const { titleEn, titleHi, descriptionEn, categorySlug, youtubeId, durationSeconds, isShort, thumbnailUrl } = req.body || {};
    if (typeof titleEn !== 'string' || titleEn.trim().length < 3) {
      return res.status(400).json({ error: 'Video title is required.' });
    }
    const video: VideoItem = {
      id: `vid-${Date.now()}`,
      slug: generateSlug(titleEn, String(Date.now()).slice(-4)),
      titleEn: titleEn.trim().slice(0, 220),
      titleHi: (typeof titleHi === 'string' && titleHi.trim() ? titleHi : titleEn).trim().slice(0, 220),
      descriptionEn: String(descriptionEn || '').slice(0, 1000),
      descriptionHi: String(descriptionEn || '').slice(0, 1000),
      categorySlug: typeof categorySlug === 'string' && categorySlug ? categorySlug : 'video-news',
      playlist: isShort ? 'News Reels' : 'Ground Reports',
      thumbnailUrl: sanitizeSafeUrl(thumbnailUrl) !== '#' ? sanitizeSafeUrl(thumbnailUrl) : store.media[0]?.url || '',
      youtubeId: typeof youtubeId === 'string' ? youtubeId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) : 'jfKfPfyJRdk',
      durationSeconds: Math.max(10, Number(durationSeconds || 180)),
      isShort: Boolean(isShort),
      active: true,
      views: 0,
      publishedAt: new Date().toISOString(),
    };
    store.videos.unshift(video);
    recordAudit(actor, 'VIDEO_CREATED', 'video', video.id, `Added video: ${video.titleEn}`);
    res.status(201).json({ data: video });
  });

  app.put('/api/v1/admin/videos/:id', requirePermission('videos.manage'), (req, res) => {
    const actor = (req as AuthedRequest).adminSession!.email;
    const video = store.videos.find((v) => v.id === req.params.id);
    if (!video) return res.status(404).json({ error: 'Video not found' });
    const body = req.body || {};
    if (typeof body.titleEn === 'string' && body.titleEn.trim().length >= 3) {
      video.titleEn = body.titleEn.trim().slice(0, 220);
    }
    if (typeof body.titleHi === 'string' && body.titleHi.trim()) {
      video.titleHi = body.titleHi.trim().slice(0, 220);
    }
    if (typeof body.descriptionEn === 'string') video.descriptionEn = body.descriptionEn.slice(0, 1000);
    if (typeof body.categorySlug === 'string' && body.categorySlug) video.categorySlug = body.categorySlug.slice(0, 80);
    if (typeof body.youtubeId === 'string' && body.youtubeId.trim()) {
      video.youtubeId = body.youtubeId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
    }
    if (typeof body.durationSeconds === 'number' && Number.isFinite(body.durationSeconds)) {
      video.durationSeconds = Math.max(10, Math.min(36000, body.durationSeconds));
    }
    if (typeof body.isShort === 'boolean') {
      video.isShort = body.isShort;
      video.playlist = body.isShort ? 'News Reels' : 'Ground Reports';
    }
    if (typeof body.active === 'boolean') video.active = body.active;
    if (typeof body.thumbnailUrl === 'string' && sanitizeSafeUrl(body.thumbnailUrl) !== '#') {
      video.thumbnailUrl = sanitizeSafeUrl(body.thumbnailUrl);
    }
    recordAudit(
      actor,
      'VIDEO_UPDATED',
      'video',
      video.id,
      `Updated video (${video.active === false ? 'on hold' : 'active'}): ${video.titleEn}`
    );
    broadcastEvent('catalog_updated', { videoId: video.id });
    res.json({ data: video });
  });

  app.delete('/api/v1/admin/videos/:id', requirePermission('videos.manage'), (req, res) => {
    const actor = (req as AuthedRequest).adminSession!.email;
    const idx = store.videos.findIndex((v) => v.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Video not found' });
    const [removed] = store.videos.splice(idx, 1);
    recordAudit(actor, 'VIDEO_DELETED', 'video', removed.id, `Deleted video: ${removed.titleEn}`);
    res.json({ ok: true });
  });

  // Advertisements CRUD (Supports Text/Native, Image Banner, and Sandboxed Custom Ad Code)
  app.post('/api/v1/admin/ads', requirePermission('ads.manage'), (req, res) => {
    const actor = (req as AuthedRequest).adminSession!.email;
    const body = req.body || {};
    if (typeof body.name !== 'string' || body.name.trim().length < 2) {
      return res.status(400).json({ error: 'Ad unit name is required.' });
    }
    const placement: Advertisement['placement'] = [
      'header',
      'sidebar',
      'in_article',
      'homepage',
      'video',
      'footer',
      'mobile_sticky',
    ].includes(body.placement)
      ? body.placement
      : 'sidebar';
    const creativeType = normalizeAdCreativeType(body.creativeType);
    const safeImageUrl = sanitizeAdImageUrl(body.imageUrl);
    const cleanAdCode = normalizeAdCode(body.adCode);
    const headlineEn = String(body.headlineEn || body.name).trim().slice(0, 180);

    const validation = validateAdCreativeInput({
      creativeType,
      headlineEn,
      imageUrl: safeImageUrl,
      adCode: cleanAdCode,
    });
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }

    const ad: Advertisement = {
      id: `ad-${Date.now()}`,
      name: body.name.trim().slice(0, 120),
      placement,
      provider: ['adsense', 'gam', 'direct'].includes(body.provider) ? body.provider : 'direct',
      creativeType,
      imageUrl: creativeType === 'image' ? safeImageUrl : safeImageUrl || undefined,
      imageAlt: String(body.imageAlt || headlineEn || body.name).trim().slice(0, 180),
      adCode: creativeType === 'code' ? cleanAdCode : cleanAdCode || undefined,
      codeHeight: normalizeAdCodeHeight(body.codeHeight, placement),
      headlineEn: headlineEn || body.name.trim().slice(0, 180),
      headlineHi: String(body.headlineHi || headlineEn || body.name).trim().slice(0, 180),
      bodyEn: String(body.bodyEn || '').trim().slice(0, 300),
      bodyHi: String(body.bodyHi || body.bodyEn || '').trim().slice(0, 300),
      ctaEn: String(body.ctaEn || 'Learn More').trim().slice(0, 40),
      ctaHi: String(body.ctaHi || 'जानें').trim().slice(0, 40),
      targetUrl: sanitizeSafeUrl(body.targetUrl),
      slotCode: String(body.slotCode || `SLOT-${Date.now().toString().slice(-4)}`).trim().slice(0, 40),
      active: body.active !== false,
      impressions: 0,
      clicks: 0,
    };
    store.ads.unshift(ad);
    recordAudit(
      actor,
      'AD_CREATED',
      'advertisement',
      ad.id,
      `Created ${ad.creativeType} ad placement: ${ad.name}`
    );
    broadcastEvent('catalog_updated', { updatedAt: new Date().toISOString() });
    res.status(201).json({ data: ad });
  });

  app.put('/api/v1/admin/ads/:id', requirePermission('ads.manage'), (req, res) => {
    const actor = (req as AuthedRequest).adminSession!.email;
    const ad = store.ads.find((a) => a.id === req.params.id);
    if (!ad) return res.status(404).json({ error: 'Ad not found' });
    const body = req.body || {};

    const nextPlacement: Advertisement['placement'] = [
      'header',
      'sidebar',
      'in_article',
      'homepage',
      'video',
      'footer',
      'mobile_sticky',
    ].includes(body.placement)
      ? body.placement
      : ad.placement;

    const hasCreativeUpdate =
      body.creativeType !== undefined ||
      body.imageUrl !== undefined ||
      body.adCode !== undefined;

    if (hasCreativeUpdate) {
      const nextCreativeType = body.creativeType !== undefined
        ? normalizeAdCreativeType(body.creativeType)
        : ad.creativeType || 'text';
      const nextImageUrl = body.imageUrl !== undefined
        ? sanitizeAdImageUrl(body.imageUrl)
        : ad.imageUrl || '';
      const nextAdCode = body.adCode !== undefined
        ? normalizeAdCode(body.adCode)
        : ad.adCode || '';
      const nextHeadlineEn =
        typeof body.headlineEn === 'string' && body.headlineEn.trim()
          ? body.headlineEn.trim().slice(0, 180)
          : ad.headlineEn;

      const validation = validateAdCreativeInput({
        creativeType: nextCreativeType,
        headlineEn: nextHeadlineEn,
        imageUrl: nextImageUrl,
        adCode: nextAdCode,
      });
      if (!validation.valid) {
        return res.status(400).json({ error: validation.error });
      }

      ad.creativeType = nextCreativeType;
      ad.imageUrl = nextImageUrl || undefined;
      ad.adCode = nextAdCode || undefined;
    }

    if (typeof body.name === 'string' && body.name.trim().length >= 2) ad.name = body.name.trim().slice(0, 120);
    if (typeof body.active === 'boolean') ad.active = body.active;
    if (typeof body.headlineEn === 'string' && body.headlineEn.trim()) ad.headlineEn = body.headlineEn.trim().slice(0, 180);
    if (typeof body.headlineHi === 'string' && body.headlineHi.trim()) ad.headlineHi = body.headlineHi.trim().slice(0, 180);
    if (typeof body.bodyEn === 'string') ad.bodyEn = body.bodyEn.trim().slice(0, 300);
    if (typeof body.bodyHi === 'string') ad.bodyHi = body.bodyHi.trim().slice(0, 300);
    if (typeof body.ctaEn === 'string' && body.ctaEn.trim()) ad.ctaEn = body.ctaEn.trim().slice(0, 40);
    if (typeof body.ctaHi === 'string' && body.ctaHi.trim()) ad.ctaHi = body.ctaHi.trim().slice(0, 40);
    if (typeof body.imageAlt === 'string') ad.imageAlt = body.imageAlt.trim().slice(0, 180);
    if (typeof body.slotCode === 'string' && body.slotCode.trim()) ad.slotCode = body.slotCode.trim().slice(0, 40);
    if (body.codeHeight !== undefined) ad.codeHeight = normalizeAdCodeHeight(body.codeHeight, nextPlacement);
    ad.placement = nextPlacement;
    if (['adsense', 'gam', 'direct'].includes(body.provider)) {
      ad.provider = body.provider;
    }
    if (typeof body.targetUrl === 'string' && sanitizeSafeUrl(body.targetUrl) !== '#') {
      ad.targetUrl = sanitizeSafeUrl(body.targetUrl);
    }
    recordAudit(
      actor,
      'AD_UPDATED',
      'advertisement',
      ad.id,
      `Updated ${ad.creativeType || 'text'} ad (${ad.active ? 'active' : 'on hold'}): ${ad.name}`
    );
    broadcastEvent('catalog_updated', { updatedAt: new Date().toISOString() });
    res.json({ data: ad });
  });

  app.delete('/api/v1/admin/ads/:id', requirePermission('ads.manage'), (req, res) => {
    const actor = (req as AuthedRequest).adminSession!.email;
    const idx = store.ads.findIndex((a) => a.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Ad not found' });
    const [removed] = store.ads.splice(idx, 1);
    recordAudit(actor, 'AD_DELETED', 'advertisement', removed.id, `Deleted ad placement: ${removed.name}`);
    broadcastEvent('catalog_updated', { updatedAt: new Date().toISOString() });
    res.json({ ok: true });
  });

  // Media Library CRUD
  app.post('/api/v1/admin/media', requirePermission('media.manage'), (req, res) => {
    const actor = (req as AuthedRequest).adminSession!.email;
    const { title, url, folder, altEn, captionEn, credit, mimeType } = req.body || {};
    const safeUrl = sanitizeSafeUrl(url);
    if (safeUrl === '#') {
      return res.status(400).json({ error: 'A valid relative or HTTPS media URL is required.' });
    }
    const allowedMime = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
    const resolvedMime = allowedMime.includes(mimeType) ? mimeType : 'image/jpeg';
    const item: MediaAsset = {
      id: `med-${Date.now()}`,
      title: String(title || 'Newsroom Asset').slice(0, 120),
      url: safeUrl,
      folder: String(folder || 'general').slice(0, 40),
      mimeType: resolvedMime,
      altEn: String(altEn || title || 'Editorial photo').slice(0, 200),
      altHi: String(altEn || title || 'संपादकीय तस्वीर').slice(0, 200),
      captionEn: String(captionEn || '').slice(0, 240),
      captionHi: String(captionEn || '').slice(0, 240),
      credit: String(credit || 'Samachar Setu').slice(0, 100),
      width: 1200,
      height: 800,
      active: true,
      createdAt: new Date().toISOString(),
    };
    store.media.unshift(item);
    recordAudit(actor, 'MEDIA_CREATED', 'media', item.id, `Registered media asset: ${item.title}`);
    res.status(201).json({ data: item });
  });

  app.put('/api/v1/admin/media/:id', requirePermission('media.manage'), (req, res) => {
    const actor = (req as AuthedRequest).adminSession!.email;
    const item = store.media.find((m) => m.id === req.params.id);
    if (!item) return res.status(404).json({ error: 'Media asset not found' });
    const body = req.body || {};
    if (typeof body.title === 'string' && body.title.trim()) item.title = body.title.trim().slice(0, 120);
    if (typeof body.url === 'string' && sanitizeSafeUrl(body.url) !== '#') item.url = sanitizeSafeUrl(body.url);
    if (typeof body.folder === 'string' && body.folder.trim()) item.folder = body.folder.trim().slice(0, 40);
    if (typeof body.credit === 'string') item.credit = body.credit.trim().slice(0, 100);
    if (typeof body.altEn === 'string') item.altEn = body.altEn.trim().slice(0, 200);
    if (typeof body.captionEn === 'string') item.captionEn = body.captionEn.trim().slice(0, 240);
    if (typeof body.active === 'boolean') item.active = body.active;
    recordAudit(
      actor,
      'MEDIA_UPDATED',
      'media',
      item.id,
      `Updated media asset (${item.active === false ? 'on hold' : 'active'}): ${item.title}`
    );
    res.json({ data: item });
  });

  app.delete('/api/v1/admin/media/:id', requirePermission('media.manage'), (req, res) => {
    const actor = (req as AuthedRequest).adminSession!.email;
    const idx = store.media.findIndex((m) => m.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Media asset not found' });
    const [removed] = store.media.splice(idx, 1);
    recordAudit(actor, 'MEDIA_DELETED', 'media', removed.id, `Deleted media asset: ${removed.title}`);
    res.json({ ok: true });
  });

  // Redirects CRUD
  app.post('/api/v1/admin/redirects', requirePermission('seo.manage'), (req, res) => {
    const actor = (req as AuthedRequest).adminSession!.email;
    const { fromPath, toPath, statusCode } = req.body || {};
    if (typeof fromPath !== 'string' || !fromPath.startsWith('/') || typeof toPath !== 'string' || !toPath.startsWith('/')) {
      return res.status(400).json({ error: 'Both fromPath and toPath must start with /' });
    }
    const rule: RedirectRule = {
      id: `red-${Date.now()}`,
      fromPath: fromPath.trim().slice(0, 240),
      toPath: toPath.trim().slice(0, 240),
      statusCode: statusCode === 302 ? 302 : 301,
      active: true,
      createdAt: new Date().toISOString(),
    };
    store.redirects.unshift(rule);
    recordAudit(actor, 'REDIRECT_CREATED', 'redirect', rule.id, `Added redirect ${rule.fromPath} -> ${rule.toPath}`);
    res.status(201).json({ data: rule });
  });

  app.put('/api/v1/admin/redirects/:id', requirePermission('seo.manage'), (req, res) => {
    const actor = (req as AuthedRequest).adminSession!.email;
    const rule = store.redirects.find((r) => r.id === req.params.id);
    if (!rule) return res.status(404).json({ error: 'Redirect not found' });
    const body = req.body || {};
    if (typeof body.fromPath === 'string') {
      if (!body.fromPath.startsWith('/')) return res.status(400).json({ error: 'fromPath must start with /' });
      rule.fromPath = body.fromPath.trim().slice(0, 240);
    }
    if (typeof body.toPath === 'string') {
      if (!body.toPath.startsWith('/')) return res.status(400).json({ error: 'toPath must start with /' });
      rule.toPath = body.toPath.trim().slice(0, 240);
    }
    if (body.statusCode === 301 || body.statusCode === 302) rule.statusCode = body.statusCode;
    if (typeof body.active === 'boolean') rule.active = body.active;
    recordAudit(
      actor,
      'REDIRECT_UPDATED',
      'redirect',
      rule.id,
      `Updated redirect (${rule.active === false ? 'on hold' : 'active'}): ${rule.fromPath}`
    );
    res.json({ data: rule });
  });

  app.delete('/api/v1/admin/redirects/:id', requirePermission('seo.manage'), (req, res) => {
    const actor = (req as AuthedRequest).adminSession!.email;
    const idx = store.redirects.findIndex((r) => r.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Redirect not found' });
    const [removed] = store.redirects.splice(idx, 1);
    recordAudit(actor, 'REDIRECT_DELETED', 'redirect', removed.id, `Deleted redirect ${removed.fromPath}`);
    res.json({ ok: true });
  });

  // Site Settings & Homepage Builder
  app.put('/api/v1/admin/settings', requirePermission('settings.manage', 'homepage.manage'), (req, res) => {
    const session = (req as AuthedRequest).adminSession!;
    const actor = session.email;
    const canEditSettings = session.permissions.includes('settings.manage');
    const canEditHomepage = session.permissions.includes('homepage.manage');
    const body = req.body || {};

    if (canEditSettings) {
      if (typeof body.brandNameEn === 'string' && body.brandNameEn.trim()) {
        store.settings.brandNameEn = body.brandNameEn.trim().slice(0, 80);
      }
      if (typeof body.brandNameHi === 'string' && body.brandNameHi.trim()) {
        store.settings.brandNameHi = body.brandNameHi.trim().slice(0, 80);
      }
      if (typeof body.taglineEn === 'string') store.settings.taglineEn = body.taglineEn.trim().slice(0, 160);
      if (typeof body.taglineHi === 'string') store.settings.taglineHi = body.taglineHi.trim().slice(0, 160);
      if (typeof body.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.accentColor)) {
        store.settings.accentColor = body.accentColor;
      }
      if (typeof body.liveTvActive === 'boolean') store.settings.liveTvActive = body.liveTvActive;
      if (typeof body.liveTvTitleEn === 'string') store.settings.liveTvTitleEn = body.liveTvTitleEn.slice(0, 200);
      if (typeof body.liveTvTitleHi === 'string') store.settings.liveTvTitleHi = body.liveTvTitleHi.slice(0, 200);
      if (typeof body.liveTvStreamUrl === 'string' && sanitizeSafeUrl(body.liveTvStreamUrl) !== '#') {
        store.settings.liveTvStreamUrl = sanitizeSafeUrl(body.liveTvStreamUrl);
      }
    }
    if (canEditHomepage && Array.isArray(body.homepageSections)) {
      store.settings.homepageSections = body.homepageSections.slice(0, 20);
    }
    store.settings.updatedAt = new Date().toISOString();
    recordAudit(actor, 'SETTINGS_UPDATED', 'settings', 'global', `Updated site settings / homepage layout`);
    broadcastEvent('settings_updated', store.settings);
    res.json({ data: store.settings });
  });

  // --- Vite Dev Middleware / Production Static Assets ---
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Samachar Setu server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
