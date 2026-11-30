import React, { useMemo, useState } from 'react';
import {
  KeyRound,
  Plus,
  Search,
  Shield,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import {
  ACCESS_LEVEL_META,
  PERMISSION_CATALOG,
  resolveEffectivePermissions,
  type PermissionDefinition,
} from '../lib/access-control';
import type { AccessLevel, Category, CmsUserAccess, PermissionKey } from '../types/news';

interface UserAccessManagerProps {
  users: CmsUserAccess[];
  categories: Category[];
  currentUserEmail: string;
  authHeaders: () => Record<string, string>;
  onUsersUpdated: (syncedUser?: CmsUserAccess) => Promise<void>;
  onToast: (msg: string) => void;
}

const PERMISSION_GROUPS: PermissionDefinition['group'][] = [
  'Articles & Workflow',
  'Live & Broadcast',
  'Structure & Media',
  'Engagement & Revenue',
  'System & Governance',
];

const ACCESS_LEVEL_ORDER: AccessLevel[] = [
  'super_admin',
  'managing_editor',
  'desk_editor',
  'reporter',
  'moderator',
  'ad_manager',
  'custom',
];

export function UserAccessManager({
  users,
  categories,
  currentUserEmail,
  authHeaders,
  onUsersUpdated,
  onToast,
}: UserAccessManagerProps) {
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState<string>('all');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(users[0]?.id || null);
  const [creatingNew, setCreatingNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Edit draft state for selected user
  const selectedUser = useMemo(
    () => users.find((u) => u.id === selectedUserId) || null,
    [users, selectedUserId]
  );

  const [editDraft, setEditDraft] = useState<{
    name: string;
    deskTitle: string;
    accessLevel: AccessLevel;
    status: 'active' | 'suspended';
    grantedPermissions: PermissionKey[];
    revokedPermissions: PermissionKey[];
    allowedCategories: string[];
  } | null>(null);

  const [rotatePasscodeInput, setRotatePasscodeInput] = useState('');

  // Create new staff user state
  const [newForm, setNewForm] = useState({
    name: '',
    email: '',
    deskTitle: '',
    accessLevel: 'desk_editor' as AccessLevel,
    passcode: '',
    grantedPermissions: [] as PermissionKey[],
    revokedPermissions: [] as PermissionKey[],
    allowedCategories: [] as string[],
  });

  const openUserEditor = (user: CmsUserAccess) => {
    setCreatingNew(false);
    setErrorMsg(null);
    setRotatePasscodeInput('');
    setSelectedUserId(user.id);
    setEditDraft({
      name: user.name,
      deskTitle: user.deskTitle,
      accessLevel: user.accessLevel,
      status: user.status,
      grantedPermissions: [...user.grantedPermissions],
      revokedPermissions: [...user.revokedPermissions],
      allowedCategories: [...user.allowedCategories],
    });
  };

  // Sync draft when users list refreshes and a user is selected
  React.useEffect(() => {
    if (!creatingNew && selectedUser && (!editDraft || selectedUser.id !== selectedUserId)) {
      openUserEditor(selectedUser);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedUserId]);

  const activeDraft = useMemo(() => {
    if (editDraft) return editDraft;
    if (!selectedUser) return null;
    return {
      name: selectedUser.name,
      deskTitle: selectedUser.deskTitle,
      accessLevel: selectedUser.accessLevel,
      status: selectedUser.status,
      grantedPermissions: [...selectedUser.grantedPermissions],
      revokedPermissions: [...selectedUser.revokedPermissions],
      allowedCategories: [...selectedUser.allowedCategories],
    };
  }, [editDraft, selectedUser]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (levelFilter !== 'all' && u.accessLevel !== levelFilter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.deskTitle.toLowerCase().includes(q)
      );
    });
  }, [users, search, levelFilter]);

  const stats = useMemo(() => {
    const activeCount = users.filter((u) => u.status === 'active').length;
    const suspendedCount = users.length - activeCount;
    const scopedCount = users.filter((u) => u.allowedCategories.length > 0).length;
    const overrideCount = users.filter(
      (u) => u.grantedPermissions.length > 0 || u.revokedPermissions.length > 0 || u.accessLevel === 'custom'
    ).length;
    return { total: users.length, activeCount, suspendedCount, scopedCount, overrideCount };
  }, [users]);

  const togglePermissionOnTarget = (
    current: {
      accessLevel: AccessLevel;
      grantedPermissions: PermissionKey[];
      revokedPermissions: PermissionKey[];
    },
    perm: PermissionKey
  ) => {
    const baseSet = new Set(ACCESS_LEVEL_META[current.accessLevel].basePermissions);
    const granted = new Set(current.grantedPermissions);
    const revoked = new Set(current.revokedPermissions);
    const currentlyEffective = (baseSet.has(perm) && !revoked.has(perm)) || granted.has(perm);

    if (currentlyEffective) {
      // Turning OFF
      granted.delete(perm);
      if (baseSet.has(perm)) {
        revoked.add(perm);
      }
    } else {
      // Turning ON
      revoked.delete(perm);
      if (!baseSet.has(perm)) {
        granted.add(perm);
      }
    }
    return {
      grantedPermissions: Array.from(granted),
      revokedPermissions: Array.from(revoked),
    };
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser || !activeDraft) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/v1/admin/users/${selectedUser.id}`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify(activeDraft),
      });
      const body = await res.json();
      if (!res.ok) {
        setErrorMsg(body.error || 'Could not update user access level.');
        return;
      }
      onToast(`Saved access profile for ${body.data.name}.`);
      setEditDraft({
        name: body.data.name,
        deskTitle: body.data.deskTitle,
        accessLevel: body.data.accessLevel,
        status: body.data.status,
        grantedPermissions: [...body.data.grantedPermissions],
        revokedPermissions: [...body.data.revokedPermissions],
        allowedCategories: [...body.data.allowedCategories],
      });
      await onUsersUpdated(body.data);
    } catch {
      setErrorMsg('Network error while saving user access.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleUserHold = async () => {
    if (!selectedUser || !activeDraft) return;
    const nextStatus: 'active' | 'suspended' = activeDraft.status === 'active' ? 'suspended' : 'active';
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/v1/admin/users/${selectedUser.id}`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({ ...activeDraft, status: nextStatus }),
      });
      const body = await res.json();
      if (!res.ok) {
        setErrorMsg(body.error || 'Could not update staff account status.');
        return;
      }
      onToast(
        nextStatus === 'suspended'
          ? `Placed ${body.data.name} on hold (active sessions revoked).`
          : `Resumed active access for ${body.data.name}.`
      );
      setEditDraft({
        name: body.data.name,
        deskTitle: body.data.deskTitle,
        accessLevel: body.data.accessLevel,
        status: body.data.status,
        grantedPermissions: [...body.data.grantedPermissions],
        revokedPermissions: [...body.data.revokedPermissions],
        allowedCategories: [...body.data.allowedCategories],
      });
      await onUsersUpdated(body.data);
    } catch {
      setErrorMsg('Network error while updating account hold status.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/v1/admin/users', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(newForm),
      });
      const body = await res.json();
      if (!res.ok) {
        setErrorMsg(body.error || 'Failed to create staff account.');
        return;
      }
      onToast(`Created staff account for ${body.data.email}.`);
      setCreatingNew(false);
      setNewForm({
        name: '',
        email: '',
        deskTitle: '',
        accessLevel: 'desk_editor',
        passcode: '',
        grantedPermissions: [],
        revokedPermissions: [],
        allowedCategories: [],
      });
      await onUsersUpdated(body.data);
      openUserEditor(body.data);
    } catch {
      setErrorMsg('Network error while creating user.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetPasscode = async () => {
    if (!selectedUser || rotatePasscodeInput.trim().length < 8) {
      setErrorMsg('Passcode must be at least 8 characters.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/v1/admin/users/${selectedUser.id}/reset-passcode`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ passcode: rotatePasscodeInput.trim() }),
      });
      const body = await res.json();
      if (!res.ok) {
        setErrorMsg(body.error || 'Failed to set passcode.');
        return;
      }
      setRotatePasscodeInput('');
      onToast(`Passcode updated for ${selectedUser.email}. Previous sessions revoked.`);
      await onUsersUpdated(body.data);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteUser = async (user: CmsUserAccess) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/v1/admin/users/${user.id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const body = await res.json();
      if (!res.ok) {
        setErrorMsg(body.error || 'Unable to delete user.');
        return;
      }
      onToast(`Removed staff account ${user.email}.`);
      if (selectedUserId === user.id) {
        const nextUser = users.find((u) => u.id !== user.id) || null;
        setSelectedUserId(nextUser?.id || null);
        setEditDraft(null);
      }
      await onUsersUpdated();
    } finally {
      setBusy(false);
    }
  };

  const renderPermissionMatrix = (
    draft: {
      accessLevel: AccessLevel;
      grantedPermissions: PermissionKey[];
      revokedPermissions: PermissionKey[];
      status?: 'active' | 'suspended';
    },
    onToggle: (perm: PermissionKey) => void
  ) => {
    const baseSet = new Set(ACCESS_LEVEL_META[draft.accessLevel].basePermissions);
    const grantedSet = new Set(draft.grantedPermissions);
    const revokedSet = new Set(draft.revokedPermissions);

    return (
      <div className="space-y-4">
        {PERMISSION_GROUPS.map((group) => {
          const items = PERMISSION_CATALOG.filter((p) => p.group === group);
          return (
            <div key={group} className="border border-neutral-200 dark:border-neutral-800">
              <div className="px-3.5 py-2 bg-neutral-50 dark:bg-[#0B0E14] border-b border-neutral-200 dark:border-neutral-800 text-[11px] font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                {group}
              </div>
              <div className="divide-y divide-neutral-100 dark:divide-neutral-800/80">
                {items.map((perm) => {
                  const isBase = baseSet.has(perm.key);
                  const isGrantedOverride = grantedSet.has(perm.key);
                  const isRevokedOverride = revokedSet.has(perm.key);
                  const isEffective = (isBase && !isRevokedOverride) || isGrantedOverride;
                  const lockedSuperManage =
                    draft.accessLevel === 'super_admin' && perm.key === 'users.manage';

                  return (
                    <label
                      key={perm.key}
                      className="px-3.5 py-2.5 flex items-start justify-between gap-3 cursor-pointer hover:bg-neutral-50 dark:hover:bg-[#171E2E]"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={isEffective}
                          disabled={lockedSuperManage}
                          onChange={() => onToggle(perm.key)}
                          aria-label={perm.label}
                          className="mt-0.5 accent-[#b91c1c]"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                            {perm.label}
                          </p>
                          <p className="text-[11px] text-neutral-500 leading-snug">
                            {perm.description}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-data whitespace-nowrap shrink-0 mt-0.5 ${
                          isGrantedOverride
                            ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                            : isRevokedOverride
                              ? 'text-amber-700 dark:text-amber-400 font-semibold'
                              : isEffective
                                ? 'text-neutral-500'
                                : 'text-neutral-400'
                        }`}
                      >
                        {lockedSuperManage
                          ? 'LOCKED'
                          : isGrantedOverride
                            ? '+ GRANT'
                            : isRevokedOverride
                              ? '− REVOKED'
                              : isBase
                                ? 'ROLE DEFAULT'
                                : 'OFF'}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderCategoryScopePicker = (
    allowedCategories: string[],
    accessLevel: AccessLevel,
    onChange: (next: string[]) => void
  ) => {
    if (accessLevel === 'super_admin') {
      return (
        <p className="text-xs text-neutral-500">
          Super Admin accounts always have unrestricted access across all {categories.length} categories and state desks.
        </p>
      );
    }
    const isAll = allowedCategories.length === 0;
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            {isAll
              ? `Unrestricted — can work across all ${categories.length} categories.`
              : `Scoped strictly to ${allowedCategories.length} selected desk(s).`}
          </p>
          {!isAll && (
            <button
              type="button"
              onClick={() => onChange([])}
              className="text-xs font-semibold text-[#b91c1c] hover:underline"
            >
              Allow All Categories
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-44 overflow-y-auto p-2.5 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-200 dark:border-neutral-800">
          {categories.map((cat) => {
            const checked = allowedCategories.includes(cat.slug);
            return (
              <label
                key={cat.id}
                className="flex items-center gap-1.5 text-[11px] text-neutral-800 dark:text-neutral-200 cursor-pointer py-0.5"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => {
                    if (checked) {
                      onChange(allowedCategories.filter((s) => s !== cat.slug));
                    } else {
                      onChange([...allowedCategories, cat.slug]);
                    }
                  }}
                  className="accent-[#b91c1c]"
                />
                <span className="truncate">{cat.nameEn}</span>
              </label>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Editorial Staff Accounts', val: stats.total, sub: `${stats.activeCount} active` },
          { label: 'Suspended Accounts', val: stats.suspendedCount, sub: 'instant session block' },
          { label: 'Custom Permission Overrides', val: stats.overrideCount, sub: 'user-by-user grants/revokes' },
          { label: 'Desk-Scoped Accounts', val: stats.scopedCount, sub: 'category-restricted beats' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-4 space-y-1"
          >
            <p className="text-xs font-medium text-neutral-500">{kpi.label}</p>
            <p className="font-data text-2xl font-bold text-neutral-950 dark:text-white tabular-nums">
              {kpi.val}
            </p>
            <p className="text-[11px] font-data text-neutral-500">{kpi.sub}</p>
          </div>
        ))}
      </div>

      {/* Filter & Add Staff Bar */}
      <div className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[240px]">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search staff by name, email, or desk..."
              aria-label="Search editorial staff"
              className="w-full h-9 pl-8 pr-3 text-xs bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
            />
          </div>
          <select
            aria-label="Filter by access level"
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            className="h-9 px-3 text-xs bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
          >
            <option value="all">All Access Levels</option>
            {ACCESS_LEVEL_ORDER.map((lvl) => (
              <option key={lvl} value={lvl}>
                {ACCESS_LEVEL_META[lvl].label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => {
            setCreatingNew(true);
            setErrorMsg(null);
          }}
          className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b] transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Staff User</span>
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300 flex items-center justify-between"
        >
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} aria-label="Dismiss error">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Split Workspace: Staff Directory (Left) + Individual Access Editor (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: User-by-User Directory */}
        <div className="xl:col-span-5 bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800">
          <div className="px-4 py-3 bg-neutral-50 dark:bg-[#0B0E14] text-xs font-bold flex items-center justify-between">
            <span>Staff Directory ({filteredUsers.length})</span>
            <span className="font-data text-[11px] font-normal text-neutral-500">Click user to configure</span>
          </div>

          {filteredUsers.length === 0 ? (
            <div className="p-6 text-xs text-neutral-500">No staff accounts match your filter.</div>
          ) : (
            filteredUsers.map((user) => {
              const effPerms = resolveEffectivePermissions(user);
              const isSelected = !creatingNew && selectedUserId === user.id;
              const overrideTotal = user.grantedPermissions.length + user.revokedPermissions.length;

              return (
                <button
                  key={user.id}
                  type="button"
                  onClick={() => openUserEditor(user)}
                  className={`w-full text-left p-4 transition-colors block ${
                    isSelected
                      ? 'bg-red-50/70 dark:bg-red-950/20 border-l-2 border-l-[#b91c1c]'
                      : 'hover:bg-neutral-50 dark:hover:bg-[#171E2E]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-neutral-950 dark:text-white truncate">
                        {user.name}
                        {user.email.toLowerCase() === currentUserEmail.toLowerCase() && (
                          <span className="ml-1.5 text-[10px] font-data text-neutral-500">(You)</span>
                        )}
                      </p>
                      <p className="text-xs font-data text-neutral-500 truncate">{user.email}</p>
                      <p className="text-[11px] text-neutral-500 mt-0.5 truncate">{user.deskTitle}</p>
                    </div>
                    <span
                      className={`text-[10px] font-data font-bold uppercase whitespace-nowrap shrink-0 ${
                        user.status === 'active'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {user.status === 'active' ? 'ACTIVE' : 'ON HOLD'}
                    </span>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-neutral-600 dark:text-neutral-400">
                    <span className="font-semibold text-neutral-900 dark:text-neutral-200">
                      {ACCESS_LEVEL_META[user.accessLevel].shortLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-data">{effPerms.length}/16 perms</span>
                    {overrideTotal > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-data text-[#b91c1c] dark:text-red-400">
                          {overrideTotal} custom override{overrideTotal > 1 ? 's' : ''}
                        </span>
                      </>
                    )}
                    {user.allowedCategories.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-data">
                          {user.allowedCategories.length} desk{user.allowedCategories.length > 1 ? 's' : ''}
                        </span>
                      </>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Right: Create New User Form OR Per-User Access Editor */}
        <div className="xl:col-span-7 bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-6">
          {creatingNew ? (
            <form onSubmit={handleCreateUser} className="space-y-5">
              <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
                <div>
                  <h2 className="font-editorial text-xl font-bold">Provision New Staff Account</h2>
                  <p className="text-xs text-neutral-500">
                    Assign a base access level, fine-tune individual permissions, and optionally restrict category desks.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCreatingNew(false)}
                  className="text-xs font-semibold text-neutral-500 hover:text-neutral-900"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <label htmlFor="new-staff-name" className="block font-semibold mb-1">
                    Full Name *
                  </label>
                  <input
                    id="new-staff-name"
                    required
                    value={newForm.name}
                    onChange={(e) => setNewForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="e.g. Neha Chaturvedi"
                    className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                  />
                </div>
                <div>
                  <label htmlFor="new-staff-email" className="block font-semibold mb-1">
                    Staff Email (Login ID) *
                  </label>
                  <input
                    id="new-staff-email"
                    type="email"
                    required
                    value={newForm.email}
                    onChange={(e) => setNewForm((p) => ({ ...p, email: e.target.value }))}
                    placeholder="neha.patna@livenow24x7.com"
                    className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                  />
                </div>
                <div>
                  <label htmlFor="new-staff-desk" className="block font-semibold mb-1">
                    Desk / Bureau Title
                  </label>
                  <input
                    id="new-staff-desk"
                    value={newForm.deskTitle}
                    onChange={(e) => setNewForm((p) => ({ ...p, deskTitle: e.target.value }))}
                    placeholder="e.g. Bihar State Desk Editor"
                    className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                  />
                </div>
                <div>
                  <label htmlFor="new-staff-passcode" className="block font-semibold mb-1">
                    Initial CMS Passcode (min 8 chars) *
                  </label>
                  <input
                    id="new-staff-passcode"
                    type="password"
                    required
                    minLength={8}
                    value={newForm.passcode}
                    onChange={(e) => setNewForm((p) => ({ ...p, passcode: e.target.value }))}
                    placeholder="••••••••••••"
                    className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                  />
                </div>
              </div>

              <div className="space-y-1.5 text-xs">
                <label htmlFor="new-staff-level" className="block font-semibold">
                  Base Access Level Preset
                </label>
                <select
                  id="new-staff-level"
                  value={newForm.accessLevel}
                  onChange={(e) =>
                    setNewForm((p) => ({
                      ...p,
                      accessLevel: e.target.value as AccessLevel,
                      grantedPermissions: [],
                      revokedPermissions: [],
                    }))
                  }
                  className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                >
                  {ACCESS_LEVEL_ORDER.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {ACCESS_LEVEL_META[lvl].label} — {ACCESS_LEVEL_META[lvl].description}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                  Per-User Permission Overrides ({resolveEffectivePermissions({ ...newForm, status: 'active' }).length}/16 active)
                </h3>
                {renderPermissionMatrix(newForm, (perm) => {
                  const next = togglePermissionOnTarget(newForm, perm);
                  setNewForm((p) => ({ ...p, ...next }));
                })}
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                  Category / State Desk Scope
                </h3>
                {renderCategoryScopePicker(newForm.allowedCategories, newForm.accessLevel, (cats) =>
                  setNewForm((p) => ({ ...p, allowedCategories: cats }))
                )}
              </div>

              <div className="pt-2 flex items-center gap-3">
                <button
                  type="submit"
                  disabled={busy}
                  className="h-10 px-6 text-xs font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b] disabled:opacity-60"
                >
                  {busy ? 'Creating Account...' : 'Create Staff Account'}
                </button>
              </div>
            </form>
          ) : selectedUser && activeDraft ? (
            <div className="space-y-6">
              <form onSubmit={handleSaveUser} className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#b91c1c] uppercase tracking-wider">
                      <Shield className="w-3.5 h-3.5" />
                      <span>Individual Access Policy</span>
                    </div>
                    <h2 className="font-editorial text-xl font-bold mt-1">{selectedUser.name}</h2>
                    <p className="text-xs font-data text-neutral-500">
                      {selectedUser.email}
                      {selectedUser.lastLoginAt
                        ? ` · Last login ${new Date(selectedUser.lastLoginAt).toLocaleString()}`
                        : ' · Never logged in'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleToggleUserHold}
                      className={`h-8 px-3 inline-flex items-center gap-1.5 text-xs font-semibold border transition-colors disabled:opacity-60 ${
                        activeDraft.status === 'active'
                          ? 'border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100/80'
                          : 'border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/30 hover:bg-emerald-100/80'
                      }`}
                    >
                      {activeDraft.status === 'active' ? (
                        <>
                          <UserX className="w-3.5 h-3.5" />
                          <span>Hold</span>
                        </>
                      ) : (
                        <>
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Resume</span>
                        </>
                      )}
                    </button>

                    {selectedUser.email.toLowerCase() !== currentUserEmail.toLowerCase() && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDeleteUser(selectedUser)}
                        aria-label={`Delete ${selectedUser.name}`}
                        className="h-8 px-2.5 inline-flex items-center gap-1 text-xs font-semibold text-red-600 border border-neutral-200 dark:border-neutral-700 hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label htmlFor="edit-staff-name" className="block font-semibold mb-1">
                      Staff Name
                    </label>
                    <input
                      id="edit-staff-name"
                      required
                      value={activeDraft.name}
                      onChange={(e) => setEditDraft({ ...activeDraft, name: e.target.value })}
                      className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-staff-desk" className="block font-semibold mb-1">
                      Desk / Bureau Role
                    </label>
                    <input
                      id="edit-staff-desk"
                      value={activeDraft.deskTitle}
                      onChange={(e) => setEditDraft({ ...activeDraft, deskTitle: e.target.value })}
                      className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                    />
                  </div>
                </div>

                <div className="space-y-1.5 text-xs">
                  <label htmlFor="edit-staff-level" className="block font-semibold">
                    Base Access Level Preset
                  </label>
                  <select
                    id="edit-staff-level"
                    value={activeDraft.accessLevel}
                    onChange={(e) =>
                      setEditDraft({
                        ...activeDraft,
                        accessLevel: e.target.value as AccessLevel,
                        grantedPermissions: [],
                        revokedPermissions: [],
                      })
                    }
                    className="w-full h-9 px-3 bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                  >
                    {ACCESS_LEVEL_ORDER.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {ACCESS_LEVEL_META[lvl].label} — {ACCESS_LEVEL_META[lvl].description}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                      Granular Per-User Permissions ({resolveEffectivePermissions(activeDraft).length}/16 effective)
                    </h3>
                    {(activeDraft.grantedPermissions.length > 0 || activeDraft.revokedPermissions.length > 0) && (
                      <button
                        type="button"
                        onClick={() =>
                          setEditDraft({
                            ...activeDraft,
                            grantedPermissions: [],
                            revokedPermissions: [],
                          })
                        }
                        className="text-[11px] font-semibold text-[#b91c1c] hover:underline"
                      >
                        Reset Overrides to Base Role
                      </button>
                    )}
                  </div>
                  {renderPermissionMatrix(activeDraft, (perm) => {
                    const next = togglePermissionOnTarget(activeDraft, perm);
                    setEditDraft({ ...activeDraft, ...next });
                  })}
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                    Category & Regional Desk Restrictions
                  </h3>
                  {renderCategoryScopePicker(
                    activeDraft.allowedCategories,
                    activeDraft.accessLevel,
                    (cats) => setEditDraft({ ...activeDraft, allowedCategories: cats })
                  )}
                </div>

                <div className="pt-2 flex items-center gap-3">
                  <button
                    type="submit"
                    disabled={busy}
                    className="h-10 px-6 text-xs font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b] disabled:opacity-60"
                  >
                    {busy ? 'Updating Policy...' : 'Update User Access'}
                  </button>
                </div>
              </form>

              {/* Passcode Setup / Rotation Box */}
              <div className="pt-5 border-t border-neutral-200 dark:border-neutral-800 space-y-2.5 text-xs">
                <h3 className="font-bold flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-[#b91c1c]" />
                  <span>
                    {selectedUser.hasPasscode
                      ? 'Rotate Individual CMS Passcode'
                      : 'Set Individual CMS Passcode (Required to Sign In)'}
                  </span>
                </h3>
                <p className="text-[11px] text-neutral-500">
                  Hashed server-side with scrypt. Rotating a passcode immediately invalidates any active session tokens for this user.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="password"
                    minLength={8}
                    value={rotatePasscodeInput}
                    onChange={(e) => setRotatePasscodeInput(e.target.value)}
                    placeholder="New passcode (min 8 chars)"
                    aria-label="New passcode for selected user"
                    className="h-9 px-3 flex-1 min-w-[200px] bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-300 dark:border-neutral-700"
                  />
                  <button
                    type="button"
                    disabled={busy || rotatePasscodeInput.trim().length < 8}
                    onClick={handleResetPasscode}
                    className="h-9 px-4 font-semibold border border-neutral-300 dark:border-neutral-700 hover:border-[#b91c1c] disabled:opacity-50"
                  >
                    Set Passcode
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-xs text-neutral-500">Select a staff user to configure their access level.</div>
          )}
        </div>
      </div>
    </div>
  );
}
