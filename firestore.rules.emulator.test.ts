/**
 * Real Firestore Security Rules Emulator Test Suite
 * Uses @firebase/rules-unit-testing against the Firebase Firestore Emulator.
 *
 * Run with Firebase CLI (requires JDK 21+):
 *   npm run test:firestore-emulator
 *   (or: firebase emulators:exec --only firestore "npx tsx --test firestore.rules.emulator.test.ts")
 */
import test, { before, after, beforeEach } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  getDocs,
  query,
  where,
} from 'firebase/firestore';

const PROJECT_ID = 'livenow24x7-rules-test';
const NOW = '2026-06-01T10:00:00.000Z';

let testEnv: RulesTestEnvironment;

function emulatorConfig() {
  const hostPort = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
  const [host, portStr] = hostPort.split(':');
  return { host: host || '127.0.0.1', port: Number(portStr) || 8080 };
}

before(async () => {
  const { host, port } = emulatorConfig();
  const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      host,
      port,
      rules,
    },
  });
});

after(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    // Explicitly provisioned trusted administrator
    await setDoc(doc(db, 'admins', 'admin_uid_1'), {
      uid: 'admin_uid_1',
      email: 'chief.editor@livenow24x7.com',
      displayName: 'Chief Editor',
      role: 'super_admin',
      active: true,
      provisionedAt: NOW,
      provisionedBy: 'system',
    });

    // Suspended admin (must not retain admin privileges)
    await setDoc(doc(db, 'admins', 'admin_disabled'), {
      uid: 'admin_disabled',
      email: 'former.admin@livenow24x7.com',
      role: 'admin',
      active: false,
      provisionedAt: NOW,
    });

    // Articles: published, draft, on_hold
    await setDoc(doc(db, 'articles', 'art_pub'), {
      slug: 'published-story',
      titleEn: 'Published Story',
      titleHi: 'प्रकाशित समाचार',
      categorySlug: 'national',
      authorName: 'Bureau Desk',
      status: 'published',
      createdAt: NOW,
      updatedAt: NOW,
    });
    await setDoc(doc(db, 'articles', 'art_draft'), {
      slug: 'draft-story',
      titleEn: 'Draft Story',
      titleHi: 'ड्राफ्ट समाचार',
      categorySlug: 'national',
      authorName: 'Bureau Desk',
      status: 'draft',
      createdAt: NOW,
      updatedAt: NOW,
    });
    await setDoc(doc(db, 'articles', 'art_hold'), {
      slug: 'held-story',
      titleEn: 'Held Story',
      titleHi: 'होल्ड समाचार',
      categorySlug: 'national',
      authorName: 'Bureau Desk',
      status: 'on_hold',
      createdAt: NOW,
      updatedAt: NOW,
    });

    // Live events & updates (active vs held)
    await setDoc(doc(db, 'live_events', 'evt_hold'), {
      slug: 'held-event',
      titleEn: 'Held Live Event',
      titleHi: 'होल्ड लाइव इवेंट',
      status: 'on_hold',
      startedAt: NOW,
      updatedAt: NOW,
    });
    await setDoc(doc(db, 'live_events', 'evt_live'), {
      slug: 'live-event',
      titleEn: 'Live Event',
      titleHi: 'लाइव इवेंट',
      status: 'live',
      startedAt: NOW,
      updatedAt: NOW,
    });
    await setDoc(doc(db, 'live_events', 'evt_live', 'updates', 'upd_hold'), {
      headlineEn: 'Held Update',
      headlineHi: 'होल्ड अपडेट',
      bodyEn: 'Held body',
      bodyHi: 'होल्ड विवरण',
      isKeyUpdate: false,
      onHold: true,
      createdAt: NOW,
    });

    // Inactive content items
    await setDoc(doc(db, 'categories', 'cat_inactive'), {
      slug: 'hidden-desk',
      nameEn: 'Hidden Desk',
      nameHi: 'छिपा डेस्क',
      active: false,
      order: 10,
    });
    await setDoc(doc(db, 'videos', 'vid_inactive'), {
      slug: 'inactive-video',
      titleEn: 'Inactive Video',
      titleHi: 'निष्क्रिय वीडियो',
      categorySlug: 'national',
      durationSeconds: 120,
      isShort: false,
      active: false,
      publishedAt: NOW,
    });
    await setDoc(doc(db, 'breaking_news', 'brk_inactive'), {
      headlineEn: 'Inactive Breaking',
      headlineHi: 'निष्क्रिय ब्रेकिंग',
      priority: 1,
      active: false,
      expiresAt: NOW,
      createdAt: NOW,
    });
    await setDoc(doc(db, 'advertisements', 'ad_inactive'), {
      name: 'Inactive Ad',
      placement: 'header_leaderboard',
      provider: 'direct',
      active: false,
      approvalStatus: 'pending',
      impressions: 0,
      clicks: 0,
    });
    await setDoc(doc(db, 'advertisements', 'ad_active'), {
      name: 'Active Approved Ad',
      placement: 'header_leaderboard',
      provider: 'direct',
      active: true,
      approvalStatus: 'approved',
      impressions: 0,
      clicks: 0,
    });

    // Users, private data, bookmarks
    await setDoc(doc(db, 'users', 'user_a'), {
      uid: 'user_a',
      displayName: 'Reader A',
      preferredLanguage: 'en',
      updatedAt: NOW,
    });
    await setDoc(doc(db, 'users', 'user_a', 'private', 'info'), {
      email: 'reader.a@example.com',
      updatedAt: NOW,
    });
    await setDoc(doc(db, 'users', 'user_a', 'bookmarks', 'art_pub'), {
      articleId: 'art_pub',
      slug: 'published-story',
      titleEn: 'Published Story',
      savedAt: NOW,
    });

    // Advertisers & campaigns
    await setDoc(doc(db, 'advertisers', 'adv_1'), {
      ownerUid: 'adv_user_1',
      companyName: 'Acme Media',
      contactName: 'Riya',
      email: 'riya@acme.test',
      status: 'active',
      createdAt: NOW,
      updatedAt: NOW,
    });
    await setDoc(doc(db, 'ad_campaigns', 'camp_1'), {
      advertiserId: 'adv_1',
      ownerUid: 'adv_user_1',
      campaignName: 'Summer Brand Drive',
      placement: 'header_leaderboard',
      budgetInr: 25000,
      pricingModel: 'cpm',
      campaignStatus: 'pending_approval',
      approvalStatus: 'pending',
      createdAt: NOW,
      updatedAt: NOW,
    });

    // Comment
    await setDoc(doc(db, 'comments', 'cmt_1'), {
      articleId: 'art_pub',
      userId: 'user_a',
      userName: 'Reader A',
      content: 'Great coverage!',
      status: 'approved',
      likes: 1,
      dislikes: 0,
      createdAt: NOW,
    });

    // Immutable audit & ad event records
    await setDoc(doc(db, 'activity_logs', 'log_1'), {
      actorEmail: 'chief.editor@livenow24x7.com',
      action: 'publish',
      entityType: 'article',
      summary: 'Published art_pub',
      createdAt: NOW,
    });
    await setDoc(doc(db, 'ad_events', 'ev_1'), {
      type: 'impression',
      adId: 'ad_active',
      placementId: 'header_leaderboard',
      timestamp: NOW,
      deviceCategory: 'desktop',
      language: 'en',
      sessionHash: 'hash_abc123',
      valid: true,
    });
  });
});

