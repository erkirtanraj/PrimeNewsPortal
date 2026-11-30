import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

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
      const origin = parseOrigin(part.trim());
      if (origin) {
        corsSet.add(origin);
      } else if (part.trim()) {
        warnings.push(`Ignoring invalid CORS_ORIGINS entry: "${part.trim()}"`);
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

  // Trust proxy depth (cPanel Apache/Nginx reverse proxy)
  const rawTrust = Number(env.TRUST_PROXY ?? 1);
  const trustProxy = Number.isInteger(rawTrust) && rawTrust >= 0 && rawTrust <= 5 ? rawTrust : 1;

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
      adsensePublisherId,
      gamNetworkCode,
      geminiConfigured,
      firebaseConfigPresent,
    },
    errors,
    warnings,
  };
}
