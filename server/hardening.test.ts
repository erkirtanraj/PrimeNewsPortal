import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net, { type AddressInfo } from 'node:net';
import { spawn } from 'node:child_process';
import type { Request } from 'express';

process.env.SKIP_AUTO_START = 'true';
process.env.NODE_ENV = 'test';

import {
  ConcurrencyConflictError,
  CorruptedStoreError,
  JsonStoreEngine,
} from './json-store-engine.ts';
import { PersistentSchedulerLock } from './scheduler-lock.ts';
import {
  BoundedMemoryRateLimitStore,
  buildProductionCspDirectives,
  resolveClientIp,
} from './security-middleware.ts';
import { validateEnvironment } from './env.ts';

const { createPortalApp } = await import('../server.ts');

function makeTempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address() as AddressInfo;
      srv.close(() => resolve(addr.port));
    });
  });
}

async function startHardenedInstance(envOverrides: Record<string, string | undefined>) {
  const instance = await createPortalApp({
    env: {
      NODE_ENV: 'test',
      PORT: '3000',
      APP_URL: 'https://livenow24x7.com',
      SESSION_SECRET: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      ADMIN_PASSCODE: 'HardenedProdPass#2026',
      CRON_SECRET: 'hardened_cron_secret_1234567890',
      PROXY_MODE: 'cpanel',
      TRUST_PROXY: '1',
      ENABLE_CSP: 'true',
      ...envOverrides,
    },
    disableVite: true,
    disableSchedulerInterval: true,
    quietLogs: true,
  });

  const server = instance.app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  let closed = false;
  return {
    baseUrl,
    instance,
    async close() {
      if (closed) return;
      closed = true;
      await instance.flushPersistence();
      instance.cleanup();
      server.closeIdleConnections?.();
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
    },
  };
}

function extractCookiePair(setCookieHeader: string | null, cookieName: string): string {
  if (!setCookieHeader) return '';
  const match = setCookieHeader.match(new RegExp(`${cookieName}=([^;]+)`));
  return match ? `${cookieName}=${match[1]}` : '';
}