const verifiedUser = (uid: string, email: string) =>
  testEnv.authenticatedContext(uid, { email, email_verified: true }).firestore();

const unverifiedUser = (uid: string, email: string) =>
  testEnv.authenticatedContext(uid, { email, email_verified: false }).firestore();

test('1. Anonymous draft access is denied while published article is readable', async () => {
  const anon = testEnv.unauthenticatedContext().firestore();
  await assertSucceeds(getDoc(doc(anon, 'articles', 'art_pub')));
  await assertFails(getDoc(doc(anon, 'articles', 'art_draft')));
  await assertFails(getDocs(collection(anon, 'articles')));
  await assertSucceeds(getDocs(query(collection(anon, 'articles'), where('status', '==', 'published'))));
});

test('2. User profile ownership isolates reads and writes to owner and admin', async () => {
  const ownerDb = verifiedUser('user_a', 'reader.a@example.com');
  const otherDb = verifiedUser('user_b', 'reader.b@example.com');
  const adminDb = verifiedUser('admin_uid_1', 'chief.editor@livenow24x7.com');

  await assertSucceeds(getDoc(doc(ownerDb, 'users', 'user_a')));
  await assertFails(getDoc(doc(otherDb, 'users', 'user_a')));
  await assertFails(
    updateDoc(doc(otherDb, 'users', 'user_a'), { displayName: 'Hijacked', updatedAt: NOW })
  );
  await assertSucceeds(
    updateDoc(doc(ownerDb, 'users', 'user_a'), { displayName: 'Reader A Updated', updatedAt: NOW })
  );
  await assertSucceeds(getDoc(doc(adminDb, 'users', 'user_a')));
});

