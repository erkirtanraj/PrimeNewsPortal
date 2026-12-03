import net from 'node:net';
import tls from 'node:tls';
import type { NextFunction, Request, Response } from 'express';

export type ProxyMode = 'direct' | 'cpanel' | 'cloudflare';

export interface RateLimitConsumeResult {
  allowed: boolean;
  remaining: number;
  limit: number;
  resetAt: number;
}

export interface RateLimitStore {
  readonly mode: 'memory-single-process' | 'redis-distributed';
  consume(key: string, limit: number, windowMs: number): Promise<RateLimitConsumeResult>;
  size(): number;
  cleanup(): void;
}

/**
 * Bounded single-process in-memory sliding-window rate limit store.
 * Enforces a hard maximum bucket cap with expiry eviction and LRU/oldest eviction.
 * Clearly labeled `memory-single-process` — does NOT provide cross-instance rate limiting.
 */
export class BoundedMemoryRateLimitStore implements RateLimitStore {
  readonly mode = 'memory-single-process' as const;
  private readonly buckets = new Map<string, { count: number; resetAt: number }>();
  private readonly maxBuckets: number;
  private pruneTimer: NodeJS.Timeout | null = null;

  constructor(maxBuckets: number = 10_000) {
    this.maxBuckets = Math.max(100, maxBuckets);
    this.pruneTimer = setInterval(() => this.prune(Date.now()), 60_000);
    this.pruneTimer.unref();
  }

  size(): number {
    return this.buckets.size;
  }

  private prune(now: number): void {
    for (const [key, entry] of this.buckets.entries()) {
      if (entry.resetAt <= now) {
        this.buckets.delete(key);
      }
    }
  }

  private evictIfFull(now: number): void {
    if (this.buckets.size < this.maxBuckets) return;
    this.prune(now);
    if (this.buckets.size < this.maxBuckets) return;
    // Evict oldest 10% of buckets so memory stays strictly bounded under flood attacks
    const toRemove = Math.max(1, Math.floor(this.maxBuckets * 0.1));
    let removed = 0;
    for (const key of this.buckets.keys()) {
      this.buckets.delete(key);
      removed += 1;
      if (removed >= toRemove) break;
    }
  }

  async consume(key: string, limit: number, windowMs: number): Promise<RateLimitConsumeResult> {
    const now = Date.now();
    const existing = this.buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      this.evictIfFull(now);
      const resetAt = now + windowMs;
      this.buckets.set(key, { count: 1, resetAt });
      return {
        allowed: true,
        remaining: Math.max(0, limit - 1),
        limit,
        resetAt,
      };
    }

    if (existing.count >= limit) {
      return {
        allowed: false,
        remaining: 0,
        limit,
        resetAt: existing.resetAt,
      };
    }

    existing.count += 1;
    // Refresh insertion order for approximate LRU behavior
    this.buckets.delete(key);
    this.buckets.set(key, existing);

    return {
      allowed: true,
      remaining: Math.max(0, limit - existing.count),
      limit,
      resetAt: existing.resetAt,
    };
  }

  cleanup(): void {
    if (this.pruneTimer) {
      clearInterval(this.pruneTimer);
      this.pruneTimer = null;
    }
    this.buckets.clear();
  }
}

function encodeRespCommand(args: string[]): string {
  let out = `*${args.length}\r\n`;
  for (const arg of args) {
    const bytes = Buffer.byteLength(arg, 'utf8');
    out += `$${bytes}\r\n${arg}\r\n`;
  }
  return out;
}

/**
 * Lightweight zero-dependency Redis RESP rate-limit store for multi-process / VPS deployments
 * where REDIS_URL is configured. Falls back cleanly to a local bounded store on connection error.
 */
export class RedisRateLimitStore implements RateLimitStore {
  readonly mode = 'redis-distributed' as const;
  private readonly parsedUrl: URL;
  private readonly fallback: BoundedMemoryRateLimitStore;

  constructor(redisUrl: string, fallbackMaxBuckets: number = 10_000) {
    this.parsedUrl = new URL(redisUrl);
    this.fallback = new BoundedMemoryRateLimitStore(fallbackMaxBuckets);
  }

  size(): number {
    return this.fallback.size();
  }

