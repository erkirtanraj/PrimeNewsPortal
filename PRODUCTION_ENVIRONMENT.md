# Production Environment Configuration

All runtime environment variables for **Samachar Setu (समाचार सेतु)** are validated centrally in `server/env.ts` at startup. In `NODE_ENV=production`, the server fails fast with clear actionable error messages if required security variables are missing or weak.

---

## 1. Generating Strong Secrets

Run these commands locally (or in cPanel Terminal) to generate cryptographically secure secrets:

```bash
# SESSION_SECRET (64 hex chars, 256-bit entropy)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# CRON_SECRET (32+ hex chars)
node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"

# ADMIN_PASSCODE (strong passphrase, minimum 10 chars)
node -e "console.log(require('crypto').randomBytes(18).toString('base64url'))"
```

> **Security Rule:** Never commit `.env` or real secrets to Git. Set them in **cPanel -> Setup Node.js App -> Environment Variables**, or in a `chmod 600` `.env` file outside `public_html`.

---

## 2. Backend Runtime Variables

| Variable | Required in Production | Default | Description |
|---|---|---|---|
| `NODE_ENV` | **Yes** | `development` | Must be `production` on cPanel. Enables secure cookies, strict validation, HSTS, and disables dev-only endpoints. |
| `APP_URL` | **Yes** | `http://localhost:3000` | Public HTTPS canonical URL (e.g. `https://samacharsetu.in`). Used for CORS default origin, sitemaps, `robots.txt`, and canonicals. |
| `SESSION_SECRET` | **Yes** | *(dev fallback)* | Signing/hashing secret for editorial & advertiser sessions. Minimum 32 characters in production. |
| `ADMIN_PASSCODE` | **Yes** | *(dev fallback)* | Newsroom CMS passcode for initial/emergency super-admin login. Minimum 10 characters in production. |
| `CRON_SECRET` | **Recommended** | *(optional)* | Secret token required in `X-Cron-Secret` header for `POST /api/v1/cron/publish-scheduled`. Minimum 16 characters if set. |
| `PORT` | Managed by cPanel | `3000` | Listening port. Leave unset on Passenger unless your host requires an explicit port. |
| `HOST` | No | `0.0.0.0` | Network interface bind address. Never hardcode `127.0.0.1` unless instructed by your host. |
| `DATA_DIR` | **Strongly Recommended** | `./data` | Absolute path outside the repo & `public_html` (e.g. `/home/<user>/samachar-setu-data`) for persistent `cms-store.json` and `ams-store.json`. |
| `CORS_ORIGINS` | Optional | Derived from `APP_URL` | Comma-separated allowlist of origins (e.g. `https://samacharsetu.in,https://www.samacharsetu.in`). |
| `TRUST_PROXY` | Recommended (`1`) | `1` in prod | Express `trust proxy` depth (`1` for cPanel Apache/Nginx/Passenger, `2` if also behind Cloudflare). |
| `REQUEST_TIMEOUT_MS` | Optional | `30000` | Per-request timeout in milliseconds (SSE endpoints are exempted). |
| `RATE_LIMIT_WINDOW_MS` | Optional | `60000` | Sliding rate-limit window duration in milliseconds. |
| `RATE_LIMIT_MAX` | Optional | `240` | Maximum API requests per IP per window. |
| `ADSENSE_PUBLISHER_ID` | Optional | `""` | Google AdSense Publisher ID (`ca-pub-...`) exposed to the AMS runtime config. |
| `GAM_NETWORK_CODE` | Optional | `""` | Google Ad Manager network code (e.g. `/12345678/samacharsetu`). |

---

## 3. Frontend Build-Time Variables (`VITE_*`)

Vite embeds `VITE_*` variables into the static `dist/` bundle during `npm run build`. If you change any `VITE_*` value, rebuild the frontend (`npm run build:client` or `npm run build`).

| Variable | Required | Default | Description |
|---|---|---|---|
| `VITE_BASE_PATH` | No | `/` | Base URL path if hosting under a subdirectory (e.g. `/news/`). Leave `/` for root domains. |
| `VITE_API_BASE_URL` | No | `""` (same origin) | Leave empty when Express serves `dist/` on the same domain. Set only if the API is hosted on a separate subdomain. |
| `VITE_ADSENSE_PUBLISHER_ID` | Optional | `""` | Public AdSense publisher ID for client-side AdSense loader (`ca-pub-...`). |
| `VITE_GAM_NETWORK_CODE` | Optional | `""` | Public Google Ad Manager network code. |
| `VITE_FIREBASE_API_KEY` | Optional* | From `firebase-applet-config.json` | Public Firebase Web API key (optional override). |
| `VITE_FIREBASE_AUTH_DOMAIN` | Optional* | From `firebase-applet-config.json` | Firebase Auth domain. |
| `VITE_FIREBASE_PROJECT_ID` | Optional* | From `firebase-applet-config.json` | Firebase project ID. |
| `VITE_FIREBASE_FIRESTORE_DB_ID` | Optional* | From `firebase-applet-config.json` | Named Firestore database ID. |

*\*Firebase Web SDK config is public by design and secured by `firestore.rules` and Authorized Domains — never place Firebase Admin private keys in `VITE_*` variables.*

---

## 4. Verifying Environment Configuration

Before starting or restarting Passenger, validate your environment without starting a listener:

```bash
node scripts/verify-deployment.mjs --production
```

If any required variable is missing or malformed, the script exits with a non-zero status and lists the exact variable to fix.
