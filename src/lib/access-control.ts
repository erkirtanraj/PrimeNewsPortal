import type { AccessLevel, CmsUserAccess, PermissionKey } from '../types/news';

export interface PermissionDefinition {
  key: PermissionKey;
  group: 'Articles & Workflow' | 'Live & Broadcast' | 'Structure & Media' | 'Engagement & Revenue' | 'System & Governance';
  label: string;
  description: string;
}

export const PERMISSION_CATALOG: PermissionDefinition[] = [
  {
    key: 'articles.create',
    group: 'Articles & Workflow',
    label: 'Create & Draft Articles',
    description: 'Compose drafts and submit stories for editorial review.',
  },
  {
    key: 'articles.edit_all',
    group: 'Articles & Workflow',
    label: 'Edit Any Desk Article',
    description: 'Modify existing articles, headlines, SEO fields, and revisions.',
  },
  {
    key: 'articles.publish',
    group: 'Articles & Workflow',
    label: 'Approve, Schedule & Publish',
    description: 'Transition stories to approved, scheduled, or live published status.',
  },
  {
    key: 'articles.delete',
    group: 'Articles & Workflow',
    label: 'Delete Articles',
    description: 'Permanently remove articles from the newsroom catalog.',
  },
  {
    key: 'breaking.manage',
    group: 'Live & Broadcast',
    label: 'Breaking News Ticker',
    description: 'Push, prioritize, pause, or delete live breaking news alerts.',
  },
  {
    key: 'live_blog.manage',
    group: 'Live & Broadcast',
    label: 'Live Coverage & Blogs',
    description: 'Start live events and post real-time timestamped updates.',
  },
  {
    key: 'videos.manage',
    group: 'Live & Broadcast',
    label: 'Videos & Reels',
    description: 'Add or remove video reports, vertical shorts, and Live TV metadata.',
  },
  {
    key: 'categories.manage',
    group: 'Structure & Media',
    label: 'Categories & Regional Desks',
    description: 'Create, organize, or remove categories and state news desks.',
  },
  {
    key: 'homepage.manage',
    group: 'Structure & Media',
    label: 'Homepage Section Builder',
    description: 'Reorder, rename, enable, or disable homepage editorial modules.',
  },
  {
    key: 'media.manage',
    group: 'Structure & Media',
    label: 'Media Library Assets',
    description: 'Register and organize editorial photographs and credits.',
  },
  {
    key: 'comments.moderate',
    group: 'Engagement & Revenue',
    label: 'Moderate Reader Comments',
    description: 'Approve, reject, or delete reader comments and reported threads.',
  },
  {
    key: 'ads.manage',
    group: 'Engagement & Revenue',
    label: 'Ad Placements & Sponsors (Full)',
    description: 'Legacy wildcard granting full advertisement management capabilities.',
  },
  {
    key: 'ads.view',
    group: 'Engagement & Revenue',
    label: 'View Ad Campaigns & Inventory',
    description: 'Inspect advertisements, placements, and advertiser listings.',
  },
  {
    key: 'ads.create',
    group: 'Engagement & Revenue',
    label: 'Create & Duplicate Ads',
    description: 'Create new ad creatives and duplicate existing placements.',
  },
  {
    key: 'ads.edit',
    group: 'Engagement & Revenue',
    label: 'Edit Ad Campaigns',
    description: 'Update targeting, schedules, budgets, and creative assets.',
  },
  {
    key: 'ads.delete',
    group: 'Engagement & Revenue',
    label: 'Delete & Archive Ads',
    description: 'Permanently delete or archive advertisement placements.',
  },
  {
    key: 'ads.approve',
    group: 'Engagement & Revenue',
    label: 'Approve / Reject Advertiser Campaigns',
    description: 'Review and approve or reject direct advertiser campaign submissions.',
  },
  {
    key: 'ads.publish',
    group: 'Engagement & Revenue',
    label: 'Activate, Pause & Schedule Ads',
    description: 'Transition approved advertisements between active, paused, scheduled, and expired states.',
  },
  {
    key: 'ads.analytics',
    group: 'Engagement & Revenue',
    label: 'Ad Analytics & Revenue Reports',
    description: 'Inspect impressions, clicks, CTR, CPM/CPC revenue, and fraud filters.',
  },
  {
    key: 'ads.billing',
    group: 'Engagement & Revenue',
    label: 'Advertiser Billing & Invoices',
    description: 'Generate, issue, and mark advertiser campaign invoices paid.',
  },
  {
    key: 'ads.settings',
    group: 'Engagement & Revenue',
    label: 'Ad Networks & Consent Settings',
    description: 'Configure Google AdSense, Google Ad Manager, placements, and privacy consent.',
  },
  {
    key: 'seo.manage',
    group: 'Engagement & Revenue',
    label: 'SEO & 301 Redirects',
    description: 'Manage custom 301/302 URL redirects and indexing endpoints.',
  },
  {
    key: 'analytics.view',
    group: 'System & Governance',
    label: 'Newsroom Analytics',
    description: 'View readership KPIs, category traffic charts, and top searches.',
  },
  {
    key: 'settings.manage',
    group: 'System & Governance',
    label: 'Portal Branding & Live TV',
    description: 'Edit portal name, accent colors, social links, and Live TV streams.',
  },
  {
    key: 'users.manage',
    group: 'System & Governance',
    label: 'User-by-User Access Control',
    description: 'Create staff accounts, assign access levels, and override individual permissions.',
  },
];