test('3. Bookmark ownership restricts CRUD to owning user', async () => {
  const ownerDb = verifiedUser('user_a', 'reader.a@example.com');
  const otherDb = verifiedUser('user_b', 'reader.b@example.com');

  await assertSucceeds(getDoc(doc(ownerDb, 'users', 'user_a', 'bookmarks', 'art_pub')));
  await assertFails(getDoc(doc(otherDb, 'users', 'user_a', 'bookmarks', 'art_pub')));
  await assertFails(
    setDoc(doc(otherDb, 'users', 'user_a', 'bookmarks', 'art_other'), {
      articleId: 'art_pub',
      slug: 'published-story',
      titleEn: 'Injected',
      savedAt: NOW,
    })
  );
  await assertFails(deleteDoc(doc(otherDb, 'users', 'user_a', 'bookmarks', 'art_pub')));
  await assertSucceeds(deleteDoc(doc(ownerDb, 'users', 'user_a', 'bookmarks', 'art_pub')));
});

test('4. Staff role escalation and self-admin provisioning are denied (including disabled or unverified admins)', async () => {
  const readerDb = verifiedUser('user_a', 'reader.a@example.com');
  const disabledAdminDb = verifiedUser('admin_disabled', 'former.admin@livenow24x7.com');
  const spoofedEmailDb = unverifiedUser('spoof_uid', 'chief.editor@livenow24x7.com');
  const legacyHardcodedEmailDb = verifiedUser('legacy_uid', 'akinfotekind@gmail.com');
  const realAdminDb = verifiedUser('admin_uid_1', 'chief.editor@livenow24x7.com');

  // Cannot self-promote in admins collection
  await assertFails(
    setDoc(doc(readerDb, 'admins', 'user_a'), {
      uid: 'user_a',
      email: 'reader.a@example.com',
      role: 'super_admin',
      active: true,
      provisionedAt: NOW,
    })
  );
  // Cannot create staff_access entry as non-admin
  await assertFails(
    setDoc(doc(readerDb, 'staff_access', 'staff_1'), {
      name: 'Escalated',
      email: 'reader.a@example.com',
      accessLevel: 'super_admin',
      status: 'active',
      createdAt: NOW,
      updatedAt: NOW,
    })
  );
  // Suspended admin loses admin access immediately
  await assertFails(getDoc(doc(disabledAdminDb, 'articles', 'art_draft')));
  // Unverified token cannot gain admin access
  await assertFails(getDoc(doc(spoofedEmailDb, 'articles', 'art_draft')));
  // Previously hardcoded personal email has NO automatic admin privilege
  await assertFails(getDoc(doc(legacyHardcodedEmailDb, 'articles', 'art_draft')));
  // Provisioned active admin succeeds
  await assertSucceeds(
    setDoc(doc(realAdminDb, 'staff_access', 'staff_1'), {
      name: 'Desk Editor',
      email: 'editor@livenow24x7.com',
      accessLevel: 'desk_editor',
      status: 'active',
      createdAt: NOW,
      updatedAt: NOW,
    })
  );
});

