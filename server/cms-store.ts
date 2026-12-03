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
import {
  JsonStoreEngine,
  resolvePathInsideDir,
  type BackupVerificationResult,
  type StoreHealthStatus,
} from './json-store-engine.ts';
import type { HashedSessionRecord } from './session-security.ts';

export interface StoredHash {
  salt: string;
  derivedHex: string;
  claimedBy: string;
}

export interface CmsUserRecord extends CmsUserAccess {
  passcodeHash?: { salt: string; derivedHex: string };
}

export type PersistedSessionRecord = HashedSessionRecord;

export interface CmsStoreState {
  version: number;
  sessionEpoch: number;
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
  sessions: HashedSessionRecord[];
  searchQueries: Array<[string, number]>;
  pageViews: number;
}

export interface RuntimeCmsStore {
  version: number;
  sessionEpoch: number;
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
  sessions: HashedSessionRecord[];
  searchQueries: Map<string, number>;
  pageViews: number;
}

export interface LoadedCmsStoreResult {
  store: RuntimeCmsStore;
  engine: JsonStoreEngine<CmsStoreState>;
  loadedFromDisk: boolean;
  recoveredFromBackup: string | null;
  discardedLegacySessions: number;
  migratedBrand: boolean;
}

const CMS_FILENAME = 'cms-store.json';
const CMS_SCHEMA_VERSION = 2;
const MAX_ACTIVE_SESSIONS = 500;
const MAX_ACTIVITY_LOGS = 200;

export function resolveSafeStorePath(dataDir: string, filename: string): string {
  return resolvePathInsideDir(dataDir, filename);
}

export function validateCmsStorePayload(raw: unknown): raw is CmsStoreState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const rec = raw as Record<string, unknown>;
  // Must contain recognizable CMS fields (reject arbitrary JSON or truncated objects)
  if (!Array.isArray(rec.articles)) return false;
  if (!Array.isArray(rec.categories)) return false;
  if (!Array.isArray(rec.cmsUsers)) return false;
  if (!rec.settings || typeof rec.settings !== 'object' || Array.isArray(rec.settings)) return false;
  if (rec.breakingNews !== undefined && !Array.isArray(rec.breakingNews)) return false;
  if (rec.liveEvents !== undefined && !Array.isArray(rec.liveEvents)) return false;
  if (rec.comments !== undefined && !Array.isArray(rec.comments)) return false;
  if (rec.sessions !== undefined && !Array.isArray(rec.sessions)) return false;
  return true;
}

export function createCmsStoreEngine(
  dataDir: string,
  options: { maxBackups?: number } = {}
): JsonStoreEngine<CmsStoreState> {
  return new JsonStoreEngine<CmsStoreState>({
    storeName: 'cms',
    filename: CMS_FILENAME,
    dataDir,
    schemaVersion: CMS_SCHEMA_VERSION,
    maxBackups: options.maxBackups ?? 10,
    validateData: validateCmsStorePayload,
  });
}

