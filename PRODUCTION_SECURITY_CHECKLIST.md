# Production Security Checklist

Complete every item below before directing live reader or advertiser traffic to your cPanel deployment of **Samachar Setu (समाचार सेतु)**.

---

## 1. Secrets & Authentication Hardening
- [ ] `NODE_ENV=production` is explicitly set in cPanel Node.js App Manager.
- [ ] `SESSION_SECRET` is a newly generated random string (`>= 32` characters, never reused from development).
- [ ] `ADMIN_PASSCODE` is a unique, strong secret (`>= 10` characters) stored only in environment variables.
- [ ] `CRON_SECRET` (`>= 16` characters) is configured for `POST /api/v1/cron/publish-scheduled`.
- [ ] Verified that `POST /api/v1/auth/claim-admin` returns `403` in production (disabled outside development).
- [ ] Editorial CMS sessions (`ss_cms_session`) and Advertiser Portal sessions (`ss_adv_session`) use `HttpOnly`, `SameSite=Lax`, and `Secure` cookies over HTTPS.
- [ ] Login rate-limiting & brute-force lockout verified (`429` after repeated failed attempts).
- [ ] Per-user staff access levels in `/admin` follow least privilege (only designated Super Admins hold `manage_staff` and `manage_settings`).

---

## 2. Transport, Headers & Origin Protection
- [ ] SSL/TLS certificate (AutoSSL / Let's Encrypt) is active and **Force HTTPS Redirect** is enabled in cPanel.
- [ ] `APP_URL` starts with `https://` and matches your canonical domain.
- [ ] `CORS_ORIGINS` is restricted strictly to your production domain(s) (no wildcard `*` with credentials).
- [ ] `TRUST_PROXY` matches your hosting proxy depth (`1` for standard cPanel Passenger, `2` if behind Cloudflare).
- [ ] `helmet` security headers (`X-Content-Type-Options`, `Referrer-Policy`, `Strict-Transport-Security`, `Content-Security-Policy`) are present on responses.
- [ ] State-changing cookie-authenticated requests reject cross-origin `Origin` headers.

---

## 3. Filesystem & Data Persistence Isolation
- [ ] Application root (`/home/<user>/samachar-setu`) is located **outside** `public_html`.
- [ ] `DATA_DIR` (`/home/<user>/samachar-setu-data`) is located **outside** both `public_html` and the Git working directory.
- [ ] Directory permissions set to `750` on `DATA_DIR` and `640` on `cms-store.json` / `ams-store.json`.
- [ ] `.env` (if present) has permissions `600` and is listed in `.gitignore`.
- [ ] Verified that requesting `https://yourdomain.com/data/cms-store.json` or `https://yourdomain.com/.env` does **not** return sensitive files.

---

## 4. Advertisement Management System (AMS) & Content Safety
- [ ] Direct advertiser portal (`/advertise`) isolates campaigns, reports, and GST invoices strictly per advertiser account.
- [ ] Direct advertiser campaign submissions require manual admin approval before serving publicly.
- [ ] Custom HTML/code creatives are only editable by authorized admins/ad managers and render inside sandboxed iframes (`sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"`).
- [ ] Impression and click tracking endpoints validate payloads, strip raw IP/PII (storing only salted session hashes), deduplicate bursts, and filter known bot user-agents.
- [ ] `ad_events` and `activity_logs` are append-only in Firestore rules.

---

## 5. Firestore & Dependency Hygiene
- [ ] `firestore.rules` passes `npx eslint firestore.rules` and `npx tsx --test firestore.rules.test.ts`.
- [ ] Latest `firestore.rules` has been deployed to the production Firebase project.
- [ ] Production dependencies audited (`npm audit --omit=dev`) and kept up to date.
- [ ] Error responses in production hide stack traces and internal filesystem paths.
- [ ] Regular automated backups configured for `DATA_DIR` and Firestore (see [`DATA_MIGRATION_GUIDE.md`](./DATA_MIGRATION_GUIDE.md)).