test('5. Advertiser campaign isolation prevents cross-advertiser read/write', async () => {
  const adv1 = verifiedUser('adv_user_1', 'riya@acme.test');
  const adv2 = verifiedUser('adv_user_2', 'other@rival.test');

  await assertSucceeds(getDoc(doc(adv1, 'ad_campaigns', 'camp_1')));
  await assertFails(getDoc(doc(adv2, 'ad_campaigns', 'camp_1')));
  await assertFails(getDoc(doc(adv2, 'advertisers', 'adv_1')));
  await assertFails(
    updateDoc(doc(adv2, 'ad_campaigns', 'camp_1'), { campaignName: 'Tampered', updatedAt: NOW })
  );
});

test('6. Campaign approval cannot be self-approved by advertiser, only by admin', async () => {
  const adv1 = verifiedUser('adv_user_1', 'riya@acme.test');
  const adminDb = verifiedUser('admin_uid_1', 'chief.editor@livenow24x7.com');

  await assertFails(
    updateDoc(doc(adv1, 'ad_campaigns', 'camp_1'), {
      approvalStatus: 'approved',
      campaignStatus: 'active',
      updatedAt: NOW,
    })
  );
  await assertFails(
    setDoc(doc(adv1, 'ad_campaigns', 'camp_self_approved'), {
      advertiserId: 'adv_1',
      ownerUid: 'adv_user_1',
      campaignName: 'Bypass Attempt',
      placement: 'header_leaderboard',
      budgetInr: 10000,
      pricingModel: 'cpm',
      campaignStatus: 'active',
      approvalStatus: 'approved',
      createdAt: NOW,
      updatedAt: NOW,
    })
  );
  await assertSucceeds(
    updateDoc(doc(adminDb, 'ad_campaigns', 'camp_1'), {
      approvalStatus: 'approved',
      campaignStatus: 'active',
      updatedAt: NOW,
    })
  );
});

test('7. Comment ownership protects editing/deletion and blocks status tampering', async () => {
  const ownerDb = verifiedUser('user_a', 'reader.a@example.com');
  const otherDb = verifiedUser('user_b', 'reader.b@example.com');

  await assertSucceeds(updateDoc(doc(ownerDb, 'comments', 'cmt_1'), { content: 'Updated thoughtfully' }));
  await assertFails(updateDoc(doc(otherDb, 'comments', 'cmt_1'), { content: 'Defaced by B' }));
  await assertFails(updateDoc(doc(ownerDb, 'comments', 'cmt_1'), { status: 'rejected' }));
  await assertFails(deleteDoc(doc(otherDb, 'comments', 'cmt_1')));
  // Bounded reaction increment by another verified reader succeeds; huge jump fails
  await assertSucceeds(updateDoc(doc(otherDb, 'comments', 'cmt_1'), { likes: 2 }));
  await assertFails(updateDoc(doc(otherDb, 'comments', 'cmt_1'), { likes: 9999 }));
});