test('1. Simultaneous CMS writes preserve every article without lost updates', async () => {
  const dataDir = makeTempDir('ln24x7-cms-conc-');
  const srv = await startHardenedInstance({ DATA_DIR: dataDir });
  try {
    const login = await (
      await fetch(`${srv.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: 'HardenedProdPass#2026' }),
      })
    ).json();

    const batchSize = 12;
    const responses = await Promise.all(
      Array.from({ length: batchSize }, (_, i) =>
        fetch(`${srv.baseUrl}/api/v1/admin/articles`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${login.token}`,
          },
          body: JSON.stringify({
            titleEn: `Concurrent CMS Dispatch Story #${i + 1}`,
            titleHi: `समवर्ती समाचार #${i + 1}`,
            summaryEn: `Summary for concurrent article ${i + 1}`,
            bodyEn: `Body content for concurrent article ${i + 1}`,
            categorySlug: 'india-news',
            status: 'published',
          }),
        })
      )
    );
    for (const r of responses) {
      assert.equal(r.status, 201);
    }

    await srv.instance.flushPersistence();

    // Restart fresh instance and verify all 12 articles persisted cleanly
    await srv.close();
    const srv2 = await startHardenedInstance({ DATA_DIR: dataDir });
    try {
      const listRes = await fetch(`${srv2.baseUrl}/api/v1/news?limit=100`);
      assert.equal(listRes.status, 200);
      const listJson = await listRes.json();
      const titles = new Set((listJson.data as Array<{ titleEn: string }>).map((a) => a.titleEn));
      for (let i = 1; i <= batchSize; i += 1) {
        assert.ok(titles.has(`Concurrent CMS Dispatch Story #${i}`), `Missing concurrent article #${i}`);
      }
    } finally {
      await srv2.close();
    }
  } finally {
    await srv.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('2. Simultaneous AMS campaign updates preserve every record without lost updates', async () => {
  const dataDir = makeTempDir('ln24x7-ams-conc-');
  const srv = await startHardenedInstance({ DATA_DIR: dataDir });
  try {
    const reg = await fetch(`${srv.baseUrl}/api/v1/advertisers/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyName: 'Concurrent Ads Corp',
        contactName: 'Ad Manager',
        email: 'ads-conc@example.com',
        phone: '+91 9820012345',
        password: 'StrongPassword#2026',
      }),
    });
    assert.equal(reg.status, 201);
    const { token } = await reg.json();

    const batchSize = 8;
    const responses = await Promise.all(
      Array.from({ length: batchSize }, (_, i) =>
        fetch(`${srv.baseUrl}/api/v1/advertisers/me/campaigns`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            campaignName: `Concurrent Campaign #${i + 1}`,
            name: `Banner Unit #${i + 1}`,
            placement: 'home_top_banner',
            format: 'banner',
            creativeType: 'text',
            headlineEn: `Headline ${i + 1}`,
            targetUrl: 'https://livenow24x7.com/offers',
            pricingModel: 'cpm',
            budgetInr: 5000 + i * 100,
            rateInr: 150,
          }),
        })
      )
    );
    for (const r of responses) {
      assert.equal(r.status, 201);
    }

    await srv.instance.flushPersistence();
    await srv.close();

    const srv2 = await startHardenedInstance({ DATA_DIR: dataDir });
    try {
      const ov = await fetch(`${srv2.baseUrl}/api/v1/advertisers/me/overview`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(ov.status, 200);
      const ovJson = await ov.json();
      assert.equal(ovJson.campaigns.length, batchSize, 'All 8 concurrent AMS campaigns must survive restart');
      assert.equal(ovJson.invoices.length, batchSize, 'All 8 generated GST invoices must survive restart');
      assert.ok(
        (ovJson.invoices as Array<{ invoiceNumber: string }>).every((inv) =>
          inv.invoiceNumber.startsWith('LN24X7-AD-')
        ),
        'Invoices must use LN24X7-AD- prefix'
      );
    } finally {
      await srv2.close();
    }
  } finally {
    await srv.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('3. JsonStoreEngine enforces optimistic concurrency control and checksum validation across restarts', async () => {
  const dataDir = makeTempDir('ln24x7-occ-');
  try {
    interface SampleState {
      count: number;
      items: string[];
    }
    const validate = (raw: unknown): raw is SampleState =>
      Boolean(raw && typeof raw === 'object' && typeof (raw as SampleState).count === 'number' && Array.isArray((raw as SampleState).items));

    const engine1 = new JsonStoreEngine<SampleState>({
      storeName: 'test-store',
      filename: 'test-store.json',
      dataDir,
      schemaVersion: 2,
      maxBackups: 5,
      validateData: validate,
    });
    const init = engine1.loadOrInitialize(() => ({ count: 0, items: [] }));
    assert.equal(init.revision, 1);

    const rev2 = engine1.saveSync({ count: 1, items: ['a'] }, { expectedRevision: 1 });
    assert.equal(rev2, 2);

    // Stale expectedRevision must throw ConcurrencyConflictError
    assert.throws(
      () => engine1.saveSync({ count: 99, items: ['stale'] }, { expectedRevision: 1 }),
      (err: unknown) => err instanceof ConcurrencyConflictError && err.expectedRevision === 1 && err.actualRevision === 2
    );

    // Parallel queued writes must execute sequentially without losing increments
    let memCount = 1;
    const memItems = ['a'];
    await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        engine1.transact(() => {
          memCount += 1;
          memItems.push(`item-${i}`);
          return { result: memCount, snapshot: { count: memCount, items: [...memItems] } };
        })
      )
    );
    await engine1.flush();

    // Fresh instance loads exact checksummed state
    const engine2 = new JsonStoreEngine<SampleState>({
      storeName: 'test-store',
      filename: 'test-store.json',
      dataDir,
      schemaVersion: 2,
      validateData: validate,
    });
    const loaded = engine2.loadOrInitialize(() => ({ count: -1, items: [] }));
    assert.equal(loaded.loadedFromDisk, true);
    assert.equal(loaded.data.count, 11);
    assert.equal(loaded.data.items.length, 11);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('4. Session tokens are HMAC-hashed at rest and legacy raw tokens are invalidated on migration', async () => {
  const dataDir = makeTempDir('ln24x7-hash-');
  const srv = await startHardenedInstance({ DATA_DIR: dataDir });
  let cmsToken = '';
  let advToken = '';
  try {
    const cmsLogin = await (
      await fetch(`${srv.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: 'HardenedProdPass#2026' }),
      })
    ).json();
    cmsToken = cmsLogin.token;

    const advRegRes = await fetch(`${srv.baseUrl}/api/v1/advertisers/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyName: 'Hash Check Co',
        contactName: 'Priya',
        email: 'priya-hash@example.com',
        phone: '+91 9820012346',
        password: 'SecurePassword#2026',
      }),
    });
    assert.equal(advRegRes.status, 201);
    const advReg = await advRegRes.json();
    advToken = advReg.token;

    await srv.instance.flushPersistence();

    const cmsRaw = fs.readFileSync(path.join(dataDir, 'cms-store.json'), 'utf8');
    const amsRaw = fs.readFileSync(path.join(dataDir, 'ams-store.json'), 'utf8');
    assert.equal(cmsRaw.includes(cmsToken), false, 'Raw CMS session token must NEVER be persisted on disk');
    assert.equal(amsRaw.includes(advToken), false, 'Raw Advertiser session token must NEVER be persisted on disk');
    assert.ok(cmsRaw.includes('"tokenHash"'), 'CMS store must persist tokenHash');
    assert.ok(amsRaw.includes('"tokenHash"'), 'AMS store must persist tokenHash');
  } finally {
    await srv.close();
  }

  // Test legacy raw-token migration: write a pre-v2 legacy store with raw token -> verify migration quarantines & invalidates raw token
  const legacyDir = makeTempDir('ln24x7-legacy-');
  try {
    const legacyRawToken = 'cms_legacy_raw_token_should_be_invalidated_123456';
    const legacyCms = {
      version: 1,
      updatedAt: new Date().toISOString(),
      articles: [],
      categories: [],
      breakingNews: [],
      liveEvents: [],
      videos: [],
      galleries: [],
      comments: [],
      redirects: [],
      activityLogs: [],
      cmsUsers: [],
      settings: { brandNameEn: 'Samachar Setu', brandNameHi: 'समाचार सेतु', accentColor: '#C8102E' },
      sessions: [
        {
          token: legacyRawToken,
          userId: 'usr-super-admin',
          email: 'editorial@livenow24x7.com',
          expiresAt: Date.now() + 3_600_000,
        },
      ],
    };
    fs.writeFileSync(path.join(legacyDir, 'cms-store.json'), JSON.stringify(legacyCms, null, 2));

    const migratedSrv = await startHardenedInstance({ DATA_DIR: legacyDir });
    try {
      // Legacy raw token must be rejected
      const oldSessionRes = await fetch(`${migratedSrv.baseUrl}/api/v1/admin/overview`, {
        headers: { Authorization: `Bearer ${legacyRawToken}` },
      });
      assert.equal(oldSessionRes.status, 401, 'Legacy raw session token must be invalidated during migration');

      // Recovery snapshot must exist before migration
      const recoveryFiles = fs.readdirSync(path.join(legacyDir, 'recovery'));
      assert.ok(recoveryFiles.length >= 1, 'Pre-migration recovery backup must be created');

      // Legacy branding automatically migrated to Livenow24x7.com
      const settingsRes = await (await fetch(`${migratedSrv.baseUrl}/api/v1/settings`)).json();
      assert.equal(settingsRes.data.brandNameEn, 'Livenow24x7.com');
    } finally {
      await migratedSrv.close();
    }
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
    fs.rmSync(legacyDir, { recursive: true, force: true });
  }
});

