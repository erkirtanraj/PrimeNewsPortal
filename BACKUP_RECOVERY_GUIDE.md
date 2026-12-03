# Livenow24x7.com — Backup & Recovery Operations Guide

**Project:** Livenow24x7.com (`PrimeNewsPortal`)  
**Applies To:** Single-host cPanel / VPS deployments using `JsonStoreEngine` (`DATA_DIR`)

---

## 1. Directory Layout Inside `DATA_DIR`

```text
/home/<cpanel_user>/livenow24x7-data/
├── cms-store.json            # Active checksummed CMS store (articles, settings, pages, hashed sessions)
├── ams-store.json            # Active checksummed AMS store (ads, advertisers, invoices, hashed sessions)
├── scheduler-state.json      # Scheduled publishing execution history & retry diagnostics
├── backups/                  # Automatically rotated, SHA-256 verified backup snapshots
│   ├── cms-backup-YYYY-MM-DDTHH-MM-SS-...json
│   └── ams-backup-YYYY-MM-DDTHH-MM-SS-...json
├── recovery/                 # Quarantined corrupted files & pre-migration / pre-restore snapshots
└── locks/                    # OS-atomic O_EXCL cross-process lockfiles
```

---

## 2. Built-In Automated Backup Rotation & Admin API

- Every store creates an initial baseline backup on first initialization and rotates periodic automatic backups (bounded by `MAX_BACKUPS`, default `10`, max `50`).
- Super Admins (`settings.manage` permission) can inspect and trigger checksum-verified snapshots anytime via API:
  - **List & Verify Backups:** `GET /api/v1/admin/backups`  
    Returns `health` and checksum verification status (`valid`, `revision`, `updatedAt`, `checksumMatched`) for every retained CMS and AMS backup.
  - **Create Verified Snapshot Now:** `POST /api/v1/admin/backups` with JSON body `{"label": "pre-release"}`  
    Creates and verifies both CMS and AMS snapshots immediately and records an editorial audit entry (`BACKUP_CREATED`).

---

## 3. Recommended Off-Host cPanel Cron Backup

In addition to built-in snapshots in `DATA_DIR/backups/`, configure a daily cPanel Cron Job (`0 3 * * *`) to archive `DATA_DIR` to a separate backup directory (and sync off-server periodically):

```bash
mkdir -p /home/<cpanel_user>/backups/livenow24x7 && \
tar -czf /home/<cpanel_user>/backups/livenow24x7/data-$(date +\%Y\%m\%d-\%H\%M).tar.gz -C /home/<cpanel_user>/livenow24x7-data . && \
find /home/<cpanel_user>/backups/livenow24x7 -type f -name "data-*.tar.gz" -mtime +14 -delete
```

---

## 4. Automatic Corrupted-Store Recovery Behavior

If `cms-store.json` or `ams-store.json` is truncated, modified externally with invalid JSON, or fails its SHA-256 checksum at startup:
1. The server **never silently wipes or resets production data**.
2. The damaged file is copied to `DATA_DIR/recovery/<store>-corrupted-<timestamp>.json`.
3. `JsonStoreEngine` scans `DATA_DIR/backups/` newest-first, verifies JSON structure + SHA-256 checksum + domain schema, and automatically restores from the newest valid backup.
4. `/api/v1/health` reports `cmsStore: "recovered"` (or `amsStore: "recovered"`) until the next clean write cycle.
5. If **no valid backup exists**, startup fails loudly with `CorruptedStoreError` and logs the exact quarantine path so an operator can intervene manually without losing forensic evidence.

---

## 5. Manual Restore & Verification Procedure

1. **Stop the Node.js application** in **cPanel -> Setup Node.js App -> Stop**.
2. **Preserve the current `DATA_DIR`** before modifying anything:
   ```bash
   cp -a /home/<cpanel_user>/livenow24x7-data /home/<cpanel_user>/livenow24x7-data-pre-restore-$(date +%Y%m%d%H%M)
   ```
3. **Choose a verified backup** from `DATA_DIR/backups/` (or extract an off-host `.tar.gz` archive) and verify its SHA-256 checksum before restoring:
   ```bash
   node -e '
     const fs = require("fs");
     const crypto = require("crypto");
     const file = process.argv[1];
     const env = JSON.parse(fs.readFileSync(file, "utf8"));
     const calc = crypto.createHash("sha256").update(JSON.stringify(env.data)).digest("hex");
     if (env.checksum !== calc) { console.error("CHECKSUM MISMATCH"); process.exit(1); }
     console.log("VERIFIED OK — revision:", env.revision, "updatedAt:", env.updatedAt);
   ' /home/<cpanel_user>/livenow24x7-data/backups/<chosen-backup>.json
   ```
4. **Replace the target store file** atomically and enforce `600` permissions:
   ```bash
   cp /home/<cpanel_user>/livenow24x7-data/backups/<chosen-backup>.json /home/<cpanel_user>/livenow24x7-data/cms-store.json.restore
   chmod 600 /home/<cpanel_user>/livenow24x7-data/cms-store.json.restore
   mv /home/<cpanel_user>/livenow24x7-data/cms-store.json.restore /home/<cpanel_user>/livenow24x7-data/cms-store.json
   ```
5. **Remove any stale lockfiles** (only while the app is stopped):
   ```bash
   rm -f /home/<cpanel_user>/livenow24x7-data/locks/*.lock
   ```
6. **Start the application** in **cPanel -> Setup Node.js App -> Start** and verify:
   ```bash
   curl -fsS https://livenow24x7.com/api/v1/health
   curl -fsS https://livenow24x7.com/api/v1/ready
   ```

---

## 6. Emergency Session Revocation After Incident

If credentials or cookies are ever suspected of compromise:
1. Rotate `SESSION_SECRET` in cPanel Environment Variables and restart Passenger (immediately invalidates all HMAC session hashes).
2. Or, without restarting, call `POST /api/v1/admin/sessions/revoke-all` (CMS) and `POST /api/v1/admin/ams/sessions/revoke-all` (Advertisers) as a Super Admin to bump session epochs and force immediate re-authentication.