test('8. Held content (articles, live events, live updates) is hidden from public and visible to admin', async () => {
  const anon = testEnv.unauthenticatedContext().firestore();
  const adminDb = verifiedUser('admin_uid_1', 'chief.editor@livenow24x7.com');

  await assertFails(getDoc(doc(anon, 'articles', 'art_hold')));
  await assertFails(getDoc(doc(anon, 'live_events', 'evt_hold')));
  await assertFails(getDoc(doc(anon, 'live_events', 'evt_live', 'updates', 'upd_hold')));

  await assertSucceeds(getDoc(doc(adminDb, 'articles', 'art_hold')));
  await assertSucceeds(getDoc(doc(adminDb, 'live_events', 'evt_hold')));
  await assertSucceeds(getDoc(doc(adminDb, 'live_events', 'evt_live', 'updates', 'upd_hold')));
});

test('9. Inactive content (categories, videos, breaking news, advertisements) is denied publicly', async () => {
  const anon = testEnv.unauthenticatedContext().firestore();
  const adminDb = verifiedUser('admin_uid_1', 'chief.editor@livenow24x7.com');

  await assertFails(getDoc(doc(anon, 'categories', 'cat_inactive')));
  await assertFails(getDoc(doc(anon, 'videos', 'vid_inactive')));
  await assertFails(getDoc(doc(anon, 'breaking_news', 'brk_inactive')));
  await assertFails(getDoc(doc(anon, 'advertisements', 'ad_inactive')));
  await assertSucceeds(getDoc(doc(anon, 'advertisements', 'ad_active')));

  await assertSucceeds(getDoc(doc(adminDb, 'categories', 'cat_inactive')));
  await assertSucceeds(getDoc(doc(adminDb, 'videos', 'vid_inactive')));
  await assertSucceeds(getDoc(doc(adminDb, 'breaking_news', 'brk_inactive')));
  await assertSucceeds(getDoc(doc(adminDb, 'advertisements', 'ad_inactive')));
});

test('10. Private reader data (users/{uid}/private/info) is isolated from other readers and anonymous users', async () => {
  const anon = testEnv.unauthenticatedContext().firestore();
  const ownerDb = verifiedUser('user_a', 'reader.a@example.com');
  const otherDb = verifiedUser('user_b', 'reader.b@example.com');

  await assertFails(getDoc(doc(anon, 'users', 'user_a', 'private', 'info')));
  await assertFails(getDoc(doc(otherDb, 'users', 'user_a', 'private', 'info')));
  await assertSucceeds(getDoc(doc(ownerDb, 'users', 'user_a', 'private', 'info')));
});

test('11. Activity log immutability blocks update and delete even by super admin', async () => {
  const adminDb = verifiedUser('admin_uid_1', 'chief.editor@livenow24x7.com');
  const anon = testEnv.unauthenticatedContext().firestore();

  await assertFails(getDoc(doc(anon, 'activity_logs', 'log_1')));
  await assertSucceeds(getDoc(doc(adminDb, 'activity_logs', 'log_1')));
  await assertFails(updateDoc(doc(adminDb, 'activity_logs', 'log_1'), { summary: 'Altered audit log' }));
  await assertFails(deleteDoc(doc(adminDb, 'activity_logs', 'log_1')));
});

test('12. Advertisement event immutability blocks update and delete even by super admin', async () => {
  const adminDb = verifiedUser('admin_uid_1', 'chief.editor@livenow24x7.com');
  const anon = testEnv.unauthenticatedContext().firestore();

  await assertFails(getDoc(doc(anon, 'ad_events', 'ev_1')));
  await assertSucceeds(getDoc(doc(adminDb, 'ad_events', 'ev_1')));
  await assertFails(updateDoc(doc(adminDb, 'ad_events', 'ev_1'), { valid: false }));
  await assertFails(deleteDoc(doc(adminDb, 'ad_events', 'ev_1')));
  await assertSucceeds(
    setDoc(doc(anon, 'ad_events', 'ev_2'), {
      type: 'click',
      adId: 'ad_active',
      placementId: 'header_leaderboard',
      timestamp: NOW,
      deviceCategory: 'mobile',
      language: 'hi',
      sessionHash: 'hash_xyz789',
      valid: true,
    })
  );
});
