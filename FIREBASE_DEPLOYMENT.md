# Firebase & Firestore Production Deployment Guide

**Samachar Setu (समाचार सेतु)** uses Firebase Authentication and Cloud Firestore alongside its Express API backend. Follow these steps when moving the portal to a live production domain on cPanel.

---

## 1. Authorized Domains (Required for Login)

Firebase Authentication blocks sign-in popups and redirects from unlisted domains.

1. Open [Firebase Console](https://console.firebase.google.com/) and select your project.
2. Navigate to **Authentication -> Settings -> Authorized domains**.
3. Click **Add domain** and add:
   - `yourdomain.com`
   - `www.yourdomain.com`
   - Any staging subdomain (e.g. `staging.yourdomain.com`)
4. Verify your sign-in providers (**Google** and/or **Email/Password**) are enabled under **Authentication -> Sign-in method**.

---

## 2. Deploying Firestore Security Rules

The repository maintains a synchronized schema blueprint (`firebase-blueprint.json`) and security ruleset (`firestore.rules`).

### Pre-deployment Checks
Run locally before deploying rules:
```bash
# Validate rules syntax & security invariants
npx eslint firestore.rules

# Run automated rules & schema verification suite
npx tsx --test firestore.rules.test.ts
```

### Deploy via Firebase CLI
If deploying outside AI Studio using the Firebase CLI:
```bash
npm install -g firebase-tools
firebase login
firebase use <your-firebase-project-id>
firebase deploy --only firestore:rules
```

> **Named Database Note:** If using a named Firestore database (configured in `firebase-applet-config.json` under `firestoreDatabaseId`), verify `firebase.json` maps `firestore.database` to that exact database ID before running `firebase deploy`.

---

## 3. Security Rules Summary

Key invariants enforced in `firestore.rules`:
- **Default Deny:** `match /{document=**} { allow read, write: if false; }` prevents accidental exposure of any unconfigured collection.
- **Verified Admin Bootstrapping:** Admin checks require `request.auth.token.email_verified == true`, preventing unverified email spoofing.
- **Draft & Moderation Isolation:** Unpublished articles (`draft`, `in_review`, `scheduled`, `on_hold`, `archived`), inactive ads, unapproved campaigns, and unapproved comments are unreadable by the public.
- **Strict PII Isolation:** `/users/{userId}`, `/users/{userId}/private/{docId}`, `/users/{userId}/bookmarks/{bookmarkId}`, `/advertisers/{advertiserId}`, `/ad_campaigns/{campaignId}`, `/ad_reports/{reportId}`, and `/ad_invoices/{invoiceId}` are strictly restricted to the owning verified user or an admin.
- **Self-Service Campaign Guard:** Direct advertisers can only create campaigns in `approvalStatus: 'pending'` and `campaignStatus: 'pending_approval'`; only admins can approve or activate campaigns.
- **Immutable Audit & Event Logs:** `/activity_logs` and `/ad_events` deny all `update` and `delete` operations.
- **Staff Access Control:** `/staff_access` prevents self-escalation; only admins can create, update, or delete staff access records.

---

## 4. Production Verification Checklist

- [ ] Custom domain added to Firebase Authentication -> Authorized Domains.
- [ ] `firestore.rules` deployed and active in Firebase Console -> Firestore -> Rules.
- [ ] Admin sign-in verified with a verified email account.
- [ ] Unauthenticated read of a draft article returns `permission-denied`.
- [ ] Unauthenticated read of another user's `/users/{uid}/private` document returns `permission-denied`.
- [ ] Reader bookmark creation and comment submission work while signed in.
- [ ] Backup/export policy enabled in Google Cloud Console for Firestore production data.
