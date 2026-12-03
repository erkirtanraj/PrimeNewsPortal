import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Express, NextFunction, Request, Response } from 'express';
import { DEFAULT_ADS, DEFAULT_AD_SETTINGS, DEFAULT_ADVERTISERS } from '../src/data/seedData.ts';
import { hasAdPermission } from '../src/lib/access-control.ts';
import {
  normalizeAdCode,
  normalizeAdCodeHeight,
  normalizeAdCreativeType,
  sanitizeAdImageUrl,
  validateAdCreativeInput,
} from '../src/lib/ad-creative.ts';
import {
  ALLOWED_AD_FORMATS,
  ALLOWED_AD_PROVIDERS,
  ALLOWED_APPROVAL_STATUSES,
  ALLOWED_BANNER_SIZES,
  ALLOWED_CAMPAIGN_STATUSES,
  ALLOWED_DEVICES,
  buildAdAnalyticsSummary,
  calculateEstimatedRevenue,
  classifyReferrer,
  evaluateAdEventValidity,
  evaluateCampaignStatus,
  isAdDeliverable,
  validateDestinationUrl,
} from '../src/lib/ad-engine.ts';
import { isValidAdSensePublisherId, isValidGamAdUnitPath } from '../src/lib/ad-networks.ts';
import { DEFAULT_AD_PLACEMENTS, isValidPlacement, toCanonicalPlacement } from '../src/lib/ad-placements.ts';
import type {
  AdEventRecord,
  AdFormat,
  AdInvoice,
  AdLanguageTarget,
  AdPlacement,
  AdPlacementConfig,
  AdProvider,
  AdSettings,
  Advertisement,
  AdvertiserAccount,
  ApprovalStatus,
  BannerSizePreset,
  CampaignStatus,
  DeviceTarget,
  PricingModel,
} from '../src/types/ads.ts';
import type { PermissionKey } from '../src/types/news.ts';
import {
  JsonStoreEngine,
  type BackupVerificationResult,
  type StoreHealthStatus,
} from './json-store-engine.ts';
import {
  BoundedMemoryRateLimitStore,
  createRateLimitMiddleware,
  resolveClientIp,
  type ProxyMode,
  type RateLimitStore,
} from './security-middleware.ts';
import {
  HashedSessionManager,
  type CookieSecurityOptions,
  type HashedSessionRecord,
} from './session-security.ts';

export interface StoredAdvertiserRecord extends AdvertiserAccount {
  passwordHash: { salt: string; derivedHex: string };
}

export type PersistedAdvertiserSession = HashedSessionRecord;

export interface AmsState {
  version?: number;
  advertiserSessionEpoch?: number;
  ads: Advertisement[];
  advertisers: StoredAdvertiserRecord[];
  placements: AdPlacementConfig[];
  events: AdEventRecord[];
  invoices: AdInvoice[];
  settings: AdSettings;
  advertiserSessions?: HashedSessionRecord[];
}

export interface AdminSessionLike {
  userId: string;
  name: string;
  email: string;
  accessLevel: string;
  permissions: PermissionKey[];
}

export interface AmsRouteDeps {
  state: AmsState;
  getAdminSession: (req: Request) => AdminSessionLike | null;
  getAdminCsrfError?: (req: Request) => string | undefined;
  recordAudit: (actorEmail: string, action: string, entityType: string, entityId: string, summary: string) => void;
  broadcastEvent: (event: string, payload: unknown) => void;
  persist?: () => void;
  enqueuePersist?: () => Promise<number>;
  sessionSecret: string;
  validCategorySlugs: () => Set<string>;
  rateLimitStore?: RateLimitStore;
  trustProxy?: number;
  proxyMode?: ProxyMode;
  cookieSameSite?: 'lax' | 'strict' | 'none';
  allowedOrigins?: string[];
  isProd?: boolean;
}

export interface AmsRouteController {
  advertiserSessionManager: HashedSessionManager;
  revokeAllAdvertiserSessions: () => number;
  cleanup: () => void;
}

export interface LoadedAmsStateResult {
  state: AmsState;
  engine: JsonStoreEngine<AmsState>;
  loadedFromDisk: boolean;
  recoveredFromBackup: string | null;
  discardedLegacySessions: number;
}

const MAX_STORED_EVENTS = 20_000;
const MAX_ADVERTISER_SESSIONS = 300;
const MAX_SESSIONS_PER_ADVERTISER = 5;
const AMS_SCHEMA_VERSION = 2;
const DEFAULT_DATA_DIR = () =>
  process.env.DATA_DIR?.trim()
    ? path.resolve(process.env.DATA_DIR.trim())
    : path.resolve(process.cwd(), '.data');

export function validateAmsStatePayload(raw: unknown): raw is AmsState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const rec = raw as Record<string, unknown>;
  if (!Array.isArray(rec.ads)) return false;
  if (!Array.isArray(rec.advertisers)) return false;
  if (!rec.settings || typeof rec.settings !== 'object' || Array.isArray(rec.settings)) return false;
  if (rec.events !== undefined && !Array.isArray(rec.events)) return false;
  if (rec.invoices !== undefined && !Array.isArray(rec.invoices)) return false;
  return true;
}

export function createAmsStoreEngine(
  dataDir?: string,
  options: { maxBackups?: number } = {}
): JsonStoreEngine<AmsState> {
  return new JsonStoreEngine<AmsState>({
    storeName: 'ams',
    filename: 'ams-store.json',
    dataDir: path.resolve(dataDir || DEFAULT_DATA_DIR()),
    schemaVersion: AMS_SCHEMA_VERSION,
    maxBackups: options.maxBackups ?? 10,
    validateData: validateAmsStatePayload,
  });
}

export function hashSecret(secret: string, salt?: string): { salt: string; derivedHex: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, actualSalt, 64).toString('hex');
  return { salt: actualSalt, derivedHex: derived };
}

export function verifySecret(secret: string, expected: { salt: string; derivedHex: string }): boolean {
  const candidate = crypto.scryptSync(secret, expected.salt, 64);
  const target = Buffer.from(expected.derivedHex, 'hex');
  if (candidate.length !== target.length) return false;
  return crypto.timingSafeEqual(candidate, target);
}

export function createInitialAmsState(): AmsState {
  const advertisers: StoredAdvertiserRecord[] = DEFAULT_ADVERTISERS.map((adv) => ({
    ...structuredClone(adv),
    // Seeded demo advertisers have random unguessable hashes until registered or password-set
    passwordHash: hashSecret(crypto.randomBytes(24).toString('hex')),
  }));

  return {
    version: 1,
    advertiserSessionEpoch: 1,
    ads: structuredClone(DEFAULT_ADS),
    advertisers,
    placements: structuredClone(DEFAULT_AD_PLACEMENTS),
    events: [],
    invoices: [],
    advertiserSessions: [],
    settings: {
      ...structuredClone(DEFAULT_AD_SETTINGS),
      adsensePublisherId:
        process.env.VITE_ADSENSE_PUBLISHER_ID?.trim() || DEFAULT_AD_SETTINGS.adsensePublisherId,
      gamNetworkCode:
        process.env.VITE_GAM_NETWORK_CODE?.trim() || DEFAULT_AD_SETTINGS.gamNetworkCode,
    },
  };
}

