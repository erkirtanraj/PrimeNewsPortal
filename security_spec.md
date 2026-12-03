# Livenow24x7.com — Security & Data Invariant Specification

## Core Security Invariants
1. **Default Deny**: Any unmatched Firestore path is denied (`allow read, write: if false`).
2. **Explicit Trusted Admin Provisioning**: Admin identity requires `request.auth != null && request.auth.token.email_verified == true` AND an active document at `/admins/{uid}` (`exists(...) && get(...).data.active != false`). No hardcoded personal administrator email exists in rules or frontend code.
3. **Reader & PII Isolation**:
   - `/users/{userId}`, `/users/{userId}/private/{docId}`, and `/users/{userId}/bookmarks/{bookmarkId}` are accessible ONLY to the verified owner (`isOwner(userId)`) or an active admin (`isAdmin()`). No blanket `isSignedIn()` reads.
4. **Draft, Held & Inactive Content Isolation**:
   - `/articles/{articleId}` exposes public reads ONLY when `status == 'published'`.
   - `/live_events/{eventId}` hides `status == 'on_hold'`; `/live_events/{eventId}/updates/{updateId}` hides `onHold == true`.
   - `/categories/{categoryId}`, `/videos/{videoId}`, and `/breaking_news/{itemId}` hide `active == false` from public reads.
5. **Direct Advertiser Isolation & Approval Gate**:
   - `/advertisers/{advertiserId}` contains business contact PII and is readable/writable ONLY by `existing().ownerUid == request.auth.uid` (verified) or `isAdmin()`.
   - `/ad_campaigns/{campaignId}` allows verified owners to create requests ONLY with `approvalStatus == 'pending' && campaignStatus == 'pending_approval'`. Owners can NEVER self-approve, activate, change `advertiserId`/`ownerUid`, or inject custom JS/HTML.
   - `/ad_reports/{reportId}` and `/ad_invoices/{invoiceId}` are strictly scoped to `existing().ownerUid == request.auth.uid` or `isAdmin()`, and writable ONLY by `isAdmin()`.
6. **Public Ad Delivery Gate**:
   - `/advertisements/{adId}` exposes public `get`/`list` ONLY when `active == true && approvalStatus == 'approved'`.
   - `/ad_placements/{placementId}` and `/ad_settings/{docId}` are publicly readable and strictly admin-writable.
7. **Immutable Audit & Event Logs**:
   - `/ad_events/{eventId}` and `/activity_logs/{logId}` unconditionally deny `update` and `delete` (`allow update, delete: if false;`), even for admins.
8. **Anti-Update-Gap & Whitelist Discipline**:
   - Every `create` and `update` invokes its dedicated `isValid*()` schema validator with `.keys().hasAll(...)` and `.keys().hasOnly(...)`, path ID regex validation (`isValidId()`), immutability checks on `createdAt`/`ownerUid`/`advertiserId`, and bounded `±1` reaction deltas on comment `likes`/`dislikes`.

## Red Team Attack Payloads (Verified in `firestore.rules.emulator.test.ts`)
1. **Anonymous Draft / Held / Inactive Read**: Anonymous client reads draft article, `on_hold` article/event/update, or `active: false` category/video/breaking/ad -> DENIED.
2. **Hardcoded Email / Unverified / Disabled Admin Bypass**: Verified user with formerly hardcoded email, unverified email matching an admin, or `admins/{uid}` with `active: false` attempts admin read/write -> DENIED.
3. **Staff & Admin Escalation**: Non-admin user attempts to write `/admins/{uid}` or `/staff_access/{id}` -> DENIED.
4. **Cross-User Profile, Private Data & Bookmark Hijack**: User B attempts to read or mutate User A's `/users/{uid}`, `/users/{uid}/private/info`, or `/users/{uid}/bookmarks/{id}` -> DENIED.
5. **Advertiser Self-Approval & Cross-Advertiser Hijack**: Advertiser A self-approves a campaign, or Advertiser B reads/mutates Advertiser A's `/advertisers/{id}` or `/ad_campaigns/{id}` -> DENIED.
6. **Comment Defacement & Reaction Inflation**: Non-owner edits comment content, owner tampers with moderation `status`, or voter jumps `likes` by `+9999` -> DENIED.
7. **Immutable Log Tampering**: Even a verified active super-admin attempts `update` or `delete` on `/activity_logs/{id}` or `/ad_events/{id}` -> DENIED.
