# Data Persistence, Topology Boundaries & Migration Guide

**Livenow24x7.com** persists its Express backend state on disk inside `DATA_DIR` using the hardened `JsonStoreEngine` (`server/json-store-engine.ts`), alongside optional Firebase Firestore cloud synchronization.

---

## 1. Persistent Data Files

When `DATA_DIR` is configured (recommended: `/home/<cpanel_user>/livenow24x7-data`), the server manages:

| Path | Contents |
|---|---|
| `cms-store.json` | Checksummed JSON envelope (`schemaVersion`, `revision`, `sha256`, `data`) containing articles, categories, breaking news, live blogs, videos, galleries, comments, site settings, navigation menus, editable site pages, footer config, activity logs, staff access profiles, and **HMAC-SHA256 hashed** editorial session records. |
| `ams-store.json` | Checksummed JSON envelope containing advertisements, 27 placement configurations, direct advertisers, ad campaigns, analytics events, GST invoices (`LN24X7-AD-*`), AdSense/GAM settings, and **HMAC-SHA256 hashed** advertiser session records. |
| `scheduler-state.json` | Persistent scheduled-publishing execution history, retry metadata, and last run status. |
| `backups/` | Automatically rotated, SHA-256 verified backup snapshots for both `cms-store` and `ams-store` (controlled by `MAX_BACKUPS`). |
| `recovery/` | Quarantined corrupted store files and pre-migration recovery backups (never silently overwritten). |
| `locks/` | OS-atomic `O_EXCL` cross-process lockfiles (`cms-store.lock`, `ams-store.lock`, `scheduler-publish.lock`). |

### Data Integrity & Concurrency Guarantees
- **Per-Store Serialized Write Queue**: Concurrent in-process mutations are serialized sequentially (`enqueueWrite` / `transact`) to eliminate read-modify-write races.
- **OS-Atomic File Locking**: Cross-process writes acquire an exclusive `O_CREAT | O_EXCL` lockfile with automatic stale-lock recovery.
- **Optimistic Concurrency Control**: Monotonic `revision` numbers detect stale-state overwrites (`ConcurrencyConflictError`).
- **SHA-256 Integrity Validation**: Every envelope carries a SHA-256 checksum verified on startup and during backup verification.
- **No Silent Reset on Corruption**: If a JSON file is truncated or corrupted, it is quarantined into `DATA_DIR/recovery/` and automatically restored from the newest checksum-verified backup. If no valid backup exists, startup fails loudly (`CorruptedStoreError`) rather than wiping production records.
- **Pre-Migration Backup**: Legacy stores (e.g., pre-v2 raw-token sessions or legacy `Samachar Setu` branding) are automatically backed up to `DATA_DIR/recovery/` before migration. Legacy raw session tokens are safely invalidated so users re-authenticate with hashed HttpOnly cookie sessions.

---

## 2. Maximum Safe Deployment Topology for JSON Backend

| Topology | Supported with JSON Engine? | Notes |
|---|---|---|
| Single cPanel host / Passenger (1–2 local workers sharing local POSIX `DATA_DIR`) | **YES** | Serialized write queues + OS-atomic `O_EXCL` lockfiles + persistent scheduler lock protect local workers. |
| Single VPS / single Cloud Run instance (`maxInstances: 1`) with persistent local volume | **YES** | Safe when disk persists across restarts. |
| Multi-instance horizontal cluster (2+ servers/containers) or NFS/EFS shared drive | **NO** | Local POSIX lockfiles and single-process memory rate limiters do not provide cross-host ACID transactions. |

> **Scaling Guidance:** Do **not** run multiple independent containers against JSON files. To scale horizontally across multiple servers, migrate CMS/AMS persistence to a transactional database (PostgreSQL / Cloud SQL or Firestore via Admin SDK) and configure `REDIS_URL` for shared rate limiting.

---

## 3. Automated Off-Host Backups on cPanel

In addition to built-in rotated snapshots in `DATA_DIR/backups/`, add a daily cPanel Cron Job (`0 3 * * *`) to archive `DATA_DIR`:

```bash
mkdir -p /home/<cpanel_user>/backups/livenow24x7 && \
tar -czf /home/<cpanel_user>/backups/livenow24x7/data-$(date +\%Y\%m\%d-\%H\%M).tar.gz -C /home/<cpanel_user>/livenow24x7-data . && \
find /home/<cpanel_user>/backups/livenow24x7 -type f -name "data-*.tar.gz" -mtime +14 -delete
```

For full restore verification and corrupted-store recovery procedures, see [`BACKUP_RECOVERY_GUIDE.md`](./BACKUP_RECOVERY_GUIDE.md).

---

## 4. Safe Code Deployments Without Data Loss

Because `DATA_DIR` lives **outside** `/home/<cpanel_user>/livenow24x7`:
1. Pulling new Git commits or extracting an updated release ZIP into `/home/<cpanel_user>/livenow24x7` **never touches `DATA_DIR`**.
2. Rebuild (`npm ci && npm run build`) and restart Passenger (`touch tmp/restart.txt`).
3. Verify `/api/v1/ready` returns `ready: true`, `dataDirWritable: true`, and `persistence.status: "ok"`.
