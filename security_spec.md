# Samachar Setu — Security & Data Invariant Specification (AMS Upgrade)

## Core Security Invariants
1. **Default Deny**: Any unmatched path is denied (`allow read, write: if false`).
2. **Verified Admin Governance**: Admin identity requires `request.auth != null && request.auth.token.email_verified == true` AND either bootstrapped email (`akinfotekind@gmail.com`) or membership in `/admins/{uid}`.
3. **Direct Advertiser Isolation**:
   - `/advertisers/{advertiserId}` contains business contact PII (email, phone, GST) and is readable/writable ONLY by `existing().ownerUid == request.auth.uid` (verified) or `isAdmin()`. No public list.
   - `/ad_campaigns/{campaignId}` allows verified owners to create requests ONLY with `approvalStatus == 'pending' && campaignStatus == 'pending_approval'`. Owners can NEVER self-approve, activate, change `advertiserId`/`ownerUid`, or inject custom JS/HTML.
   - `/ad_reports/{reportId}` and `/ad_invoices/{invoiceId}` are strictly scoped to `existing().ownerUid == request.auth.uid` or `isAdmin()`, and writable ONLY by `isAdmin()`.
4. **Public Ad Delivery Gate**:
   - `/advertisements/{adId}` exposes public `get`/`list` ONLY when `active == true && approvalStatus == 'approved'`. Draft, pending, paused, rejected, expired, and archived campaigns remain admin-only.
   - `/ad_placements/{placementId}` and `/ad_settings/{docId}` (non-secret publisher/network/consent config) are publicly readable and strictly admin-writable.
5. **Immutable Real-Event Analytics**:
   - `/ad_events/{eventId}` is append-only (validated `type in ['impression', 'click']`, bounded string lengths, no raw IP/email PII). `update` and `delete` are unconditionally denied (`if false`). Reads are admin-only.
6. **Anti-Update-Gap & Whitelist Discipline**:
   - Every `create` and `update` invokes its dedicated `isValid*()` schema validator with `.keys().hasAll(...)` and `.keys().hasOnly(...)`, plus immutability assertions on `createdAt`, `ownerUid`, and `advertiserId`.

## Red Team Attack Payloads (Must All Be Denied)
1. **Advertiser Self-Approval**: Authenticated advertiser attempts to create `/ad_campaigns/c1` with `approvalStatus: 'approved'` or `campaignStatus: 'active'` -> DENIED.
2. **Cross-Advertiser Hijack**: Advertiser A attempts to `get` or `update` Advertiser B's `/advertisers/{id}`, `/ad_campaigns/{id}`, or `/ad_invoices/{id}` -> DENIED.
3. **Advertiser PII Scraping**: Anonymous or unrelated signed-in user attempts `list` on `/advertisers` -> DENIED.
4. **Shadow Field Injection**: Client attempts to inject `isAdmin: true` or `customScript: '<script>'` into `/ad_campaigns` or `/advertisements` -> DENIED by `hasOnly(...)`.
5. **Event Tampering**: Client attempts to `update` or `delete` `/ad_events/{id}` to inflate impressions or erase fraud records -> DENIED (`allow update, delete: if false`).
6. **Settings Tampering**: Non-admin user attempts to modify `/ad_settings/global` (e.g., swapping `adsensePublisherId`) -> DENIED.