export const ALL_PERMISSION_KEYS: PermissionKey[] = PERMISSION_CATALOG.map((p) => p.key);

export const ACCESS_LEVEL_META: Record<
  AccessLevel,
  { label: string; shortLabel: string; description: string; basePermissions: PermissionKey[] }
> = {
  super_admin: {
    label: 'Super Admin',
    shortLabel: 'Super Admin',
    description: 'Unrestricted newsroom control including user access levels and global settings.',
    basePermissions: [...ALL_PERMISSION_KEYS],
  },
  managing_editor: {
    label: 'Managing Editor',
    shortLabel: 'Managing Ed.',
    description: 'Full editorial publishing, live coverage, homepage layout, SEO, and moderation.',
    basePermissions: [
      'articles.create',
      'articles.edit_all',
      'articles.publish',
      'articles.delete',
      'breaking.manage',
      'live_blog.manage',
      'videos.manage',
      'categories.manage',
      'homepage.manage',
      'media.manage',
      'comments.moderate',
      'seo.manage',
      'analytics.view',
    ],
  },
  desk_editor: {
    label: 'Desk Editor',
    shortLabel: 'Desk Editor',
    description: 'Edit, approve, and publish stories for assigned beats, plus live updates and comments.',
    basePermissions: [
      'articles.create',
      'articles.edit_all',
      'articles.publish',
      'breaking.manage',
      'live_blog.manage',
      'media.manage',
      'comments.moderate',
      'analytics.view',
    ],
  },
  reporter: {
    label: 'Reporter / Correspondent',
    shortLabel: 'Reporter',
    description: 'Draft stories, upload media, and submit for editorial review without direct publish rights.',
    basePermissions: ['articles.create', 'media.manage', 'analytics.view'],
  },
  moderator: {
    label: 'Community Moderator',
    shortLabel: 'Moderator',
    description: 'Review reported threads and approve, reject, or remove reader comments.',
    basePermissions: ['comments.moderate', 'analytics.view'],
  },
  ad_manager: {
    label: 'Ad & Revenue Manager',
    shortLabel: 'Ad Manager',
    description: 'Manage ad inventory, placements, advertiser approvals, billing, and campaign performance metrics.',
    basePermissions: [
      'ads.manage',
      'ads.view',
      'ads.create',
      'ads.edit',
      'ads.delete',
      'ads.approve',
      'ads.publish',
      'ads.analytics',
      'ads.billing',
      'ads.settings',
      'analytics.view',
    ],
  },
  custom: {
    label: 'Custom Per-User Access',
    shortLabel: 'Custom',
    description: 'Zero default permissions — governed strictly by individual permission toggles.',
    basePermissions: [],
  },
};

export function isValidAccessLevel(val: unknown): val is AccessLevel {
  return typeof val === 'string' && val in ACCESS_LEVEL_META;
}

export function sanitizePermissionList(input: unknown): PermissionKey[] {
  if (!Array.isArray(input)) return [];
  const validSet = new Set<string>(ALL_PERMISSION_KEYS);
  const out = new Set<PermissionKey>();
  for (const item of input) {
    if (typeof item === 'string' && validSet.has(item)) {
      out.add(item as PermissionKey);
    }
  }
  return Array.from(out);
}

/**
 * Computes a user's exact effective permissions:
 * (Base Access Level Permissions ∪ Granted Overrides) \ Revoked Overrides.
 * Suspended users immediately lose all effective permissions.
 */
export function resolveEffectivePermissions(
  user: Pick<CmsUserAccess, 'accessLevel' | 'grantedPermissions' | 'revokedPermissions' | 'status'>
): PermissionKey[] {
  if (user.status === 'suspended') {
    return [];
  }
  const base = ACCESS_LEVEL_META[user.accessLevel]?.basePermissions || [];
  const effective = new Set<PermissionKey>(base);

  for (const grant of user.grantedPermissions || []) {
    if (ALL_PERMISSION_KEYS.includes(grant)) {
      effective.add(grant);
    }
  }
  for (const revoke of user.revokedPermissions || []) {
    // Super Admin always retains users.manage to prevent accidental full system lockout
    if (user.accessLevel === 'super_admin' && revoke === 'users.manage') {
      continue;
    }
    effective.delete(revoke);
  }
  return ALL_PERMISSION_KEYS.filter((k) => effective.has(k));
}

