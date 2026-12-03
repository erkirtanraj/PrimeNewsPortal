import crypto from 'node:crypto';
import type { Request, Response } from 'express';

export interface HashedSessionRecord {
  sessionId: string;
  tokenHash: string;
  subjectId: string;
  email: string;
  createdAt: number;
  expiresAt: number;
  lastSeenAt: number;
  epoch: number;
}

export interface SessionStoreConfig {
  prefix: 'cms' | 'adv';
  cookieName: string;
  cookiePath: string;
  ttlMs: number;
  maxTotalSessions: number;
  maxSessionsPerSubject: number;
  sessionSecret: string;
}

export interface CookieSecurityOptions {
  isProd: boolean;
  sameSite: 'lax' | 'strict' | 'none';
}

export function hashSessionToken(rawToken: string, sessionSecret: string): string {
  return crypto.createHmac('sha256', sessionSecret).update(rawToken).digest('hex');
}

export function timingSafeHexEqual(aHex: string, bHex: string): boolean {
  if (aHex.length !== bHex.length) return false;
  const a = Buffer.from(aHex, 'hex');
  const b = Buffer.from(bHex, 'hex');
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

export function isRequestOverHttps(req: Request, isProd: boolean): boolean {
  // Rely on Express's req.secure (which respects TRUST_PROXY) rather than blindly reading X-Forwarded-Proto
  if (req.secure) return true;
  if (isProd) return true;
  return false;
}

export function readCookieFromRequest(req: Request, name: string): string | null {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      const val = part.slice(idx + 1).trim();
      try {
        return decodeURIComponent(val);
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function appendSessionCookie(
  req: Request,
  res: Response,
  name: string,
  token: string,
  cookiePath: string,
  maxAgeSeconds: number,
  options: CookieSecurityOptions
): void {
  const isHttps = isRequestOverHttps(req, options.isProd);
  const parts = [
    `${name}=${encodeURIComponent(token)}`,
    `Path=${cookiePath}`,
    'HttpOnly',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
  ];

  if (options.sameSite === 'none' && isHttps) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else if (options.sameSite === 'strict') {
    parts.push('SameSite=Strict');
    if (isHttps) parts.push('Secure');
  } else {
    parts.push('SameSite=Lax');
    if (isHttps) parts.push('Secure');
  }

  res.append('Set-Cookie', parts.join('; '));
}

function normalizeOrigin(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Enforces CSRF protection for cookie-authenticated state-changing requests.
 * Rejects cross-origin requests and unverified cross-site form submissions.
 */
export function verifyCookieCsrf(
  req: Request,
  allowedOrigins: string[],
  options: { isProd: boolean }
): { ok: boolean; reason?: string } {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return { ok: true };
  }

  const originHeader = normalizeOrigin(typeof req.headers.origin === 'string' ? req.headers.origin : undefined);
  const refererOrigin = normalizeOrigin(typeof req.headers.referer === 'string' ? req.headers.referer : undefined);
  const secFetchSite = typeof req.headers['sec-fetch-site'] === 'string'
    ? req.headers['sec-fetch-site'].toLowerCase()
    : '';
  const hasCustomHeader =
    typeof req.headers['x-requested-with'] === 'string' && req.headers['x-requested-with'].trim().length > 0;

  const allowedSet = new Set(allowedOrigins.map((o) => o.toLowerCase()));
  const host = typeof req.headers.host === 'string' ? req.headers.host.trim() : '';
  if (host) {
    allowedSet.add(`http://${host}`.toLowerCase());
    allowedSet.add(`https://${host}`.toLowerCase());
  }

  // Block explicit cross-site fetches unless the origin is explicitly allowlisted
  if (secFetchSite === 'cross-site' && (!originHeader || !allowedSet.has(originHeader.toLowerCase()))) {
    return { ok: false, reason: 'Cross-site cookie mutation rejected by CSRF protection.' };
  }

  if (originHeader) {
    if (!allowedSet.has(originHeader.toLowerCase())) {
      return { ok: false, reason: `Untrusted request origin (${originHeader}) rejected by CSRF protection.` };
    }
    return { ok: true };
  }

  if (refererOrigin) {
    if (!allowedSet.has(refererOrigin.toLowerCase())) {
      return { ok: false, reason: 'Untrusted Referer origin rejected by CSRF protection.' };
    }
    return { ok: true };
  }

  // If neither Origin nor Referer is present, require an explicit non-simple header (e.g. X-Requested-With)
  // to prevent blind CSRF via form POSTs or non-CORS clients.
  if (hasCustomHeader) {
    return { ok: true };
  }

  return {
    ok: false,
    reason: 'Missing Origin/Referer or X-Requested-With header on cookie-authenticated write request.',
  };
}

/**
 * Cryptographic hashed session manager.
 * - Never stores raw bearer/cookie tokens at rest (stores HMAC-SHA256 hashes only).
 * - Automatically invalidates any legacy raw-token persisted records during migration.
 * - Enforces per-user session caps, global epoch invalidation, expiry pruning, and fixation prevention.
 */
export class HashedSessionManager {
  private readonly cfg: SessionStoreConfig;
  private sessions = new Map<string, HashedSessionRecord>();
  private epoch = 1;

  constructor(cfg: SessionStoreConfig) {
    this.cfg = cfg;
  }

  getEpoch(): number {
    return this.epoch;
  }

  /**
   * Hydrates hashed sessions from disk.
   * Any legacy entry containing a raw `token` instead of `tokenHash` is safely discarded
   * so legacy plaintext tokens are invalidated during migration.
   */
  hydrate(records: unknown, persistedEpoch?: number): { loaded: number; discardedLegacy: number } {
    this.sessions.clear();
    this.epoch =
      typeof persistedEpoch === 'number' && Number.isInteger(persistedEpoch) && persistedEpoch >= 1
        ? persistedEpoch
        : 1;

    let loaded = 0;
    let discardedLegacy = 0;
    const now = Date.now();

    if (!Array.isArray(records)) {
      return { loaded, discardedLegacy };
    }

    for (const item of records) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      // Legacy format had plaintext `token` and no `tokenHash` -> safely invalidate
      if (typeof rec.token === 'string' && typeof rec.tokenHash !== 'string') {
        discardedLegacy += 1;
        continue;
      }
      if (
        typeof rec.tokenHash !== 'string' ||
        !/^[a-f0-9]{64}$/.test(rec.tokenHash) ||
        typeof rec.subjectId !== 'string' ||
        typeof rec.email !== 'string' ||
        typeof rec.expiresAt !== 'number' ||
        rec.expiresAt <= now
      ) {
        continue;
      }
      const recordEpoch = typeof rec.epoch === 'number' ? rec.epoch : this.epoch;
      if (recordEpoch < this.epoch) {
        continue;
      }
      this.sessions.set(rec.tokenHash, {
        sessionId: typeof rec.sessionId === 'string' ? rec.sessionId : crypto.randomUUID(),
        tokenHash: rec.tokenHash,
        subjectId: rec.subjectId,
        email: rec.email,
        createdAt: typeof rec.createdAt === 'number' ? rec.createdAt : now,
        expiresAt: rec.expiresAt,
        lastSeenAt: typeof rec.lastSeenAt === 'number' ? rec.lastSeenAt : now,
        epoch: recordEpoch,
      });
      loaded += 1;
    }

    this.pruneExpired(now);
    return { loaded, discardedLegacy };
  }

  serialize(): HashedSessionRecord[] {
    this.pruneExpired();
    return Array.from(this.sessions.values())
      .sort((a, b) => b.lastSeenAt - a.lastSeenAt)
      .slice(0, this.cfg.maxTotalSessions);
  }

  pruneExpired(now: number = Date.now()): number {
    let removed = 0;
    for (const [hash, sess] of this.sessions.entries()) {
      if (sess.expiresAt <= now || sess.epoch < this.epoch) {
        this.sessions.delete(hash);
        removed += 1;
      }
    }
    return removed;
  }

  /**
   * Issues a fresh random token (preventing session fixation by revoking any prior token
   * supplied on the request and capping active sessions per subject).
   */
  issue(
    subjectId: string,
    email: string,
    req?: Request,
    res?: Response,
    cookieOptions?: CookieSecurityOptions
  ): { rawToken: string; record: HashedSessionRecord } {
    this.pruneExpired();

    // Prevent session fixation: if caller presented an existing token, revoke it before issuing a new one
    if (req) {
      const prior = this.extractToken(req);
      if (prior) {
        this.revokeRawToken(prior.token);
      }
    }

    const randomPart = crypto.randomBytes(32).toString('hex');
    const rawToken = `${this.cfg.prefix}_${randomPart}`;
    const tokenHash = hashSessionToken(rawToken, this.cfg.sessionSecret);
    const now = Date.now();
    const record: HashedSessionRecord = {
      sessionId: crypto.randomUUID(),
      tokenHash,
      subjectId,
      email,
      createdAt: now,
      expiresAt: now + this.cfg.ttlMs,
      lastSeenAt: now,
      epoch: this.epoch,
    };

    // Enforce per-user session cap (evict oldest sessions for this subject)
    const userSessions = Array.from(this.sessions.values())
      .filter((s) => s.subjectId === subjectId)
      .sort((a, b) => a.createdAt - b.createdAt);
    while (userSessions.length >= this.cfg.maxSessionsPerSubject) {
      const oldest = userSessions.shift();
      if (oldest) this.sessions.delete(oldest.tokenHash);
    }

    this.sessions.set(tokenHash, record);

    // Enforce global session cap
    if (this.sessions.size > this.cfg.maxTotalSessions) {
      const sorted = Array.from(this.sessions.values()).sort((a, b) => a.lastSeenAt - b.lastSeenAt);
      const excess = this.sessions.size - this.cfg.maxTotalSessions;
      for (let i = 0; i < excess; i += 1) {
        this.sessions.delete(sorted[i].tokenHash);
      }
    }

    if (req && res && cookieOptions) {
      appendSessionCookie(
        req,
        res,
        this.cfg.cookieName,
        rawToken,
        this.cfg.cookiePath,
        Math.floor(this.cfg.ttlMs / 1000),
        cookieOptions
      );
    }

    return { rawToken, record };
  }

  extractToken(req: Request): { token: string; source: 'cookie' | 'bearer' } | null {
    // Prefer HttpOnly cookie for browser authentication; allow explicit Authorization: Bearer where needed
    const cookieToken = readCookieFromRequest(req, this.cfg.cookieName);
    if (cookieToken && cookieToken.startsWith(`${this.cfg.prefix}_`)) {
      return { token: cookieToken, source: 'cookie' };
    }
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const candidate = authHeader.slice('Bearer '.length).trim();
      if (candidate) {
        return { token: candidate, source: 'bearer' };
      }
    }
    return null;
  }

  authenticate(
    req: Request,
    csrfOptions: { allowedOrigins: string[]; isProd: boolean }
  ): { record: HashedSessionRecord | null; source: 'cookie' | 'bearer' | null; csrfError?: string } {
    const extracted = this.extractToken(req);
    if (!extracted) return { record: null, source: null };

    if (extracted.source === 'cookie') {
      const csrf = verifyCookieCsrf(req, csrfOptions.allowedOrigins, { isProd: csrfOptions.isProd });
      if (!csrf.ok) {
        return { record: null, source: 'cookie', csrfError: csrf.reason };
      }
    }

    const candidateHash = hashSessionToken(extracted.token, this.cfg.sessionSecret);
    const stored = this.sessions.get(candidateHash);
    if (!stored || !timingSafeHexEqual(candidateHash, stored.tokenHash)) {
      return { record: null, source: extracted.source };
    }

    const now = Date.now();
    if (stored.expiresAt <= now || stored.epoch < this.epoch) {
      this.sessions.delete(candidateHash);
      return { record: null, source: extracted.source };
    }

    stored.lastSeenAt = now;
    return { record: stored, source: extracted.source };
  }

  revokeRawToken(rawToken: string): boolean {
    const tokenHash = hashSessionToken(rawToken, this.cfg.sessionSecret);
    return this.sessions.delete(tokenHash);
  }

  revokeByHash(tokenHash: string): boolean {
    return this.sessions.delete(tokenHash);
  }

  revokeForSubject(subjectId: string): number {
    let count = 0;
    for (const [hash, sess] of this.sessions.entries()) {
      if (sess.subjectId === subjectId) {
        this.sessions.delete(hash);
        count += 1;
      }
    }
    return count;
  }

  revokeAllGlobal(): number {
    const count = this.sessions.size;
    this.sessions.clear();
    this.epoch += 1;
    return count;
  }

  clearCookie(req: Request, res: Response, cookieOptions: CookieSecurityOptions): void {
    appendSessionCookie(req, res, this.cfg.cookieName, '', this.cfg.cookiePath, 0, cookieOptions);
  }

  activeCount(subjectId?: string): number {
    this.pruneExpired();
    if (!subjectId) return this.sessions.size;
    let count = 0;
    for (const sess of this.sessions.values()) {
      if (sess.subjectId === subjectId) count += 1;
    }
    return count;
  }
}
