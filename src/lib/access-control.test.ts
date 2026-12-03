import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAccessAdminTab,
  canAccessCategoryDesk,
  hasAdPermission,
  hasEffectivePermission,
  resolveEffectivePermissions,
  sanitizePermissionList,
  validateUserAccessMutation,
} from './access-control';
import type { CmsUserAccess } from '../types/news';

const baseSuperAdmin: CmsUserAccess = {
  id: 'usr-admin',
  name: 'Primary Admin',
  email: 'editorial@livenow24x7.com',
  deskTitle: 'Editor-in-Chief',
  accessLevel: 'super_admin',
  grantedPermissions: [],
  revokedPermissions: [],
  allowedCategories: [],
  status: 'active',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const baseReporter: CmsUserAccess = {
  id: 'usr-rep',
  name: 'Vikramjit Sinha',
  email: 'vikramjit@livenow24x7.com',
  deskTitle: 'Eastern Bureau Chief',
  accessLevel: 'reporter',
  grantedPermissions: ['breaking.manage'],
  revokedPermissions: [],
  allowedCategories: ['bihar-news', 'jharkhand-news'],
  status: 'active',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

test('resolveEffectivePermissions merges base role, explicit grants, and explicit revocations', () => {
  const perms = resolveEffectivePermissions(baseReporter);
  assert.equal(perms.includes('articles.create'), true);
  assert.equal(perms.includes('breaking.manage'), true); // explicit grant
  assert.equal(perms.includes('articles.publish'), false);
  assert.equal(perms.includes('users.manage'), false);

  const deskWithRevoke = resolveEffectivePermissions({
    accessLevel: 'desk_editor',
    grantedPermissions: ['seo.manage'],
    revokedPermissions: ['breaking.manage'],
    status: 'active',
  });
  assert.equal(deskWithRevoke.includes('articles.publish'), true);
  assert.equal(deskWithRevoke.includes('seo.manage'), true);
  assert.equal(deskWithRevoke.includes('breaking.manage'), false);
});

test('suspended users immediately resolve to zero permissions and zero desk access', () => {
  const suspended = { ...baseReporter, status: 'suspended' as const };
  assert.deepEqual(resolveEffectivePermissions(suspended), []);
  assert.equal(hasEffectivePermission(suspended, 'articles.create'), false);
  assert.equal(canAccessCategoryDesk(suspended, 'bihar-news'), false);
});

test('canAccessCategoryDesk restricts scoped users while allowing all desks for unscoped/super_admin', () => {
  assert.equal(canAccessCategoryDesk(baseReporter, 'bihar-news'), true);
  assert.equal(canAccessCategoryDesk(baseReporter, 'jharkhand-news'), true);
  assert.equal(canAccessCategoryDesk(baseReporter, 'cricket'), false);
  assert.equal(canAccessCategoryDesk(baseSuperAdmin, 'cricket'), true);
});

test('canAccessAdminTab only exposes tabs matching the user effective permissions', () => {
  const repPerms = resolveEffectivePermissions(baseReporter);
  assert.equal(canAccessAdminTab(repPerms, 'articles'), true);
  assert.equal(canAccessAdminTab(repPerms, 'breaking'), true);
  assert.equal(canAccessAdminTab(repPerms, 'users'), false);
  assert.equal(canAccessAdminTab(repPerms, 'ads'), false);
  assert.equal(canAccessAdminTab(repPerms, 'settings'), false);
});

test('sanitizePermissionList strips unknown or malicious permission strings', () => {
  const clean = sanitizePermissionList(['articles.publish', 'root.shell', 42, 'users.manage', 'articles.publish']);
  assert.deepEqual(clean, ['articles.publish', 'users.manage']);
});

test('validateUserAccessMutation blocks unauthorized actors, self-lockout, and removing last Super Admin', () => {
  const allUsers = [baseSuperAdmin, baseReporter];
  const superPerms = resolveEffectivePermissions(baseSuperAdmin);
  const repPerms = resolveEffectivePermissions(baseReporter);

  // Non-admin cannot modify users
  const denied = validateUserAccessMutation(baseReporter.email, repPerms, baseSuperAdmin, { status: 'suspended' }, allUsers);
  assert.equal(denied.allowed, false);

  // Cannot demote or suspend the last active Super Admin
  const lastAdminDemote = validateUserAccessMutation(
    baseSuperAdmin.email,
    superPerms,
    baseSuperAdmin,
    { accessLevel: 'desk_editor' },
    allUsers
  );
  assert.equal(lastAdminDemote.allowed, false);

  const lastAdminDelete = validateUserAccessMutation(
    baseSuperAdmin.email,
    superPerms,
    baseSuperAdmin,
    {},
    allUsers,
    true
  );
  assert.equal(lastAdminDelete.allowed, false);

  // Super Admin can upgrade or suspend another staff user
  const validEdit = validateUserAccessMutation(
    baseSuperAdmin.email,
    superPerms,
    baseReporter,
    { accessLevel: 'desk_editor', grantedPermissions: ['articles.publish'] },
    allUsers
  );
  assert.equal(validEdit.allowed, true);
});

test('hasAdPermission enforces granular AMS permissions and supports legacy ads.manage wildcard', () => {
  assert.equal(hasAdPermission(['ads.view', 'ads.analytics'], 'ads.view'), true);
  assert.equal(hasAdPermission(['ads.view', 'ads.analytics'], 'ads.analytics'), true);
  assert.equal(hasAdPermission(['ads.view', 'ads.analytics'], 'ads.approve'), false);
  assert.equal(hasAdPermission(['ads.view', 'ads.analytics'], 'ads.billing'), false);
  assert.equal(hasAdPermission(['ads.view', 'ads.analytics'], 'ads.settings'), false);

  // Legacy ads.manage wildcard grants full AMS capabilities
  assert.equal(hasAdPermission(['ads.manage'], 'ads.approve'), true);
  assert.equal(hasAdPermission(['ads.manage'], 'ads.publish'), true);
  assert.equal(hasAdPermission(['ads.manage'], 'ads.settings'), true);

  // Users with any granular ads.* permission can open the Ads tab
  assert.equal(canAccessAdminTab(['ads.view'], 'ads'), true);
  assert.equal(canAccessAdminTab(['ads.billing'], 'ads'), true);
});
