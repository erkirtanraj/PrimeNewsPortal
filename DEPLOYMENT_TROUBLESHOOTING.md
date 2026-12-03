# Deployment Troubleshooting Guide (cPanel & Production)

Use this guide to diagnose and resolve the most common production issues on shared cPanel hosting for **Livenow24x7.com**.

---

## 1. Passenger Fails to Start (`503` or `Incomplete response received from application`)

**Causes & Fixes:**
1. **Missing compiled bundle (`server.js` or `dist/index.html`):**
   - Run `npm run build` inside your cPanel Node.js virtual environment, or upload `dist/` and `server.js` from a local build.
   - Verify with `node scripts/verify-deployment.mjs --production`.
2. **Missing or invalid production environment variables:**
   - Check the Passenger log (`/home/<user>/logs/livenow24x7-passenger.log` or `stderr.log`).
   - In `NODE_ENV=production`, `server/env.ts` intentionally exits if `APP_URL`, `SESSION_SECRET` (`>= 32` chars), `ADMIN_PASSCODE` (`>= 10` chars), `PROXY_MODE`, `TRUST_PROXY`, `COOKIE_SAMESITE`, `CORS_ORIGINS` (no `*`), or `REDIS_URL` are invalid.
3. **Corrupted JSON store without a valid backup:**
   - The hardened `JsonStoreEngine` **refuses to silently wipe production data** if `cms-store.json` or `ams-store.json` is corrupted and no checksum-verified backup exists.
   - Inspect `DATA_DIR/recovery/` and follow [`BACKUP_RECOVERY_GUIDE.md`](./BACKUP_RECOVERY_GUIDE.md).
4. **Node.js version too old (< 20):**
   - Switch to **Node.js 20 LTS** or **22 LTS** in **cPanel -> Setup Node.js App**.
5. **Wrong startup file:**
   - Ensure **Application startup file** is set to `app.js` (not `server.ts` and not `dist/index.html`).

---

## 2. `Cannot find package 'vite'` or `tsx: command not found` in Production

- Confirm `NODE_ENV=production` is set in cPanel Node.js App Manager.
- The production bundle `server.js` dynamically imports `vite` **only** when `NODE_ENV !== 'production'`, and `npm start` runs `node server.js` (never `tsx`).

---

## 3. Direct URLs (`/news/...`, `/page/contact`, `/author/...`, `/admin`, `/advertise`) Return `404`

- Confirm `dist/index.html` exists in the application root (`ls -la dist/index.html`).
- Ensure Apache `.htaccess` in `public_html` does **not** have conflicting rewrite rules intercepting routes before Passenger receives them.
- Verify `curl -I https://livenow24x7.com/admin` returns `200 OK` with `Content-Type: text/html`.
- Note: Unknown `/api/*` paths intentionally return JSON `404` (`{ "error": "API endpoint not found" }`).

---

## 4. `EACCES` / `EROFS` When Saving Articles, Settings, or Ads

- Check `GET /api/v1/ready`: look at `checks.dataDirWritable` and `persistence`.
- Ensure `DATA_DIR` points to a writable directory owned by your cPanel user (e.g. `/home/<user>/livenow24x7-data`), with permissions `750`:
  ```bash
  mkdir -p /home/<cpanel_user>/livenow24x7-data
  chmod 750 /home/<cpanel_user>/livenow24x7-data
  ```
- Verify your hosting account has not exceeded its disk quota or inode limit in cPanel Statistics.

---

## 5. Admin or Advertiser Login Succeeds Then Immediately Logs Out or Returns `403`

- Confirm the site is accessed over **HTTPS** (`https://livenow24x7.com`) when `NODE_ENV=production` — `Secure` cookies are not sent over plain HTTP.
- Confirm `PROXY_MODE` (`cpanel` or `cloudflare`) and `TRUST_PROXY` (`1` for cPanel, `2` behind Cloudflare + cPanel) are set so Express recognizes `X-Forwarded-Proto: https`.
- Confirm `APP_URL` and `CORS_ORIGINS` match the exact domain (including `https://www.livenow24x7.com` if both apex and `www` serve requests) — mismatched `Origin` headers on cookie-authenticated writes intentionally trigger HTTP `403` CSRF protection.
- Note: Upgrading from legacy raw-token JSON stores automatically invalidates old sessions during migration; simply sign in again to issue a hashed HttpOnly cookie session.

---

## 6. Browser Blocks an External Script or Frame (CSP)

- Production enables strict Helmet CSP (`ENABLE_CSP=true`) with no wildcard or `'unsafe-inline'` scripts.
- Google Fonts, Firebase Auth/Firestore, Google Sign-In, AdSense, GAM, and YouTube embeds are allowlisted.
- If you enable Google Analytics (`gtag.js`), set `ENABLE_ANALYTICS=true` in cPanel Environment Variables and restart Passenger.

---

## 7. Server-Sent Events (`/api/v1/events/stream`) Disconnect or Buffer on Shared cPanel

- The backend sets `Content-Type: text/event-stream`, `Cache-Control: no-cache, no-transform`, `X-Accel-Buffering: no`, and periodic keepalive comments.
- Browser `EventSource` automatically reconnects if the proxy recycles a stream.
- Scheduled publishing does not rely solely on SSE or in-memory timers — configure the cPanel Cron Job calling `POST /api/v1/cron/publish-scheduled` every 5 minutes.

---

## 8. Quick Diagnostic Commands

```bash
# 1. Run built-in local + isolated smoke + live verification
node scripts/verify-deployment.mjs --production --url=https://livenow24x7.com

# 2. Check health & readiness JSON
curl -sS https://livenow24x7.com/api/v1/health
curl -sS https://livenow24x7.com/api/v1/ready

# 3. Inspect recent Passenger error logs
tail -n 100 /home/<cpanel_user>/logs/livenow24x7-passenger.log
```
