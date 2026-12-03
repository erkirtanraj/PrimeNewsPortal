# Livenow24x7.com — Production Reliability Audit

**Project:** Livenow24x7.com (`PrimeNewsPortal`)  
**Release Version:** `1.3.0` (Second-Stage Reliability & Security Hardening)  
**Runtime Verified:** Node.js `v22.23.5`, npm `v10.9.9`

---

## 1. Executive Summary

This second-stage hardening pass eliminates the primary reliability risks identified in the initial production release: concurrent read-modify-write races on JSON stores, single-process boolean locks on scheduled publishing, unbounded in-memory rate-limit maps, and silent data loss risk if a store file becomes corrupted.

All existing features (Express production bundle `server.js`, cPanel Passenger entrypoint `app.js`, bilingual CMS, AMS, custom navigation menus, editable site pages, configurable footer, user account page, SEO sitemaps, and SSE live streaming) were preserved and verified.

---

## 2. Reliability Controls Implemented

| Area | Before Hardening | After Hardening | Module |
|---|---|---|---|
| **Concurrent Persistence** | Atomic rename only; concurrent requests could interleave read-modify-write | Per-store serialized async write queue (`enqueueWrite`/`transact`) + OS-atomic `O_EXCL` lockfiles + optimistic `revision` checks | `server/json-store-engine.ts` |
| **Corruption Handling** | Parse error risked resetting to seed defaults | Non-destructive quarantine to `DATA_DIR/recovery/` + automatic recovery from newest SHA-256 verified backup; throws `CorruptedStoreError` if none exist | `server/json-store-engine.ts` |
| **Scheduled Publishing** | Process-local `let schedulerRunning = false` | Persistent cross-process OS lock (`DATA_DIR/locks/scheduler-publish.lock`) with stale-lock takeover, retries (max 3), and execution history (`scheduler-state.json`) | `server/scheduler-lock.ts` |
| **Rate-Limit Memory Safety** | Unbounded `Map` vulnerable to OOM under IP floods | `BoundedMemoryRateLimitStore` with hard `RATE_LIMIT_MAX_BUCKETS` cap (default 10,000), expiry pruning, and 10% oldest-bucket eviction + optional zero-dep `RedisRateLimitStore` | `server/security-middleware.ts` |
| **Graceful Shutdown** | `server.close()` waited on idle keep-alive sockets | Closes idle connections (`server.closeIdleConnections()`), closes SSE streams, clears timers, and awaits `flushPersistence()` on `SIGTERM`/`SIGINT` | `server.ts` |
| **Observability** | Basic uptime health | Enriched `/api/v1/health` & `/api/v1/ready` exposing persistence topology, revisions, backup counts, write failure counts, proxy mode, CSP status, and rate-limit mode (without leaking paths or secrets) | `server.ts` |

---

## 3. Verified Automated Test & Build Results

All commands below were executed against the hardened codebase in this container:

- **`npm run typecheck`** (`tsc --noEmit`): **PASS** (exit code `0`)
- **`npm run build`**: **PASS** — built `dist/` (`1.03s`, 9 hashed assets) and `server.js` (`482.9 KB`)
- **`npm test`**: **PASS** — **68 / 68 tests passed** (`0` failed, `5.03s`) covering editorial logic, navigation, site pages, SEO XML, RBAC, ad engine, ad networks, AMS API, environment validation, production persistence/routes, Firestore structural rules, and all 15 second-stage hardening regression tests (`server/hardening.test.ts`)
- **`npx eslint firestore.rules`**: **PASS** (`0` errors, `0` warnings)
- **`npm run verify:deploy`**: **PASS** — **16 passed, 1 warning (dev env check), 0 failed** (including isolated production `server.js` smoke test)
- **Live Browser Check (`playwright-cli` against `node app.js`, `NODE_ENV=production`, `ENABLE_CSP=true`)**: **PASS** — verified `/`, `/page/contact`, `/page/privacy-policy`, `/account`, `/advertise`, `/admin` rendered with **0 CSP violations**

---

## 4. Known Environment & Topology Limitations (Disclosed Honestly)

1. **JSON Storage Topology Limit**: The locked JSON engine is verified safe **only on a single host with a local POSIX filesystem** (e.g., cPanel Passenger 1–2 workers or a single VPS/container). It does **not** support multi-server horizontal clusters or NFS/EFS network filesystems.
2. **Git / PR Operations**: This container workspace does not contain a `.git` repository or `gh` CLI; creating branch `production/reliability-security-hardening`, committing, and opening a GitHub PR must be run in a local checkout with Git remote access.
3. **Firebase Emulator Runtime**: `@firebase/rules-unit-testing` and `firestore.rules.emulator.test.ts` (12 scenarios) plus `firebase.json` emulator config are implemented, and hardened `firestore.rules` passed ESLint and was deployed via `DeployRules`. Live Firestore Emulator execution requires Java JDK 21+ (not installed in this container) and should be run via `npm run test:firestore-emulator` locally or in CI.
4. **Live cPanel Host**: Passenger startup (`app.js` -> `server.js`) and graceful `SIGTERM` shutdown were verified locally on Node.js `v22.23.5`, not on a remote cPanel server.