export function createSeedCmsStore(): RuntimeCmsStore {
  const now = new Date().toISOString();
  return {
    version: 1,
    sessionEpoch: 1,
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
    sessions: [],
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
  // Never persist raw tokens; only persist valid hashed session records
  const boundedSessions = store.sessions
    .filter(
      (s) =>
        s &&
        typeof s.tokenHash === 'string' &&
        /^[a-f0-9]{64}$/.test(s.tokenHash) &&
        s.expiresAt > nowMs
    )
    .sort((a, b) => b.lastSeenAt - a.lastSeenAt)
    .slice(0, MAX_ACTIVE_SESSIONS);

  return {
    version: store.version || 1,
    sessionEpoch: store.sessionEpoch || 1,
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
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const body = (
      parsed && typeof parsed === 'object' && 'data' in parsed && parsed.data && typeof parsed.data === 'object'
        ? parsed.data
        : parsed
    ) as Partial<CmsStoreState>;

    if (body.claimedAdminHash) return true;
    if (
      Array.isArray(body.cmsUsers) &&
      body.cmsUsers.some((u) => u && u.status === 'active' && Boolean(u.passcodeHash))
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function hydrateCmsState(
  parsed: Partial<CmsStoreState>,
  revision: number
): { store: RuntimeCmsStore; discardedLegacySessions: number; migratedBrand: boolean } {
  const defaults = createSeedCmsStore();
  const nowMs = Date.now();
  const sessionEpoch =
    typeof parsed.sessionEpoch === 'number' && Number.isInteger(parsed.sessionEpoch) && parsed.sessionEpoch >= 1
      ? parsed.sessionEpoch
      : 1;

  // Strictly reject any legacy raw-token sessions during migration; keep only valid hashed sessions
  const hashedSessions: HashedSessionRecord[] = [];
  let discardedLegacySessions = 0;
  if (Array.isArray(parsed.sessions)) {
    for (const rawItem of parsed.sessions as unknown[]) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      const rec = rawItem as Record<string, unknown>;
      if (typeof rec.token === 'string' && typeof rec.tokenHash !== 'string') {
        discardedLegacySessions += 1;
        continue;
      }
      if (
        typeof rec.tokenHash === 'string' &&
        /^[a-f0-9]{64}$/.test(rec.tokenHash) &&
        typeof rec.subjectId === 'string' &&
        typeof rec.email === 'string' &&
        typeof rec.expiresAt === 'number' &&
        rec.expiresAt > nowMs
      ) {
        const recordEpoch = typeof rec.epoch === 'number' ? rec.epoch : sessionEpoch;
        if (recordEpoch >= sessionEpoch) {
          hashedSessions.push({
            sessionId: typeof rec.sessionId === 'string' ? rec.sessionId : rec.tokenHash.slice(0, 16),
            tokenHash: rec.tokenHash,
            subjectId: rec.subjectId,
            email: rec.email,
            createdAt: typeof rec.createdAt === 'number' ? rec.createdAt : nowMs,
            expiresAt: rec.expiresAt,
            lastSeenAt: typeof rec.lastSeenAt === 'number' ? rec.lastSeenAt : nowMs,
            epoch: recordEpoch,
          });
        }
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
    version: Math.max(revision, typeof parsed.version === 'number' ? parsed.version : 1),
    sessionEpoch,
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
    sessions: hashedSessions,
    searchQueries,
    pageViews: typeof parsed.pageViews === 'number' ? parsed.pageViews : defaults.pageViews,
  };

  return { store: hydrated, discardedLegacySessions, migratedBrand };
}

/**
 * Loads persisted CMS state from disk using the durable JsonStoreEngine.
 * - Never silently resets existing production data when JSON parsing or checksum fails.
 * - Quarantines corrupted files and recovers from verified backups, or throws CorruptedStoreError.
 * - Creates a pre-migration recovery backup before upgrading legacy brand or session formats.
 */
export function loadCmsStoreFromDisk(
  dataDir: string,
  options: { maxBackups?: number } = {}
): LoadedCmsStoreResult {
  const engine = createCmsStoreEngine(dataDir, options);
  const loaded = engine.loadOrInitialize(() => serializeCmsStore(createSeedCmsStore()));
  const { store, discardedLegacySessions, migratedBrand } = hydrateCmsState(loaded.data, loaded.revision);

  if (migratedBrand || discardedLegacySessions > 0) {
    engine.quarantineCurrentFile(discardedLegacySessions > 0 ? 'pre-session-migration' : 'pre-brand-migration');
    const nextRev = engine.saveSync(serializeCmsStore(store), { forceBackup: true });
    store.version = nextRev;
    store.updatedAt = new Date().toISOString();
  }

  return {
    store,
    engine,
    loadedFromDisk: loaded.loadedFromDisk,
    recoveredFromBackup: loaded.recoveredFromBackup,
    discardedLegacySessions,
    migratedBrand,
  };
}

/**
 * Atomically and safely writes CMS state to disk under an OS-level lock with version increment.
 */
export function saveCmsStoreToDisk(
  store: RuntimeCmsStore,
  dataDir: string,
  engine?: JsonStoreEngine<CmsStoreState>,
  options: { expectedRevision?: number; forceBackup?: boolean } = {}
): number {
  const targetEngine = engine || createCmsStoreEngine(dataDir);
  const nextRevision = targetEngine.saveSync(serializeCmsStore(store), options);
  store.version = nextRevision;
  store.updatedAt = new Date().toISOString();
  return nextRevision;
}

/**
 * Enqueues a serialized asynchronous write onto the CMS store write queue.
 */
export function enqueueCmsSave(
  store: RuntimeCmsStore,
  engine: JsonStoreEngine<CmsStoreState>,
  options: { expectedRevision?: number; forceBackup?: boolean } = {}
): Promise<number> {
  return engine.enqueueWrite(() => serializeCmsStore(store), options).then((nextRevision) => {
    store.version = nextRevision;
    store.updatedAt = new Date().toISOString();
    return nextRevision;
  });
}

export function createCmsBackupSnapshot(
  store: RuntimeCmsStore,
  dataDir: string,
  engine?: JsonStoreEngine<CmsStoreState>,
  label?: string
): string {
  const targetEngine = engine || createCmsStoreEngine(dataDir);
  return targetEngine.createBackupSnapshot(serializeCmsStore(store), label);
}

export function verifyCmsBackup(
  backupPath: string,
  dataDir: string,
  engine?: JsonStoreEngine<CmsStoreState>
): BackupVerificationResult {
  const targetEngine = engine || createCmsStoreEngine(dataDir);
  return targetEngine.verifyBackupFile(backupPath);
}

export function restoreCmsBackup(
  backupPath: string,
  targetStore: RuntimeCmsStore,
  engine: JsonStoreEngine<CmsStoreState>
): { revision: number; preRestoreBackup: string | null } {
  const restored = engine.restoreFromBackup(backupPath);
  const { store: hydrated } = hydrateCmsState(restored.data, restored.revision);
  Object.assign(targetStore, hydrated);
  return { revision: restored.revision, preRestoreBackup: restored.preRestoreBackup };
}

export function getCmsStoreHealth(engine: JsonStoreEngine<CmsStoreState>): StoreHealthStatus {
  return engine.getHealth();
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
