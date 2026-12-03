import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { createInitialAmsState, registerAmsRoutes } from '../../server/ams';
import { DEFAULT_AD_SETTINGS } from '../data/seedData';
import type { PermissionKey } from '../types/news';

async function startTestAmsServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  const state = createInitialAmsState();
  state.settings = { ...DEFAULT_AD_SETTINGS };
  const audits: Array<{ actor: string; action: string }> = [];

  registerAmsRoutes(app, {
    state,
    sessionSecret: 'test-ams-secret-key-2026',
    validCategorySlugs: () => new Set(['india-news', 'business-news', 'cricket']),
    getAdminSession: (req) => {
      const auth = req.headers.authorization;
      if (auth === 'Bearer super-admin-token') {
        const perms: PermissionKey[] = [
          'ads.view',
          'ads.create',
          'ads.edit',
          'ads.delete',
          'ads.approve',
          'ads.publish',
          'ads.analytics',
          'ads.billing',
          'ads.settings',
        ];
        return {
          userId: 'usr-admin-1',
          name: 'Chief Editor',
          email: 'admin@livenow24x7.com',
          accessLevel: 'super_admin',
          permissions: perms,
        };
      }
      if (auth === 'Bearer viewer-only-token') {
        return {
          userId: 'usr-viewer-1',
          name: 'Ad Analyst',
          email: 'analyst@livenow24x7.com',
          accessLevel: 'custom',
          permissions: ['ads.view', 'ads.analytics'],
        };
      }
      return null;
    },
    recordAudit: (actor, action) => {
      audits.push({ actor, action });
    },
    broadcastEvent: () => {},
  });

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = (server.address() as AddressInfo).port;
  return { server, baseUrl: `http://127.0.0.1:${port}`, state, audits };
}

