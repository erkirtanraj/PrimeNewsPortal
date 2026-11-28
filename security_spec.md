# Firestore Security Specification — Samachar Setu News Portal

## 1. Data Invariants
1. **Default Deny**: All unspecified Firestore paths are denied by a top-level catch-all rule.
2. **Editorial Publishing Separation**: Unpublished articles (`draft`, `in_review`, `approved`, `scheduled`, `archived`) are strictly unreadable by anonymous or non-admin users. Only `status == 'published'` articles are publicly readable.
3. **Admin Identity Verification**: Bootstrapped admin (`akinfotekind@gmail.com`) MUST have `request.auth.token.email_verified == true`. Secondary admins require an explicit document in `/admins/{uid}` created only by an existing admin.
4. **PII Isolation**: User profiles (`/users/{userId}`), private info (`/users/{userId}/private/{docId}`), and bookmarks (`/users/{userId}/bookmarks/{bookmarkId}`) are strictly restricted to `isOwner(userId)` or `isAdmin()`. No blanket signed-in reads exist.
5. **Comment Integrity**: Authenticated verified readers may only create comments where `userId == request.auth.uid`, `status == 'approved'` or `'pending'` (never spoofing another user), `likes == 0`, `dislikes == 0`, and `articleId` exists in `/articles/{articleId}`. Comment updates by non-admins are strictly restricted to liking/reporting or author content edits with `affectedKeys().hasOnly(...)` and immutable `userId`/`articleId`/`createdAt`.
6. **Master Gate on Subcollections**: `/live_events/{eventId}/updates/{updateId}` validates parent existence via `exists(/databases/$(database)/documents/live_events/$(eventId))` and prevents updates when parent `status == 'completed'` unless performed by an admin.
7. **Path ID & Size Bounds**: Every single-document operation validates `isValidId(id)` (`<= 128` chars, `^[a-zA-Z0-9_\-]+$`) and every string/array field enforces strict `.size()` upper bounds.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unverified Admin Email Spoof**: User with `email: "akinfotekind@gmail.com"` and `email_verified: false` tries to write `/articles/hack-1` -> DENIED.
2. **Self-Assigned Admin Escalation**: Regular user writes `/admins/{uid}` -> DENIED.
3. **Shadow Field Injection on Comment**: Reader creates comment with extra ghost field `isAdmin: true` -> DENIED (`keys().hasOnly(...)`).
4. **Comment Identity Spoofing**: Reader A creates comment with `userId: "victim_uid"` -> DENIED.
5. **Orphan Comment Injection**: Reader creates comment with nonexistent `articleId: "fake-999"` -> DENIED (`exists()`).
6. **Draft Article Scraping**: Anonymous or regular reader attempts `get` or `list` on `/articles` with `status == 'draft'` -> DENIED.
7. **PII Blanket Read**: Reader A attempts `get` on `/users/readerB/private/info` -> DENIED.
8. **Resource Poisoning via Oversized ID**: Attacker tries to create `/comments/<200-char-id>` -> DENIED (`isValidId`).
9. **Value Poisoning on Update**: Reader tries to update comment `content` with a 50KB string or boolean -> DENIED (`isValidComment` wraps update).
10. **Immutable Field Tampering**: Reader tries to modify `createdAt` or `userId` on their own comment -> DENIED.
11. **Non-Admin Site Settings Hijack**: Reader tries to modify `/site_settings/global` -> DENIED.
12. **Activity Log Tampering**: Non-admin tries to read or delete `/activity_logs/{id}` -> DENIED.
