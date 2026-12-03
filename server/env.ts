import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { ProxyMode } from './security-middleware.ts';

export interface AppEnvConfig {
  nodeEnv: 'development' | 'production' | 'test';
  isProd: boolean;
  isTest: boolean;
  port: number;
  host: string;
  appUrl: string;
  sessionSecret: string;
  adminPasscode?: string;
  cronSecret?: string;
  dataDir: string;
  corsOrigins: string[];
  trustProxy: number;
  proxyMode: ProxyMode;
  cookieSameSite: 'lax' | 'strict' | 'none';
  redisUrl?: string;
  rateLimitMaxBuckets: number;
  maxBackups: number;
  enableCsp: boolean;
  analyticsEnabled: boolean;
  adsensePublisherId?: string;
  gamNetworkCode?: string;
  geminiConfigured: boolean;
  firebaseConfigPresent: boolean;
}

export interface EnvValidationResult {
  ok: boolean;
  config: AppEnvConfig;
  errors: string[];
  warnings: string[];
}

const PLACEHOLDER_SECRETS = new Set([
  'changeme',
  'change-me',
  'secret',
  'my_secret',
  'replace_with_64_char_random_hex',
  'your-session-secret',
  'supersecret',
]);

function isPlaceholderUrl(raw: string): boolean {
  const lower = raw.trim().toLowerCase();
  return !lower || lower === 'my_app_url' || lower.includes('example.com') || lower.includes('your-domain');
}