function hydrateAmsState(
  parsed: Partial<AmsState>,
  revision: number
): { state: AmsState; discardedLegacySessions: number } {
  const fallback = createInitialAmsState();
  const mergedPlacements = DEFAULT_AD_PLACEMENTS.map((def) => {
    const saved = Array.isArray(parsed.placements)
      ? parsed.placements.find((p) => p && p.id === def.id)
      : undefined;
    return saved ? { ...def, ...saved, id: def.id, group: def.group } : structuredClone(def);
  });

  const nowMs = Date.now();
  const epoch =
    typeof parsed.advertiserSessionEpoch === 'number' &&
    Number.isInteger(parsed.advertiserSessionEpoch) &&
    parsed.advertiserSessionEpoch >= 1
      ? parsed.advertiserSessionEpoch
      : 1;

  const validSessions: HashedSessionRecord[] = [];
  let discardedLegacySessions = 0;

  if (Array.isArray(parsed.advertiserSessions)) {
    for (const rawItem of parsed.advertiserSessions as unknown[]) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      const rec = rawItem as Record<string, unknown>;
      // Safely invalidate any legacy raw-token advertiser sessions during migration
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
        const recordEpoch = typeof rec.epoch === 'number' ? rec.epoch : epoch;
        if (recordEpoch >= epoch) {
          validSessions.push({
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

  return {
    state: {
      version: Math.max(revision, typeof parsed.version === 'number' ? parsed.version : 1),
      advertiserSessionEpoch: epoch,
      // Preserve persisted arrays verbatim (even if empty) so production edits are never overwritten by seedData
      ads: Array.isArray(parsed.ads) ? parsed.ads : fallback.ads,
      advertisers: Array.isArray(parsed.advertisers) ? parsed.advertisers : fallback.advertisers,
      placements: mergedPlacements,
      events: Array.isArray(parsed.events) ? parsed.events.slice(-MAX_STORED_EVENTS) : [],
      invoices: Array.isArray(parsed.invoices) ? parsed.invoices : [],
      advertiserSessions: validSessions.slice(0, MAX_ADVERTISER_SESSIONS),
      settings: parsed.settings ? { ...fallback.settings, ...parsed.settings } : fallback.settings,
    },
    discardedLegacySessions,
  };
}

export function loadAmsStateWithEngine(
  dataDir?: string,
  options: { maxBackups?: number } = {}
): LoadedAmsStateResult {
  const engine = createAmsStoreEngine(dataDir, options);
  const loaded = engine.loadOrInitialize(() => createInitialAmsState());
  const { state, discardedLegacySessions } = hydrateAmsState(loaded.data, loaded.revision);

  if (discardedLegacySessions > 0) {
    engine.quarantineCurrentFile('pre-session-migration');
    const nextRev = engine.saveSync(state, { forceBackup: true });
    state.version = nextRev;
  }

  return {
    state,
    engine,
    loadedFromDisk: loaded.loadedFromDisk,
    recoveredFromBackup: loaded.recoveredFromBackup,
    discardedLegacySessions,
  };
}

export function loadAmsStateFromDisk(dataDir?: string): AmsState {
  return loadAmsStateWithEngine(dataDir).state;
}

export function saveAmsStateToDisk(
  state: AmsState,
  dataDir?: string,
  engine?: JsonStoreEngine<AmsState>,
  options: { expectedRevision?: number; forceBackup?: boolean } = {}
): number {
  const targetEngine = engine || createAmsStoreEngine(dataDir);
  const nextRev = targetEngine.saveSync(state, options);
  state.version = nextRev;
  return nextRev;
}

export function enqueueAmsSave(
  state: AmsState,
  engine: JsonStoreEngine<AmsState>,
  options: { expectedRevision?: number; forceBackup?: boolean } = {}
): Promise<number> {
  return engine.enqueueWrite(() => state, options).then((nextRev) => {
    state.version = nextRev;
    return nextRev;
  });
}

export function createAmsBackupSnapshot(
  state: AmsState,
  dataDir?: string,
  engine?: JsonStoreEngine<AmsState>,
  label?: string
): string {
  const targetEngine = engine || createAmsStoreEngine(dataDir);
  return targetEngine.createBackupSnapshot(state, label);
}

export function verifyAmsBackup(
  backupPath: string,
  dataDir?: string,
  engine?: JsonStoreEngine<AmsState>
): BackupVerificationResult {
  const targetEngine = engine || createAmsStoreEngine(dataDir);
  return targetEngine.verifyBackupFile(backupPath);
}

export function restoreAmsBackup(
  backupPath: string,
  targetState: AmsState,
  engine: JsonStoreEngine<AmsState>
): { revision: number; preRestoreBackup: string | null } {
  const restored = engine.restoreFromBackup(backupPath);
  const { state: hydrated } = hydrateAmsState(restored.data, restored.revision);
  Object.assign(targetState, hydrated);
  return { revision: restored.revision, preRestoreBackup: restored.preRestoreBackup };
}

export function getAmsStoreHealth(engine: JsonStoreEngine<AmsState>): StoreHealthStatus {
  return engine.getHealth();
}

export function toPublicAdvertiser(adv: StoredAdvertiserRecord): AdvertiserAccount {
  return {
    id: adv.id,
    companyName: adv.companyName,
    contactName: adv.contactName,
    email: adv.email,
    phone: adv.phone,
    website: adv.website,
    gstNumber: adv.gstNumber,
    status: adv.status,
    createdAt: adv.createdAt,
    updatedAt: adv.updatedAt,
  };
}

export function syncCampaignSchedules(state: AmsState, nowMs: number = Date.now()): boolean {
  let changed = false;
  for (const ad of state.ads) {
    if (ad.campaignStatus === 'archived' || ad.campaignStatus === 'draft' || ad.campaignStatus === 'rejected') {
      continue;
    }
    const evaluated = evaluateCampaignStatus(ad, nowMs);
    if (evaluated === 'expired' && ad.campaignStatus !== 'expired') {
      ad.campaignStatus = 'expired';
      ad.active = false;
      ad.updatedAt = new Date(nowMs).toISOString();
      changed = true;
    } else if (
      evaluated === 'active' &&
      ad.campaignStatus === 'scheduled' &&
      ad.approvalStatus === 'approved'
    ) {
      ad.campaignStatus = 'active';
      ad.active = true;
      ad.updatedAt = new Date(nowMs).toISOString();
      changed = true;
    }
  }
  return changed;
}

function computeInvoiceFromAd(ad: Advertisement, advertiserName: string): AdInvoice {
  const pricingModel: PricingModel = ad.pricingModel || 'flat_rate';
  const rateInr = Math.max(0, Number(ad.rateInr || 0));
  const budgetInr = Math.max(0, Number(ad.budgetInr || 0));
  const subtotal = pricingModel === 'flat_rate' ? (rateInr || budgetInr) : budgetInr;
  const gst = Number((subtotal * 0.18).toFixed(2));
  const total = Number((subtotal + gst).toFixed(2));
  const now = new Date();
  const due = new Date(now.getTime() + 14 * 86_400_000);
  const seq = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}-${Math.floor(
    1000 + Math.random() * 9000
  )}`;

  return {
    id: `inv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    invoiceNumber: `LN24X7-AD-${seq}`,
    advertiserId: ad.advertiserId || 'direct',
    advertiserName,
    adId: ad.id,
    campaignName: ad.campaignName || ad.name,
    pricingModel,
    rateInr,
    budgetInr,
    billableImpressions: ad.validImpressions || 0,
    billableClicks: ad.validClicks || 0,
    subtotalInr: Number(subtotal.toFixed(2)),
    gstInr: gst,
    totalInr: total,
    status: 'issued',
    issuedAt: now.toISOString(),
    dueDate: due.toISOString(),
  };
}

function sanitizeIsoDate(val: unknown): string | undefined {
  if (typeof val !== 'string' || !val.trim()) return undefined;
  const parsed = Date.parse(val);
  if (!Number.isFinite(parsed)) return undefined;
  return new Date(parsed).toISOString();
}

function sanitizeNumber(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function sanitizeDevices(val: unknown): DeviceTarget[] {
  if (!Array.isArray(val) || val.length === 0) return ['desktop', 'tablet', 'mobile'];
  const filtered = Array.from(
    new Set(val.filter((d): d is DeviceTarget => typeof d === 'string' && ALLOWED_DEVICES.includes(d as DeviceTarget)))
  );
  return filtered.length > 0 ? filtered : ['desktop', 'tablet', 'mobile'];
}

function sanitizeLanguageTarget(val: unknown): AdLanguageTarget {
  if (val === 'en' || val === 'hi' || val === 'both') return val;
  return 'both';
}

function sanitizeCategories(val: unknown, validSet: Set<string>): string[] {
  if (!Array.isArray(val)) return [];
  return Array.from(
    new Set(
      val.filter(
        (c): c is string => typeof c === 'string' && c.trim().length > 0 && (validSet.size === 0 || validSet.has(c))
      )
    )
  ).slice(0, 20);
}

export function registerAmsRoutes(app: Express, deps: AmsRouteDeps): AmsRouteController {
  const {
    state,
    getAdminSession,
    getAdminCsrfError,
    recordAudit,
    broadcastEvent,
    persist,
    enqueuePersist,
    sessionSecret,
    validCategorySlugs,
  } = deps;

  const isProd = deps.isProd ?? process.env.NODE_ENV === 'production';
  const trustProxy = deps.trustProxy ?? 1;
  const proxyMode: ProxyMode = deps.proxyMode ?? (trustProxy === 0 ? 'direct' : 'cpanel');
  const allowedOrigins = deps.allowedOrigins ?? [];
  const cookieOptions: CookieSecurityOptions = {
    isProd,
    sameSite: deps.cookieSameSite ?? 'lax',
  };

  let ownedRateLimitStore: BoundedMemoryRateLimitStore | null = null;
  const rateLimitStore =
    deps.rateLimitStore ??
    (() => {
      ownedRateLimitStore = new BoundedMemoryRateLimitStore(5_000);
      return ownedRateLimitStore;
    })();

  const persistState = () => {
    if (enqueuePersist) {
      void enqueuePersist().catch((err) => {
        if (process.env.NODE_ENV !== 'test') {
          console.error('[ams:persist-error]', err instanceof Error ? err.message : String(err));
        }
      });
    } else if (persist) {
      persist();
    }
  };

  // Dedicated cryptographic hashed advertiser sessions (never persist raw tokens at rest)
  const advertiserSessionManager = new HashedSessionManager({
    prefix: 'adv',
    cookieName: 'ln24x7_adv_session',
    cookiePath: '/api/v1/advertisers',
    ttlMs: 1000 * 60 * 60 * 24,
    maxTotalSessions: MAX_ADVERTISER_SESSIONS,
    maxSessionsPerSubject: MAX_SESSIONS_PER_ADVERTISER,
    sessionSecret,
  });

  advertiserSessionManager.hydrate(state.advertiserSessions, state.advertiserSessionEpoch);

  function syncAdvertiserSessionsToState() {
    state.advertiserSessions = advertiserSessionManager.serialize();
    state.advertiserSessionEpoch = advertiserSessionManager.getEpoch();
  }

  const amsRateLimit = (bucketName: string, maxRequests: number, windowMs: number) =>
    createRateLimitMiddleware(rateLimitStore, {
      bucketName: `ams:${bucketName}`,
      maxRequests,
      windowMs,
      trustProxy,
      proxyMode,
      message: 'Too many requests. Please wait a moment and try again.',
    });

  function issueAdvertiserToken(adv: StoredAdvertiserRecord, req?: Request, res?: Response): string {
    const issued = advertiserSessionManager.issue(adv.id, adv.email, req, res, cookieOptions);
    syncAdvertiserSessionsToState();
    return issued.rawToken;
  }

  function authenticateAdvertiser(
    req: Request
  ): { advertiser: StoredAdvertiserRecord | null; csrfError?: string } {
    const result = advertiserSessionManager.authenticate(req, {
      allowedOrigins,
      isProd,
    });
    if (result.csrfError) {
      return { advertiser: null, csrfError: result.csrfError };
    }
    if (!result.record) {
      return { advertiser: null };
    }
    const adv = state.advertisers.find((a) => a.id === result.record!.subjectId);
    if (!adv || adv.status === 'suspended') {
      advertiserSessionManager.revokeForSubject(result.record.subjectId);
      syncAdvertiserSessionsToState();
      persistState();
      return { advertiser: null };
    }
    return { advertiser: adv };
  }

  function requireAdPerm(
    ...anyOf: Array<
      | 'ads.view'
      | 'ads.create'
      | 'ads.edit'
      | 'ads.delete'
      | 'ads.approve'
      | 'ads.publish'
      | 'ads.analytics'
      | 'ads.billing'
      | 'ads.settings'
    >
  ) {
    return (req: Request, res: Response, next: NextFunction) => {
      if (getAdminCsrfError) {
        const csrfError = getAdminCsrfError(req);
        if (csrfError) {
          return res.status(403).json({ error: csrfError });
        }
      }
      const session = getAdminSession(req);
      if (!session) {
        return res.status(401).json({ error: 'Editorial authentication required.' });
      }
      if (anyOf.length > 0 && !anyOf.some((p) => hasAdPermission(session.permissions, p))) {
        return res.status(403).json({
          error: `Access denied. Required advertisement permission: ${anyOf.join(' or ')}.`,
        });
      }
      (req as Request & { adminSession?: AdminSessionLike }).adminSession = session;
      next();
    };
  }

  function deriveSessionHash(req: Request, clientSessionId?: string): string {
    const daySalt = new Date().toISOString().slice(0, 10);
    const ip = resolveClientIp(req, { trustProxy, proxyMode });
    const ua = String(req.headers['user-agent'] || '').slice(0, 200);
    const seed = clientSessionId ? `${clientSessionId}:${ip}:${daySalt}` : `${ip}:${ua}:${daySalt}`;
    return crypto.createHmac('sha256', sessionSecret).update(seed).digest('hex').slice(0, 24);
  }

  // =========================================================================
  // 1. PUBLIC DELIVERY CONFIG & RELIABLE EVENT TRACKING
  // =========================================================================

  app.get('/api/v1/ads/config', (_req, res) => {
    if (syncCampaignSchedules(state)) persistState();
    const nowMs = Date.now();
    const deliverable = state.ads.filter((ad) => isAdDeliverable(ad, nowMs));
    res.json({
      settings: state.settings,
      placements: state.placements,
      ads: deliverable,
    });
  });

  app.get('/api/v1/ads', (_req, res) => {
    if (syncCampaignSchedules(state)) persistState();
    const nowMs = Date.now();
    res.json({ data: state.ads.filter((a) => isAdDeliverable(a, nowMs)) });
  });

  const handleTrackAdEvent = (req: Request, res: Response) => {
    const ad = state.ads.find((a) => a.id === req.params.id);
    if (!ad) return res.status(404).json({ error: 'Advertisement not found.' });

    const body = req.body || {};
    const type: 'impression' | 'click' = body.type === 'click' ? 'click' : 'impression';
    const rawPlacement = typeof body.placementId === 'string' && isValidPlacement(body.placementId)
      ? body.placementId
      : ad.placement;
    const placementId = toCanonicalPlacement(rawPlacement);
    const deviceCategory: DeviceTarget = ALLOWED_DEVICES.includes(body.deviceCategory)
      ? body.deviceCategory
      : 'desktop';
    const language: 'en' | 'hi' = body.language === 'hi' ? 'hi' : 'en';
    const pageContext = typeof body.pageContext === 'string' ? body.pageContext.slice(0, 140) : '/';
    const categorySlug =
      typeof body.categorySlug === 'string' && body.categorySlug.trim()
        ? body.categorySlug.trim().slice(0, 60)
        : undefined;
    const referrerCategory = classifyReferrer(
      typeof body.referrer === 'string' ? body.referrer : (req.headers.referer as string | undefined),
      req.hostname
    );
    const clientSessionId =
      typeof body.sessionId === 'string' && body.sessionId.trim().length >= 6
        ? body.sessionId.trim().slice(0, 80)
        : undefined;
    const sessionHash = deriveSessionHash(req, clientSessionId);
    const userAgent = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';
    const nowMs = Date.now();

    // Evaluate bot filtering, deduplication, and click-fraud burst caps against recent events
    const recentWindow = state.events.slice(-600);
    const decision = evaluateAdEventValidity({
      type,
      adId: ad.id,
      placementId,
      sessionHash,
      userAgent,
      nowMs,
      recentEvents: recentWindow,
    });

    const record: AdEventRecord = {
      id: `evt-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
      type,
      adId: ad.id,
      campaignId: ad.campaignId || ad.id,
      advertiserId: ad.advertiserId || 'house-editorial',
      placementId,
      timestamp: new Date(nowMs).toISOString(),
      deviceCategory,
      pageContext,
      categorySlug,
      language,
      referrerCategory,
      sessionHash,
      valid: decision.valid,
      filteredReason: decision.filteredReason,
    };

    state.events.push(record);
    if (state.events.length > MAX_STORED_EVENTS) {
      state.events.splice(0, state.events.length - MAX_STORED_EVENTS);
    }

    if (decision.valid) {
      if (type === 'click') {
        ad.clicks = (ad.clicks || 0) + 1;
        ad.validClicks = (ad.validClicks || 0) + 1;
      } else {
        ad.impressions = (ad.impressions || 0) + 1;
        ad.validImpressions = (ad.validImpressions || 0) + 1;
      }

      // Check impression/click caps immediately
      if (evaluateCampaignStatus(ad, nowMs) === 'expired') {
        ad.campaignStatus = 'expired';
        ad.active = false;
      }

      // Keep linked advertiser invoice billable counts synced for CPM/CPC transparency
      const linkedInvoice = state.invoices.find((inv) => inv.adId === ad.id && inv.status !== 'void');
      if (linkedInvoice) {
        linkedInvoice.billableImpressions = ad.validImpressions || 0;
        linkedInvoice.billableClicks = ad.validClicks || 0;
        if (linkedInvoice.pricingModel === 'cpm' || linkedInvoice.pricingModel === 'cpc') {
          const computed = calculateEstimatedRevenue({
            pricingModel: linkedInvoice.pricingModel,
            rateInr: linkedInvoice.rateInr,
            budgetInr: linkedInvoice.budgetInr,
            validImpressions: linkedInvoice.billableImpressions,
            validClicks: linkedInvoice.billableClicks,
          });
          if (computed > 0 && linkedInvoice.status !== 'paid') {
            linkedInvoice.subtotalInr = computed;
            linkedInvoice.gstInr = Number((computed * 0.18).toFixed(2));
            linkedInvoice.totalInr = Number((computed + linkedInvoice.gstInr).toFixed(2));
          }
        }
      }
    } else {
      ad.filteredBotEvents = (ad.filteredBotEvents || 0) + 1;
    }

    persistState();
    res.status(201).json({
      recorded: decision.valid,
      filteredReason: decision.filteredReason || null,
      adId: ad.id,
      impressions: ad.impressions,
      clicks: ad.clicks,
    });
  };

  app.post('/api/v1/ads/:id/events', amsRateLimit('events', 90, 60_000), handleTrackAdEvent);
  app.post('/api/v1/ads/:id/track', amsRateLimit('events', 90, 60_000), handleTrackAdEvent);

  // =========================================================================
  // 2. DIRECT ADVERTISER SELF-SERVICE PORTAL (/api/v1/advertisers/*)
  // =========================================================================

  app.post('/api/v1/advertisers/register', amsRateLimit('register', 15, 60_000), (req, res) => {
    if (!state.settings.allowDirectAdvertiserSignup) {
      return res.status(403).json({ error: 'Direct advertiser self-registration is currently paused.' });
    }
    const body = req.body || {};
    const companyName = typeof body.companyName === 'string' ? body.companyName.trim().slice(0, 120) : '';
    const contactName = typeof body.contactName === 'string' ? body.contactName.trim().slice(0, 100) : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 160) : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim().slice(0, 30) : '';
    const password = typeof body.password === 'string' ? body.password.trim() : '';
    const gstNumber = typeof body.gstNumber === 'string' ? body.gstNumber.trim().toUpperCase().slice(0, 20) : undefined;

    if (companyName.length < 2) return res.status(400).json({ error: 'Company name must be at least 2 characters.' });
    if (contactName.length < 2) return res.status(400).json({ error: 'Contact person name is required.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Enter a valid business email address.' });
    }
    if (phone.length < 7) return res.status(400).json({ error: 'Enter a valid contact phone number.' });
    if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters.' });

    if (state.advertisers.some((a) => a.email.toLowerCase() === email)) {
      return res.status(409).json({ error: 'An advertiser account with this email already exists. Please sign in.' });
    }

    let website: string | undefined;
    if (typeof body.website === 'string' && body.website.trim()) {
      const urlCheck = validateDestinationUrl(body.website);
      if (!urlCheck.valid) {
        return res.status(400).json({ error: `Invalid company website: ${urlCheck.error}` });
      }
      website = urlCheck.url;
    }

    const now = new Date().toISOString();
    const record: StoredAdvertiserRecord = {
      id: `adv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      companyName,
      contactName,
      email,
      phone,
      website,
      gstNumber,
      status: 'active',
      passwordHash: hashSecret(password),
      createdAt: now,
      updatedAt: now,
    };

    state.advertisers.unshift(record);
    const token = issueAdvertiserToken(record, req, res);
    recordAudit(email, 'ADVERTISER_REGISTERED', 'advertiser', record.id, `Direct advertiser registered: ${companyName}`);
    persistState();

    res.status(201).json({
      token,
      advertiser: toPublicAdvertiser(record),
    });
  });

  app.post('/api/v1/advertisers/login', amsRateLimit('login', 12, 60_000), (req, res) => {
    const { email, password } = req.body || {};
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const cleanPass = typeof password === 'string' ? password.trim() : '';
    if (!normalizedEmail || !cleanPass) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }
    const adv = state.advertisers.find((a) => a.email.toLowerCase() === normalizedEmail);
    if (!adv || !verifySecret(cleanPass, adv.passwordHash)) {
      return res.status(401).json({ error: 'Invalid advertiser email or password.' });
    }
    if (adv.status === 'suspended') {
      return res.status(403).json({ error: 'This advertiser account is suspended. Contact ad operations.' });
    }
    const token = issueAdvertiserToken(adv, req, res);
    persistState();
    res.json({
      token,
      advertiser: toPublicAdvertiser(adv),
    });
  });

  app.post('/api/v1/advertisers/logout', (req, res) => {
    const extracted = advertiserSessionManager.extractToken(req);
    if (extracted) {
      advertiserSessionManager.revokeRawToken(extracted.token);
      syncAdvertiserSessionsToState();
      persistState();
    }
    advertiserSessionManager.clearCookie(req, res, cookieOptions);
    res.json({ ok: true });
  });

  app.post('/api/v1/advertisers/me/change-password', amsRateLimit('password', 10, 60_000), (req, res) => {
    const auth = authenticateAdvertiser(req);
    if (auth.csrfError) return res.status(403).json({ error: auth.csrfError });
    const adv = auth.advertiser;
    if (!adv) return res.status(401).json({ error: 'Advertiser sign-in required.' });

    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword.trim() : '';
    if (!currentPassword || !verifySecret(currentPassword, adv.passwordHash)) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters.' });
    }

    adv.passwordHash = hashSecret(newPassword);
    adv.updatedAt = new Date().toISOString();
    advertiserSessionManager.revokeForSubject(adv.id);
    const token = issueAdvertiserToken(adv, req, res);
    recordAudit(adv.email, 'ADVERTISER_PASSWORD_CHANGED', 'advertiser', adv.id, 'Changed password and rotated active sessions');
    persistState();
    res.json({ ok: true, token, advertiser: toPublicAdvertiser(adv) });
  });

  app.get('/api/v1/advertisers/me/overview', (req, res) => {
    const auth = authenticateAdvertiser(req);
    const adv = auth.advertiser;
    if (!adv) return res.status(401).json({ error: 'Advertiser sign-in required.' });
    if (syncCampaignSchedules(state)) persistState();

    // Strictly enforce owner-only isolation
    const myAds = state.ads.filter((a) => a.advertiserId === adv.id);
    const myAdIds = new Set(myAds.map((a) => a.id));
    const myEvents = state.events.filter((ev) => myAdIds.has(ev.adId));
    const myInvoices = state.invoices.filter((inv) => inv.advertiserId === adv.id);

    const analytics = buildAdAnalyticsSummary({
      ads: myAds,
      events: myEvents,
      placements: state.placements,
      filter: { dateRange: 'all' },
    });

    res.json({
      advertiser: toPublicAdvertiser(adv),
      campaigns: myAds,
      invoices: myInvoices,
      analytics,
      placements: state.placements.filter((p) => p.enabled),
    });
  });

  app.post('/api/v1/advertisers/me/campaigns', amsRateLimit('campaign-write', 20, 60_000), (req, res) => {
    const auth = authenticateAdvertiser(req);
    if (auth.csrfError) return res.status(403).json({ error: auth.csrfError });
    const adv = auth.advertiser;
    if (!adv) return res.status(401).json({ error: 'Advertiser sign-in required.' });
    const body = req.body || {};

    // Advertisers can NEVER submit raw executable JS/HTML ad code
    if (body.creativeType === 'code' || body.adCode) {
      return res.status(403).json({
        error: 'Direct advertisers can submit image banners or text creatives only. Custom HTML/JS scripts are restricted to Newsroom Ad Ops.',
      });
    }

    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
    const campaignName = typeof body.campaignName === 'string' ? body.campaignName.trim().slice(0, 120) : name;
    if (name.length < 3) return res.status(400).json({ error: 'Advertisement title must be at least 3 characters.' });

    if (!isValidPlacement(body.placement)) {
      return res.status(400).json({ error: 'Select a valid advertisement placement.' });
    }
    const placement = toCanonicalPlacement(body.placement);

    const urlCheck = validateDestinationUrl(body.targetUrl);
    if (!urlCheck.valid) {
      return res.status(400).json({ error: urlCheck.error });
    }

    const creativeType = body.creativeType === 'text' ? 'text' : 'image';
    const desktopImageUrl = sanitizeAdImageUrl(body.desktopImageUrl || body.imageUrl);
    const mobileImageUrl = sanitizeAdImageUrl(body.mobileImageUrl || body.desktopImageUrl || body.imageUrl);

    const creativeCheck = validateAdCreativeInput({
      creativeType,
      headlineEn: String(body.headlineEn || name),
      desktopImageUrl,
      mobileImageUrl,
      imageUrl: desktopImageUrl,
    });
    if (!creativeCheck.valid) {
      return res.status(400).json({ error: creativeCheck.error });
    }

    const startsAt = sanitizeIsoDate(body.startsAt) || new Date().toISOString();
    const endsAt = sanitizeIsoDate(body.endsAt) || new Date(Date.now() + 30 * 86_400_000).toISOString();
    if (Date.parse(endsAt) <= Date.parse(startsAt)) {
      return res.status(400).json({ error: 'Campaign end date must be after start date.' });
    }

    const pricingModel: PricingModel = ['cpm', 'cpc', 'flat_rate'].includes(body.pricingModel)
      ? body.pricingModel
      : 'flat_rate';
    const budgetInr = sanitizeNumber(body.budgetInr, 500, 10_000_000, 15000);
    const rateInr = sanitizeNumber(
      body.rateInr,
      1,
      10_000_000,
      pricingModel === 'cpm' ? 180 : pricingModel === 'cpc' ? 18 : budgetInr
    );

    const format: AdFormat = ['banner', 'native', 'sponsored_article', 'video_preroll'].includes(body.format)
      ? body.format
      : 'banner';
    const bannerSize: BannerSizePreset = ALLOWED_BANNER_SIZES.includes(body.bannerSize)
      ? body.bannerSize
      : 'fluid';

    const now = new Date().toISOString();
    const ad: Advertisement = {
      id: `ad-dir-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      campaignId: `camp-${Date.now().toString(36)}`,
      campaignName,
      advertiserId: adv.id,
      advertiserName: adv.companyName,
      advertiserContact: `${adv.contactName} (${adv.email})`,
      placement,
      provider: format === 'sponsored_article' ? 'sponsored_article' : 'direct',
      format,
      creativeType,
      bannerSize,
      desktopImageUrl: desktopImageUrl || undefined,
      mobileImageUrl: mobileImageUrl || undefined,
      imageUrl: desktopImageUrl || undefined,
      imageAlt: String(body.imageAlt || body.headlineEn || name).trim().slice(0, 180),
      headlineEn: String(body.headlineEn || name).trim().slice(0, 180),
      headlineHi: String(body.headlineHi || body.headlineEn || name).trim().slice(0, 180),
      bodyEn: String(body.bodyEn || '').trim().slice(0, 300),
      bodyHi: String(body.bodyHi || body.bodyEn || '').trim().slice(0, 300),
      ctaEn: String(body.ctaEn || 'Learn More').trim().slice(0, 40),
      ctaHi: String(body.ctaHi || 'जानें').trim().slice(0, 40),
      targetUrl: urlCheck.url,
      slotCode: `DIR-${Date.now().toString().slice(-5)}`,
      startsAt,
      endsAt,
      budgetInr,
      pricingModel,
      rateInr,
      targetLanguage: sanitizeLanguageTarget(body.targetLanguage),
      targetCategories: sanitizeCategories(body.targetCategories, validCategorySlugs()),
      targetDevices: sanitizeDevices(body.targetDevices),
      priority: 50, // Advertisers cannot elevate priority above admin defaults
      frequencyCapPerSession: sanitizeNumber(body.frequencyCapPerSession, 0, 50, 0),
      maxImpressions: sanitizeNumber(body.maxImpressions, 0, 50_000_000, 0),
      maxClicks: sanitizeNumber(body.maxClicks, 0, 5_000_000, 0),
      // Mandatory editorial approval gate — advertiser can NEVER self-approve or activate
      active: false,
      campaignStatus: 'pending_approval',
      approvalStatus: 'pending',
      impressions: 0,
      clicks: 0,
      validImpressions: 0,
      validClicks: 0,
      filteredBotEvents: 0,
      createdAt: now,
      updatedAt: now,
    };

    const invoice = computeInvoiceFromAd(ad, adv.companyName);
    state.ads.unshift(ad);
    state.invoices.unshift(invoice);

    recordAudit(
      adv.email,
      'ADVERTISER_CAMPAIGN_SUBMITTED',
      'advertisement',
      ad.id,
      `Submitted direct campaign "${ad.campaignName}" (₹${budgetInr}) awaiting admin approval`
    );
    persistState();

    res.status(201).json({ data: ad, invoice });
  });

  app.put('/api/v1/advertisers/me/campaigns/:id', amsRateLimit('campaign-write', 25, 60_000), (req, res) => {
    const auth = authenticateAdvertiser(req);
    if (auth.csrfError) return res.status(403).json({ error: auth.csrfError });
    const adv = auth.advertiser;
    if (!adv) return res.status(401).json({ error: 'Advertiser sign-in required.' });

    const ad = state.ads.find((a) => a.id === req.params.id);
    if (!ad) return res.status(404).json({ error: 'Campaign not found.' });
    if (ad.advertiserId !== adv.id) {
      return res.status(403).json({ error: 'You can only modify your own advertiser campaigns.' });
    }

    const body = req.body || {};
    if (body.creativeType === 'code' || body.adCode) {
      return res.status(403).json({ error: 'Custom HTML/JS scripts are not permitted for direct advertiser accounts.' });
    }
    if (body.approvalStatus !== undefined || body.approvedBy !== undefined || body.advertiserId !== undefined) {
      return res.status(403).json({ error: 'Approval status and ownership can only be modified by Newsroom Ad Ops.' });
    }

    let requiresReapproval = false;

    if (typeof body.name === 'string' && body.name.trim().length >= 3) {
      ad.name = body.name.trim().slice(0, 120);
      requiresReapproval = true;
    }
    if (typeof body.campaignName === 'string' && body.campaignName.trim().length >= 2) {
      ad.campaignName = body.campaignName.trim().slice(0, 120);
    }
    if (body.targetUrl !== undefined) {
      const urlCheck = validateDestinationUrl(body.targetUrl);
      if (!urlCheck.valid) return res.status(400).json({ error: urlCheck.error });
      ad.targetUrl = urlCheck.url;
      requiresReapproval = true;
    }
    if (body.desktopImageUrl !== undefined) {
      const safe = sanitizeAdImageUrl(body.desktopImageUrl);
      if (!safe) return res.status(400).json({ error: 'Desktop banner image must be a valid HTTPS URL or raster image.' });
      ad.desktopImageUrl = safe;
      ad.imageUrl = safe;
      requiresReapproval = true;
    }
    if (body.mobileImageUrl !== undefined) {
      const safe = sanitizeAdImageUrl(body.mobileImageUrl);
      if (!safe) return res.status(400).json({ error: 'Mobile banner image must be a valid HTTPS URL or raster image.' });
      ad.mobileImageUrl = safe;
      requiresReapproval = true;
    }
    if (typeof body.headlineEn === 'string' && body.headlineEn.trim()) {
      ad.headlineEn = body.headlineEn.trim().slice(0, 180);
      requiresReapproval = true;
    }
    if (typeof body.headlineHi === 'string' && body.headlineHi.trim()) {
      ad.headlineHi = body.headlineHi.trim().slice(0, 180);
      requiresReapproval = true;
    }
    if (body.campaignStatus === 'paused') {
      ad.active = false;
      ad.campaignStatus = 'paused';
    }

    if (requiresReapproval) {
      ad.approvalStatus = 'pending';
      ad.campaignStatus = 'pending_approval';
      ad.active = false;
      ad.rejectionReason = undefined;
    }
    ad.updatedAt = new Date().toISOString();

    recordAudit(adv.email, 'ADVERTISER_CAMPAIGN_UPDATED', 'advertisement', ad.id, `Updated campaign "${ad.name}"`);
    persistState();
    res.json({ data: ad });
  });

  // =========================================================================
  // 3. ADMIN AMS DASHBOARD, CRUD, WORKFLOWS, PLACEMENTS, BILLING & SETTINGS
  // =========================================================================

  app.get('/api/v1/admin/ams/dashboard', requireAdPerm('ads.view', 'ads.analytics'), (req, res) => {
    if (syncCampaignSchedules(state)) persistState();
    const filter = {
      dateRange: (typeof req.query.dateRange === 'string' ? req.query.dateRange : '30d') as
        | '24h'
        | '7d'
        | '30d'
        | '90d'
        | 'all',
      advertiserId: typeof req.query.advertiserId === 'string' ? req.query.advertiserId : 'all',
      campaignName: typeof req.query.campaignName === 'string' ? req.query.campaignName : '',
      placement: typeof req.query.placement === 'string' ? req.query.placement : 'all',
      format: typeof req.query.format === 'string' ? req.query.format : 'all',
      status: typeof req.query.status === 'string' ? req.query.status : 'all',
      language: typeof req.query.language === 'string' ? req.query.language : 'all',
      category: typeof req.query.category === 'string' ? req.query.category : 'all',
    };

    const summary = buildAdAnalyticsSummary({
      ads: state.ads,
      events: state.events,
      placements: state.placements,
      filter,
    });

    res.json({
      summary,
      ads: state.ads,
      advertisers: state.advertisers.map(toPublicAdvertiser),
      placements: state.placements,
      invoices: state.invoices,
      settings: state.settings,
      recentEventsCount: state.events.length,
    });
  });

  // Create advertisement (all 22+ fields validated on backend)
  app.post('/api/v1/admin/ads', requireAdPerm('ads.create'), (req, res) => {
    const session = (req as Request & { adminSession?: AdminSessionLike }).adminSession!;
    const body = req.body || {};

    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
    if (name.length < 2) return res.status(400).json({ error: 'Advertisement title is required.' });

    const placement: AdPlacement = isValidPlacement(body.placement)
      ? toCanonicalPlacement(body.placement)
      : 'home_sidebar';

    const provider: AdProvider = ALLOWED_AD_PROVIDERS.includes(body.provider) ? body.provider : 'direct';
    const format: AdFormat = ALLOWED_AD_FORMATS.includes(body.format) ? body.format : 'banner';
    const bannerSize: BannerSizePreset = ALLOWED_BANNER_SIZES.includes(body.bannerSize)
      ? body.bannerSize
      : 'fluid';
    const creativeType = normalizeAdCreativeType(body.creativeType);

    const desktopImageUrl = sanitizeAdImageUrl(body.desktopImageUrl || body.imageUrl);
    const mobileImageUrl = sanitizeAdImageUrl(body.mobileImageUrl || body.desktopImageUrl || body.imageUrl);
    const cleanAdCode = normalizeAdCode(body.adCode);
    const headlineEn = String(body.headlineEn || name).trim().slice(0, 180);

    // Network providers (adsense/gam) can render via slot ID or ad unit path without requiring image/headline
    const isNetworkSlot =
      (provider === 'adsense' && typeof body.adsenseSlotId === 'string' && body.adsenseSlotId.trim().length >= 4) ||
      (provider === 'gam' && typeof body.gamAdUnitPath === 'string' && isValidGamAdUnitPath(body.gamAdUnitPath));

    if (!isNetworkSlot) {
      const validation = validateAdCreativeInput({
        creativeType,
        headlineEn,
        desktopImageUrl,
        mobileImageUrl,
        imageUrl: desktopImageUrl,
        adCode: cleanAdCode,
      });
      if (!validation.valid) {
        return res.status(400).json({ error: validation.error });
      }
    }

    const targetUrlRaw = body.targetUrl ?? '/';
    const urlCheck = validateDestinationUrl(targetUrlRaw);
    if (!urlCheck.valid) {
      return res.status(400).json({ error: urlCheck.error });
    }

    const startsAt = sanitizeIsoDate(body.startsAt);
    const endsAt = sanitizeIsoDate(body.endsAt);
    if (startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt)) {
      return res.status(400).json({ error: 'End date and time must be later than start date and time.' });
    }

    const pricingModel: PricingModel = ['cpm', 'cpc', 'flat_rate', 'network'].includes(body.pricingModel)
      ? body.pricingModel
      : provider === 'adsense' || provider === 'gam'
        ? 'network'
        : 'flat_rate';

    const canApprove = hasAdPermission(session.permissions, 'ads.approve');
    const canPublish = hasAdPermission(session.permissions, 'ads.publish');
    const requestedApproval: ApprovalStatus = ALLOWED_APPROVAL_STATUSES.includes(body.approvalStatus)
      ? body.approvalStatus
      : canApprove
        ? 'approved'
        : 'pending';
    const approvalStatus: ApprovalStatus = canApprove ? requestedApproval : 'pending';

    const requestedStatus: CampaignStatus = ALLOWED_CAMPAIGN_STATUSES.includes(body.campaignStatus)
      ? body.campaignStatus
      : body.active === false
        ? 'paused'
        : 'active';

    let campaignStatus: CampaignStatus = requestedStatus;
    let active = body.active !== false;
    if (approvalStatus !== 'approved') {
      campaignStatus = approvalStatus === 'rejected' ? 'rejected' : 'pending_approval';
      active = false;
    } else if (!canPublish && (campaignStatus === 'active' || active)) {
      campaignStatus = 'draft';
      active = false;
    } else if (startsAt && Date.parse(startsAt) > Date.now() && campaignStatus === 'active') {
      campaignStatus = 'scheduled';
    }

    const now = new Date().toISOString();
    const ad: Advertisement = {
      id: `ad-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      campaignId: typeof body.campaignId === 'string' && body.campaignId.trim()
        ? body.campaignId.trim().slice(0, 60)
        : `camp-${Date.now().toString(36)}`,
      campaignName: String(body.campaignName || name).trim().slice(0, 120),
      advertiserId: typeof body.advertiserId === 'string' && body.advertiserId.trim()
        ? body.advertiserId.trim().slice(0, 80)
        : 'house-editorial',
      advertiserName: String(body.advertiserName || (provider === 'house' ? 'Livenow24x7.com Editorial' : 'Direct Sponsor')).trim().slice(0, 120),
      advertiserContact: String(body.advertiserContact || '').trim().slice(0, 160),
      placement,
      provider,
      format,
      creativeType,
      bannerSize,
      desktopImageUrl: desktopImageUrl || undefined,
      mobileImageUrl: mobileImageUrl || undefined,
      imageUrl: desktopImageUrl || undefined,
      imageAlt: String(body.imageAlt || headlineEn || name).trim().slice(0, 180),
      adCode: creativeType === 'code' ? cleanAdCode : cleanAdCode || undefined,
      codeHeight: normalizeAdCodeHeight(body.codeHeight, placement),
      adsenseSlotId: typeof body.adsenseSlotId === 'string' && body.adsenseSlotId.trim()
        ? body.adsenseSlotId.trim().replace(/[^0-9A-Za-z_-]/g, '').slice(0, 40)
        : undefined,
      gamAdUnitPath: typeof body.gamAdUnitPath === 'string' && isValidGamAdUnitPath(body.gamAdUnitPath)
        ? body.gamAdUnitPath.trim()
        : undefined,
      videoUrl: typeof body.videoUrl === 'string' && body.videoUrl.trim()
        ? validateDestinationUrl(body.videoUrl).url || undefined
        : undefined,
      videoSkipSeconds: sanitizeNumber(body.videoSkipSeconds, 3, 15, 5),
      headlineEn: headlineEn || name,
      headlineHi: String(body.headlineHi || headlineEn || name).trim().slice(0, 180),
      bodyEn: String(body.bodyEn || '').trim().slice(0, 300),
      bodyHi: String(body.bodyHi || body.bodyEn || '').trim().slice(0, 300),
      ctaEn: String(body.ctaEn || 'Learn More').trim().slice(0, 40),
      ctaHi: String(body.ctaHi || 'जानें').trim().slice(0, 40),
      targetUrl: urlCheck.url,
      slotCode: String(body.slotCode || `SLOT-${Date.now().toString().slice(-4)}`).trim().slice(0, 40),
      startsAt,
      endsAt,
      budgetInr: sanitizeNumber(body.budgetInr, 0, 100_000_000, 0),
      pricingModel,
      rateInr: sanitizeNumber(body.rateInr, 0, 100_000_000, 0),
      targetLanguage: sanitizeLanguageTarget(body.targetLanguage),
      targetCategories: sanitizeCategories(body.targetCategories, validCategorySlugs()),
      targetDevices: sanitizeDevices(body.targetDevices),
      priority: sanitizeNumber(body.priority, 1, 100, 60),
      frequencyCapPerSession: sanitizeNumber(body.frequencyCapPerSession, 0, 100, 0),
      maxImpressions: sanitizeNumber(body.maxImpressions, 0, 500_000_000, 0),
      maxClicks: sanitizeNumber(body.maxClicks, 0, 50_000_000, 0),
      active,
      campaignStatus,
      approvalStatus,
      approvedBy: approvalStatus === 'approved' ? session.email : undefined,
      approvedAt: approvalStatus === 'approved' ? now : undefined,
      impressions: 0,
      clicks: 0,
      validImpressions: 0,
      validClicks: 0,
      filteredBotEvents: 0,
      createdAt: now,
      updatedAt: now,
    };

    state.ads.unshift(ad);
    recordAudit(
      session.email,
      'AD_CREATED',
      'advertisement',
      ad.id,
      `Created ${ad.provider}/${ad.format} ad "${ad.name}" on ${ad.placement} (${ad.campaignStatus})`
    );
    persistState();
    broadcastEvent('catalog_updated', { updatedAt: now });
    res.status(201).json({ data: ad });
  });

  // Update advertisement
  app.put('/api/v1/admin/ads/:id', requireAdPerm('ads.edit'), (req, res) => {
    const session = (req as Request & { adminSession?: AdminSessionLike }).adminSession!;
    const ad = state.ads.find((a) => a.id === req.params.id);
    if (!ad) return res.status(404).json({ error: 'Advertisement not found.' });
    const body = req.body || {};

    const nextPlacement = isValidPlacement(body.placement) ? toCanonicalPlacement(body.placement) : ad.placement;
    const nextProvider: AdProvider = ALLOWED_AD_PROVIDERS.includes(body.provider) ? body.provider : ad.provider;

    if (body.targetUrl !== undefined) {
      const urlCheck = validateDestinationUrl(body.targetUrl);
      if (!urlCheck.valid) return res.status(400).json({ error: urlCheck.error });
      ad.targetUrl = urlCheck.url;
    }

    const nextCreativeType =
      body.creativeType !== undefined ? normalizeAdCreativeType(body.creativeType) : ad.creativeType || 'text';
    const nextDesktopImg =
      body.desktopImageUrl !== undefined
        ? sanitizeAdImageUrl(body.desktopImageUrl)
        : body.imageUrl !== undefined
          ? sanitizeAdImageUrl(body.imageUrl)
          : ad.desktopImageUrl || ad.imageUrl || '';
    const nextMobileImg =
      body.mobileImageUrl !== undefined
        ? sanitizeAdImageUrl(body.mobileImageUrl)
        : ad.mobileImageUrl || nextDesktopImg;
    const nextAdCode = body.adCode !== undefined ? normalizeAdCode(body.adCode) : ad.adCode || '';
    const nextHeadlineEn =
      typeof body.headlineEn === 'string' && body.headlineEn.trim()
        ? body.headlineEn.trim().slice(0, 180)
        : ad.headlineEn;

    const isNetworkSlot =
      (nextProvider === 'adsense' && Boolean(body.adsenseSlotId || ad.adsenseSlotId)) ||
      (nextProvider === 'gam' && Boolean(body.gamAdUnitPath || ad.gamAdUnitPath));

    if (
      !isNetworkSlot &&
      (body.creativeType !== undefined ||
        body.desktopImageUrl !== undefined ||
        body.mobileImageUrl !== undefined ||
        body.imageUrl !== undefined ||
        body.adCode !== undefined)
    ) {
      const check = validateAdCreativeInput({
        creativeType: nextCreativeType,
        headlineEn: nextHeadlineEn,
        desktopImageUrl: nextDesktopImg,
        mobileImageUrl: nextMobileImg,
        imageUrl: nextDesktopImg,
        adCode: nextAdCode,
      });
      if (!check.valid) return res.status(400).json({ error: check.error });
    }

    const nextStartsAt = body.startsAt !== undefined ? sanitizeIsoDate(body.startsAt) : ad.startsAt;
    const nextEndsAt = body.endsAt !== undefined ? sanitizeIsoDate(body.endsAt) : ad.endsAt;
    if (nextStartsAt && nextEndsAt && Date.parse(nextEndsAt) <= Date.parse(nextStartsAt)) {
      return res.status(400).json({ error: 'End date and time must be later than start date and time.' });
    }

    if (typeof body.name === 'string' && body.name.trim().length >= 2) ad.name = body.name.trim().slice(0, 120);
    if (typeof body.campaignName === 'string') ad.campaignName = body.campaignName.trim().slice(0, 120);
    if (typeof body.advertiserId === 'string' && body.advertiserId.trim()) ad.advertiserId = body.advertiserId.trim().slice(0, 80);
    if (typeof body.advertiserName === 'string') ad.advertiserName = body.advertiserName.trim().slice(0, 120);
    if (typeof body.advertiserContact === 'string') ad.advertiserContact = body.advertiserContact.trim().slice(0, 160);

    ad.placement = nextPlacement;
    ad.provider = nextProvider;
    if (ALLOWED_AD_FORMATS.includes(body.format)) ad.format = body.format;
    if (ALLOWED_BANNER_SIZES.includes(body.bannerSize)) ad.bannerSize = body.bannerSize;
    ad.creativeType = nextCreativeType;
    ad.desktopImageUrl = nextDesktopImg || undefined;
    ad.mobileImageUrl = nextMobileImg || undefined;
    ad.imageUrl = nextDesktopImg || undefined;
    ad.adCode = nextAdCode || undefined;
    if (body.codeHeight !== undefined) ad.codeHeight = normalizeAdCodeHeight(body.codeHeight, nextPlacement);
    if (typeof body.imageAlt === 'string') ad.imageAlt = body.imageAlt.trim().slice(0, 180);
    if (typeof body.adsenseSlotId === 'string') {
      ad.adsenseSlotId = body.adsenseSlotId.trim().replace(/[^0-9A-Za-z_-]/g, '').slice(0, 40) || undefined;
    }
    if (typeof body.gamAdUnitPath === 'string') {
      ad.gamAdUnitPath = isValidGamAdUnitPath(body.gamAdUnitPath) ? body.gamAdUnitPath.trim() : undefined;
    }
    if (typeof body.videoSkipSeconds === 'number') {
      ad.videoSkipSeconds = sanitizeNumber(body.videoSkipSeconds, 3, 15, 5);
    }

    ad.headlineEn = nextHeadlineEn;
    if (typeof body.headlineHi === 'string' && body.headlineHi.trim()) ad.headlineHi = body.headlineHi.trim().slice(0, 180);
    if (typeof body.bodyEn === 'string') ad.bodyEn = body.bodyEn.trim().slice(0, 300);
    if (typeof body.bodyHi === 'string') ad.bodyHi = body.bodyHi.trim().slice(0, 300);
    if (typeof body.ctaEn === 'string' && body.ctaEn.trim()) ad.ctaEn = body.ctaEn.trim().slice(0, 40);
    if (typeof body.ctaHi === 'string' && body.ctaHi.trim()) ad.ctaHi = body.ctaHi.trim().slice(0, 40);
    if (typeof body.slotCode === 'string' && body.slotCode.trim()) ad.slotCode = body.slotCode.trim().slice(0, 40);

    ad.startsAt = nextStartsAt;
    ad.endsAt = nextEndsAt;
    if (body.budgetInr !== undefined) ad.budgetInr = sanitizeNumber(body.budgetInr, 0, 100_000_000, 0);
    if (['cpm', 'cpc', 'flat_rate', 'network'].includes(body.pricingModel)) ad.pricingModel = body.pricingModel;
    if (body.rateInr !== undefined) ad.rateInr = sanitizeNumber(body.rateInr, 0, 100_000_000, 0);
    if (body.targetLanguage !== undefined) ad.targetLanguage = sanitizeLanguageTarget(body.targetLanguage);
    if (body.targetCategories !== undefined) ad.targetCategories = sanitizeCategories(body.targetCategories, validCategorySlugs());
    if (body.targetDevices !== undefined) ad.targetDevices = sanitizeDevices(body.targetDevices);
    if (body.priority !== undefined) ad.priority = sanitizeNumber(body.priority, 1, 100, 60);
    if (body.frequencyCapPerSession !== undefined) {
      ad.frequencyCapPerSession = sanitizeNumber(body.frequencyCapPerSession, 0, 100, 0);
    }
    if (body.maxImpressions !== undefined) ad.maxImpressions = sanitizeNumber(body.maxImpressions, 0, 500_000_000, 0);
    if (body.maxClicks !== undefined) ad.maxClicks = sanitizeNumber(body.maxClicks, 0, 50_000_000, 0);

    if (typeof body.active === 'boolean' && hasAdPermission(session.permissions, 'ads.publish')) {
      if (body.active && ad.approvalStatus !== 'approved') {
        return res.status(400).json({ error: 'Approve this campaign before activating it.' });
      }
      ad.active = body.active;
      ad.campaignStatus = body.active ? evaluateCampaignStatus({ ...ad, campaignStatus: 'active', active: true }) : 'paused';
    }

    ad.updatedAt = new Date().toISOString();
    recordAudit(session.email, 'AD_UPDATED', 'advertisement', ad.id, `Updated ad "${ad.name}" (${ad.campaignStatus})`);
    persistState();
    broadcastEvent('catalog_updated', { updatedAt: ad.updatedAt });
    res.json({ data: ad });
  });

  // Duplicate advertisement
  app.post('/api/v1/admin/ads/:id/duplicate', requireAdPerm('ads.create'), (req, res) => {
    const session = (req as Request & { adminSession?: AdminSessionLike }).adminSession!;
    const source = state.ads.find((a) => a.id === req.params.id);
    if (!source) return res.status(404).json({ error: 'Source advertisement not found.' });

    const now = new Date().toISOString();
    const copy: Advertisement = {
      ...structuredClone(source),
      id: `ad-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${source.name} (Copy)`.slice(0, 120),
      slotCode: `${source.slotCode}-COPY`.slice(0, 40),
      active: false,
      campaignStatus: 'draft',
      approvalStatus: hasAdPermission(session.permissions, 'ads.approve') ? 'approved' : 'pending',
      impressions: 0,
      clicks: 0,
      validImpressions: 0,
      validClicks: 0,
      filteredBotEvents: 0,
      createdAt: now,
      updatedAt: now,
    };

    state.ads.unshift(copy);
    recordAudit(session.email, 'AD_DUPLICATED', 'advertisement', copy.id, `Duplicated "${source.name}"`);
    persistState();
    res.status(201).json({ data: copy });
  });

  // Lifecycle transition: activate | pause | schedule | expire | archive
  app.post('/api/v1/admin/ads/:id/status', requireAdPerm('ads.publish'), (req, res) => {
    const session = (req as Request & { adminSession?: AdminSessionLike }).adminSession!;
    const ad = state.ads.find((a) => a.id === req.params.id);
    if (!ad) return res.status(404).json({ error: 'Advertisement not found.' });

    const action = req.body?.action;
    const now = new Date().toISOString();

    if (action === 'activate') {
      if (ad.approvalStatus !== 'approved') {
        return res.status(400).json({ error: 'Only approved campaigns can be activated.' });
      }
      ad.active = true;
      ad.campaignStatus = 'active';
      // Clear expired end date if admin explicitly reactivates with a new endsAt
      if (req.body?.endsAt) {
        ad.endsAt = sanitizeIsoDate(req.body.endsAt);
      }
    } else if (action === 'pause') {
      ad.active = false;
      ad.campaignStatus = 'paused';
    } else if (action === 'schedule') {
      if (ad.approvalStatus !== 'approved') {
        return res.status(400).json({ error: 'Approve the campaign before scheduling it.' });
      }
      const startIso = sanitizeIsoDate(req.body?.startsAt || ad.startsAt);
      if (!startIso) return res.status(400).json({ error: 'Provide a valid future start date to schedule.' });
      ad.startsAt = startIso;
      if (req.body?.endsAt) ad.endsAt = sanitizeIsoDate(req.body.endsAt);
      ad.active = true;
      ad.campaignStatus = Date.parse(startIso) > Date.now() ? 'scheduled' : 'active';
    } else if (action === 'expire') {
      ad.active = false;
      ad.campaignStatus = 'expired';
      ad.endsAt = now;
    } else if (action === 'archive') {
      ad.active = false;
      ad.campaignStatus = 'archived';
    } else {
      return res.status(400).json({ error: 'Unsupported status action. Use activate, pause, schedule, expire, or archive.' });
    }

    ad.updatedAt = now;
    recordAudit(session.email, 'AD_STATUS_CHANGED', 'advertisement', ad.id, `Changed "${ad.name}" -> ${ad.campaignStatus}`);
    persistState();
    broadcastEvent('catalog_updated', { updatedAt: now });
    res.json({ data: ad });
  });

  // Approval workflow: approve | reject
  app.post('/api/v1/admin/ads/:id/approval', requireAdPerm('ads.approve'), (req, res) => {
    const session = (req as Request & { adminSession?: AdminSessionLike }).adminSession!;
    const ad = state.ads.find((a) => a.id === req.params.id);
    if (!ad) return res.status(404).json({ error: 'Advertisement not found.' });

    const decision = req.body?.decision;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 300) : undefined;
    const now = new Date().toISOString();

    if (decision === 'approve') {
      ad.approvalStatus = 'approved';
      ad.approvedBy = session.email;
      ad.approvedAt = now;
      ad.rejectionReason = undefined;
      const shouldActivate = req.body?.activate !== false && hasAdPermission(session.permissions, 'ads.publish');
      if (shouldActivate) {
        ad.active = true;
        ad.campaignStatus = ad.startsAt && Date.parse(ad.startsAt) > Date.now() ? 'scheduled' : 'active';
      } else {
        ad.active = false;
        ad.campaignStatus = 'paused';
      }
    } else if (decision === 'reject') {
      ad.approvalStatus = 'rejected';
      ad.active = false;
      ad.campaignStatus = 'rejected';
      ad.rejectionReason = reason || 'Did not meet editorial or advertising policy guidelines.';
    } else {
      return res.status(400).json({ error: 'Decision must be "approve" or "reject".' });
    }

    ad.updatedAt = now;
    recordAudit(
      session.email,
      decision === 'approve' ? 'AD_APPROVED' : 'AD_REJECTED',
      'advertisement',
      ad.id,
      `${decision === 'approve' ? 'Approved' : 'Rejected'} campaign "${ad.name}"${reason ? ` (${reason})` : ''}`
    );
    persistState();
    broadcastEvent('catalog_updated', { updatedAt: now });
    res.json({ data: ad });
  });

  app.delete('/api/v1/admin/ads/:id', requireAdPerm('ads.delete'), (req, res) => {
    const session = (req as Request & { adminSession?: AdminSessionLike }).adminSession!;
    const idx = state.ads.findIndex((a) => a.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Advertisement not found.' });
    const [removed] = state.ads.splice(idx, 1);
    recordAudit(session.email, 'AD_DELETED', 'advertisement', removed.id, `Deleted advertisement "${removed.name}"`);
    persistState();
    broadcastEvent('catalog_updated', { updatedAt: new Date().toISOString() });
    res.json({ ok: true });
  });

  // Placements registry management
  app.get('/api/v1/admin/ams/placements', requireAdPerm('ads.view', 'ads.settings'), (_req, res) => {
    res.json({ data: state.placements });
  });

  app.put('/api/v1/admin/ams/placements/:id', requireAdPerm('ads.settings'), (req, res) => {
    const session = (req as Request & { adminSession?: AdminSessionLike }).adminSession!;
    const placement = state.placements.find((p) => p.id === req.params.id);
    if (!placement) return res.status(404).json({ error: 'Placement not found.' });

    const body = req.body || {};
    if (typeof body.enabled === 'boolean') placement.enabled = body.enabled;
    if (['direct_first', 'adsense', 'gam'].includes(body.defaultProviderMode)) {
      placement.defaultProviderMode = body.defaultProviderMode;
    }
    if (typeof body.adsenseSlotId === 'string') {
      placement.adsenseSlotId = body.adsenseSlotId.trim().replace(/[^0-9A-Za-z_-]/g, '').slice(0, 40) || undefined;
    }
    if (typeof body.gamAdUnitPath === 'string') {
      const trimmed = body.gamAdUnitPath.trim();
      if (trimmed && !isValidGamAdUnitPath(trimmed)) {
        return res.status(400).json({ error: 'GAM ad unit path must look like /12345678/slot_name.' });
      }
      placement.gamAdUnitPath = trimmed || undefined;
    }

    recordAudit(
      session.email,
      'AD_PLACEMENT_UPDATED',
      'ad_placement',
      placement.id,
      `Updated placement ${placement.id} (enabled=${placement.enabled}, mode=${placement.defaultProviderMode})`
    );
    persistState();
    broadcastEvent('catalog_updated', { updatedAt: new Date().toISOString() });
    res.json({ data: placement });
  });

  // Direct Advertisers management
  app.get('/api/v1/admin/ams/advertisers', requireAdPerm('ads.view', 'ads.approve'), (_req, res) => {
    res.json({ data: state.advertisers.map(toPublicAdvertiser) });
  });

  app.put('/api/v1/admin/ams/advertisers/:id', requireAdPerm('ads.approve', 'ads.edit'), (req, res) => {
    const session = (req as Request & { adminSession?: AdminSessionLike }).adminSession!;
    const adv = state.advertisers.find((a) => a.id === req.params.id);
    if (!adv) return res.status(404).json({ error: 'Advertiser not found.' });
    const body = req.body || {};
    if (['active', 'pending', 'suspended'].includes(body.status)) {
      adv.status = body.status;
    }
    if (typeof body.companyName === 'string' && body.companyName.trim().length >= 2) {
      adv.companyName = body.companyName.trim().slice(0, 120);
    }
    adv.updatedAt = new Date().toISOString();
    if (adv.status === 'suspended') {
      advertiserSessionManager.revokeForSubject(adv.id);
      syncAdvertiserSessionsToState();
    }
    recordAudit(session.email, 'ADVERTISER_UPDATED', 'advertiser', adv.id, `Set advertiser ${adv.companyName} status=${adv.status}`);
    persistState();
    res.json({ data: toPublicAdvertiser(adv) });
  });

  app.delete('/api/v1/admin/ams/advertisers/:id', requireAdPerm('ads.delete'), (req, res) => {
    const session = (req as Request & { adminSession?: AdminSessionLike }).adminSession!;
    const idx = state.advertisers.findIndex((a) => a.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Advertiser not found.' });
    const [removed] = state.advertisers.splice(idx, 1);
    advertiserSessionManager.revokeForSubject(removed.id);
    syncAdvertiserSessionsToState();
    recordAudit(session.email, 'ADVERTISER_DELETED', 'advertiser', removed.id, `Deleted advertiser account ${removed.email}`);
    persistState();
    res.json({ ok: true });
  });

  app.post('/api/v1/admin/ams/sessions/revoke-all', requireAdPerm('ads.settings'), (req, res) => {
    const session = (req as Request & { adminSession?: AdminSessionLike }).adminSession!;
    const revoked = advertiserSessionManager.revokeAllGlobal();
    syncAdvertiserSessionsToState();
    recordAudit(session.email, 'ADVERTISER_SESSIONS_REVOKED_ALL', 'auth', 'global', `Revoked ${revoked} advertiser sessions globally`);
    persistState();
    res.json({ ok: true, revoked, epoch: advertiserSessionManager.getEpoch() });
  });

  // Billing & Invoices management
  app.get('/api/v1/admin/ams/invoices', requireAdPerm('ads.billing', 'ads.view'), (_req, res) => {
    res.json({ data: state.invoices });
  });

  app.put('/api/v1/admin/ams/invoices/:id', requireAdPerm('ads.billing'), (req, res) => {
    const session = (req as Request & { adminSession?: AdminSessionLike }).adminSession!;
    const inv = state.invoices.find((i) => i.id === req.params.id);
    if (!inv) return res.status(404).json({ error: 'Invoice not found.' });
    const status = req.body?.status;
    if (!['draft', 'issued', 'paid', 'void'].includes(status)) {
      return res.status(400).json({ error: 'Invalid invoice status.' });
    }
    inv.status = status;
    if (status === 'paid' && !inv.paidAt) {
      inv.paidAt = new Date().toISOString();
    }
    recordAudit(session.email, 'AD_INVOICE_UPDATED', 'ad_invoice', inv.id, `Marked invoice ${inv.invoiceNumber} as ${inv.status}`);
    persistState();
    res.json({ data: inv });
  });

  // Ad Networks (AdSense, GAM, AdMob Web) & Consent Settings
  app.get('/api/v1/admin/ams/settings', requireAdPerm('ads.view', 'ads.settings'), (_req, res) => {
    res.json({ data: state.settings });
  });

  app.put('/api/v1/admin/ams/settings', requireAdPerm('ads.settings'), (req, res) => {
    const session = (req as Request & { adminSession?: AdminSessionLike }).adminSession!;
    const body = req.body || {};

    if (typeof body.adsensePublisherId === 'string') {
      const pubId = body.adsensePublisherId.trim();
      if (pubId && !isValidAdSensePublisherId(pubId)) {
        return res.status(400).json({ error: 'AdSense Publisher ID must match ca-pub-XXXXXXXXXXXXXXXX.' });
      }
      state.settings.adsensePublisherId = pubId;
    }
    if (typeof body.adsenseEnabled === 'boolean') state.settings.adsenseEnabled = body.adsenseEnabled;
    if (typeof body.adsenseAutoAds === 'boolean') state.settings.adsenseAutoAds = body.adsenseAutoAds;

    if (typeof body.gamNetworkCode === 'string') {
      const netCode = body.gamNetworkCode.trim().slice(0, 80);
      if (netCode && !/^\/?[0-9]{4,16}(\/[A-Za-z0-9_.-]+)?$/.test(netCode)) {
        return res.status(400).json({ error: 'Enter a valid Google Ad Manager network code (e.g. /12345678/livenow24x7).' });
      }
      state.settings.gamNetworkCode = netCode;
    }
    if (typeof body.gamEnabled === 'boolean') state.settings.gamEnabled = body.gamEnabled;
    if (typeof body.gamSingleRequest === 'boolean') state.settings.gamSingleRequest = body.gamSingleRequest;
    if (typeof body.gamLazyLoad === 'boolean') state.settings.gamLazyLoad = body.gamLazyLoad;

    if (typeof body.admobWebEnabled === 'boolean') state.settings.admobWebEnabled = body.admobWebEnabled;
    if (typeof body.admobAppId === 'string') state.settings.admobAppId = body.admobAppId.trim().slice(0, 80);

    if (typeof body.consentRequired === 'boolean') state.settings.consentRequired = body.consentRequired;
    if (typeof body.defaultNonPersonalizedAds === 'boolean') {
      state.settings.defaultNonPersonalizedAds = body.defaultNonPersonalizedAds;
    }
    if (body.dataRetentionDays !== undefined) {
      state.settings.dataRetentionDays = sanitizeNumber(body.dataRetentionDays, 7, 365, 90);
    }
    if (typeof body.allowDirectAdvertiserSignup === 'boolean') {
      state.settings.allowDirectAdvertiserSignup = body.allowDirectAdvertiserSignup;
    }
    if (typeof body.disclosureTextEn === 'string' && body.disclosureTextEn.trim()) {
      state.settings.disclosureTextEn = body.disclosureTextEn.trim().slice(0, 80);
    }
    if (typeof body.disclosureTextHi === 'string' && body.disclosureTextHi.trim()) {
      state.settings.disclosureTextHi = body.disclosureTextHi.trim().slice(0, 80);
    }
    if (typeof body.privacyPolicyUrl === 'string' && body.privacyPolicyUrl.trim()) {
      const urlCheck = validateDestinationUrl(body.privacyPolicyUrl);
      if (urlCheck.valid) state.settings.privacyPolicyUrl = urlCheck.url;
    }

    state.settings.updatedAt = new Date().toISOString();
    recordAudit(session.email, 'AD_SETTINGS_UPDATED', 'ad_settings', 'global', 'Updated AdSense / GAM / Consent settings');
    persistState();
    broadcastEvent('catalog_updated', { updatedAt: state.settings.updatedAt });
    res.json({ data: state.settings });
  });

  return {
    advertiserSessionManager,
    revokeAllAdvertiserSessions: () => {
      const revoked = advertiserSessionManager.revokeAllGlobal();
      syncAdvertiserSessionsToState();
      persistState();
      return revoked;
    },
    cleanup: () => {
      if (ownedRateLimitStore) {
        ownedRateLimitStore.cleanup();
      }
    },
  };
}
