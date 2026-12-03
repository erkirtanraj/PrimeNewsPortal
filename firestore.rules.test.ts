import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');

test('firestore.rules enforces Eight Pillars and Dirty Dozen security invariants without hardcoded admin emails', () => {
  assert.equal(fs.existsSync(rulesPath), true, 'firestore.rules must exist');
  const rules = fs.readFileSync(rulesPath, 'utf8');

  // 1. Default deny safety net
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);

  // 2. Explicit trusted admin provisioning (NO hardcoded personal email bootstrap)
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.doesNotMatch(rules, /akinfotekind@gmail\.com/, 'Hardcoded personal administrator email must not appear in firestore.rules');
  assert.doesNotMatch(rules, /isBootstrappedAdmin/, 'Hardcoded bootstrap admin helper must be removed');
  assert.match(rules, /exists\(\/databases\/\$\(database\)\/documents\/admins\/\$\(request\.auth\.uid\)\)/);
  assert.match(rules, /function isValidAdminAccount\(data, adminId\)/);

  // 3. Path variable hardening
  assert.match(rules, /function isValidId\(id\)/);

  // 4. Drafts and held content isolated from public reads
  assert.match(rules, /existing\(\)\.status == 'published' \|\| isAdmin\(\)/);

  // 5. PII isolation for users & private subcollection (no blanket isSignedIn read)
  assert.match(rules, /match \/users\/\{userId\}[\s\S]*allow get: if isValidId\(userId\) && \(isOwner\(userId\) \|\| isAdmin\(\)\)/);
  assert.doesNotMatch(rules, /allow read: if isSignedIn\(\);/);

  // 6. Anti-update-gap: validation helper wraps comment updates + affectedKeys().hasOnly()
  assert.match(rules, /allow update: if isVerified\(\) && isValidId\(commentId\) && isValidComment\(incoming\(\)\)/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(\['content'\]\)/);

  // 7. Orphan comment prevention via exists() on parent article
  assert.match(rules, /exists\(\/databases\/\$\(database\)\/documents\/articles\/\$\(incoming\(\)\.articleId\)\)/);

  // 8. Activity logs immutable audit trail
  assert.match(rules, /match \/activity_logs\/\{logId\}[\s\S]*allow update, delete: if false;/);

  // 9. Per-user staff_access collection enforces admin-only writes & validated schema
  assert.match(rules, /function isValidStaffAccess\(data\)/);
  assert.match(rules, /match \/staff_access\/\{staffId\}[\s\S]*allow create: if isValidId\(staffId\) && isValidStaffAccess\(incoming\(\)\) && isAdmin\(\);/);
  assert.match(rules, /match \/staff_access\/\{staffId\}[\s\S]*allow list: if isAdmin\(\);/);

  // 10. AMS security invariants: advertiser isolation, pending-only self-service campaigns, immutable ad_events, admin-only ad_settings
  assert.match(rules, /match \/advertisers\/\{advertiserId\}[\s\S]*existing\(\)\.ownerUid == request\.auth\.uid/);
  assert.match(rules, /match \/ad_campaigns\/\{campaignId\}[\s\S]*incoming\(\)\.approvalStatus == 'pending'[\s\S]*incoming\(\)\.campaignStatus == 'pending_approval'/);
  assert.match(rules, /match \/ad_events\/\{eventId\}[\s\S]*allow update, delete: if false;/);
  assert.match(rules, /match \/ad_settings\/\{docId\}[\s\S]*isValidAdSettings\(incoming\(\)\) && isAdmin\(\)/);

  // 11. Inactive categories, inactive videos, inactive breaking news, and on-hold live updates hidden from public reads
  assert.match(rules, /match \/categories\/\{categoryId\}[\s\S]*existing\(\)\.active == true\) \|\| isAdmin\(\)/);
  assert.match(rules, /match \/videos\/\{videoId\}[\s\S]*existing\(\)\.active == true\) \|\| isAdmin\(\)/);
  assert.match(rules, /match \/breaking_news\/\{itemId\}[\s\S]*existing\(\)\.active == true\) \|\| isAdmin\(\)/);
  assert.match(rules, /match \/updates\/\{updateId\}[\s\S]*existing\(\)\.onHold == false\) \|\| isAdmin\(\)/);

  // 12. Extended author metadata allowed in Article validation
  assert.match(rules, /'authorSlug'/);
  assert.match(rules, /'authorBioHi'/);
});

test('every collection in firebase-blueprint.json has a corresponding match block in firestore.rules', () => {
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));
  const rules = fs.readFileSync(rulesPath, 'utf8');

  const topCollections = [
    'admins',
    'articles',
    'categories',
    'breaking_news',
    'live_events',
    'videos',
    'galleries',
    'comments',
    'users',
    'advertisements',
    'advertisers',
    'ad_campaigns',
    'ad_placements',
    'ad_events',
    'ad_reports',
    'ad_invoices',
    'ad_settings',
    'site_settings',
    'activity_logs',
    'staff_access',
  ];

  for (const col of topCollections) {
    assert.match(
      rules,
      new RegExp(`match \\/${col}\\/\\{`),
      `Missing match block for collection /${col}`
    );
  }
  assert.ok(Object.keys(blueprint.firestore).length >= 23);
  assert.ok(blueprint.entities.AdminAccount, 'AdminAccount entity must exist in firebase-blueprint.json');
  assert.ok(blueprint.firestore['/admins/{adminId}'], '/admins/{adminId} path must exist in firebase-blueprint.json');
});
