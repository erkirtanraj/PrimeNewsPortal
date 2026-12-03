# Livenow24x7.com (PrimeNewsPortal) — cPanel Production Deployment Guide

This guide covers deploying **Livenow24x7.com** on shared cPanel hosting using **cPanel Node.js Application Manager (Phusion Passenger)** without requiring root or `sudo` access.

---

## 1. Hosting Requirements & Safe Deployment Topology

| Requirement | Supported Version / Setting |
|---|---|
| **Node.js** | `>= 20.0.0` (Node.js 20 LTS or 22 LTS recommended) |
| **npm** | `>= 10.0.0` |
| **cPanel Application Server** | CloudLinux / cPanel Node.js Selector (Phusion Passenger) |
| **SSL/TLS** | AutoSSL / Let's Encrypt (or Cloudflare Full Strict) enabled on `livenow24x7.com` |
| **Root / sudo access** | **Not required** |
| **Production Start File** | `app.js` (imports compiled `server.js`) |
| **Frontend Static Output** | `dist/` (served directly by Express in production) |
| **Max Safe Topology (JSON Store)** | **Single host / single local POSIX filesystem** (cPanel Passenger with 1–2 local workers sharing local `DATA_DIR`) |

> **Important Topology Limit:** The locked JSON persistence engine (`server/json-store-engine.ts`) uses OS-atomic `O_EXCL` lockfiles and atomic renames on a single local POSIX filesystem. It is **NOT** designed for multi-server horizontal clusters or NFS/EFS shared network drives. To scale across multiple hosts/containers, migrate CMS/AMS persistence to Cloud SQL (PostgreSQL) or Firestore and set `REDIS_URL` for shared rate limiting.

> **Important Runtime Rule:** Do **not** run `tsx server.ts` or the Vite dev server in production. The production server runs pure compiled JavaScript (`app.js` -> `server.js`) using only runtime production dependencies.

---

## 2. Recommended Directory Layout on cPanel

Keep your application code and persistent `DATA_DIR` **outside** `public_html` so sensitive files, `.env` values, lockfiles, and JSON stores are never directly downloadable via Apache/LiteSpeed.

```text
/home/<cpanel_user>/
├── livenow24x7/                   <-- Application Root (NOT inside public_html)
│   ├── app.js                     <-- Passenger startup file
│   ├── server.js                  <-- Bundled Express production server
│   ├── dist/                      <-- Built React + Vite static assets
│   ├── package.json
│   ├── package-lock.json
│   ├── firebase-applet-config.json (optional if using env vars)
│   └── tmp/
│       └── restart.txt            <-- Touch this file to gracefully restart Passenger
├── livenow24x7-data/              <-- DATA_DIR (chmod 750, persistent across deploys)
│   ├── cms-store.json             <-- Checksummed CMS envelope + hashed sessions
│   ├── ams-store.json             <-- Checksummed AMS envelope + hashed sessions
│   ├── scheduler-state.json       <-- Persistent cron/scheduler execution logs
│   ├── backups/                   <-- Rotated verified backup snapshots
│   ├── recovery/                  <-- Quarantined corrupted files / pre-migration snapshots
│   └── locks/                     <-- OS-atomic cross-process lockfiles
└── public_html/                   <-- Managed by cPanel; Passenger proxies traffic to app.js
```

---

## 3. cPanel Node.js Application Manager Setup

1. Log in to **cPanel** and open **Setup Node.js App** (under *Software*).
2. Click **Create Application** and configure:
   - **Node.js version:** `20.x` (or `22.x`)
   - **Application mode:** `Production`
   - **Application root:** `livenow24x7` (relative to `/home/<cpanel_user>/`)
   - **Application URL:** `livenow24x7.com` (leave URI path empty for root domain hosting; if deploying under a subpath, also set `VITE_BASE_PATH=/subpath/` before building)
   - **Application startup file:** `app.js`
   - **Passenger log file:** `/home/<cpanel_user>/logs/livenow24x7-passenger.log`
3. Under **Environment variables**, add the required variables (see [`PRODUCTION_ENVIRONMENT.md`](./PRODUCTION_ENVIRONMENT.md)):
   - `NODE_ENV=production`
   - `APP_URL=https://livenow24x7.com`
   - `SESSION_SECRET=<64-char-random-hex>`
   - `ADMIN_PASSCODE=<strong-passcode-10+-chars>`
   - `CRON_SECRET=<48-char-random-hex>`
   - `DATA_DIR=/home/<cpanel_user>/livenow24x7-data`
   - `PROXY_MODE=cpanel` (or `cloudflare` if behind Cloudflare CDN)
   - `TRUST_PROXY=1` (or `2` if Cloudflare -> Apache/Nginx -> Passenger)
   - `COOKIE_SAMESITE=Lax`
   - `ENABLE_CSP=true`
   - `CORS_ORIGINS=https://livenow24x7.com,https://www.livenow24x7.com`
   - Optional: `REDIS_URL`, `MAX_BACKUPS`, `ENABLE_ANALYTICS`, `VITE_ADSENSE_PUBLISHER_ID`, `VITE_GAM_NETWORK_CODE`
4. Click **Create** (or **Save**).

> **Port Binding Note:** Do **not** hardcode `PORT` unless your host specifically requires it. Phusion Passenger automatically assigns the socket/port via `process.env.PORT`.

---

## 4. Deployment Method A — Git Deployment (Recommended)

### Checklist
- [ ] Clone the repository into `/home/<cpanel_user>/livenow24x7`.
- [ ] Enter the cPanel Node.js virtual environment (command shown at top of *Setup Node.js App*, e.g. `source /home/<user>/nodevenv/livenow24x7/20/bin/activate`).
- [ ] Install dependencies and run the production build:
  ```bash
  npm ci
  npm run build
  ```
