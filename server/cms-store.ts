import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_ACTIVITY_LOGS,
  DEFAULT_ARTICLES,
  DEFAULT_BREAKING_NEWS,
  DEFAULT_CATEGORIES,
  DEFAULT_CMS_USERS,
  DEFAULT_COMMENTS,
  DEFAULT_GALLERIES,
  DEFAULT_LIVE_EVENTS,
  DEFAULT_MEDIA_ASSETS,
  DEFAULT_REDIRECTS,
  DEFAULT_SITE_SETTINGS,
  DEFAULT_VIDEOS,
} from '../src/data/seedData.ts';
import type {
  ActivityLog,
  Article,
  BreakingNewsItem,
  Category,
  CmsUserAccess,
  CommentItem,
  GalleryItem,
  LiveEvent,
  MediaAsset,
  RedirectRule,
  SiteSettings,
  VideoItem,
} from '../src/types/news.ts';

export interface StoredHash {
  salt: string;
  derivedHex: string;
  claimedBy: string;
}

export interface CmsUserRecord extends CmsUserAccess {
  passcodeHash?: { salt: string; derivedHex: string };
}

export interface PersistedSessionRecord {
  token: string;
  userId: string;
  email: string;
  expiresAt: number;
}

export interface CmsStoreState {
  version: number;
  initializedAt: string;
  updatedAt: string;
  articles: Article[];
  categories: Category[];
  breakingNews: BreakingNewsItem[];
  liveEvents: LiveEvent[];
  videos: VideoItem[];
  galleries: GalleryItem[];
  comments: CommentItem[];
  media: MediaAsset[];
  redirects: RedirectRule[];
  activityLogs: ActivityLog[];
  settings: SiteSettings;
  cmsUsers: CmsUserRecord[];
  claimedAdminHash: StoredHash | null;
  sessions: PersistedSessionRecord[];
  searchQueries: Array<[string, number]>;
  pageViews: number;
}

export interface RuntimeCmsStore {
  version: number;
  initializedAt: string;
  updatedAt: string;
  articles: Article[];
  categories: Category[];
  breakingNews: BreakingNewsItem[];
  liveEvents: LiveEvent[];
  videos: VideoItem[];
  galleries: GalleryItem[];
  comments: CommentItem[];
  media: MediaAsset[];
  redirects: RedirectRule[];
  activityLogs: ActivityLog[];
  settings: SiteSettings;
  cmsUsers: CmsUserRecord[];
  claimedAdminHash: StoredHash | null;
  sessions: Map<string, { userId: string; email: string; expiresAt: number }>;
  searchQueries: Map<string, number>;
  pageViews: number;
}

const CMS_FILENAME = 'cms-store.json';
const MAX_ACTIVE_SESSIONS = 500;
const MAX_ACTIVITY_LOGS = 200;

export function resolveSafeStorePath(dataDir: string, filename: string): string {
  const absDir = path.resolve(dataDir);
  const resolved = path.resolve(absDir, filename);
  if (!resolved.startsWith(absDir + path.sep)) {
    throw new Error('Invalid storage path outside DATA_DIR.');
  }
  return resolved;
}

export function createSeedCmsStore(): RuntimeCmsStore {
  const now = new Date().toISOString();
  return {
    version: 1,
    initializedAt: now,
    updatedAt: now,
    articles: structuredClone(DEFAULT_ARTICLES),
    categories: structuredClone(DEFAULT_CATEGORIES),
    breakingNews: structuredClone(DEFAULT_BREAKING_NEWS),
    liveEvents: structuredClone(DEFAULT_LIVE_EVENTS),
    videos: structuredClone(DEFAULT_VIDEOS),
    galleries: structuredClone(DEFAULT_GALLERIES),
    comments: structuredClone(DEFAULT_COMMENTS),
    media: structuredClone(DEFAULT_MEDIA_ASSETS),
    redirects: structuredClone(DEFAULT_REDIRECTS),
    activityLogs: structuredClone(DEFAULT_ACTIVITY_LOGS),
    settings: structuredClone(DEFAULT_SITE_SETTINGS),
    cmsUsers: structuredClone(DEFAULT_CMS_USERS) as CmsUserRecord[],
    claimedAdminHash: null,
    sessions: new Map(),
    searchQueries: new Map<string, number>([
      ['Parliament Bill', 184],
      ['Railway Recruitment', 246],
      ['Vande Bharat Sleeper', 142],
      ['Pink Ball Test', 219],
      ['RBI UPI', 98],
    ]),
    pageViews: 148290,
  };
}

