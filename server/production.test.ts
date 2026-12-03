import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';

process.env.SKIP_AUTO_START = 'true';
process.env.NODE_ENV = 'test';

const { createPortalApp } = await import('../server.ts');

function makeTempDataDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

async function startTestInstance(envOverrides: Record<string, string | undefined>) {
  const instance = await createPortalApp({
    env: {
      NODE_ENV: 'test',
      PORT: '3000',
      APP_URL: 'https://livenow24x7.com',
      SESSION_SECRET: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
      ADMIN_PASSCODE: 'TestProdPass#2026',
      CRON_SECRET: 'cron_test_secret_1234567890',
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

  return {
    baseUrl,
    instance,
    async close() {
      instance.cleanup();
      server.closeIdleConnections?.();
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
    },
  };
}

test('health, readiness, related stories, and author profile APIs work cleanly without exposing secrets', async () => {
  const dataDir = makeTempDataDir('ss-health-');
  const srv = await startTestInstance({ DATA_DIR: dataDir });
  try {
    const healthRes = await fetch(`${srv.baseUrl}/api/v1/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.status, 'ok');
    assert.equal(health.persistence.status, 'ok');
    assert.ok(healthRes.headers.get('x-request-id'));
    assert.equal(JSON.stringify(health).includes(dataDir), false, 'must not expose internal filesystem paths');

    const readyRes = await fetch(`${srv.baseUrl}/api/v1/ready`);
    assert.equal(readyRes.status, 200);
    const ready = await readyRes.json();
    assert.equal(ready.ready, true);

    // Related stories endpoint
    const relRes = await fetch(
      `${srv.baseUrl}/api/v1/news/parliament-approves-national-digital-rail-corridor-bill-2026/related?limit=4`
    );
    assert.equal(relRes.status, 200);
    const relJson = await relRes.json();
    assert.ok(Array.isArray(relJson.data) && relJson.data.length > 0);
    assert.ok(Array.isArray(relJson.matches) && relJson.matches.length === relJson.data.length);
    assert.equal(
      relJson.data.some((a: { slug: string }) => a.slug === 'parliament-approves-national-digital-rail-corridor-bill-2026'),
      false
    );

    // Author profile endpoint
    const authorsRes = await fetch(`${srv.baseUrl}/api/v1/authors`);
    assert.equal(authorsRes.status, 200);
    const authorsJson = await authorsRes.json();
    assert.ok(Array.isArray(authorsJson.data) && authorsJson.data.length >= 5);

    const authorRes = await fetch(`${srv.baseUrl}/api/v1/authors/ananya-deshmukh`);
    assert.equal(authorRes.status, 200);
    const authorJson = await authorRes.json();
    assert.equal(authorJson.author.name, 'Ananya Deshmukh');
    assert.ok(Array.isArray(authorJson.articles) && authorJson.articles.length >= 1);

    const missingAuthorRes = await fetch(`${srv.baseUrl}/api/v1/authors/does-not-exist-xyz`);
    assert.equal(missingAuthorRes.status, 404);
  } finally {
    await srv.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('CMS data and active editorial sessions persist across server restarts without seedData overwrite', async () => {
  const dataDir = makeTempDataDir('ss-persist-');
  const srv1 = await startTestInstance({ DATA_DIR: dataDir });
  let token = '';
  let createdSlug = '';
  try {
    // Sign in as Super Admin
    const loginRes = await fetch(`${srv1.baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: 'TestProdPass#2026' }),
    });
    assert.equal(loginRes.status, 200);
    const setCookie = loginRes.headers.get('set-cookie') || '';
    assert.ok(setCookie.includes('ln24x7_cms_session='), 'should issue HttpOnly session cookie');
    assert.ok(setCookie.includes('HttpOnly'), 'session cookie must be HttpOnly');
    const loginJson = await loginRes.json();
    token = loginJson.token;
    assert.ok(token);

    // Create a new published article
    const createRes = await fetch(`${srv1.baseUrl}/api/v1/admin/articles`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        titleEn: 'cPanel Production Persistence Verification Report',
        titleHi: 'सीपैनल प्रोडक्शन पर्सिस्टेंस रिपोर्ट',
        summaryEn: 'Verifies atomic JSON persistence across process restarts.',
        bodyEn: 'Full editorial report verifying durable storage.',
        categorySlug: 'india-news',
        status: 'published',
        tags: ['cpanel', 'production'],
      }),
    });
    assert.equal(createRes.status, 201);
    const createdJson = await createRes.json();
    createdSlug = createdJson.data.slug;

    // Save custom navigation menus, editable site pages, footer config, and user account info (with unsafe links stripped)
    const menuRes = await fetch(`${srv1.baseUrl}/api/v1/admin/settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        contactEmail: 'desk@livenow24x7.com',
        navigationMenus: {
          headerMenu: [
            { id: 'home', labelEn: 'Home', labelHi: 'होम', to: '/', enabled: true, order: 1 },
            { id: 'budget', labelEn: 'Budget 2026', labelHi: 'बजट 2026', to: '/category/business-news', enabled: true, order: 2, highlightGold: true },
            { id: 'xss', labelEn: 'Bad', labelHi: 'Bad', to: 'javascript:alert(1)', enabled: true, order: 3 },
          ],
          topNetworkMenu: [
            { id: 'brand', labelEn: 'Livenow24x7.com', labelHi: 'Livenow24x7.com', to: '/', enabled: true, order: 1, isBrand: true },
          ],
          trendingTopicsMenu: [
            { id: 't1', labelEn: 'Budget Live', labelHi: 'बजट लाइव', to: '/search?q=Budget', enabled: true, order: 1 },
          ],
        },
        sitePages: [
          {
            slug: 'privacy-policy',
            titleEn: 'Livenow24x7 Privacy Charter',
            titleHi: 'गोपनीयता चार्टर',
            enabled: true,
            isSystem: true,
            sections: [
              { id: 'p1', headingEn: 'Reader Data', headingHi: 'पाठक डेटा', bodyEn: 'Zero third-party selling.', bodyHi: 'डेटा सुरक्षित है।' },
            ],
          },
          {
            slug: 'contact',
            titleEn: 'Contact Livenow24x7 Desk',
            titleHi: 'संपर्क करें',
            enabled: true,
            isSystem: true,
            showContactForm: true,
            sections: [
              { id: 'c1', headingEn: 'Editorial Hotline', headingHi: 'हॉटलाइन', bodyEn: 'Available 24x7.', bodyHi: '24x7 उपलब्ध।' },
            ],
          },
        ],
        footerConfig: {
          copyrightTextEn: '© {year} Livenow24x7.com News Network',
          policyLinks: [
            { id: 'p-bad', labelEn: 'Bad', labelHi: 'Bad', to: 'javascript:alert(1)', enabled: true, order: 1 },
            { id: 'p-priv', labelEn: 'Privacy Policy', labelHi: 'गोपनीयता नीति', to: '/page/privacy-policy', enabled: true, order: 2 },
          ],
        },
        userAccountPage: {
          titleEn: 'Livenow24x7 Reader Profile',
          supportEmail: 'readers@livenow24x7.com',
        },
      }),
    });
    assert.equal(menuRes.status, 200);
    const menuJson = await menuRes.json();
    assert.equal(menuJson.data.navigationMenus.headerMenu.length, 2, 'unsafe javascript: menu item must be stripped');
    assert.equal(menuJson.data.footerConfig.policyLinks.length, 1, 'unsafe javascript: footer link must be stripped');
  } finally {
    await srv1.close();
  }

  // Boot a completely fresh server instance pointing at the same DATA_DIR (simulates Passenger restart)
  const srv2 = await startTestInstance({ DATA_DIR: dataDir });
  try {
    // Existing token must still authenticate after restart!
    const overviewRes = await fetch(`${srv2.baseUrl}/api/v1/admin/overview`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(overviewRes.status, 200, 'persisted editorial session must survive server restart');

    // Created article must still exist after restart!
    const articleRes = await fetch(`${srv2.baseUrl}/api/v1/news/${createdSlug}`);
    assert.equal(articleRes.status, 200, 'created article must persist across restarts');
    const articleJson = await articleRes.json();
    assert.equal(articleJson.data.titleEn, 'cPanel Production Persistence Verification Report');

    // Saved navigationMenus, sitePages, footerConfig, and userAccountPage must persist across restarts!
    const settingsRes = await fetch(`${srv2.baseUrl}/api/v1/settings`);
    assert.equal(settingsRes.status, 200);
    const settingsJson = await settingsRes.json();
    assert.equal(settingsJson.data.contactEmail, 'desk@livenow24x7.com');
    assert.equal(settingsJson.data.navigationMenus.headerMenu[1].labelEn, 'Budget 2026');
    assert.equal(settingsJson.data.sitePages[0].titleEn, 'Livenow24x7 Privacy Charter');
    assert.equal(settingsJson.data.footerConfig.copyrightTextEn, '© {year} Livenow24x7.com News Network');
    assert.equal(settingsJson.data.userAccountPage.titleEn, 'Livenow24x7 Reader Profile');
  } finally {
    await srv2.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('scheduled publishing endpoint enforces cron auth and publishes due articles idempotently', async () => {
  const dataDir = makeTempDataDir('ss-cron-');
  const srv = await startTestInstance({ DATA_DIR: dataDir });
  try {
    // Unauthenticated call must fail with 401
    const unauth = await fetch(`${srv.baseUrl}/api/v1/cron/publish-scheduled`, { method: 'POST' });
    assert.equal(unauth.status, 401);

    // Login and create a scheduled article due in the past
    const login = await (
      await fetch(`${srv.baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: 'TestProdPass#2026' }),
      })
    ).json();

    const createRes = await fetch(`${srv.baseUrl}/api/v1/admin/articles`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${login.token}`,
      },
      body: JSON.stringify({
        titleEn: 'Scheduled Cron Dispatch Story',
        summaryEn: 'Scheduled story due immediately.',
        bodyEn: 'Body text for scheduled publish test.',
        categorySlug: 'india-news',
        status: 'scheduled',
        scheduledAt: new Date(Date.now() - 60_000).toISOString(),
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();

    // Trigger via X-Cron-Secret
    const cronRes1 = await fetch(`${srv.baseUrl}/api/v1/cron/publish-scheduled`, {
      method: 'POST',
      headers: { 'X-Cron-Secret': 'cron_test_secret_1234567890' },
    });
    assert.equal(cronRes1.status, 200);
    const cronJson1 = await cronRes1.json();
    assert.ok(cronJson1.publishedArticlesCount >= 1, 'at least the due test article should be published');

    // Second trigger is idempotent (0 newly published)
    const cronRes2 = await fetch(`${srv.baseUrl}/api/v1/cron/publish-scheduled`, {
      method: 'POST',
      headers: { 'X-Cron-Secret': 'cron_test_secret_1234567890' },
    });
    const cronJson2 = await cronRes2.json();
    assert.equal(cronJson2.publishedArticlesCount, 0);

    // Article is now publicly accessible
    const pubRes = await fetch(`${srv.baseUrl}/api/v1/news/${created.data.slug}`);
    assert.equal(pubRes.status, 200);
  } finally {
    await srv.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('unknown /api/* returns JSON 404, SEO XML/robots routes stay valid, and SSE sets anti-buffering headers', async () => {
  const dataDir = makeTempDataDir('ss-routes-');
  const srv = await startTestInstance({ DATA_DIR: dataDir });
  try {
    const api404 = await fetch(`${srv.baseUrl}/api/v1/nonexistent-endpoint`);
    assert.equal(api404.status, 404);
    assert.match(api404.headers.get('content-type') || '', /application\/json/);

    const robotsRes = await fetch(`${srv.baseUrl}/robots.txt`);
    assert.equal(robotsRes.status, 200);
    const robotsTxt = await robotsRes.text();
    assert.match(robotsTxt, /Sitemap: https:\/\/livenow24x7\.com\/sitemap\.xml/);

    const sitemapRes = await fetch(`${srv.baseUrl}/sitemap.xml`);
    assert.equal(sitemapRes.status, 200);
    assert.match(sitemapRes.headers.get('content-type') || '', /xml/);

    // Verify SSE headers & initial connected frame
    const controller = new AbortController();
    const sseRes = await fetch(`${srv.baseUrl}/api/v1/events/stream`, { signal: controller.signal });
    assert.equal(sseRes.status, 200);
    assert.equal(sseRes.headers.get('x-accel-buffering'), 'no');
    assert.match(sseRes.headers.get('content-type') || '', /text\/event-stream/);
    const reader = sseRes.body!.getReader();
    const firstChunk = await reader.read();
    const decoded = new TextDecoder().decode(firstChunk.value);
    assert.match(decoded, /event: connected/);
    controller.abort();
  } finally {
    await srv.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('unauthenticated first-run claim-admin is disabled in production mode', async () => {
  const dataDir = makeTempDataDir('ss-prodclaim-');
  const srv = await startTestInstance({
    NODE_ENV: 'production',
    DATA_DIR: dataDir,
    APP_URL: 'https://livenow24x7.com',
    SESSION_SECRET: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    ADMIN_PASSCODE: 'ProductionSecret#2026',
  });
  try {
    const claimRes = await fetch(`${srv.baseUrl}/api/v1/auth/claim-admin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: 'HijackAttempt123', email: 'attacker@example.com' }),
    });
    assert.equal(claimRes.status, 403);
  } finally {
    await srv.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
