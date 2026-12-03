# Production Security Checklist

Complete every item below before directing live reader or advertiser traffic to your cPanel deployment of **Livenow24x7.com**.

---

## 1. Secrets & Session Hardening
- [ ] `NODE_ENV=production` is explicitly set in cPanel Node.js App Manager.
- [ ] `SESSION_SECRET` is a newly generated random string (`>= 32` characters, never reused from development).
- [ ] `ADMIN_PASSCODE` is a unique, strong secret (`>= 10` characters) stored only in environment variables.
- [ ] `CRON_SECRET` (`>= 16` characters) is configured for `POST /api/v1/cron/publish-scheduled` (validated with timing-safe comparison).
- [ ] Verified that `POST /api/v1/auth/claim-admin` returns `403` in production (disabled outside development).
- [ ] Verified that `cms-store.json` and `ams-store.json` store **HMAC-SHA256 token hashes** only (zero reusable raw bearer tokens on disk).
- [ ] Editorial CMS sessions (`ln24x7_cms_session`) and Advertiser Portal sessions (`ln24x7_adv_session`) use `HttpOnly`, `SameSite=Lax` (or `Strict`), and `Secure` cookies over HTTPS.
- [ ] Verified password changes, staff/advertiser suspension, deletion, and global session invalidation (`POST /api/v1/admin/sessions/revoke-all` and `POST /api/v1/admin/ams/sessions/revoke-all`) immediately revoke active sessions.
- [ ] Per-user staff access levels in `/admin` follow least privilege (only designated Super Admins hold `users.manage` and `settings.manage`).

---

## 2. Transport, CSP, Proxy & Origin Protection
- [ ] SSL/TLS certificate (AutoSSL / Let's Encrypt) is active and **Force HTTPS Redirect** is enabled in cPanel.
- [ ] `APP_URL` starts with `https://` and matches `https://livenow24x7.com`.
- [ ] `CORS_ORIGINS` is restricted strictly to your production domain(s) (wildcard `*` is blocked by startup validation).
- [ ] `PROXY_MODE` (`direct` | `cpanel` | `cloudflare`) and `TRUST_PROXY` accurately match your hosting proxy topology to prevent `X-Forwarded-For` / `CF-Connecting-IP` IP spoofing.
- [ ] `ENABLE_CSP=true` is active; verified `Content-Security-Policy` header has no wildcard `*` or `'unsafe-inline'`/`'unsafe-eval'` in `script-src`.
- [ ] Cross-origin mutating requests from untrusted `Origin` headers are rejected with HTTP `403`.
- [ ] Cookie-authenticated state-changing requests require same-origin `Origin`/`Referer` or `X-Requested-With: XMLHttpRequest` CSRF proof (HTTP `403` otherwise).
- [ ] Bounded rate limiting (or Redis via `REDIS_URL`) protects auth, advertiser registration, ad events, comments/reactions, search, admin mutations, and cron endpoints (`429` on bursts).

---

## 3. Filesystem, Data Integrity & Backups
- [ ] Application root (`/home/<user>/livenow24x7`) is located **outside** `public_html`.
- [ ] `DATA_DIR` (`/home/<user>/livenow24x7-data`) is located **outside** both `public_html` and the Git working directory.
- [ ] Directory permissions set to `750` on `DATA_DIR` and `600`/`640` on `cms-store.json` / `ams-store.json`.
- [ ] `.env` (if present) has permissions `600` and is listed in `.gitignore`.
- [ ] Verified that requesting `https://livenow24x7.com/data/cms-store.json` or `https://livenow24x7.com/.env` does **not** return sensitive files.
- [ ] Verified `/api/v1/admin/backups` creates checksum-verified snapshots and rotates older backups per `MAX_BACKUPS`.
- [ ] Reviewed [`BACKUP_RECOVERY_GUIDE.md`](./BACKUP_RECOVERY_GUIDE.md) for off-host backup cron jobs and corrupted-store recovery procedures.

---

## 4. Advertisement Management System (AMS) & Content Safety
- [ ] Direct advertiser portal (`/advertise`) isolates campaigns, reports, and GST invoices strictly per advertiser account.
- [ ] Direct advertiser campaign submissions require manual admin approval before serving publicly.
- [ ] Custom HTML/code creatives are only editable by authorized admins/ad managers and render inside sandboxed iframes (`sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"`).
- [ ] Impression and click tracking endpoints validate payloads, strip raw IP/PII (storing only salted session hashes), deduplicate bursts, and filter known bot user-agents.
- [ ] `ad_events` and `activity_logs` are immutable (`allow update, delete: if false;`) in `firestore.rules`.

---

## 5. Firestore & Dependency Hygiene
- [ ] Hardcoded personal administrator emails have been removed from `firestore.rules` and `src/lib/firebase.ts`.
- [ ] Your production administrator Firebase Auth UID is explicitly provisioned in Firestore collection `/admins/{uid}` with `active: true`.
- [ ] `firestore.rules` passes `npx eslint firestore.rules`, `npx tsx --test firestore.rules.test.ts`, and `npm run test:firestore-emulator` (in an environment with JDK 21+).
- [ ] Latest `firestore.rules` has been deployed to the production Firebase project.
- [ ] Production dependencies audited (`npm audit --omit=dev`) and `server.js` verified to have zero `devDependency` imports.
- [ ] Error responses in production hide stack traces and internal filesystem paths.
