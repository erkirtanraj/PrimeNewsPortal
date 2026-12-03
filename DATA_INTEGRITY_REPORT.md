# Livenow24x7.com — Data Integrity & Concurrency Report

**Project:** Livenow24x7.com (`PrimeNewsPortal`)  
**Persistence Engine:** `server/json-store-engine.ts` (`JsonStoreEngine<T>`)

---

## 1. Storage Architecture & Integrity Envelope

Both `cms-store.json` and `ams-store.json` are wrapped in a versioned, checksum-verified JSON envelope:

```json
{
  "schemaVersion": 2,
  "revision": 14,
  "updatedAt": "2026-12-02T20:00:00.000Z",
  "checksum": "<sha256-hex-of-canonical-data>",
  "data": { ... }
}
```

### Ten Integrity Guarantees Implemented (Phases 1 & 4)
1. **Serialized Asynchronous Write Queue**: `enqueueWrite()` and `transact()` chain writes strictly in FIFO order per store so concurrent Express handlers inside Node.js never race on disk writes.
2. **Atomic State Updates**: Every commit writes to a unique sibling temporary file (`mode 0o600`), flushes (`fsyncSync`), and atomically swaps via `fs.renameSync`.
3. **OS-Atomic Cross-Process File Locking**: Acquires `DATA_DIR/locks/<store>.lock` using `O_CREAT | O_EXCL | O_RDWR` with automatic stale-lock detection and recovery if a worker crashes mid-write.
4. **Optimistic Concurrency Control**: Tracks monotonic `revision` numbers and throws `ConcurrencyConflictError` if an external write advances the on-disk revision past `expectedRevision`.
5. **Concurrent CMS Safety**: Verified via 12 simultaneous `POST /api/v1/admin/articles` requests surviving server restart with 0 lost articles (`server/hardening.test.ts` Test #1).
6. **Concurrent AMS Safety**: Verified via 8 simultaneous advertiser campaign creations + GST invoices (`LN24X7-AD-*`) surviving server restart with 0 lost updates (`server/hardening.test.ts` Test #2).
7. **Persistent Write Error Reporting**: Write failures increment `writeFailureCount`, record `lastWriteError`, transition store health to `degraded`, and surface in `/api/v1/health` and `/api/v1/ready` without crashing subsequent recovery attempts.
8. **Startup Data Integrity Validation**: Validates JSON syntax, SHA-256 checksum match, and domain schema (`validateCmsStorePayload` / `validateAmsStorePayload`) before serving traffic.
9. **Non-Destructive Corrupted-Store Recovery**: Corrupted or truncated files are **never silently reset to seed data**. They are quarantined into `DATA_DIR/recovery/` and automatically restored from the newest checksum-verified backup; if no valid backup exists, startup throws `CorruptedStoreError`.
10. **Backup Rotation & Restore Verification**: Retains up to `MAX_BACKUPS` (default `10`) rotated snapshots in `DATA_DIR/backups/`, verifies checksums on `verifyBackupFile()`, creates a `pre-restore` recovery snapshot before restoring, and re-verifies the restored file on disk.

---

## 2. Multi-Process Scheduler Integrity (Phase 3)

- `PersistentSchedulerLock` (`server/scheduler-lock.ts`) replaces process-local boolean locks with `DATA_DIR/locks/scheduler-publish.lock` (`O_EXCL` atomic lockfile with TTL & stale takeover).
- Persists execution audit records (run ID, PID, trigger, published article IDs, campaign sync status, retry count, and failure details) in `DATA_DIR/scheduler-state.json`.
- Overlapping calls to `POST /api/v1/cron/publish-scheduled` (tested with 5 parallel requests in `server/hardening.test.ts` Test #6) publish each due article **exactly once** and remain idempotent on subsequent triggers.

---

## 3. Safe Production Topology & Scaling Boundary

| Deployment Topology | Safe for `JsonStoreEngine`? | Rationale |
|---|---|---|
| Single cPanel Passenger host (1–2 local workers on local disk) | **YES** | Local POSIX `O_EXCL` locks + atomic rename + serialized queue protect concurrent local writes. |
| Single VPS / single container (`maxInstances: 1`) with persistent local volume | **YES** | Full ACID-like single-host durability and backup recovery. |
| Multi-host / multi-container horizontal cluster or NFS/EFS network mount | **NO** | Local lockfiles do not synchronize across separate nodes and NFS `O_EXCL`/rename semantics vary. |

For multi-instance scaling, migrate CMS/AMS storage behind the `cms-store.ts` / `ams.ts` persistence boundary to Cloud SQL (PostgreSQL) or Firestore (Admin SDK) and enable `REDIS_URL` for distributed rate limiting.
