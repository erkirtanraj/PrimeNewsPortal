# Samachar Setu — Bilingual Indian Digital News Portal & Editorial CMS

A full-stack, responsive, SEO-optimized Hindi & English digital news platform with real-time breaking news (SSE), live coverage blogs, video reports & short reels, photo visual stories, reader accounts (Firebase Auth + Firestore), technical SEO sitemaps, and a protected editorial CMS dashboard.

## Architecture Overview
- **Frontend**: React 19, TypeScript, Tailwind CSS v4 (Light & Dark dual-theme), React Router, Recharts analytics, dynamic Schema.org JSON-LD (`NewsArticle`, `BreadcrumbList`, `VideoObject`, `NewsMediaOrganization`, `WebSite`).
- **Backend (`server.ts`)**: Express + Vite server exposing versioned REST API v1 (`/api/v1/*`), OpenAPI 3.0 spec (`/api/v1/docs`), Server-Sent Events (`/api/v1/events/stream`), scheduled publishing worker, 301/302 redirect middleware, rate limiting, and dynamic XML sitemaps (`/sitemap.xml`, `/sitemap-news.xml`, `/sitemap-images.xml`, `/robots.txt`).
- **Database & Auth**: Firebase Firestore with hardened security rules (`firestore.rules`, validated via `@firebase/eslint-plugin-security-rules`) + Google Sign-In (`signInWithPopup`) + server-side `scrypt`-hashed editorial CMS authentication with in-memory HMAC Bearer sessions.

## Local Development
```bash
npm install
npm run dev
```
The server starts on `http://localhost:3000`.

## Running Automated Tests
```bash
npm test
npm run lint
npm run build
```

## Production Deployment (CloudPanel / Nginx)
1. Copy `.env.example` to `.env` and configure `APP_URL`, `ADMIN_PASSCODE`, and `SESSION_SECRET`.
2. Build static assets:
   ```bash
   npm run build
   ```
3. Start the production server under PM2 or systemd:
   ```bash
   NODE_ENV=production PORT=3000 npm start
   ```
4. Proxy port `3000` behind Nginx with SSL/TLS and disable proxy buffering on `/api/v1/events/stream` for real-time Server-Sent Events:
   ```nginx
   location /api/v1/events/stream {
     proxy_pass http://127.0.0.1:3000;
     proxy_http_version 1.1;
     proxy_set_header Connection "";
     proxy_buffering off;
     chunked_transfer_encoding off;
   }
   ```
5. Review and harden `firestore.rules` before opening production write access broadly.