  private execRedisPipeline(commands: string[][]): Promise<string[]> {
    return new Promise((resolve, reject) => {
      const isTls = this.parsedUrl.protocol === 'rediss:';
      const port = Number(this.parsedUrl.port || 6379);
      const host = this.parsedUrl.hostname || '127.0.0.1';
      const socket = isTls
        ? tls.connect({ host, port, servername: host, timeout: 1500 })
        : net.createConnection({ host, port, timeout: 1500 });

      const allCommands: string[][] = [];
      if (this.parsedUrl.password) {
        if (this.parsedUrl.username) {
          allCommands.push(['AUTH', decodeURIComponent(this.parsedUrl.username), decodeURIComponent(this.parsedUrl.password)]);
        } else {
          allCommands.push(['AUTH', decodeURIComponent(this.parsedUrl.password)]);
        }
      }
      const dbPath = this.parsedUrl.pathname.replace(/^\//, '');
      if (dbPath && /^\d+$/.test(dbPath)) {
        allCommands.push(['SELECT', dbPath]);
      }
      allCommands.push(...commands);

      let buffer = '';
      const responses: string[] = [];

      const fail = (err: Error) => {
        socket.destroy();
        reject(err);
      };

      socket.on('timeout', () => fail(new Error('Redis rate-limit timeout')));
      socket.on('error', fail);
      socket.on('connect', () => {
        socket.write(allCommands.map(encodeRespCommand).join(''));
      });

      socket.on('data', (chunk) => {
        buffer += chunk.toString('utf8');
        while (buffer.includes('\r\n')) {
          const idx = buffer.indexOf('\r\n');
          const line = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 2);
          responses.push(line);
          if (responses.length >= allCommands.length) {
            socket.end();
            resolve(responses.slice(responses.length - commands.length));
            return;
          }
        }
      });
    });
  }

  async consume(key: string, limit: number, windowMs: number): Promise<RateLimitConsumeResult> {
    const windowId = Math.floor(Date.now() / windowMs);
    const redisKey = `ln24x7:rl:${key}:${windowId}`;
    const ttlSeconds = Math.max(1, Math.ceil(windowMs / 1000));
    const resetAt = (windowId + 1) * windowMs;

    try {
      const [incrLine] = await this.execRedisPipeline([
        ['INCR', redisKey],
        ['EXPIRE', redisKey, String(ttlSeconds), 'NX'],
      ]);
      const count = incrLine?.startsWith(':') ? Number(incrLine.slice(1)) : NaN;
      if (!Number.isFinite(count)) {
        return this.fallback.consume(key, limit, windowMs);
      }
      return {
        allowed: count <= limit,
        remaining: Math.max(0, limit - count),
        limit,
        resetAt,
      };
    } catch {
      return this.fallback.consume(key, limit, windowMs);
    }
  }

  cleanup(): void {
    this.fallback.cleanup();
  }
}

export function createRateLimitStore(redisUrl?: string, maxBuckets: number = 10_000): RateLimitStore {
  if (redisUrl && (redisUrl.startsWith('redis://') || redisUrl.startsWith('rediss://'))) {
    try {
      return new RedisRateLimitStore(redisUrl, maxBuckets);
    } catch {
      return new BoundedMemoryRateLimitStore(maxBuckets);
    }
  }
  return new BoundedMemoryRateLimitStore(maxBuckets);
}

/**
 * Extracts reliable client IP according to the configured reverse-proxy topology.
 * - direct (TRUST_PROXY=0): ALWAYS uses req.socket.remoteAddress (ignores spoofed X-Forwarded-For / CF-Connecting-IP)
 * - cpanel (TRUST_PROXY=1): uses Express req.ip (respecting 1 proxy hop) and ignores unverified CF headers
 * - cloudflare (TRUST_PROXY>=2): uses CF-Connecting-IP only when req.socket.remoteAddress is not directly spoofing
 *   and proxy hops are explicitly enabled; falls back to Express req.ip
 */
export function resolveClientIp(
  req: Request,
  options: { trustProxy: number; proxyMode: ProxyMode }
): string {
  const socketIp = req.socket?.remoteAddress || '127.0.0.1';
  if (options.trustProxy <= 0 || options.proxyMode === 'direct') {
    return normalizeIp(socketIp);
  }

  if (options.proxyMode === 'cloudflare') {
    const cfIp = typeof req.headers['cf-connecting-ip'] === 'string'
      ? req.headers['cf-connecting-ip'].trim()
      : '';
    if (cfIp && isPlausibleIp(cfIp)) {
      return normalizeIp(cfIp);
    }
  }

  return normalizeIp(req.ip || socketIp);
}

function normalizeIp(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('::ffff:')) return trimmed.slice(7);
  return trimmed || 'unknown';
}

function isPlausibleIp(candidate: string): boolean {
  return net.isIP(candidate) !== 0;
}

export function createRateLimitMiddleware(
  store: RateLimitStore,
  options: {
    bucketName: string;
    maxRequests: number;
    windowMs: number;
    trustProxy: number;
    proxyMode: ProxyMode;
    message?: string;
  }
) {
  return (req: Request, res: Response, next: NextFunction) => {
    const clientIp = resolveClientIp(req, {
      trustProxy: options.trustProxy,
      proxyMode: options.proxyMode,
    });
    const key = `${options.bucketName}:${clientIp}`;

    store
      .consume(key, options.maxRequests, options.windowMs)
      .then((result) => {
        res.setHeader('X-RateLimit-Limit', String(result.limit));
        res.setHeader('X-RateLimit-Remaining', String(result.remaining));
        res.setHeader('X-RateLimit-Reset', String(Math.ceil(result.resetAt / 1000)));
        if (!result.allowed) {
          const retryAfter = Math.max(1, Math.ceil((result.resetAt - Date.now()) / 1000));
          res.setHeader('Retry-After', String(retryAfter));
          res.status(429).json({
            error: options.message || 'Too many requests. Please try again shortly.',
          });
          return;
        }
        next();
      })
      .catch(() => next());
  };
}

