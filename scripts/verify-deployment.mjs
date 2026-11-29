#!/usr/bin/env node
/**
 * Samachar Setu — Production & cPanel Deployment Verification Script
 *
 * Checks Node.js version, build artifacts (dist/, server.js, app.js),
 * production dependencies, DATA_DIR permissions, Firebase config,
 * environment variables, and optional live /api/v1/health endpoint.
 *
 * Usage:
 *   node scripts/verify-deployment.mjs
 *   node scripts/verify-deployment.mjs --production
 *   node scripts/verify-deployment.mjs --url=https://samacharsetu.in
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const args = process.argv.slice(2);
const strictProd = args.includes('--production') || process.env.NODE_ENV === 'production';
const urlArg = args.find((a) => a.startsWith('--url='));
const targetUrl = urlArg ? urlArg.slice('--url='.length).replace(/\/$/, '') : null;

const root = process.cwd();
const checks = [];

function record(name, status, detail) {
  checks.push({ name, status, detail });
  const icon = status === 'PASS' ? '[PASS]' : status === 'WARN' ? '[WARN]' : '[FAIL]';
  console.log(`${icon} ${name}: ${detail}`);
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
if (fs.existsSync(serverJs)) {
  const sizeKb = (fs.statSync(serverJs).size / 1024).toFixed(1);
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

// 6. Production runtime dependencies check
const requiredRuntimeDeps = ['express', 'helmet', 'compression', 'cors', 'dotenv'];
const missingDeps = requiredRuntimeDeps.filter(
  (dep) => !fs.existsSync(path.resolve(root, 'node_modules', dep, 'package.json'))
);
if (missingDeps.length === 0) {
  record('Production dependencies', 'PASS', `All required server packages installed (${requiredRuntimeDeps.join(', ')})`);
} else {
  record('Production dependencies', 'FAIL', `Missing packages: ${missingDeps.join(', ')} — run npm ci --omit=dev`);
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
  if (missingVars.length === 0) {
    record('Production env vars', 'PASS', 'Mandatory production environment variables validated');
  } else {
    record('Production env vars', 'FAIL', `Missing or invalid: ${missingVars.join(', ')}`);
  }
} else {
  record('Production env vars', 'WARN', 'Skipped strict production secret check (pass --production on live host)');
}

// 10. Optional live health endpoint verification
async function runHealthProbe() {
  if (!targetUrl) return;
  try {
    const res = await fetch(`${targetUrl}/api/v1/health`);
    if (!res.ok) {
      record('Live /api/v1/health', 'FAIL', `HTTP ${res.status}`);
      return;
    }
    const json = await res.json();
    if (json.status === 'ok') {
      record('Live /api/v1/health', 'PASS', `HTTP 200 OK (env=${json.environment || 'unknown'}, uptime=${json.uptimeSeconds}s)`);
    } else {
      record('Live /api/v1/health', 'FAIL', `Unexpected payload status: ${String(json.status)}`);
    }
  } catch (err) {
    record('Live /api/v1/health', 'FAIL', `Request failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

await runHealthProbe();

const failures = checks.filter((c) => c.status === 'FAIL');
const warnings = checks.filter((c) => c.status === 'WARN');
console.log(`\nSummary: ${checks.length - failures.length - warnings.length} passed, ${warnings.length} warnings, ${failures.length} failed.`);
if (failures.length > 0) {
  process.exit(1);
}
