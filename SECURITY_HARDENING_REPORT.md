# Livenow24x7.com — Security Hardening Report

**Project:** Livenow24x7.com (`PrimeNewsPortal`)  
**Version:** `1.3.0`

---

## 1. Session Security (Phase 2)

Implemented in `server/session-security.ts` and integrated into both CMS (`server.ts`, `server/cms-store.ts`) and AMS (`server/ams.ts`):

- **Zero Raw Tokens at Rest**: Both `cms-store.json` and `ams-store.json` store only HMAC-SHA256 hashes (`tokenHash = HMAC-SHA256(SESSION_SECRET, rawToken)`). Raw tokens are never written to disk (verified in `server/hardening.test.ts` Test #4).
- **Constant-Time Verification**: Token hash lookups compare digests with `crypto.timingSafeEqual`.
- **Safe Legacy Migration**: Pre-v2 stores containing raw bearer tokens are backed up to `DATA_DIR/recovery/` before migration, and all legacy raw tokens are automatically invalidated so users re-authenticate cleanly.
- **Immediate Session Revocation**:
  - Password / passcode changes revoke prior sessions for that subject (`POST /api/v1/advertisers/me/change-password`, admin staff updates).
  - Account suspension and account deletion immediately revoke all sessions for that user/advertiser (`PUT/DELETE /api/v1/admin/users/:id`, `PUT/DELETE /api/v1/admin/ams/advertisers/:id`).
  - Global epoch revocation invalidates all active sessions in O(1) (`POST /api/v1/admin/sessions/revoke-all`, `POST /api/v1/admin/ams/sessions/revoke-all`).
- **Fixation & Cardinality Controls**: Fresh random session IDs + tokens are minted on every login; per-user caps evict oldest sessions; expired sessions are pruned automatically on schedule and on read.
- **Browser Cookie & CSRF Protection**:
  - Sessions are issued via `HttpOnly` cookies (`ln24x7_cms_session`, `ln24x7_adv_session`), `Secure` over HTTPS (`req.secure`), and configurable `SameSite` (`COOKIE_SAMESITE=Lax|Strict|None`).
  - Frontend admin (`/admin`) and advertiser (`/advertise`) views use `credentials: 'same-origin'` and send `X-Requested-With: XMLHttpRequest` instead of persisting bearer tokens in `localStorage`.
  - Cookie-authenticated state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) without a trusted `Origin`/`Referer` or `X-Requested-With` header are rejected with HTTP `403`.

---

## 2. Production CSP (Phase 6)

Implemented via `buildProductionCspDirectives` (`server/security-middleware.ts`) and Helmet in `server.ts`:

- Active by default in `production` and `test` (`ENABLE_CSP=true`).
- `script-src`: `'self'` plus explicit allowlist for Google Sign-In, Firebase SDK (`apis.google.com`, `accounts.google.com`, `www.gstatic.com`), Google AdSense (`pagead2.googlesyndication.com`), and Google Ad Manager (`securepubads.g.doubleclick.net`, `tpc.googlesyndication.com`). Optional `ENABLE_ANALYTICS=true` adds `www.googletagmanager.com`.
- **Zero wildcards (`*`), zero `'unsafe-inline'`, and zero `'unsafe-eval'`** in `script-src`.
- `script-src-attr: 'none'`, `object-src: 'none'`, `base-uri: 'self'`, `form-action: 'self'`.
- `frame-src` permits YouTube embeds (`youtube.com`, `youtube-nocookie.com`), Firebase Auth / Google Sign-In, and AdSense/GAM ad frames.
- Verified live in headless Chromium via `playwright-cli` across 6 routes under `node app.js` (`NODE_ENV=production`) with **0 CSP violations**.

---

## 3. Proxy, CORS & Origin Security (Phase 7)

- **Central Environment Validation (`server/env.ts`)**: Rejects wildcard `*` in `CORS_ORIGINS`, validates `PROXY_MODE` (`direct` | `cpanel` | `cloudflare`), `TRUST_PROXY` (`0`..`10`), `COOKIE_SAMESITE`, `REDIS_URL`, `MAX_BACKUPS`, and strong secrets (`SESSION_SECRET >= 32`, `ADMIN_PASSCODE >= 10`, `CRON_SECRET >= 16`).
- **Anti-Spoofing IP Resolution (`resolveClientIp`)**:
  - `direct` (`TRUST_PROXY=0`): Always uses raw `req.socket.remoteAddress`, ignoring spoofed `X-Forwarded-For` and `CF-Connecting-IP`.
  - `cpanel` (`TRUST_PROXY=1`): Uses Express `req.ip` respecting 1 proxy hop and ignores untrusted `CF-Connecting-IP`.
  - `cloudflare` (`TRUST_PROXY>=2`): Validates `CF-Connecting-IP` with `net.isIP()` before trusting it, falling back to `req.ip` if malformed.
- **Cross-Origin Write Guard (`createOriginGuardMiddleware`)**: Rejects state-changing API requests carrying an untrusted `Origin` header with HTTP `403`.

---

## 4. Rate Limiting (Phase 8)

- Protected endpoints: auth login/claim, advertiser registration/login, ad event tracking, comments/replies/reactions, search, admin mutations (`/api/v1/admin/*`), and cron publishing (`/api/v1/cron/publish-scheduled`).
- Uses `BoundedMemoryRateLimitStore` by default (`RATE_LIMIT_MAX_BUCKETS`, default `10,000`) to prevent unbounded memory growth, or optional `RedisRateLimitStore` when `REDIS_URL` is configured.

---

## 5. Firestore Security Rules (Phase 5)

- **Removed Hardcoded Personal Admin Email**: Eliminated `isBootstrappedAdmin()` and personal email assumptions from `firestore.rules`, `src/lib/firebase.ts`, `src/context/PortalContext.tsx`, `server.ts`, `src/pages/AdminDashboard.tsx`, and `src/data/seedData.ts`.
- **Explicit Admin Provisioning**: `isAdmin()` verifies `email_verified == true`, `exists(/databases/$(database)/documents/admins/$(request.auth.uid))`, and `active != false`. Added `isValidAdminAccount()` schema validation and self-delete guard on `/admins/{adminId}` plus `AdminAccount` in `firebase-blueprint.json`.
- **Tightened Comment Reactions**: Non-owner updates to `likes`/`dislikes` are bounded to `±1` per update.
- **Validation & Deployment**: `npx eslint firestore.rules` passed with `0` errors; `firestore.rules.test.ts` passed; rules were deployed via `DeployRules`; and a 12-scenario `@firebase/rules-unit-testing` emulator suite was added in `firestore.rules.emulator.test.ts` (run with `npm run test:firestore-emulator` on a machine with Java JDK 21+).
- **Operator Reminder**: Please review `firestore.rules`, run the emulator suite in CI/local with JDK 21+, and explicitly provision your administrator Firebase Auth UID in Firestore `/admins/{uid}` before broad production rollout.