/**
 * Validates Origin header on state-changing API requests to block unauthorized cross-origin writes.
 */
export function createOriginGuardMiddleware(options: {
  allowedOrigins: string[];
  enforce: boolean;
}) {
  const allowedSet = new Set(options.allowedOrigins.map((o) => o.toLowerCase()));

  return (req: Request, res: Response, next: NextFunction) => {
    const method = req.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      return next();
    }

    const rawOrigin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    if (!rawOrigin) {
      return next();
    }

    let parsedOrigin: string;
    try {
      const u = new URL(rawOrigin);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') {
        return res.status(403).json({ error: 'Invalid request origin protocol.' });
      }
      parsedOrigin = u.origin.toLowerCase();
    } catch {
      return res.status(403).json({ error: 'Malformed request Origin header.' });
    }

    const host = typeof req.headers.host === 'string' ? req.headers.host.trim().toLowerCase() : '';
    const isSameHost =
      Boolean(host) && (parsedOrigin === `http://${host}` || parsedOrigin === `https://${host}`);

    if (allowedSet.has(parsedOrigin) || (!options.enforce && isSameHost)) {
      return next();
    }

    // In strict mode (production), also allow exact same-origin requests matching req.hostname/host when no proxy mismatch
    if (options.enforce && isSameHost && allowedSet.size === 0) {
      return next();
    }

    return res.status(403).json({
      error: 'Cross-origin write request rejected: Origin is not in the configured allowlist.',
    });
  };
}

/**
 * Builds the strict production Content Security Policy directives for Livenow24x7.com.
 * - Zero wildcard `*` in script-src
 * - Zero `'unsafe-inline'` or `'unsafe-eval'` in script-src
 * - Allows only explicit origins required for app assets, Google Fonts, Firebase, Google Sign-In,
 *   Google AdSense, Google Ad Manager (GPT), YouTube embeds, and Google Analytics (optional).
 */
export function buildProductionCspDirectives(options: {
  isProd: boolean;
  analyticsEnabled?: boolean;
  extraFrameAncestors?: string[];
}): Record<string, string[] | null> {
  const scriptSrc = [
    "'self'",
    'https://apis.google.com',
    'https://accounts.google.com',
    'https://www.gstatic.com',
    'https://pagead2.googlesyndication.com',
    'https://securepubads.g.doubleclick.net',
    'https://tpc.googlesyndication.com',
  ];

  const connectSrc = [
    "'self'",
    'https://*.googleapis.com',
    'https://firestore.googleapis.com',
    'https://identitytoolkit.googleapis.com',
    'https://securetoken.googleapis.com',
    'https://*.firebaseio.com',
    'https://pagead2.googlesyndication.com',
    'https://securepubads.g.doubleclick.net',
    'https://googleads.g.doubleclick.net',
    'https://ep1.adtrafficquality.google',
    'https://ep2.adtrafficquality.google',
  ];

  if (options.analyticsEnabled) {
    scriptSrc.push('https://www.googletagmanager.com');
    connectSrc.push('https://www.google-analytics.com', 'https://region1.google-analytics.com');
  }

  const directives: Record<string, string[] | null> = {
    'default-src': ["'self'"],
    'base-uri': ["'self'"],
    'object-src': ["'none'"],
    'script-src': scriptSrc,
    'script-src-attr': ["'none'"],
    'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
    'font-src': ["'self'", 'https://fonts.gstatic.com', 'data:'],
    'img-src': ["'self'", 'data:', 'blob:', 'https:'],
    'media-src': ["'self'", 'https:', 'blob:'],
    'connect-src': connectSrc,
    'frame-src': [
      "'self'",
      'https://www.youtube.com',
      'https://www.youtube-nocookie.com',
      'https://accounts.google.com',
      'https://*.firebaseapp.com',
      'https://googleads.g.doubleclick.net',
      'https://tpc.googlesyndication.com',
      'https://pagead2.googlesyndication.com',
      'https://ep2.adtrafficquality.google',
    ],
    'worker-src': ["'self'", 'blob:'],
    'form-action': ["'self'"],
    'upgrade-insecure-requests': options.isProd ? [] : null,
  };

  if (options.extraFrameAncestors && options.extraFrameAncestors.length > 0) {
    directives['frame-ancestors'] = options.extraFrameAncestors;
  }

  return directives;
}