- [ ] Prune development dependencies to save disk quota:
  ```bash
  npm prune --omit=dev
  ```
- [ ] Create the persistent data directory outside the repo:
  ```bash
  mkdir -p /home/<cpanel_user>/livenow24x7-data
  chmod 750 /home/<cpanel_user>/livenow24x7-data
  ```
- [ ] Run the built-in deployment verification script:
  ```bash
  node scripts/verify-deployment.mjs --production
  ```
- [ ] Restart the app in **Setup Node.js App** (or trigger Passenger restart).

---

## 5. Deployment Method B — Local Build + ZIP Upload (Low-RAM cPanel Hosts)

Some shared cPanel plans limit memory during `vite build`. You can build locally and upload only production artifacts:

### Checklist
- [ ] On your local machine (Node >= 20):
  ```bash
  npm ci
  npm run build
  ```
- [ ] Verify `dist/index.html`, `server.js`, and `app.js` exist locally.
- [ ] Package the release ZIP (exclude `node_modules/`, `.git/`, `data/`, `.data/`, `.env`, `.playwright-cli/`):
  - Include: `app.js`, `server.js`, `dist/`, `package.json`, `package-lock.json`, `scripts/verify-deployment.mjs`, `firebase-applet-config.json` (if used).
- [ ] Upload and extract the ZIP into `/home/<cpanel_user>/livenow24x7` using **cPanel File Manager**.
- [ ] In **Setup Node.js App**, click **Run NPM Install** (or in Terminal inside the nodevenv run `npm ci --omit=dev`).
- [ ] Ensure `DATA_DIR` exists (`/home/<cpanel_user>/livenow24x7-data`, `chmod 750`).
- [ ] Click **Restart** in **Setup Node.js App**.

---

## 6. Restarting Passenger Gracefully

You can restart the running Node.js app in two ways:
1. **cPanel UI:** Open **Setup Node.js App** -> click **Restart**.
2. **SSH / Terminal (zero-downtime trigger):**
   ```bash
   mkdir -p /home/<cpanel_user>/livenow24x7/tmp
   touch /home/<cpanel_user>/livenow24x7/tmp/restart.txt
   ```
The server listens for `SIGTERM` and `SIGINT`, cleanly closes active SSE streams, flushes both CMS and AMS write queues to disk, and exits cleanly.

---

## 7. File Permissions

| Path | Recommended Permission | Purpose |
|---|---|---|
| `/home/<user>/livenow24x7` | `755` | Application directory |
| `app.js`, `server.js`, `package.json` | `644` | Readable by Passenger |
| `dist/` and static assets | `755` (dirs) / `644` (files) | Express static serving |
| `/home/<user>/livenow24x7-data` | `750` | Persistent CMS & AMS JSON stores, backups, locks |
| `cms-store.json`, `ams-store.json` | `600` / `640` | Read/write by app user only |
| `.env` (if used instead of cPanel UI env) | `600` | Never world-readable |

---

## 8. SSL & Domain Configuration

1. Open **SSL/TLS Status** in cPanel and run **AutoSSL** for `livenow24x7.com` and `www.livenow24x7.com`.
2. In **Domains**, enable **Force HTTPS Redirect** so all HTTP requests redirect to `https://`.
3. Set `APP_URL=https://livenow24x7.com` so canonical links, OpenGraph tags, XML sitemaps (`/sitemap.xml`, `/sitemap-news.xml`), and `robots.txt` use HTTPS URLs.
4. Add `livenow24x7.com` and `www.livenow24x7.com` to **Firebase Console -> Authentication -> Settings -> Authorized Domains** (see [`FIREBASE_DEPLOYMENT.md`](./FIREBASE_DEPLOYMENT.md)).

---

## 9. Scheduled Publishing via cPanel Cron Jobs

Because Passenger can scale idle Node.js processes down on shared hosting, configure a cPanel Cron Job to trigger scheduled article publishing and campaign syncing every 5 minutes:

1. Open **Cron Jobs** in cPanel.
2. Add a job running every 5 minutes (`*/5 * * * *`):
   ```bash
   curl -fsS -X POST "https://livenow24x7.com/api/v1/cron/publish-scheduled" -H "X-Cron-Secret: YOUR_CRON_SECRET" > /dev/null 2>&1
   ```
This endpoint uses a persistent cross-process OS lock (`DATA_DIR/locks/scheduler-publish.lock`), timing-safe secret validation, and idempotent article/campaign state transitions so overlapping cron triggers never duplicate publishing events.

---

## 10. Post-Deployment Smoke Verification

Run from SSH or your local terminal:
```bash
node scripts/verify-deployment.mjs --production --url=https://livenow24x7.com
```
Confirm all checks pass:
- `GET /api/v1/health` returns `200` with `status: "ok"` and `persistence.status: "ok"`
- `GET /api/v1/ready` returns `200` with `ready: true` and `dataDirWritable: true`
- Strict production `Content-Security-Policy` header is active
- Direct browser loads work for `/`, `/news/<category>/<slug>`, `/author/<slug>`, `/page/contact`, `/page/privacy-policy`, `/account`, `/admin`, `/advertise`, `/sitemap.xml`, and `/robots.txt`
- Unknown `/api/v1/*` routes return JSON `404` (not `index.html`)

For any errors, see [`DEPLOYMENT_TROUBLESHOOTING.md`](./DEPLOYMENT_TROUBLESHOOTING.md) and [`BACKUP_RECOVERY_GUIDE.md`](./BACKUP_RECOVERY_GUIDE.md).