function parseOrigin(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function validateEnvironment(
  env: Record<string, string | undefined> = process.env,
  options: { cwd?: string; hasPersistedAdmin?: boolean } = {}
): EnvValidationResult {
  const cwd = options.cwd || process.cwd();
  const errors: string[] = [];
  const warnings: string[] = [];

  const rawNodeEnv = (env.NODE_ENV || 'development').trim().toLowerCase();
  const nodeEnv: 'development' | 'production' | 'test' =
    rawNodeEnv === 'production' ? 'production' : rawNodeEnv === 'test' ? 'test' : 'development';
  const isProd = nodeEnv === 'production';
  const isTest = nodeEnv === 'test';

  // PORT validation
  const rawPort = env.PORT?.trim();
  const parsedPort = rawPort ? Number(rawPort) : 3000;
  if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
    errors.push('PORT must be a valid integer between 1 and 65535.');
  }
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;

  // Bind host (supports cPanel Passenger / shared hosting reverse proxy)
  const host = (env.HOST || '0.0.0.0').trim() || '0.0.0.0';

  // APP_URL validation
  const rawAppUrl = (env.APP_URL || '').trim().replace(/\/$/, '');
  let appUrl = `http://localhost:${port}`;
  if (isProd) {
    if (!rawAppUrl || isPlaceholderUrl(rawAppUrl)) {
      errors.push('APP_URL must be set to your live HTTPS domain in production (e.g. https://livenow24x7.com).');
    } else {
      try {
        const parsed = new URL(rawAppUrl);
        if (parsed.protocol !== 'https:') {
          errors.push('APP_URL must use https:// in production.');
        } else if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
          errors.push('APP_URL must not point to localhost in production.');
        } else {
          appUrl = parsed.toString().replace(/\/$/, '');
        }
      } catch {
        errors.push('APP_URL is not a valid URL.');
      }
    }
  } else if (rawAppUrl && !isPlaceholderUrl(rawAppUrl)) {
    const validOrigin = parseOrigin(rawAppUrl);
    if (validOrigin) {
      appUrl = rawAppUrl;
    } else {
      warnings.push('APP_URL is malformed; falling back to dynamic request origin in development.');
    }
  }

  // SESSION_SECRET validation
  const rawSecret = (env.SESSION_SECRET || '').trim();
  let sessionSecret = rawSecret;
  if (isProd) {
    if (rawSecret.length < 32 || PLACEHOLDER_SECRETS.has(rawSecret.toLowerCase())) {
      errors.push('SESSION_SECRET must be a unique random string of at least 32 characters in production.');
    }
  } else if (!rawSecret) {
    sessionSecret = crypto.randomBytes(32).toString('hex');
  }

  // ADMIN_PASSCODE validation
  const rawAdminPass = (env.ADMIN_PASSCODE || '').trim();
  if (isProd) {
    if (!rawAdminPass && !options.hasPersistedAdmin) {
      errors.push(
        'ADMIN_PASSCODE (min 10 characters) is required in production unless persistent admin credentials already exist in DATA_DIR.'
      );
    } else if (rawAdminPass && rawAdminPass.length < 10) {
      errors.push('ADMIN_PASSCODE must be at least 10 characters long in production.');
    }
  } else if (rawAdminPass && rawAdminPass.length < 4) {
    warnings.push('ADMIN_PASSCODE is shorter than 4 characters and will be ignored.');
  }

  // DATA_DIR validation (supports outside public_html on cPanel)
  const rawDataDir = (env.DATA_DIR || '').trim();
  const dataDir = rawDataDir ? path.resolve(rawDataDir) : path.resolve(cwd, '.data');
  if (isProd && dataDir.includes(`${path.sep}public_html${path.sep}`)) {
    warnings.push('DATA_DIR is inside public_html; move DATA_DIR outside public_html for stronger file isolation.');
  }

  // CORS origins allowlist
  const corsSet = new Set<string>();
  const appOrigin = parseOrigin(appUrl);
  if (appOrigin) corsSet.add(appOrigin);
  if (env.CORS_ORIGINS) {
    for (const part of env.CORS_ORIGINS.split(',')) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      if (trimmed === '*') {
        errors.push('CORS_ORIGINS cannot contain wildcard "*"; specify explicit origins.');
        continue;
      }
      const origin = parseOrigin(trimmed);
      if (origin) {
        corsSet.add(origin);
      } else {
        warnings.push(`Ignoring invalid CORS_ORIGINS entry: "${trimmed}"`);
      }
    }
  }

  // Optional CRON_SECRET for cPanel scheduled publishing cron job
  const cronSecret = env.CRON_SECRET?.trim() || undefined;
  if (isProd && cronSecret && cronSecret.length < 16) {
    errors.push('CRON_SECRET must be at least 16 characters when configured in production.');
  }

  // Optional AdSense / GAM format checks
  const adsensePublisherId = env.VITE_ADSENSE_PUBLISHER_ID?.trim() || undefined;
  if (adsensePublisherId && !/^ca-pub-\d{10,20}$/.test(adsensePublisherId)) {
    warnings.push('VITE_ADSENSE_PUBLISHER_ID should match format ca-pub-XXXXXXXXXXXXXXXX.');
  }
  const gamNetworkCode = env.VITE_GAM_NETWORK_CODE?.trim() || undefined;

  // Trust proxy depth & proxy topology (direct | cpanel | cloudflare)
  const rawTrustStr = env.TRUST_PROXY?.trim();
  let trustProxy = 1;
  if (rawTrustStr !== undefined && rawTrustStr !== '') {
    const parsedTrust = Number(rawTrustStr);
    if (!Number.isInteger(parsedTrust) || parsedTrust < 0 || parsedTrust > 5) {
      errors.push('TRUST_PROXY must be an integer between 0 and 5.');
    } else {
      trustProxy = parsedTrust;
    }
  }

  const rawProxyMode = env.PROXY_MODE?.trim().toLowerCase();
  let proxyMode: ProxyMode;
  if (!rawProxyMode) {
    proxyMode = trustProxy === 0 ? 'direct' : trustProxy >= 2 ? 'cloudflare' : 'cpanel';
  } else if (rawProxyMode === 'direct' || rawProxyMode === 'cpanel' || rawProxyMode === 'cloudflare') {
    proxyMode = rawProxyMode;
  } else {
    errors.push('PROXY_MODE must be one of: direct, cpanel, cloudflare.');
    proxyMode = 'cpanel';
  }

  if (proxyMode === 'direct' && rawTrustStr !== undefined && trustProxy > 0) {
    warnings.push('PROXY_MODE=direct ignores forwarded IP headers; forcing TRUST_PROXY=0.');
    trustProxy = 0;
  } else if (proxyMode === 'cloudflare' && trustProxy < 1) {
    if (isProd) {
      errors.push('PROXY_MODE=cloudflare requires TRUST_PROXY >= 1 (typically 2 behind Cloudflare + cPanel).');
    } else {
      warnings.push('PROXY_MODE=cloudflare expects TRUST_PROXY >= 1.');
    }
  }

  // Session cookie SameSite policy
  const rawSameSite = (env.COOKIE_SAMESITE || 'lax').trim().toLowerCase();
  let cookieSameSite: 'lax' | 'strict' | 'none' = 'lax';
  if (rawSameSite === 'lax' || rawSameSite === 'strict' || rawSameSite === 'none') {
    cookieSameSite = rawSameSite;
  } else {
    errors.push('COOKIE_SAMESITE must be one of: lax, strict, none.');
  }

  // Optional Redis rate-limit store URL
  const rawRedisUrl = env.REDIS_URL?.trim();
  let redisUrl: string | undefined;
  if (rawRedisUrl) {
    try {
      const parsedRedis = new URL(rawRedisUrl);
      if (parsedRedis.protocol !== 'redis:' && parsedRedis.protocol !== 'rediss:') {
        errors.push('REDIS_URL must start with redis:// or rediss://.');
      } else {
        redisUrl = rawRedisUrl;
      }
    } catch {
      errors.push('REDIS_URL is not a valid URL.');
    }
  }

  // Bounded rate limit bucket cap
  const rawMaxBuckets = env.RATE_LIMIT_MAX_BUCKETS?.trim();
  let rateLimitMaxBuckets = 10_000;
  if (rawMaxBuckets) {
    const parsedBuckets = Number(rawMaxBuckets);
    if (!Number.isInteger(parsedBuckets) || parsedBuckets < 100 || parsedBuckets > 500_000) {
      errors.push('RATE_LIMIT_MAX_BUCKETS must be an integer between 100 and 500000.');
    } else {
      rateLimitMaxBuckets = parsedBuckets;
    }
  }

  // Backup rotation retention count
  const rawMaxBackups = env.MAX_BACKUPS?.trim();
  let maxBackups = 10;
  if (rawMaxBackups) {
    const parsedBackups = Number(rawMaxBackups);
    if (!Number.isInteger(parsedBackups) || parsedBackups < 2 || parsedBackups > 100) {
      errors.push('MAX_BACKUPS must be an integer between 2 and 100.');
    } else {
      maxBackups = parsedBackups;
    }
  }

  // Production CSP toggle (enabled by default in production and test)
  const rawEnableCsp = env.ENABLE_CSP?.trim().toLowerCase();
  const enableCsp =
    rawEnableCsp === 'true'
      ? true
      : rawEnableCsp === 'false'
        ? false
        : isProd || isTest;

  const analyticsEnabled = env.ENABLE_ANALYTICS?.trim().toLowerCase() === 'true';

  // Firebase client config presence check
  const firebaseConfigPath = path.resolve(cwd, 'firebase-applet-config.json');
  const firebaseConfigPresent =
    fs.existsSync(firebaseConfigPath) ||
    Boolean(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID);

  if (isProd && !firebaseConfigPresent) {
    warnings.push('Firebase configuration file/env vars not detected; reader auth & Firestore sync will run in fallback mode.');
  }

  const geminiConfigured = Boolean(
    env.GEMINI_API_KEY && env.GEMINI_API_KEY.trim() && env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'
  );

  return {
    ok: errors.length === 0,
    config: {
      nodeEnv,
      isProd,
      isTest,
      port,
      host,
      appUrl,
      sessionSecret,
      adminPasscode: rawAdminPass.length >= 4 ? rawAdminPass : undefined,
      cronSecret,
      dataDir,
      corsOrigins: Array.from(corsSet),
      trustProxy,
      proxyMode,
      cookieSameSite,
      redisUrl,
      rateLimitMaxBuckets,
      maxBackups,
      enableCsp,
      analyticsEnabled,
      adsensePublisherId,
      gamNetworkCode,
      geminiConfigured,
      firebaseConfigPresent,
    },
    errors,
    warnings,
  };
}