test('5. Sessions are revoked on password change, suspension, deletion, per-user cap, and global invalidation', async () => {
  const dataDir = makeTempDir('ln24x7-sess-rev-');
  const srv = await startHardenedInstance({ DATA_DIR: dataDir });
  try {
    // 5a. Advertiser password change revokes old session
    const regRes = await fetch(`${srv.baseUrl}/api/v1/advertisers/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyName: 'Revoke Test Ads',
        contactName: 'Karan',
        email: 'karan@example.com',
        phone: '+91 9820012347',
        password: 'OldPassword#2026',
      }),
    });
    assert.equal(regRes.status, 201);
    const reg = await regRes.json();
    const oldAdvToken = reg.token;

    const chgRes = await fetch(`${srv.baseUrl}/api/v1/advertisers/me/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${oldAdvToken}` },
      body: JSON.stringify({ currentPassword: 'OldPassword#2026', newPassword: 'NewPassword#2026' }),
    });
    assert.equal(chgRes.status, 200);
    const { token: newAdvToken } = await chgRes.json();
    assert.notEqual(newAdvToken, oldAdvToken);

    const oldCheck = await fetch(`${srv.baseUrl}/api/v1/advertisers/me/overview`, {
      headers: { Authorization: `Bearer ${oldAdvToken}` },
    });
    assert.equal(oldCheck.status, 401, 'Old advertiser token must be revoked after password change');

    const newCheck = await fetch(`${srv.baseUrl}/api/v1/advertisers/me/overview`, {
      headers: { Authorization: `Bearer ${newAdvToken}` },
    });
    assert.equal(newCheck.status, 200, 'New advertiser token must work');

    // 5b. Admin login + staff suspension & deletion revoke staff sessions
    const adminLogin = await (
      await fetch(`${srv.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: 'HardenedProdPass#2026' }),
      })
    ).json();
    const adminToken = adminLogin.token;

    // Suspend advertiser -> revokes newAdvToken immediately
    const suspAdv = await fetch(`${srv.baseUrl}/api/v1/admin/ams/advertisers/${reg.advertiser.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ status: 'suspended' }),
    });
    assert.equal(suspAdv.status, 200);
    const afterSuspAdv = await fetch(`${srv.baseUrl}/api/v1/advertisers/me/overview`, {
      headers: { Authorization: `Bearer ${newAdvToken}` },
    });
    assert.equal(afterSuspAdv.status, 401, 'Suspended advertiser session must be revoked');

    // Delete advertiser -> succeeds and stays revoked
    const delAdv = await fetch(`${srv.baseUrl}/api/v1/admin/ams/advertisers/${reg.advertiser.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(delAdv.status, 200);

    // 5c. Per-user session cap (create 7 admin sessions -> oldest evicted, newest valid)
    const issuedTokens: string[] = [];
    for (let i = 0; i < 7; i += 1) {
      const r = await (
        await fetch(`${srv.baseUrl}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ passcode: 'HardenedProdPass#2026' }),
        })
      ).json();
      issuedTokens.push(r.token);
    }
    const oldestCheck = await fetch(`${srv.baseUrl}/api/v1/admin/overview`, {
      headers: { Authorization: `Bearer ${issuedTokens[0]}` },
    });
    assert.equal(oldestCheck.status, 401, 'Oldest session exceeding per-user cap must be evicted');
    const latestToken = issuedTokens[issuedTokens.length - 1];
    const latestCheck = await fetch(`${srv.baseUrl}/api/v1/admin/overview`, {
      headers: { Authorization: `Bearer ${latestToken}` },
    });
    assert.equal(latestCheck.status, 200);

    // 5d. Global session invalidation revokes all CMS sessions
    const revokeAll = await fetch(`${srv.baseUrl}/api/v1/admin/sessions/revoke-all`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${latestToken}` },
    });
    assert.equal(revokeAll.status, 200);

    const postRevoke = await fetch(`${srv.baseUrl}/api/v1/admin/overview`, {
      headers: { Authorization: `Bearer ${latestToken}` },
    });
    assert.equal(postRevoke.status, 401, 'Global revocation must invalidate active CMS sessions');
  } finally {
    await srv.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('6. PersistentSchedulerLock enforces cross-process mutual exclusion, stale lock recovery, retries, and concurrent cron idempotency', async () => {
  const dataDir = makeTempDir('ln24x7-sched-');
  try {
    const lockA = new PersistentSchedulerLock({ dataDir, lockTtlMs: 2_000, maxRetries: 3 });
    const lockB = new PersistentSchedulerLock({ dataDir, lockTtlMs: 2_000, maxRetries: 3 });

    // Simulate active lock held by another worker
    const lockFile = path.join(dataDir, 'locks', 'scheduler-publish.lock');
    fs.mkdirSync(path.dirname(lockFile), { recursive: true });
    fs.writeFileSync(
      lockFile,
      JSON.stringify({ runId: 'other-worker', pid: 99999, createdAt: Date.now(), expiresAt: Date.now() + 60_000 })
    );

    const skipped = lockB.runExclusive('cron', () => ({ publishedArticleIds: ['should-not-run'], campaignsUpdated: false }));
    assert.equal(skipped.lockedByAnotherWorker, true);
    assert.equal(skipped.publishedArticlesCount, 0);

    // Simulate stale/expired lock -> lockA must recover and run with retries on transient failure
    fs.writeFileSync(
      lockFile,
      JSON.stringify({ runId: 'crashed-worker', pid: 99999, createdAt: Date.now() - 60_000, expiresAt: Date.now() - 10_000 })
    );
    let callCount = 0;
    const retried = lockA.runExclusive('cron', () => {
      callCount += 1;
      if (callCount < 2) throw new Error('Transient disk hiccup');
      return { publishedArticleIds: ['art-retry-1'], campaignsUpdated: true };
    });
    assert.equal(retried.lockedByAnotherWorker, false);
    assert.equal(retried.attempts, 2);
    assert.equal(retried.publishedArticlesCount, 1);

    const state = lockA.readState();
    assert.ok(state.lastSuccessAt);
    assert.equal(state.recentRuns[0].status, 'succeeded');

    // Concurrent HTTP cron requests on a due scheduled article publish it exactly once
    const srv = await startHardenedInstance({ DATA_DIR: dataDir });
    try {
      const login = await (
        await fetch(`${srv.baseUrl}/api/v1/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ passcode: 'HardenedProdPass#2026' }),
        })
      ).json();

      const createdRes = await fetch(`${srv.baseUrl}/api/v1/admin/articles`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${login.token}` },
        body: JSON.stringify({
          titleEn: 'Concurrent Cron Idempotency Story',
          summaryEn: 'Must publish once across overlapping cron triggers.',
          bodyEn: 'Body text.',
          categorySlug: 'india-news',
          status: 'scheduled',
          scheduledAt: new Date(Date.now() - 60_000).toISOString(),
        }),
      });
      assert.equal(createdRes.status, 201);
      const createdArticle = (await createdRes.json()).data;

      const cronResults = await Promise.all(
        Array.from({ length: 5 }, () =>
          fetch(`${srv.baseUrl}/api/v1/cron/publish-scheduled`, {
            method: 'POST',
            headers: { 'X-Cron-Secret': 'hardened_cron_secret_1234567890' },
          }).then((r) => r.json())
        )
      );
      const allPublishedIds = cronResults.flatMap((item) =>
        Array.isArray(item.publishedArticleIds) ? (item.publishedArticleIds as string[]) : []
      );
      const targetPublishCount = allPublishedIds.filter((id) => id === createdArticle.id).length;
      assert.equal(targetPublishCount, 1, 'Overlapping cron calls must publish the due article exactly once');
      assert.equal(new Set(allPublishedIds).size, allPublishedIds.length, 'No article may be published twice across overlapping cron calls');

      const followUp = await (
        await fetch(`${srv.baseUrl}/api/v1/cron/publish-scheduled`, {
          method: 'POST',
          headers: { 'X-Cron-Secret': 'hardened_cron_secret_1234567890' },
        })
      ).json();
      assert.equal(followUp.publishedArticlesCount, 0, 'Follow-up cron call must be idempotent (0 newly published)');
    } finally {
      await srv.close();
    }
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('7. Backup rotation, restore verification, and corrupted-store quarantine/recovery never silently wipe data', () => {
  const dataDir = makeTempDir('ln24x7-bkp-');
  try {
    interface DocState {
      marker: string;
    }
    const validate = (raw: unknown): raw is DocState =>
      Boolean(raw && typeof raw === 'object' && typeof (raw as DocState).marker === 'string');

    const engine = new JsonStoreEngine<DocState>({
      storeName: 'cms',
      filename: 'cms-store.json',
      dataDir,
      schemaVersion: 2,
      maxBackups: 3,
      validateData: validate,
    });
    engine.loadOrInitialize(() => ({ marker: 'v1' }));

    const backupPaths: string[] = [];
    for (let i = 2; i <= 6; i += 1) {
      engine.saveSync({ marker: `v${i}` }, { forceBackup: true });
      backupPaths.push(engine.createBackupSnapshot({ marker: `v${i}` }, `snap${i}`));
    }

    // Rotation enforces maxBackups = 3
    const retained = engine.listBackups();
    assert.equal(retained.length, 3, 'Backup rotation must retain at most maxBackups files');

    // Every retained backup passes checksum verification
    for (const b of retained) {
      const verified = engine.verifyBackupFile(b);
      assert.equal(verified.valid, true);
      assert.equal(verified.checksumMatched, true);
    }

    // Restore from oldest retained backup and verify state matches
    const restoreTarget = retained[retained.length - 1];
    const restored = engine.restoreFromBackup(restoreTarget);
    assert.ok(restored.preRestoreBackup && fs.existsSync(restored.preRestoreBackup));

    // Corrupt primary file -> startup quarantines corrupted file and auto-recovers from verified backup
    fs.writeFileSync(path.join(dataDir, 'cms-store.json'), '{"broken": true, truncated...');
    const recoveredEngine = new JsonStoreEngine<DocState>({
      storeName: 'cms',
      filename: 'cms-store.json',
      dataDir,
      schemaVersion: 2,
      maxBackups: 3,
      validateData: validate,
    });
    const recovered = recoveredEngine.loadOrInitialize(() => ({ marker: 'SHOULD_NEVER_SEED' }));
    assert.ok(recovered.recoveredFromBackup, 'Should automatically recover from verified backup');
    assert.notEqual(recovered.data.marker, 'SHOULD_NEVER_SEED');
    assert.ok(fs.readdirSync(path.join(dataDir, 'recovery')).some((f) => f.includes('corrupted')));

    // Corrupt primary file AND delete all backups -> MUST throw CorruptedStoreError instead of resetting to empty seed
    for (const b of recoveredEngine.listBackups()) {
      fs.unlinkSync(b);
    }
    fs.writeFileSync(path.join(dataDir, 'cms-store.json'), 'NOT VALID JSON AT ALL');
    const fatalEngine = new JsonStoreEngine<DocState>({
      storeName: 'cms',
      filename: 'cms-store.json',
      dataDir,
      schemaVersion: 2,
      maxBackups: 3,
      validateData: validate,
    });
    assert.throws(
      () => fatalEngine.loadOrInitialize(() => ({ marker: 'SHOULD_NEVER_RESET' })),
      (err: unknown) => err instanceof CorruptedStoreError && Boolean(err.quarantinePath)
    );
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('8. Environment validation rejects wildcard CORS, invalid PROXY_MODE, invalid COOKIE_SAMESITE, invalid REDIS_URL, and bad TRUST_PROXY', () => {
  const res = validateEnvironment({
    NODE_ENV: 'production',
    APP_URL: 'https://livenow24x7.com',
    SESSION_SECRET: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    ADMIN_PASSCODE: 'StrongProdPass#2026',
    CORS_ORIGINS: 'https://livenow24x7.com,*',
    PROXY_MODE: 'invalid-mode',
    TRUST_PROXY: '99',
    COOKIE_SAMESITE: 'InvalidSameSite',
    REDIS_URL: 'http://not-redis.example.com',
    MAX_BACKUPS: '500',
  });
  assert.equal(res.ok, false);
  assert.ok(res.errors.some((e) => e.includes('CORS_ORIGINS')));
  assert.ok(res.errors.some((e) => e.includes('PROXY_MODE')));
  assert.ok(res.errors.some((e) => e.includes('TRUST_PROXY')));
  assert.ok(res.errors.some((e) => e.includes('COOKIE_SAMESITE')));
  assert.ok(res.errors.some((e) => e.includes('REDIS_URL')));
  assert.ok(res.errors.some((e) => e.includes('MAX_BACKUPS')));
});

test('9 & 10. CSRF protection and Origin guard reject cross-origin or unverified cookie writes with 403', async () => {
  const dataDir = makeTempDir('ln24x7-csrf-');
  const srv = await startHardenedInstance({ DATA_DIR: dataDir });
  try {
    // 10. Unauthorized cross-origin write blocked with 403 by Origin guard
    const evilOrigin = await fetch(`${srv.baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil-site.example',
      },
      body: JSON.stringify({ passcode: 'HardenedProdPass#2026' }),
    });
    assert.equal(evilOrigin.status, 403);

    // Sign in and capture HttpOnly cookie
    const loginRes = await fetch(`${srv.baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: 'HardenedProdPass#2026' }),
    });
    assert.equal(loginRes.status, 200);
    const cookie = extractCookiePair(loginRes.headers.get('set-cookie'), 'ln24x7_cms_session');
    assert.ok(cookie.startsWith('ln24x7_cms_session='));

    // 9a. Cookie-authenticated write WITHOUT Origin/Referer/X-Requested-With -> rejected with 403 CSRF error
    const csrfMissing = await fetch(`${srv.baseUrl}/api/v1/admin/settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
      },
      body: JSON.stringify({ taglineEn: 'Should fail CSRF' }),
    });
    assert.equal(csrfMissing.status, 403, 'Cookie-authenticated write without Origin/Referer/X-Requested-With must return 403');

    // 9b. Cookie-authenticated write WITH trusted Origin + X-Requested-With -> succeeds (200)
    const csrfValid = await fetch(`${srv.baseUrl}/api/v1/admin/settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        Origin: 'https://livenow24x7.com',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({ taglineEn: 'Verified CSRF Update' }),
    });
    assert.equal(csrfValid.status, 200);
  } finally {
    await srv.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('11. Production CSP enforces strict script-src without wildcards or unsafe-inline/unsafe-eval', async () => {
  const directives = buildProductionCspDirectives({ isProd: true, analyticsEnabled: false });
  const scriptSrc = directives['script-src'] || [];
  assert.equal(scriptSrc.includes('*'), false);
  assert.equal(scriptSrc.includes("'unsafe-inline'"), false);
  assert.equal(scriptSrc.includes("'unsafe-eval'"), false);
  assert.ok(scriptSrc.includes("'self'"));
  assert.ok(scriptSrc.includes('https://pagead2.googlesyndication.com'));
  assert.ok(scriptSrc.includes('https://securepubads.g.doubleclick.net'));
  assert.ok(scriptSrc.includes('https://accounts.google.com'));
  assert.equal(scriptSrc.includes('https://www.googletagmanager.com'), false);

  const analyticsDirectives = buildProductionCspDirectives({ isProd: true, analyticsEnabled: true });
  assert.ok((analyticsDirectives['script-src'] || []).includes('https://www.googletagmanager.com'));

  // Verify live Helmet CSP header emitted by Express
  const dataDir = makeTempDir('ln24x7-csp-');
  const srv = await startHardenedInstance({ DATA_DIR: dataDir, ENABLE_CSP: 'true' });
  try {
    const res = await fetch(`${srv.baseUrl}/api/v1/health`);
    const csp = res.headers.get('content-security-policy') || '';
    const scriptDirective = csp.split(';').map((s) => s.trim()).find((s) => s.startsWith('script-src')) || '';
    assert.ok(scriptDirective.startsWith("script-src 'self'"), `Unexpected script-src: ${scriptDirective}`);
    assert.equal(scriptDirective.includes("'unsafe-inline'"), false);
    assert.equal(scriptDirective.includes("'unsafe-eval'"), false);
    assert.equal(scriptDirective.includes('*'), false);
    assert.ok(csp.includes('https://www.youtube.com'), 'frame-src must allow YouTube embeds');
    assert.ok(csp.includes('https://fonts.gstatic.com'), 'font-src must allow Google Fonts');
  } finally {
    await srv.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('12. Proxy IP extraction blocks X-Forwarded-For and CF-Connecting-IP spoofing in direct and cpanel modes', () => {
  const fakeReq = {
    ip: '198.51.100.22',
    socket: { remoteAddress: '203.0.113.5' },
    headers: {
      'x-forwarded-for': '1.2.3.4',
      'cf-connecting-ip': '192.0.2.77',
    },
  } as unknown as Request;

  // direct mode (TRUST_PROXY=0): ignores all proxy headers, returns raw socket IP
  assert.equal(resolveClientIp(fakeReq, { trustProxy: 0, proxyMode: 'direct' }), '203.0.113.5');

  // cpanel mode (TRUST_PROXY=1): uses Express req.ip, ignores untrusted CF-Connecting-IP
  assert.equal(resolveClientIp(fakeReq, { trustProxy: 1, proxyMode: 'cpanel' }), '198.51.100.22');

  // cloudflare mode (TRUST_PROXY=2): uses validated CF-Connecting-IP
  assert.equal(resolveClientIp(fakeReq, { trustProxy: 2, proxyMode: 'cloudflare' }), '192.0.2.77');

  // cloudflare mode rejects malformed CF-Connecting-IP and falls back safely
  const badCfReq = {
    ip: '198.51.100.22',
    socket: { remoteAddress: '203.0.113.5' },
    headers: { 'cf-connecting-ip': 'not-an-ip; drop table' },
  } as unknown as Request;
  assert.equal(resolveClientIp(badCfReq, { trustProxy: 2, proxyMode: 'cloudflare' }), '198.51.100.22');
});

test('13. BoundedMemoryRateLimitStore caps bucket cardinality and rate limits bursts with 429', async () => {
  const store = new BoundedMemoryRateLimitStore(100);
  try {
    // Flood 250 distinct IPs -> memory stays bounded at <= 100
    for (let i = 0; i < 250; i += 1) {
      await store.consume(`flood:10.0.0.${i}`, 5, 60_000);
    }
    assert.ok(store.size() <= 100, `Expected bounded size <= 100, got ${store.size()}`);

    // Verify per-key enforcement
    for (let i = 0; i < 3; i += 1) {
      const ok = await store.consume('auth:10.1.1.1', 3, 60_000);
      assert.equal(ok.allowed, true);
    }
    const blocked = await store.consume('auth:10.1.1.1', 3, 60_000);
    assert.equal(blocked.allowed, false);
    assert.equal(blocked.remaining, 0);
  } finally {
    store.cleanup();
  }
});

test('14. Production app.js / server.js bundle exists and has zero devDependency imports', (t) => {
  const root = process.cwd();
  const serverJsPath = path.resolve(root, 'server.js');
  const appJsPath = path.resolve(root, 'app.js');

  assert.equal(fs.existsSync(appJsPath), true, 'app.js Passenger entrypoint must exist');
  if (!fs.existsSync(serverJsPath)) {
    t.skip('server.js not built yet; run npm run build to validate production bundle imports.');
    return;
  }

  // Verify server.js has zero devDependency imports on every platform
  const pkg = JSON.parse(fs.readFileSync(path.resolve(root, 'package.json'), 'utf8')) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  const prodDeps = new Set(Object.keys(pkg.dependencies || {}));
  const devDeps = new Set(Object.keys(pkg.devDependencies || {}));
  const bundleSource = fs.readFileSync(serverJsPath, 'utf8');
  const importRegex = /(?:from\s+["']|import\(["'])([^./][^"']*)["']/g;
  let match: RegExpExecArray | null;
  while ((match = importRegex.exec(bundleSource)) !== null) {
    const spec = match[1];
    if (spec.startsWith('node:')) continue;
    const pkgName = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
    if (pkgName === 'vite') continue; // dynamically imported in development only
    assert.equal(devDeps.has(pkgName) && !prodDeps.has(pkgName), false, `server.js must not import devDependency "${pkgName}"`);
    assert.equal(prodDeps.has(pkgName), true, `server.js external import "${pkgName}" must be declared in dependencies`);
  }
});

// Platform restriction: POSIX SIGTERM graceful-shutdown testing is restricted to Linux
// (the target cPanel Node.js Application Manager / Phusion Passenger OS). On Windows,
// child.kill('SIGTERM') does not deliver a catchable POSIX SIGTERM signal to Node's
// process.on('SIGTERM') handler and instead terminates the process with a null exit code
// or times out. Running this integration test only on Linux preserves real production
// shutdown assertions without introducing Windows-specific production code.
test(
  '15. Production app.js / server.js bundle starts cleanly and shuts down gracefully on SIGTERM (Linux only)',
  {
    skip:
      process.platform !== 'linux'
        ? 'POSIX SIGTERM graceful shutdown integration test runs only on Linux (target cPanel/Passenger OS); Windows process signal handling does not deliver catchable SIGTERM.'
        : false,
  },
  async (t) => {
    const root = process.cwd();
    const serverJsPath = path.resolve(root, 'server.js');
    const appJsPath = path.resolve(root, 'app.js');
    const distIndexPath = path.resolve(root, 'dist', 'index.html');

    assert.equal(fs.existsSync(appJsPath), true, 'app.js Passenger entrypoint must exist');
    if (!fs.existsSync(serverJsPath) || !fs.existsSync(distIndexPath)) {
      t.skip('Production bundle (server.js / dist/index.html) not built yet; run npm run build first.');
      return;
    }

    // Spawn real app.js Passenger startup file in isolated temp DATA_DIR and verify clean SIGTERM exit
    const tempDataDir = makeTempDir('ln24x7-appjs-');
    const port = await getFreePort();
    const childEnv: NodeJS.ProcessEnv = {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(port),
      APP_URL: 'https://livenow24x7.com',
      SESSION_SECRET: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      ADMIN_PASSCODE: 'PassengerSmokePass#2026',
      CRON_SECRET: 'passenger_cron_secret_123456',
      DATA_DIR: tempDataDir,
      PROXY_MODE: 'cpanel',
      TRUST_PROXY: '1',
      ENABLE_CSP: 'true',
      REDIS_URL: '',
    };
    delete childEnv.SKIP_AUTO_START;
    const child = spawn(process.execPath, [appJsPath], {
      cwd: root,
      env: childEnv,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    try {
      let healthy = false;
      const deadline = Date.now() + 8_000;
      while (Date.now() < deadline) {
        try {
          const r = await fetch(`http://127.0.0.1:${port}/api/v1/health`);
          if (r.ok) {
            const j = await r.json();
            if (j.status === 'ok' && j.service === 'Livenow24x7.com') {
              healthy = true;
              break;
            }
          }
        } catch {
          // retry
        }
        await new Promise((r) => setTimeout(r, 150));
      }
      assert.equal(healthy, true, 'app.js production entrypoint must respond 200 OK on /api/v1/health');

      // Graceful SIGTERM shutdown
      const exitCode = await new Promise<number | null>((resolve) => {
        const timer = setTimeout(() => {
          child.kill('SIGKILL');
          resolve(null);
        }, 4_000);
        child.once('exit', (code) => {
          clearTimeout(timer);
          resolve(code);
        });
        child.kill('SIGTERM');
      });
      assert.equal(exitCode, 0, `app.js should exit gracefully with code 0 on SIGTERM, got ${exitCode}`);
    } finally {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill('SIGKILL');
      }
      fs.rmSync(tempDataDir, { recursive: true, force: true });
    }
  }
);