test('AMS API enforces advertiser security boundaries, approval gates, RBAC, and real-event tracking', async () => {
  const { server, baseUrl } = await startTestAmsServer();
  try {
    // 1. Register Direct Advertiser A
    const regA = await fetch(`${baseUrl}/api/v1/advertisers/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyName: 'Bharat Grid Solar Pvt Ltd',
        contactName: 'Rohan Kulkarni',
        email: 'rohan@bharatgrid.in',
        phone: '+91 9820012345',
        gstNumber: '27AAFCB1234K1Z5',
        password: 'StrongPassword2026!',
      }),
    });
    assert.equal(regA.status, 201);
    const regABody = await regA.json();
    const tokenA: string = regABody.token;
    assert.ok(tokenA.startsWith('adv_'));

    // 2. Register Direct Advertiser B for cross-tenant isolation test
    const regB = await fetch(`${baseUrl}/api/v1/advertisers/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyName: 'Rival Corp',
        contactName: 'Neha Shah',
        email: 'neha@rivalcorp.in',
        phone: '+91 9820099999',
        password: 'AnotherPassword2026!',
      }),
    });
    assert.equal(regB.status, 201);
    const tokenB: string = (await regB.json()).token;

    // 3. Advertiser A CANNOT submit raw HTML/JS ad code
    const jsAttempt = await fetch(`${baseUrl}/api/v1/advertisers/me/campaigns`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        name: 'Sneaky Script',
        placement: 'home_top_banner',
        creativeType: 'code',
        adCode: '<script>alert(1)</script>',
        targetUrl: 'https://bharatgrid.in',
      }),
    });
    assert.equal(jsAttempt.status, 403);

    // 4. Advertiser A submits a valid direct campaign -> forced pending_approval + GST invoice
    const submitRes = await fetch(`${baseUrl}/api/v1/advertisers/me/campaigns`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        campaignName: 'Rural Solar Push 2026',
        name: 'Solar Microgrid Leaderboard',
        placement: 'home_top_banner',
        format: 'banner',
        creativeType: 'text',
        headlineEn: 'Clean Solar Microgrids for Every Village',
        headlineHi: 'हर गांव के लिए स्वच्छ सौर ऊर्जा',
        targetUrl: 'https://bharatgrid.in/solar',
        pricingModel: 'cpc',
        budgetInr: 10000,
        rateInr: 25,
        targetLanguage: 'both',
        targetCategories: ['business-news'],
        targetDevices: ['desktop', 'mobile'],
      }),
    });
    assert.equal(submitRes.status, 201);
    const submitted = await submitRes.json();
    const adId: string = submitted.data.id;
    assert.equal(submitted.data.approvalStatus, 'pending');
    assert.equal(submitted.data.campaignStatus, 'pending_approval');
    assert.equal(submitted.data.active, false);
    assert.equal(submitted.invoice.subtotalInr, 10000);
    assert.equal(submitted.invoice.gstInr, 1800);
    assert.equal(submitted.invoice.totalInr, 11800);

    // 5. Advertiser A cannot self-approve, and Advertiser B cannot modify A's campaign
    const selfApprove = await fetch(`${baseUrl}/api/v1/advertisers/me/campaigns/${adId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ approvalStatus: 'approved' }),
    });
    assert.equal(selfApprove.status, 403);

    const crossEdit = await fetch(`${baseUrl}/api/v1/advertisers/me/campaigns/${adId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({ campaignStatus: 'paused' }),
    });
    assert.equal(crossEdit.status, 403);

    // 6. Unapproved ad is NOT delivered in public config
    const publicBefore = await (await fetch(`${baseUrl}/api/v1/ads/config`)).json();
    assert.equal(publicBefore.ads.some((a: { id: string }) => a.id === adId), false);

    // 7. View-only analyst gets 403 trying to approve
    const analystApprove = await fetch(`${baseUrl}/api/v1/admin/ads/${adId}/approval`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer viewer-only-token' },
      body: JSON.stringify({ decision: 'approve', activate: true }),
    });
    assert.equal(analystApprove.status, 403);

    // 8. Super Admin approves and activates campaign -> appears in public delivery
    const adminApprove = await fetch(`${baseUrl}/api/v1/admin/ads/${adId}/approval`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer super-admin-token' },
      body: JSON.stringify({ decision: 'approve', activate: true }),
    });
    assert.equal(adminApprove.status, 200);
    const approvedData = (await adminApprove.json()).data;
    assert.equal(approvedData.approvalStatus, 'approved');
    assert.equal(approvedData.campaignStatus, 'active');

    const publicAfter = await (await fetch(`${baseUrl}/api/v1/ads/config`)).json();
    assert.equal(publicAfter.ads.some((a: { id: string }) => a.id === adId), true);

    // 9. Real event tracking: valid human impression, duplicate impression filtered, bot filtered, valid click recorded
    const humanHeaders = {
      'Content-Type': 'application/json',
      'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
    };
    const imp1 = await (
      await fetch(`${baseUrl}/api/v1/ads/${adId}/events`, {
        method: 'POST',
        headers: humanHeaders,
        body: JSON.stringify({
          type: 'impression',
          placementId: 'home_top_banner',
          deviceCategory: 'desktop',
          language: 'en',
          categorySlug: 'business-news',
          sessionId: 'human-sess-001',
        }),
      })
    ).json();
    assert.equal(imp1.recorded, true);

    // Immediate duplicate from same session is filtered
    const impDup = await (
      await fetch(`${baseUrl}/api/v1/ads/${adId}/events`, {
        method: 'POST',
        headers: humanHeaders,
        body: JSON.stringify({
          type: 'impression',
          placementId: 'home_top_banner',
          deviceCategory: 'desktop',
          language: 'en',
          categorySlug: 'business-news',
          sessionId: 'human-sess-001',
        }),
      })
    ).json();
    assert.equal(impDup.recorded, false);
    assert.equal(impDup.filteredReason, 'duplicate');

    // Bot UA is filtered
    const impBot = await (
      await fetch(`${baseUrl}/api/v1/ads/${adId}/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'User-Agent': 'Googlebot/2.1 (+http://www.google.com/bot.html)' },
        body: JSON.stringify({ type: 'impression', placementId: 'home_top_banner', sessionId: 'bot-sess-999' }),
      })
    ).json();
    assert.equal(impBot.recorded, false);
    assert.equal(impBot.filteredReason, 'bot');

    // Valid click recorded
    const clk1 = await (
      await fetch(`${baseUrl}/api/v1/ads/${adId}/events`, {
        method: 'POST',
        headers: humanHeaders,
        body: JSON.stringify({
          type: 'click',
          placementId: 'home_top_banner',
          deviceCategory: 'desktop',
          language: 'en',
          categorySlug: 'business-news',
          sessionId: 'human-sess-001',
        }),
      })
    ).json();
    assert.equal(clk1.recorded, true);

    // 10. Admin AMS Dashboard reflects exact real counts (1 impr, 1 click, 100% CTR, ₹25 CPC revenue, 2 filtered)
    const dashRes = await fetch(`${baseUrl}/api/v1/admin/ams/dashboard?dateRange=24h`, {
      headers: { Authorization: 'Bearer viewer-only-token' },
    });
    assert.equal(dashRes.status, 200);
    const dash = await dashRes.json();
    assert.equal(dash.summary.totals.totalImpressions, 1);
    assert.equal(dash.summary.totals.totalClicks, 1);
    assert.equal(dash.summary.totals.filteredEvents, 2);
    assert.equal(dash.summary.totals.ctr, 100);
    assert.equal(dash.summary.totals.estimatedRevenueInr, 25);
  } finally {
    server.closeIdleConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
