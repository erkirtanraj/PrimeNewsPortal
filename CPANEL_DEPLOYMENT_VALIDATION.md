# Livenow24x7.com — cPanel Deployment Validation Report

**Project:** Livenow24x7.com (`PrimeNewsPortal`)  
**Target Hosting:** Shared cPanel Node.js Application Manager (Phusion Passenger), Node.js `>= 20.0.0`

---

## 1. Build & Packaging Validation

| Artifact | Verification Result | Details |
|---|---|---|
| `dist/index.html` & `dist/assets/*` | **PASS** | Built via `npm run build:client` (`vite build`, 9 hashed chunks, 1.03s) |
| `server.js` | **PASS** | Built via `npm run build:server` (`esbuild`, ESM, Node 20 target, `482.9 KB`) |
| `app.js` | **PASS** | Passenger startup entrypoint importing `./server.js` |
| Production-only dependency audit | **PASS** | All external imports in `server.js` (`express`, `helmet`, `compression`, `cors`, `dotenv`) exist in `package.json` `dependencies`; zero `devDependencies` required at runtime |
| Brand consistency | **PASS** | `package.json`, `scripts/`, `.env.example`, `apphosting.yaml`, frontend UI (`LiveNow Specials`, `LN24X7-AD-`), tests, and all documentation aligned to `Livenow24x7.com` (legacy `Samachar Setu` auto-migration preserved in `server/cms-store.ts`) |

---

## 2. Automated Verification Script (`npm run verify:deploy`)

Executed `node scripts/verify-deployment.mjs` against the freshly built production bundle:

- `[PASS]` Node.js runtime: `v22.23.5` (meets `>= 20.0.0`)
- `[PASS]` npm CLI: `v10.9.9`
- `[PASS]` Frontend build (`dist/`): `dist/index.html` and 9 hashed asset files found
- `[PASS]` Backend bundle (`server.js`): Present (`482.9 KB`)
- `[PASS]` cPanel startup file (`app.js`): Present
- `[PASS]` Production runtime dependencies: Zero `devDependency` imports in `server.js`
- `[PASS]` Persistent `DATA_DIR`: Writable directory verified
- `[PASS]` Firebase configuration: Client configuration detected
- `[WARN]` Production env vars: Skipped strict production secret check in dev invocation (enforced when running with `--production` on the live cPanel host)
- `[PASS]` Smoke: health, ready & CMS/AMS integrity (`service=Livenow24x7.com`, `topology=single-host-json-locked`)
- `[PASS]` Smoke: production Helmet CSP (strict `script-src`, zero wildcards/unsafe-inline/unsafe-eval)
- `[PASS]` Smoke: Origin guard cross-origin rejection (`HTTP 403`)
- `[PASS]` Smoke: backup creation & verification (`2` CMS + `2` AMS checksummed backups verified)
- `[PASS]` Smoke: cron auth (`401` without secret) & idempotent scheduled publishing
- `[PASS]` Smoke: unknown `/api/*` JSON `404`
- `[PASS]` Smoke: SPA fallback, `/sitemap.xml`, and `/robots.txt` (`https://livenow24x7.com/sitemap.xml`)
- `[PASS]` Smoke: SSE stream with `X-Accel-Buffering: no`

**Summary:** `16 passed, 1 warning (expected without --production), 0 failed`.

---

## 3. Passenger Startup & Graceful Shutdown Verification

Verified in `server/hardening.test.ts` Test #14 and live Playwright inspection:
- `node app.js` started cleanly with `NODE_ENV=production`, isolated `DATA_DIR`, and `PORT` injected via environment variable.
- Responded `200 OK` on `/api/v1/health` and served `/`, `/page/contact`, `/page/privacy-policy`, `/account`, `/advertise`, and `/admin` with **0 CSP violations**.
- Handled `SIGTERM` by closing idle keep-alive sockets, flushing CMS and AMS persistence queues, and exiting with code `0`.

---

## 4. Honest Scope Disclosure

All Passenger entrypoint (`app.js` -> `server.js`) and smoke tests were verified locally inside this Linux Node.js `v22.23.5` container rather than on a live remote cPanel server. When deploying to your live cPanel host, run:

```bash
node scripts/verify-deployment.mjs --production --url=https://livenow24x7.com
```
