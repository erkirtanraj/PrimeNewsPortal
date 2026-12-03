# Livenow24x7.com — Bilingual Digital News Portal & Editorial CMS

A full-stack, responsive, SEO-optimized Hindi & English digital news platform with real-time breaking news (SSE), live coverage blogs, video reports & short reels, photo visual stories, editable site pages & footer, reader accounts (Firebase Auth + Firestore), technical SEO sitemaps, an Advertisement Management System (AMS), and a hardened editorial CMS dashboard.

## Architecture Overview
- **Frontend**: React 19, TypeScript, Tailwind CSS v4 (Light & Dark dual-theme), React Router, Recharts analytics, dynamic Schema.org JSON-LD (`NewsArticle`, `BreadcrumbList`, `VideoObject`, `NewsMediaOrganization`, `WebSite`), and HttpOnly cookie + CSRF-protected admin and advertiser portals.
- **Backend (`server.ts` -> bundled `server.js` + cPanel Passenger `app.js`)**: Express server exposing versioned REST API v1 (`/api/v1/*`), OpenAPI 3.0 spec (`/api/v1/docs`), Server-Sent Events (`/api/v1/events/stream`), persistent OS-locked scheduled publishing worker & cron endpoint (`/api/v1/cron/publish-scheduled`), 301/302 redirect middleware, bounded memory / optional Redis rate limiting, strict production Helmet CSP, Origin/CSRF guard, and dynamic XML sitemaps (`/sitemap.xml`, `/sitemap-news.xml`, `/sitemap-images.xml`, `/robots.txt`).
- **Persistence & Integrity (`server/json-store-engine.ts`)**: Per-store serialized async write queues, OS-atomic `O_EXCL` lockfiles, SHA-256 checksum envelopes, optimistic revision concurrency control, automatic verified backup rotation, and non-destructive corrupted-store quarantine & recovery.
- **Database & Auth**: Firebase Firestore with hardened security rules (`firestore.rules`, validated via `@firebase/eslint-plugin-security-rules` and tested with `@firebase/rules-unit-testing`) using explicit `/admins/{uid}` provisioning + server-side `scrypt`-hashed passcodes and HMAC-SHA256 hashed session tokens at rest.

## Local Development
```bash
npm install
npm run dev
```
The server starts on `http://localhost:3000`.

## Running Automated Tests & Verification
```bash
npm run typecheck
npm test
npm run build
npm run verify:deploy
# Optional (requires Firebase CLI + Java JDK 21+):
npm run test:firestore-emulator
```

## Production Deployment (cPanel Passenger / Single-Host Node.js)
1. Review [`PRODUCTION_ENVIRONMENT.md`](./PRODUCTION_ENVIRONMENT.md) and [`CPANEL_DEPLOYMENT.md`](./CPANEL_DEPLOYMENT.md).
2. Configure `APP_URL`, `ADMIN_PASSCODE`, `SESSION_SECRET`, `CRON_SECRET`, `DATA_DIR`, `PROXY_MODE`, and `TRUST_PROXY` in your host environment.
3. Build production artifacts:
   ```bash
   npm ci
   npm run build
   npm prune --omit=dev
   ```
4. Verify the deployment bundle and security posture:
   ```bash
   node scripts/verify-deployment.mjs --production
   ```
5. Start via cPanel Passenger (`app.js`) or `NODE_ENV=production npm start` (`node server.js`).
6. Review and test `firestore.rules` (and provision your administrator UID in `/admins/{uid}`) before opening production access broadly.

## Documentation & Audit Reports
- [`CPANEL_DEPLOYMENT.md`](./CPANEL_DEPLOYMENT.md) — cPanel Passenger deployment guide
- [`PRODUCTION_ENVIRONMENT.md`](./PRODUCTION_ENVIRONMENT.md) — Environment variables & proxy modes
- [`PRODUCTION_SECURITY_CHECKLIST.md`](./PRODUCTION_SECURITY_CHECKLIST.md) — Pre-launch security checklist
- [`FIREBASE_DEPLOYMENT.md`](./FIREBASE_DEPLOYMENT.md) — Firebase Auth, Firestore rules & admin UID provisioning
- [`DATA_MIGRATION_GUIDE.md`](./DATA_MIGRATION_GUIDE.md) — Data persistence & topology boundaries
- [`BACKUP_RECOVERY_GUIDE.md`](./BACKUP_RECOVERY_GUIDE.md) — Verified backups, rotation & corruption recovery
- [`DEPLOYMENT_TROUBLESHOOTING.md`](./DEPLOYMENT_TROUBLESHOOTING.md) — Troubleshooting guide
- [`RELIABILITY_AUDIT.md`](./RELIABILITY_AUDIT.md) | [`SECURITY_HARDENING_REPORT.md`](./SECURITY_HARDENING_REPORT.md) | [`DATA_INTEGRITY_REPORT.md`](./DATA_INTEGRITY_REPORT.md) | [`CPANEL_DEPLOYMENT_VALIDATION.md`](./CPANEL_DEPLOYMENT_VALIDATION.md)
