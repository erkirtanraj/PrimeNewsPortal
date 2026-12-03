#!/usr/bin/env node
/**
 * Livenow24x7.com — Production & cPanel Deployment Verification Script
 *
 * Verifies:
 *  1. Node.js >= 20.0.0 runtime
 *  2. npm CLI availability
 *  3. Frontend production build (dist/index.html + dist/assets)
 *  4. Production Express server bundle (server.js)
 *  5. cPanel Passenger startup file (app.js)
 *  6. Production-only runtime dependency audit (server.js imports vs package.json dependencies)
 *  7. Persistent DATA_DIR writability and permissions
 *  8. Firebase configuration presence
 *  9. Environment variable validation (--production strict mode)
 * 10. Isolated production server.js smoke test (unless --skip-smoke):
 *     - CMS & AMS store load and integrity
 *     - /api/v1/health and /api/v1/ready endpoints
 *     - Backup creation and checksum verification via admin backup endpoint
 *     - Cron endpoint auth (401 without secret) and idempotent scheduled publish
 *     - Unknown /api/* JSON 404
 *     - SPA fallback route serving dist/index.html
 *     - /sitemap.xml and /robots.txt
 *     - SSE /api/v1/events/stream X-Accel-Buffering: no
 *     - Strict production Content-Security-Policy header (no wildcard/unsafe-inline script-src)
 *     - Cross-origin unauthorized write rejection (403 Origin guard)
 * 11. Optional live --url=https://livenow24x7.com health check
 *
 * Usage:
 *   node scripts/verify-deployment.mjs
 *   node scripts/verify-deployment.mjs --production
 *   node scripts/verify-deployment.mjs --url=https://livenow24x7.com
 *   node scripts/verify-deployment.mjs --skip-smoke
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { execSync, spawn } from 'node:child_process';

const args = process.argv.slice(2);
const strictProd = args.includes('--production') || process.env.NODE_ENV === 'production';
const skipSmoke = args.includes('--skip-smoke');
const urlArg = args.find((a) => a.startsWith('--url='));
const targetUrl = urlArg ? urlArg.slice('--url='.length).replace(/\/$/, '') : null;

const root = process.cwd();
const checks = [];

function record(name, status, detail) {
  checks.push({ name, status, detail });
  const icon = status === 'PASS' ? '[PASS]' : status === 'WARN' ? '[WARN]' : '[FAIL]';
  console.log(`${icon} ${name}: ${detail}`);
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close(() => resolve(port));
    });
  });
}

// 1. Node.js version check (>= 20.0.0)
const nodeVersion = process.versions.node;
const nodeMajor = Number(nodeVersion.split('.')[0]);
if (nodeMajor >= 20) {
  record('Node.js runtime', 'PASS', `v${nodeVersion} (meets >= 20.0.0)`);
} else {
  record('Node.js runtime', 'FAIL', `v${nodeVersion} detected; Node.js >= 20.0.0 is required`);
}

// 2. npm version check
try {
  const npmVer = execSync('npm -v', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  record('npm CLI', 'PASS', `v${npmVer}`);
} catch {
  record('npm CLI', 'WARN', 'npm CLI not available on PATH');
}

// 3. Build output: dist/index.html + dist/assets
const distIndex = path.resolve(root, 'dist', 'index.html');
const distAssets = path.resolve(root, 'dist', 'assets');
if (fs.existsSync(distIndex) && fs.existsSync(distAssets)) {
  const assetCount = fs.readdirSync(distAssets).length;
  record('Frontend build (dist/)', 'PASS', `dist/index.html and ${assetCount} hashed asset files found`);
} else {
  record('Frontend build (dist/)', 'FAIL', 'Missing dist/index.html or dist/assets — run `npm run build`');
}

// 4. Build output: server.js
const serverJs = path.resolve(root, 'server.js');
let serverBundleSource = '';
if (fs.existsSync(serverJs)) {
  const sizeKb = (fs.statSync(serverJs).size / 1024).toFixed(1);
  serverBundleSource = fs.readFileSync(serverJs, 'utf8');
  record('Backend bundle (server.js)', 'PASS', `Present (${sizeKb} KB)`);
} else {
  record('Backend bundle (server.js)', 'FAIL', 'Missing server.js — run `npm run build`');
}

// 5. cPanel Passenger startup file: app.js
const appJs = path.resolve(root, 'app.js');
if (fs.existsSync(appJs)) {
  record('cPanel startup file (app.js)', 'PASS', 'Present');
} else {
  record('cPanel startup file (app.js)', 'FAIL', 'Missing app.js');
}

// 6. Production runtime dependencies audit (server.js external imports vs package.json dependencies)
const pkg = JSON.parse(fs.readFileSync(path.resolve(root, 'package.json'), 'utf8'));
const prodDeps = Object.keys(pkg.dependencies || {});
const devDeps = new Set(Object.keys(pkg.devDependencies || {}));
const requiredRuntimeDeps = ['express', 'helmet', 'compression', 'cors', 'dotenv'];
const missingInstalled = requiredRuntimeDeps.filter(
  (dep) => !fs.existsSync(path.resolve(root, 'node_modules', dep, 'package.json'))
);
const importedPkgs = new Set();
if (serverBundleSource) {
  const importRegex = /(?:from\s+["']|import\(["'])([^./][^"']*)["']/g;
  let match;
  while ((match = importRegex.exec(serverBundleSource)) !== null) {
    const spec = match[1];
    if (spec.startsWith('node:')) continue;
    const pkgName = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
    importedPkgs.add(pkgName);
  }
}
const devOnlyImports = [...importedPkgs].filter((p) => devDeps.has(p) && !prodDeps.includes(p));
const undeclaredImports = [...importedPkgs].filter((p) => !prodDeps.includes(p) && p !== 'vite');
if (missingInstalled.length === 0 && devOnlyImports.length === 0 && undeclaredImports.length === 0) {
  record(
    'Production runtime dependencies',
    'PASS',
    `All required server packages installed (${requiredRuntimeDeps.join(', ')}) with zero devDependency imports in server.js`
  );
} else {
  const issues = [];
  if (missingInstalled.length > 0) issues.push(`missing in node_modules: ${missingInstalled.join(', ')}`);
  if (devOnlyImports.length > 0) issues.push(`devDependencies imported in server.js: ${devOnlyImports.join(', ')}`);
  if (undeclaredImports.length > 0) issues.push(`undeclared imports: ${undeclaredImports.join(', ')}`);
  record('Production runtime dependencies', 'FAIL', issues.join('; '));
}

// 7. Data directory permissions check
const dataDir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.resolve(root, '.data');
try {
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o750 });
  const probe = path.resolve(dataDir, `.verify-probe.${process.pid}.tmp`);
  fs.writeFileSync(probe, 'ok', { mode: 0o600 });
  fs.unlinkSync(probe);
  record('Persistent DATA_DIR', 'PASS', `Writable directory verified (${path.basename(dataDir)})`);
} catch (err) {
  record('Persistent DATA_DIR', 'FAIL', `Directory not writable: ${err instanceof Error ? err.message : String(err)}`);
}

// 8. Firebase configuration presence
const firebaseConfig = path.resolve(root, 'firebase-applet-config.json');
if (fs.existsSync(firebaseConfig) || (process.env.VITE_FIREBASE_API_KEY && process.env.VITE_FIREBASE_PROJECT_ID)) {
  record('Firebase configuration', 'PASS', 'Firebase client configuration detected');
} else {
  record('Firebase configuration', 'WARN', 'firebase-applet-config.json / VITE_FIREBASE_* not detected');
}

// 9. Environment variables check (strict in --production or NODE_ENV=production)
if (strictProd) {
  const missingVars = [];
  if (!process.env.APP_URL || !process.env.APP_URL.startsWith('https://')) {
    missingVars.push('APP_URL (must be https://...)');
  }
  if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.trim().length < 32) {
    missingVars.push('SESSION_SECRET (min 32 chars)');
  }
  const cmsFile = path.resolve(dataDir, 'cms-store.json');
  if ((!process.env.ADMIN_PASSCODE || process.env.ADMIN_PASSCODE.trim().length < 10) && !fs.existsSync(cmsFile)) {
    missingVars.push('ADMIN_PASSCODE (min 10 chars)');
  }
  if (process.env.CORS_ORIGINS && process.env.CORS_ORIGINS.split(',').some((o) => o.trim() === '*')) {
    missingVars.push('CORS_ORIGINS must not contain "*"');
  }
  if (missingVars.length === 0) {
    record('Production env vars', 'PASS', 'Mandatory production environment variables validated');
  } else {
    record('Production env vars', 'FAIL', `Missing or invalid: ${missingVars.join(', ')}`);
  }
} else {
  record('Production env vars', 'WARN', 'Skipped strict production secret check (pass --production on live host)');
}

// 10. Isolated production server.js smoke test
async function runIsolatedSmokeTest() {
  if (skipSmoke || !fs.existsSync(serverJs) || !fs.existsSync(distIndex)) {
    if (skipSmoke) record('Isolated production smoke test', 'WARN', 'Skipped via --skip-smoke');
    return;
  }

  const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ln24x7-verify-'));
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const smokeSecret = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  const smokePass = 'VerifyDeployPass#2026';
  const smokeCron = 'verify_cron_secret_1234567890';
  const child = spawn(process.execPath, [serverJs], {
    cwd: root,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(port),
      APP_URL: 'https://livenow24x7.com',
      SESSION_SECRET: smokeSecret,
      ADMIN_PASSCODE: smokePass,
      CRON_SECRET: smokeCron,
      DATA_DIR: tempDataDir,
      PROXY_MODE: 'cpanel',
      TRUST_PROXY: '1',
      ENABLE_CSP: 'true',
      REDIS_URL: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stderrBuf = '';
  child.stderr.on('data', (chunk) => {
    stderrBuf += chunk.toString();
  });

  try {
    // Wait for server to listen (max 8s)
    let healthy = false;
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
      try {
        const r = await fetch(`${baseUrl}/api/v1/health`);
        if (r.ok) {
          healthy = true;
          break;
        }
      } catch {
        // retry
      }
      await new Promise((r) => setTimeout(r, 150));
    }

    if (!healthy) {
      record('Smoke: server.js startup', 'FAIL', `Production server failed to answer /api/v1/health. ${stderrBuf.trim()}`);
      return;
    }

    // Health + persistence integrity
    const healthRes = await fetch(`${baseUrl}/api/v1/health`);
    const health = await healthRes.json();
    const readyRes = await fetch(`${baseUrl}/api/v1/ready`);
    const ready = await readyRes.json();
    if (
      healthRes.status === 200 &&
      health.status === 'ok' &&
      health.persistence?.status === 'ok' &&
      health.persistence?.cmsStore === 'ready' &&
      health.persistence?.amsStore === 'ready' &&
      readyRes.status === 200 &&
      ready.ready === true
    ) {
      record(
        'Smoke: health, ready & CMS/AMS integrity',
        'PASS',
        `service=${health.service}, topology=${health.persistence.topology}, cmsRev=${health.persistence.cmsRevision}, amsRev=${health.persistence.amsRevision}`
      );
    } else {
      record('Smoke: health, ready & CMS/AMS integrity', 'FAIL', JSON.stringify({ health, ready }));
    }

    // Strict Production CSP header
    const csp = healthRes.headers.get('content-security-policy') || '';
    const scriptDirective = csp.split(';').map((d) => d.trim()).find((d) => d.startsWith('script-src')) || '';
    if (
      csp.includes("default-src 'self'") &&
      scriptDirective.length > 0 &&
      !scriptDirective.includes('*') &&
      !scriptDirective.includes("'unsafe-inline'") &&
      !scriptDirective.includes("'unsafe-eval'")
    ) {
      record('Smoke: production Helmet CSP', 'PASS', 'Strict CSP active without wildcard or unsafe script directives');
    } else {
      record('Smoke: production Helmet CSP', 'FAIL', `Invalid CSP header: ${csp}`);
    }

    // Origin guard rejection on unauthorized cross-origin write
    const badOriginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil-attacker.example',
      },
      body: JSON.stringify({ passcode: smokePass }),
    });
    if (badOriginRes.status === 403) {
      record('Smoke: Origin guard cross-origin rejection', 'PASS', 'Rejected unauthorized Origin write with HTTP 403');
    } else {
      record('Smoke: Origin guard cross-origin rejection', 'FAIL', `Expected HTTP 403, got ${badOriginRes.status}`);
    }

    // Admin login + backup create & verify
    const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: smokePass }),
    });
    const loginJson = await loginRes.json();
    if (loginRes.status === 200 && loginJson.token) {
      const backupRes = await fetch(`${baseUrl}/api/v1/admin/backups`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${loginJson.token}`,
        },
        body: JSON.stringify({ label: 'verify' }),
      });
      const backupJson = await backupRes.json();
      const listRes = await fetch(`${baseUrl}/api/v1/admin/backups`, {
        headers: { Authorization: `Bearer ${loginJson.token}` },
      });
      const listJson = await listRes.json();
      const cmsVerifiedCount = (listJson.cms?.backups || []).filter((b) => b.valid).length;
      const amsVerifiedCount = (listJson.ams?.backups || []).filter((b) => b.valid).length;
      if (
        backupRes.status === 201 &&
        backupJson.ok === true &&
        backupJson.cms?.valid === true &&
        backupJson.ams?.valid === true &&
        cmsVerifiedCount >= 1 &&
        amsVerifiedCount >= 1
      ) {
        record(
          'Smoke: backup creation & verification',
          'PASS',
          `Verified ${cmsVerifiedCount} CMS and ${amsVerifiedCount} AMS checksummed backups`
        );
      } else {
        record('Smoke: backup creation & verification', 'FAIL', JSON.stringify(backupJson));
      }
    } else {
      record('Smoke: backup creation & verification', 'FAIL', `Admin login failed with HTTP ${loginRes.status}`);
    }

    // Cron auth & idempotency
    const cronUnauth = await fetch(`${baseUrl}/api/v1/cron/publish-scheduled`, { method: 'POST' });
    const cronAuth1 = await fetch(`${baseUrl}/api/v1/cron/publish-scheduled`, {
      method: 'POST',
      headers: { 'X-Cron-Secret': smokeCron },
    });
    const cronAuth2 = await fetch(`${baseUrl}/api/v1/cron/publish-scheduled`, {
      method: 'POST',
      headers: { 'X-Cron-Secret': smokeCron },
    });
    const cronJson2 = await cronAuth2.json();
    if (cronUnauth.status === 401 && cronAuth1.status === 200 && cronAuth2.status === 200 && cronJson2.publishedArticlesCount === 0) {
      record('Smoke: cron auth & idempotent scheduling', 'PASS', 'Rejected unauthenticated cron (401) and verified idempotent execution');
    } else {
      record('Smoke: cron auth & idempotent scheduling', 'FAIL', `unauth=${cronUnauth.status}, auth1=${cronAuth1.status}, auth2=${cronAuth2.status}`);
    }

    // Unknown /api/* JSON 404
    const api404 = await fetch(`${baseUrl}/api/v1/nonexistent-verify-check`);
    if (api404.status === 404 && (api404.headers.get('content-type') || '').includes('application/json')) {
      record('Smoke: unknown /api/* JSON 404', 'PASS', 'Returned HTTP 404 application/json');
    } else {
      record('Smoke: unknown /api/* JSON 404', 'FAIL', `Got status ${api404.status}`);
    }

    // SPA fallback + sitemap.xml + robots.txt
    const spaRes = await fetch(`${baseUrl}/category/india-news`);
    const spaHtml = await spaRes.text();
    const sitemapRes = await fetch(`${baseUrl}/sitemap.xml`);
    const robotsRes = await fetch(`${baseUrl}/robots.txt`);
    const robotsTxt = await robotsRes.text();
    if (
      spaRes.status === 200 &&
      spaHtml.includes('<div id="root">') &&
      sitemapRes.status === 200 &&
      (sitemapRes.headers.get('content-type') || '').includes('xml') &&
      robotsRes.status === 200 &&
      robotsTxt.includes('https://livenow24x7.com/sitemap.xml')
    ) {
      record('Smoke: SPA fallback, sitemap.xml & robots.txt', 'PASS', 'All frontend and SEO endpoints verified');
    } else {
      record('Smoke: SPA fallback, sitemap.xml & robots.txt', 'FAIL', `spa=${spaRes.status}, sitemap=${sitemapRes.status}, robots=${robotsRes.status}`);
    }

    // SSE anti-buffering header
    const sseController = new AbortController();
    const sseRes = await fetch(`${baseUrl}/api/v1/events/stream`, { signal: sseController.signal });
    const xAccel = sseRes.headers.get('x-accel-buffering');
    const sseType = sseRes.headers.get('content-type') || '';
    sseController.abort();
    if (sseRes.status === 200 && xAccel === 'no' && sseType.includes('text/event-stream')) {
      record('Smoke: SSE stream & X-Accel-Buffering', 'PASS', 'text/event-stream with X-Accel-Buffering: no');
    } else {
      record('Smoke: SSE stream & X-Accel-Buffering', 'FAIL', `status=${sseRes.status}, x-accel=${xAccel}`);
    }
  } finally {
    child.kill('SIGTERM');
    await new Promise((resolve) => {
      const t = setTimeout(() => {
        child.kill('SIGKILL');
        resolve();
      }, 3000);
      child.once('exit', () => {
        clearTimeout(t);
        resolve();
      });
    });
    fs.rmSync(tempDataDir, { recursive: true, force: true });
  }
}

await runIsolatedSmokeTest();

// 11. Optional live health endpoint verification
async function runLiveHealthProbe() {
  if (!targetUrl) return;
  try {
    const res = await fetch(`${targetUrl}/api/v1/health`);
    if (!res.ok) {
      record('Live /api/v1/health', 'FAIL', `HTTP ${res.status}`);
      return;
    }
    const json = await res.json();
    if (json.status === 'ok') {
      record('Live /api/v1/health', 'PASS', `HTTP 200 OK (service=${json.service || 'unknown'}, env=${json.environment || 'unknown'}, uptime=${json.uptimeSeconds}s)`);
    } else {
      record('Live /api/v1/health', 'FAIL', `Unexpected payload status: ${String(json.status)}`);
    }
  } catch (err) {
    record('Live /api/v1/health', 'FAIL', `Request failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

await runLiveHealthProbe();

const failures = checks.filter((c) => c.status === 'FAIL');
const warnings = checks.filter((c) => c.status === 'WARN');
console.log(`\nSummary: ${checks.length - failures.length - warnings.length} passed, ${warnings.length} warnings, ${failures.length} failed.`);
if (failures.length > 0) {
  process.exit(1);
}
