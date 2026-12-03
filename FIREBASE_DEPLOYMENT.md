# Firebase & Firestore Production Deployment Guide

**Livenow24x7.com** uses Firebase Authentication and Cloud Firestore alongside its hardened Express API backend. Follow these steps when moving the portal to a live production domain on cPanel or Firebase App Hosting.

---

## 1. Authorized Domains (Required for Login)

Firebase Authentication blocks sign-in popups and redirects from unlisted domains.

1. Open [Firebase Console](https://console.firebase.google.com/) and select your project (`gen-lang-client-0014462917`).
2. Navigate to **Authentication -> Settings -> Authorized domains**.
3. Click **Add domain** and add:
   - `livenow24x7.com`
   - `www.livenow24x7.com`
   - Any staging subdomain (e.g. `staging.livenow24x7.com`)
4. Verify your sign-in providers (**Google** and/or **Email/Password**) are enabled under **Authentication -> Sign-in method**.

---

## 2. Explicit Trusted Administrator Provisioning (Mandatory)

Hardcoded personal administrator emails have been **removed** from `firestore.rules` and `src/lib/firebase.ts`. Admin access in Firestore is controlled exclusively by explicit documents in the `/admins/{uid}` collection.

To provision your first production administrator:
1. Sign in once on the site with your verified Google account and copy your Firebase Auth **User UID** from **Firebase Console -> Authentication -> Users**.
2. Open **Firebase Console -> Firestore Database** (`ai-studio-primenewsportal-c8444e03-a12f-475e-ae84-052457a227a5`).
3. Create collection `admins` and add a document whose **Document ID equals your exact Firebase Auth UID** with the following fields:
   ```json
   {
     "uid": "<YOUR_FIREBASE_AUTH_UID>",
     "email": "editorial@livenow24x7.com",
     "displayName": "Chief Editor",
     "role": "super_admin",
     "active": true,
     "provisionedAt": "2026-06-01T00:00:00.000Z",
     "provisionedBy": "console-bootstrap"
   }
   ```
4. To immediately revoke a Firestore administrator, set `active: false` on their `/admins/{uid}` document (or delete the document).

---

## 3. Deploying to Firebase

This repository includes `.firebaserc`, `firebase.json` (mapped to named Firestore database `ai-studio-primenewsportal-c8444e03-a12f-475e-ae84-052457a227a5` + local Firestore emulator config), and `apphosting.yaml`.

### Option A: Full-Stack Deployment via Firebase App Hosting
Because **Livenow24x7.com** runs an Express API backend (`/api/v1/*`, CMS persistence, SSE live stream, XML sitemaps) alongside the React frontend:
1. Open [Firebase Console](https://console.firebase.google.com/project/gen-lang-client-0014462917/apphosting) -> **Build -> App Hosting -> Create backend**.
2. Connect your GitHub repository and select your deployment branch.
3. Keep `maxInstances: 1` in `apphosting.yaml` while using local JSON persistence (migrate to Firestore/Cloud SQL + Redis before scaling to multiple instances).
4. Configure `APP_URL`, `SESSION_SECRET`, `ADMIN_PASSCODE`, `CRON_SECRET`, and `PROXY_MODE` in **App Hosting -> Settings -> Environment & Secrets**.

### Option B: Validate & Deploy Firestore Rules via Firebase CLI
```bash
# 1. Static lint & structural tests
npx eslint firestore.rules
npx tsx --test firestore.rules.test.ts

# 2. Real Firestore Emulator unit tests (requires Java JDK 21+ and firebase-tools)
npm run test:firestore-emulator

# 3. Deploy rules to Firebase project gen-lang-client-0014462917
npx firebase-tools login
npx firebase-tools deploy --only firestore:rules
```

---

## 4. Security Rules Summary

Key invariants enforced in `firestore.rules`:
- **Default Deny:** `match /{document=**} { allow read, write: if false; }` prevents accidental exposure of any unconfigured collection.
- **Explicit Provisioned Admins:** `isAdmin()` requires `request.auth.token.email_verified == true`, an existing `/admins/$(request.auth.uid)` document, and `active != false`. No hardcoded email backdoors exist.
- **Draft, Held & Inactive Isolation:** Unpublished articles (`draft`, `in_review`, `scheduled`, `on_hold`, `archived`), held live events/updates, inactive categories/videos/breaking news, unapproved ads, and unapproved comments are unreadable publicly.
- **Strict PII & Ownership Isolation:** `/users/{userId}`, `/users/{userId}/private/{docId}`, `/users/{userId}/bookmarks/{bookmarkId}`, `/advertisers/{advertiserId}`, `/ad_campaigns/{campaignId}`, `/ad_reports/{reportId}`, and `/ad_invoices/{invoiceId}` are strictly restricted to the owning verified user or an active admin.
- **Self-Service Campaign Guard:** Direct advertisers can only create campaigns in `approvalStatus: 'pending'` and `campaignStatus: 'pending_approval'`; only active admins can approve or activate campaigns.
- **Bounded Comment Reactions & Ownership:** Only comment owners can edit `content`; non-owner reaction updates are bounded to `±1` per update on `likes`/`dislikes` only.
- **Immutable Audit & Event Logs:** `/activity_logs` and `/ad_events` deny all `update` and `delete` operations even for admins.
- **Staff & Admin Escalation Prevention:** `/staff_access` and `/admins` forbid non-admin writes and prevent self-deletion of the acting admin.

---

## 5. Production Verification Checklist

- [ ] `livenow24x7.com` and `www.livenow24x7.com` added to Firebase Authentication -> Authorized Domains.
- [ ] First administrator provisioned in `/admins/{uid}` with `active: true`.
- [ ] `firestore.rules` validated with `npx eslint firestore.rules` and `npm run test:firestore-emulator`.
- [ ] Latest `firestore.rules` deployed to Firebase project `gen-lang-client-0014462917`.
- [ ] Backup/export policy enabled in Google Cloud Console for Firestore production data.