export function serializeCmsStore(store: RuntimeCmsStore): CmsStoreState {
  const nowMs = Date.now();
  const validSessions: PersistedSessionRecord[] = [];
  for (const [token, sess] of store.sessions.entries()) {
    if (sess.expiresAt > nowMs) {
      validSessions.push({
        token,
        userId: sess.userId,
        email: sess.email,
        expiresAt: sess.expiresAt,
      });
    }
  }
  // Keep only the newest bounded set of sessions
  const boundedSessions = validSessions
    .sort((a, b) => b.expiresAt - a.expiresAt)
    .slice(0, MAX_ACTIVE_SESSIONS);

  return {
    version: store.version || 1,
    initializedAt: store.initializedAt,
    updatedAt: new Date().toISOString(),
    articles: store.articles,
    categories: store.categories,
    breakingNews: store.breakingNews,
    liveEvents: store.liveEvents,
    videos: store.videos,
    galleries: store.galleries,
    comments: store.comments,
    media: store.media,
    redirects: store.redirects,
    activityLogs: store.activityLogs.slice(0, MAX_ACTIVITY_LOGS),
    settings: store.settings,
    cmsUsers: store.cmsUsers,
    claimedAdminHash: store.claimedAdminHash,
    sessions: boundedSessions,
    searchQueries: Array.from(store.searchQueries.entries()).slice(0, 500),
    pageViews: store.pageViews,
  };
}

