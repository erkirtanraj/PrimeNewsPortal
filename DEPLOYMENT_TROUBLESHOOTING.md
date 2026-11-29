# Deployment Troubleshooting Guide (cPanel & Production)

Use this guide to diagnose and resolve the most common production issues on shared cPanel hosting.

---

## 1. Passenger Fails to Start (`503` or `Incomplete response received from application`)

**Causes & Fixes:**
1. **Missing compiled bundle (`server.js` or `dist/index.html`):**
   - Run `npm run build` inside your cPanel Node.js virtual environment, or upload `dist/` and `server.js` from a local build.
   - Verify with `node scripts/verify-deployment.mjs --production`.
2. **Missing required production environment variables:**
   - Check the Passenger log (`/home/<user>/logs/samachar-setu-passenger.log` or `stderr.log`).
   - In `NODE_ENV=production`, `server/env.ts` intentionally exits if `APP_URL`, `SESSION_SECRET` (`>= 32` chars), or `ADMIN_PASSCODE` (`>= 10` chars) are missing or insecure.
3. **Node.js version too old (< 20):**
   - Switch to **Node.js 20 LTS** or **22 LTS** in **cPanel -> Setup Node.js App**.
4. **Wrong startup file:**
   - Ensure **Application startup file** is set to `app.js` (not `server.ts` and not `dist/index.html`).

---

## 2. `Cannot find package 'vite'` or `tsx: command not found` in Production

- Confirm `NODE_ENV=production` is set in cPanel Node.js App Manager.
- The production bundle `server.js` dynamically imports `vite` **only** when `NODE_ENV !== 'production'`, and `npm start` runs `node server.js` (never `tsx`).
- If `NODE_ENV` was unset or misspelled, Express tries to boot dev middleware and fails when devDependencies are pruned.

---

## 3. Direct URLs (`/news/...`, `/author/...`, `/admin`, `/advertise`) Return `404`

- Confirm `dist/index.html` exists in the application root (`ls -la dist/index.html`).
- Ensure Apache `.htaccess` in `public_html` does **not** have conflicting rewrite rules intercepting routes before Passenger receives them.
- Verify `curl -I https://yourdomain.com/admin` returns `200 OK` with `Content-Type: text/html`.
- Note: Unknown `/api/*` paths intentionally return JSON `404` (`{ "error": "API endpoint not found" }`).

---

## 4. `EACCES` / `EROFS` When Saving Articles, Settings, or Ads

- Check `GET /api/v1/ready`: look at `checks.dataDirWritable`.
- Ensure `DATA_DIR` points to a writable directory owned by your cPanel user (e.g. `/home/<user>/samachar-setu-data`), with permissions `750`.
- Run:
  ```bash
  mkdir -p /home/<cpanel_user>/samachar-setu-data
  chmod 750 /home/<cpanel_user>/samachar-setu-data
  ```
- Verify your hosting account has not exceeded its disk quota or inode limit in cPanel Statistics.

---

## 5. Admin or Advertiser Login Succeeds Then Immediately Logs Out

- Confirm the site is accessed over **HTTPS** (`https://yourdomain.com`) when `NODE_ENV=production` — `Secure` cookies are not sent over plain HTTP.
- Confirm `TRUST_PROXY=1` (or `2` behind Cloudflare) is set so Express recognizes `X-Forwarded-Proto: https`.
- Confirm `APP_URL` and `CORS_ORIGINS` match the exact domain (including or excluding `www.`).

---

## 6. Server-Sent Events (`/api/v1/stream`) Disconnect or Buffer on Shared cPanel

Shared hosting proxies (Apache/Nginx/LiteSpeed + Passenger) sometimes buffer streaming responses or terminate long-lived connections after 60–120 seconds.

- The backend already sets `Content-Type: text/event-stream`, `Cache-Control: no-cache, no-transform`, `X-Accel-Buffering: no`, and sends periodic keepalive comments.
- Browser `EventSource` automatically reconnects if the proxy recycles a stream, and the frontend falls back seamlessly to REST polling / Firestore listeners.
- If your host buffers aggressively, keep breaking news updates and scheduled publishing backed by REST endpoints and the cPanel cron job (`/api/v1/cron/publish-scheduled`).

---

## 7. Firebase Authentication `auth/unauthorized-domain` Error

- Add both `yourdomain.com` and `www.yourdomain.com` under **Firebase Console -> Authentication -> Settings -> Authorized domains**.
- Clear browser cache and retry sign-in.

---

## 8. Scheduled Articles Did Not Publish While Site Was Idle

- Shared cPanel Passenger can spin down idle Node.js processes after several minutes without traffic.
- Configure the cPanel Cron Job documented in [`CPANEL_DEPLOYMENT.md`](./CPANEL_DEPLOYMENT.md) to call `POST /api/v1/cron/publish-scheduled` with your `X-Cron-Secret` header every 5 minutes.

---

## 9. Quick Diagnostic Commands

```bash
# 1. Run built-in local + live verification
node scripts/verify-deployment.mjs --production --url=https://yourdomain.com

# 2. Check health & readiness JSON
curl -sS https://yourdomain.com/api/v1/health
curl -sS https://yourdomain.com/api/v1/ready

# 3. Inspect recent Passenger error logs
tail -n 100 /home/<cpanel_user>/logs/samachar-setu-passenger.log
```
