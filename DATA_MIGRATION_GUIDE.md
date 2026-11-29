# Data Persistence, Backup & Migration Guide

**Samachar Setu (समाचार सेतु)** persists its Express backend state cleanly on disk inside `DATA_DIR` using atomic temporary-file-and-rename writes, alongside optional Firebase Firestore cloud synchronization.

---

## 1. Persistent Data Files

When `DATA_DIR` is configured (recommended: `/home/<cpanel_user>/samachar-setu-data`), the server stores:

| File | Contents |
|---|---|
| `cms-store.json` | Articles, categories, breaking news, live blogs, videos, galleries, comments, site settings, editorial activity logs, staff access profiles, and persistent editorial sessions. |
| `ams-store.json` | Advertisements, 27 placement configurations, direct advertisers, ad campaigns, analytics events, GST invoices, AdSense/GAM settings, and persistent advertiser sessions. |

### Zero-Overwrite Guarantee
- On first boot against an empty `DATA_DIR`, the server initializes cleanly from defaults and writes the store to disk.
- On every subsequent restart or deployment, if `cms-store.json` or `ams-store.json` already exists on disk, the server **loads existing production data and never overwrites it with seed data**.
- Writes use atomic `temp-file -> rename` replacement to prevent partial/corrupted JSON files if a Passenger worker restarts mid-write.

---

## 2. Automated Backups on cPanel

Add a daily cPanel Cron Job (e.g. `0 3 * * *`) to snapshot your `DATA_DIR` with 14-day retention:

```bash
mkdir -p /home/<cpanel_user>/backups/samachar-setu && \
tar -czf /home/<cpanel_user>/backups/samachar-setu/data-$(date +\%Y\%m\%d-\%H\%M).tar.gz -C /home/<cpanel_user>/samachar-setu-data . && \
find /home/<cpanel_user>/backups/samachar-setu -type f -name "data-*.tar.gz" -mtime +14 -delete
```

You can also export full snapshots directly via the authenticated admin backup API or by copying `cms-store.json` and `ams-store.json` after pausing writes.

---

## 3. Restoring from a Backup

1. Stop the Node.js application in **cPanel -> Setup Node.js App -> Stop**.
2. Back up the current `DATA_DIR` before replacing files:
   ```bash
   cp -r /home/<cpanel_user>/samachar-setu-data /home/<cpanel_user>/samachar-setu-data-pre-restore
   ```
3. Extract the chosen backup archive into `DATA_DIR`:
   ```bash
   tar -xzf /home/<cpanel_user>/backups/samachar-setu/data-YYYYMMDD-HHMM.tar.gz -C /home/<cpanel_user>/samachar-setu-data
   ```
4. Verify JSON integrity before restarting:
   ```bash
   node -e "JSON.parse(require('fs').readFileSync('/home/<cpanel_user>/samachar-setu-data/cms-store.json','utf8')); console.log('CMS OK')"
   node -e "JSON.parse(require('fs').readFileSync('/home/<cpanel_user>/samachar-setu-data/ams-store.json','utf8')); console.log('AMS OK')"
   ```
5. Start the application again in **Setup Node.js App**.

---

## 4. Safe Code Deployments Without Data Loss

Because `DATA_DIR` lives **outside** `/home/<cpanel_user>/samachar-setu`:
1. Pulling new Git commits or extracting an updated release ZIP into `/home/<cpanel_user>/samachar-setu` **never touches `DATA_DIR`**.
2. Rebuild (`npm ci && npm run build`) and restart Passenger (`touch tmp/restart.txt`).
3. Verify `/api/v1/ready` returns `ready: true` and `dataDirWritable: true`.

---

## 5. Scaling Beyond Single-Instance JSON Storage

Shared cPanel Passenger runs a single application instance per account (or low worker count), where atomic file persistence + Firestore client sync works reliably. If you later scale horizontally across multiple servers or containers:
1. Move `cms-store.json` and `ams-store.json` entities into a shared managed database (PostgreSQL / MySQL or Firebase Admin SDK backed by Firestore).
2. Store sessions in Redis or database-backed session tables instead of local JSON files.
3. Both `server/cms-store.ts` and `server/ams.ts` encapsulate disk reads/writes cleanly behind store helpers so the persistence adapter can be swapped without changing Express route handlers or React components.
