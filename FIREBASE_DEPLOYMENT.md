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

## 2. Deploying to Firebase

This repository includes `.firebaserc`, `firebase.json` (mapped to the named Firestore database `ai-studio-primenewsportal-c8444e03-a12f-475e-ae84-052457a227a5`), and `apphosting.yaml`.

### Option A: Full-Stack Deployment via Firebase App Hosting (Recommended)
Because **Samachar Setu** runs an Express API backend (`/api/v1/*`, CMS persistence, SSE live stream, XML sitemaps) alongside the React frontend, **Firebase App Hosting** is the recommended Firebase hosting option:

1. Push this repository to GitHub.
2. Open [Firebase Console](https://console.firebase.google.com/project/gen-lang-client-0014462917/apphosting) -> **Build -> App Hosting -> Create backend**.
3. Connect your GitHub repository and select your deployment branch.
4. Set the required production environment variables/secrets (`APP_URL`, `SESSION_SECRET`, `ADMIN_PASSCODE`, and optional `CRON_SECRET`) in **App Hosting -> Settings -> Environment & Secrets** (see `apphosting.yaml` and `PRODUCTION_ENVIRONMENT.md`).
5. Firebase App Hosting automatically runs `npm run build` and starts the production server with `npm start` (`node server.js`).

### Option B: Deploy Firestore Rules & Static Frontend via Firebase CLI
To deploy Firestore security rules and/or the static Vite build (`dist/`) from your local terminal:

```bash
# 1. Validate rules syntax & security invariants
npx eslint firestore.rules
npx tsx --test firestore.rules.test.ts

# 2. Build production bundle
npm run build

# 3. Authenticate and deploy to Firebase project gen-lang-client-0014462917
npx firebase-tools login
npx firebase-tools deploy --only firestore:rules
npx firebase-tools deploy --only hosting,firestore:rules
```

> **Note:** Static Firebase Hosting serves the React SPA (`dist/`) and Firestore rules only. For live `/api/v1/*` routes and Server-Sent Events, use **Firebase App Hosting** (Option A) or host the Express backend on Cloud Run / cPanel and point API requests to it.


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