export function hasEffectivePermission(
  user: Pick<CmsUserAccess, 'accessLevel' | 'grantedPermissions' | 'revokedPermissions' | 'status'>,
  permission: PermissionKey
): boolean {
  return resolveEffectivePermissions(user).includes(permission);
}

export function canAccessCategoryDesk(
  user: Pick<CmsUserAccess, 'accessLevel' | 'allowedCategories' | 'status'>,
  categorySlug: string
): boolean {
  if (user.status === 'suspended') return false;
  if (user.accessLevel === 'super_admin') return true;
  if (!user.allowedCategories || user.allowedCategories.length === 0) return true;
  return user.allowedCategories.includes(categorySlug);
}

export const TAB_REQUIRED_PERMISSIONS: Record<string, PermissionKey[]> = {
  dashboard: ['analytics.view'],
  articles: ['articles.create', 'articles.edit_all', 'articles.publish', 'articles.delete'],
  categories: ['categories.manage'],
  breaking: ['breaking.manage'],
  live: ['live_blog.manage'],
  videos: ['videos.manage'],
  homepage: ['homepage.manage'],
  comments: ['comments.moderate'],
  ads: [
    'ads.manage',
    'ads.view',
    'ads.create',
    'ads.edit',
    'ads.delete',
    'ads.approve',
    'ads.publish',
    'ads.analytics',
    'ads.billing',
    'ads.settings',
  ],
  media: ['media.manage'],
  seo: ['seo.manage'],
  pages: ['settings.manage'],
  users: ['users.manage'],
  settings: ['settings.manage'],
};

export function hasAdPermission(
  effectivePermissions: PermissionKey[],
  required: Extract<
    PermissionKey,
    | 'ads.view'
    | 'ads.create'
    | 'ads.edit'
    | 'ads.delete'
    | 'ads.approve'
    | 'ads.publish'
    | 'ads.analytics'
    | 'ads.billing'
    | 'ads.settings'
  >
): boolean {
  return effectivePermissions.includes(required) || effectivePermissions.includes('ads.manage');
}

export function canAccessAdminTab(effectivePermissions: PermissionKey[], tabId: string): boolean {
  const needed = TAB_REQUIRED_PERMISSIONS[tabId];
  if (!needed || needed.length === 0) return true;
  return needed.some((p) => effectivePermissions.includes(p));
}

export interface AccessMutationCheckResult {
  allowed: boolean;
  reason?: string;
}

/**
 * Enforces server-side governance invariants on user-by-user access edits:
 * 1. Actor must hold `users.manage`.
 * 2. Cannot demote, suspend, or remove the last active Super Admin.
 * 3. Cannot strip `users.manage` from oneself (prevents self-lockout).
 */
export function validateUserAccessMutation(
  actorEmail: string,
  actorPermissions: PermissionKey[],
  target: CmsUserAccess,
  patch: Partial<Pick<CmsUserAccess, 'accessLevel' | 'status' | 'grantedPermissions' | 'revokedPermissions'>>,
  allUsers: CmsUserAccess[],
  isDelete = false
): AccessMutationCheckResult {
  if (!actorPermissions.includes('users.manage')) {
    return { allowed: false, reason: 'User access management permission is required.' };
  }

  const activeSuperAdmins = allUsers.filter(
    (u) => u.status === 'active' && u.accessLevel === 'super_admin'
  );
  const targetIsActiveSuperAdmin = target.status === 'active' && target.accessLevel === 'super_admin';

  if (isDelete) {
    if (target.email.toLowerCase() === actorEmail.toLowerCase()) {
      return { allowed: false, reason: 'You cannot delete your own active admin account.' };
    }
    if (targetIsActiveSuperAdmin && activeSuperAdmins.length <= 1) {
      return { allowed: false, reason: 'At least one active Super Admin must remain.' };
    }
    return { allowed: true };
  }

  const nextLevel = patch.accessLevel ?? target.accessLevel;
  const nextStatus = patch.status ?? target.status;

  if (
    targetIsActiveSuperAdmin &&
    activeSuperAdmins.length <= 1 &&
    (nextLevel !== 'super_admin' || nextStatus !== 'active')
  ) {
    return {
      allowed: false,
      reason: 'Cannot demote or suspend the last active Super Admin account.',
    };
  }

  if (target.email.toLowerCase() === actorEmail.toLowerCase()) {
    const simulatedEffective = resolveEffectivePermissions({
      accessLevel: nextLevel,
      status: nextStatus,
      grantedPermissions: patch.grantedPermissions ?? target.grantedPermissions,
      revokedPermissions: patch.revokedPermissions ?? target.revokedPermissions,
    });
    if (!simulatedEffective.includes('users.manage')) {
      return {
        allowed: false,
        reason: 'You cannot revoke your own User Access Control permission.',
      };
    }
  }

  return { allowed: true };
}