export function hasPersistedAdminCredentials(dataDir: string): boolean {
  try {
    const filePath = resolveSafeStorePath(dataDir, CMS_FILENAME);
    if (!fs.existsSync(filePath)) return false;
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<CmsStoreState>;
    if (parsed.claimedAdminHash) return true;
    if (
      Array.isArray(parsed.cmsUsers) &&
      parsed.cmsUsers.some((u) => u && u.status === 'active' && Boolean(u.passcodeHash))
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Loads persisted CMS state from disk.
 * Never overwrites existing persisted collections with seedData.ts.
 * Only seeds initial data when cms-store.json does not yet exist.
 */
export function loadCmsStoreFromDisk(dataDir: string): {
  store: RuntimeCmsStore;
  loadedFromDisk: boolean;
} {
  const filePath = resolveSafeStorePath(dataDir, CMS_FILENAME);
  if (!fs.existsSync(filePath)) {
    const seeded = createSeedCmsStore();
    saveCmsStoreToDisk(seeded, dataDir);
    return { store: seeded, loadedFromDisk: false };
  }

  const raw = fs.readFileSync(filePath, 'utf8');
  const parsed = JSON.parse(raw) as Partial<CmsStoreState>;
  const defaults = createSeedCmsStore();
  const nowMs = Date.now();

  const sessions = new Map<string, { userId: string; email: string; expiresAt: number }>();
  if (Array.isArray(parsed.sessions)) {
    for (const s of parsed.sessions) {
      if (s && typeof s.token === 'string' && typeof s.userId === 'string' && s.expiresAt > nowMs) {
        sessions.set(s.token, {
          userId: s.userId,
          email: s.email,
          expiresAt: s.expiresAt,
        });
      }
    }
  }

  const searchQueries = new Map<string, number>();
  if (Array.isArray(parsed.searchQueries)) {
    for (const entry of parsed.searchQueries) {
      if (Array.isArray(entry) && typeof entry[0] === 'string' && typeof entry[1] === 'number') {
        searchQueries.set(entry[0], entry[1]);
      }
    }
  }

  const mergedSettings: SiteSettings = parsed.settings
    ? { ...defaults.settings, ...parsed.settings }
    : defaults.settings;

  let migratedBrand = false;
  if (mergedSettings.brandNameEn === 'Samachar Setu') {
    mergedSettings.brandNameEn = defaults.settings.brandNameEn;
    if (mergedSettings.brandNameHi === 'समाचार सेतु') {
      mergedSettings.brandNameHi = defaults.settings.brandNameHi;
    }
    if (mergedSettings.contactEmail === 'editorial@samacharsetu.in') {
      mergedSettings.contactEmail = defaults.settings.contactEmail;
    }
    if (mergedSettings.liveTvChannelName === 'Samachar Setu Live HD') {
      mergedSettings.liveTvChannelName = defaults.settings.liveTvChannelName;
    }
    if (mergedSettings.liveTvTitleEn?.includes('Samachar Setu')) {
      mergedSettings.liveTvTitleEn = mergedSettings.liveTvTitleEn
        .replace(/Samachar Setu 24x7/g, 'Livenow24x7.com')
        .replace(/Samachar Setu/g, 'Livenow24x7.com');
    }
    if (mergedSettings.liveTvTitleHi?.includes('समाचार सेतु')) {
      mergedSettings.liveTvTitleHi = mergedSettings.liveTvTitleHi
        .replace(/समाचार सेतु 24x7/g, 'Livenow24x7.com')
        .replace(/समाचार सेतु/g, 'Livenow24x7.com');
    }
    if (mergedSettings.socialLinks) {
      mergedSettings.socialLinks = {
        x: mergedSettings.socialLinks.x?.replace(/samacharsetu/g, 'livenow24x7'),
        facebook: mergedSettings.socialLinks.facebook?.replace(/samacharsetu/g, 'livenow24x7'),
        youtube: mergedSettings.socialLinks.youtube?.replace(/samacharsetu/g, 'livenow24x7'),
        whatsapp: mergedSettings.socialLinks.whatsapp?.replace(/samacharsetu/g, 'livenow24x7'),
      };
    }
    if (mergedSettings.navigationMenus?.topNetworkMenu) {
      mergedSettings.navigationMenus = {
        ...mergedSettings.navigationMenus,
        topNetworkMenu: mergedSettings.navigationMenus.topNetworkMenu.map((item) =>
          item.labelEn === 'Samachar Setu'
            ? {
                ...item,
                labelEn: 'Livenow24x7.com',
                labelHi: item.labelHi === 'समाचार सेतु' ? 'Livenow24x7.com' : item.labelHi,
              }
            : item
        ),
      };
    }
    migratedBrand = true;
  }

  const hydrated: RuntimeCmsStore = {
    version: typeof parsed.version === 'number' ? parsed.version : 1,
    initializedAt: typeof parsed.initializedAt === 'string' ? parsed.initializedAt : defaults.initializedAt,
    updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : defaults.updatedAt,
    articles: Array.isArray(parsed.articles) ? parsed.articles : defaults.articles,
    categories: Array.isArray(parsed.categories) ? parsed.categories : defaults.categories,
    breakingNews: Array.isArray(parsed.breakingNews) ? parsed.breakingNews : defaults.breakingNews,
    liveEvents: Array.isArray(parsed.liveEvents) ? parsed.liveEvents : defaults.liveEvents,
    videos: Array.isArray(parsed.videos) ? parsed.videos : defaults.videos,
    galleries: Array.isArray(parsed.galleries) ? parsed.galleries : defaults.galleries,
    comments: Array.isArray(parsed.comments) ? parsed.comments : defaults.comments,
    media: Array.isArray(parsed.media) ? parsed.media : defaults.media,
    redirects: Array.isArray(parsed.redirects) ? parsed.redirects : defaults.redirects,
    activityLogs: Array.isArray(parsed.activityLogs) ? parsed.activityLogs : defaults.activityLogs,
    settings: mergedSettings,
    cmsUsers: Array.isArray(parsed.cmsUsers) ? parsed.cmsUsers : defaults.cmsUsers,
    claimedAdminHash: parsed.claimedAdminHash ?? null,
    sessions,
    searchQueries,
    pageViews: typeof parsed.pageViews === 'number' ? parsed.pageViews : defaults.pageViews,
  };

  if (migratedBrand) {
    saveCmsStoreToDisk(hydrated, dataDir);
  }

  return { store: hydrated, loadedFromDisk: true };
}

/**
 * Atomically writes CMS state to disk using a unique temp file + rename.
 * Propagates filesystem errors instead of silently swallowing them.
 */
export function saveCmsStoreToDisk(store: RuntimeCmsStore, dataDir: string): void {
  const absDir = path.resolve(dataDir);
  fs.mkdirSync(absDir, { recursive: true, mode: 0o750 });
  const targetPath = resolveSafeStorePath(absDir, CMS_FILENAME);
  const nonce = crypto.randomBytes(6).toString('hex');
  const tmpPath = resolveSafeStorePath(absDir, `${CMS_FILENAME}.${process.pid}.${Date.now()}.${nonce}.tmp`);

  const payload = JSON.stringify(serializeCmsStore(store), null, 2);
  try {
    fs.writeFileSync(tmpPath, payload, { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, targetPath);
    store.updatedAt = new Date().toISOString();
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
    throw err;
  }
}

export function createCmsBackupSnapshot(store: RuntimeCmsStore, dataDir: string): string {
  const backupsDir = path.resolve(dataDir, 'backups');
  if (!backupsDir.startsWith(path.resolve(dataDir) + path.sep)) {
    throw new Error('Invalid backup directory.');
  }
  fs.mkdirSync(backupsDir, { recursive: true, mode: 0o750 });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = resolveSafeStorePath(backupsDir, `cms-backup-${stamp}.json`);
  fs.writeFileSync(backupPath, JSON.stringify(serializeCmsStore(store), null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  });
  return backupPath;
}

export function checkDataDirWritable(dataDir: string): { ok: boolean; error?: string } {
  try {
    const absDir = path.resolve(dataDir);
    fs.mkdirSync(absDir, { recursive: true, mode: 0o750 });
    const probeFile = resolveSafeStorePath(absDir, `.health-probe.${process.pid}.${Date.now()}.tmp`);
    fs.writeFileSync(probeFile, 'ok', { encoding: 'utf8', mode: 0o600 });
    fs.unlinkSync(probeFile);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Storage directory not writable' };
  }
}
