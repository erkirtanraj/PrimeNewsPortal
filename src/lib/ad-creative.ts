import type { AdCreativeType, AdPlacement } from '../types/news';
import { getPlacementConfig } from './ad-placements';

export const ALLOWED_AD_CREATIVE_TYPES: readonly AdCreativeType[] = ['text', 'image', 'code'];

export const MAX_AD_CODE_LENGTH = 16_000;
export const MAX_AD_IMAGE_DATA_URI_LENGTH = 1_500_000; // ~1.1MB raw raster image

const SAFE_RASTER_DATA_URI_RE =
  /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i;

/**
 * Validates and sanitizes an advertisement image URL.
 * Allows relative paths ("/..."), HTTPS/HTTP URLs, and strictly raster base64 data URIs
 * (PNG, JPEG, WebP, GIF). Explicitly blocks SVG data URIs and script schemes.
 */
export function sanitizeAdImageUrl(url: unknown): string {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';

  // Allow root-relative asset paths (disallow protocol-relative "//")
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    if (trimmed.length > 500) return '';
    return trimmed;
  }

  // Allow safe raster base64 uploads (never SVG or HTML)
  if (trimmed.toLowerCase().startsWith('data:')) {
    if (trimmed.length > MAX_AD_IMAGE_DATA_URI_LENGTH) return '';
    if (SAFE_RASTER_DATA_URI_RE.test(trimmed)) {
      return trimmed.replace(/\s+/g, '');
    }
    return '';
  }

  // Allow only http: / https: external image URLs
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }

  return '';
}

export function normalizeAdCreativeType(value: unknown): AdCreativeType {
  if (value === 'image' || value === 'code' || value === 'text') {
    return value;
  }
  return 'text';
}

export function normalizeAdCode(code: unknown): string {
  if (typeof code !== 'string') return '';
  return code.trim().slice(0, MAX_AD_CODE_LENGTH);
}

export function defaultAdCodeHeight(placement: AdPlacement): number {
  const cfg = getPlacementConfig(placement);
  if (cfg && cfg.reservedHeightDesktop > 0) {
    return Math.max(60, Math.min(600, cfg.reservedHeightDesktop));
  }
  switch (placement) {
    case 'header':
    case 'footer':
    case 'home_header_banner':
    case 'home_below_breaking':
    case 'home_bottom_banner':
      return 100;
    case 'mobile_sticky':
    case 'mobile_bottom_sticky':
      return 64;
    case 'sidebar':
    case 'home_sidebar':
    case 'article_sidebar':
    case 'category_sidebar':
    case 'video_sidebar':
      return 260;
    default:
      return 160;
  }
}

export function normalizeAdCodeHeight(height: unknown, placement: AdPlacement): number {
  const num = Number(height);
  if (!Number.isFinite(num) || num <= 0) {
    return defaultAdCodeHeight(placement);
  }
  return Math.max(60, Math.min(600, Math.round(num)));
}

export interface AdValidationResult {
  valid: boolean;
  error?: string;
}

export function validateAdCreativeInput(input: {
  creativeType: AdCreativeType;
  headlineEn?: string;
  imageUrl?: string;
  desktopImageUrl?: string;
  mobileImageUrl?: string;
  adCode?: string;
}): AdValidationResult {
  if (input.creativeType === 'image') {
    const safeImg = sanitizeAdImageUrl(input.desktopImageUrl || input.imageUrl || input.mobileImageUrl);
    if (!safeImg) {
      return {
        valid: false,
        error: 'Image ads require a valid image URL (HTTPS or relative path) or an uploaded PNG/JPG/WebP/GIF image.',
      };
    }
    return { valid: true };
  }

  if (input.creativeType === 'code') {
    const cleanCode = normalizeAdCode(input.adCode);
    if (cleanCode.length < 5) {
      return {
        valid: false,
        error: 'Custom code ads require an HTML, AdSense, or Google Ad Manager embed snippet.',
      };
    }
    return { valid: true };
  }

  if (!input.headlineEn || input.headlineEn.trim().length < 2) {
    return {
      valid: false,
      error: 'Text banner ads require a headline.',
    };
  }
  return { valid: true };
}

/**
 * Builds an isolated HTML document string for rendering inside a sandboxed SafeFrame iframe
 * (sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox", without allow-same-origin).
 */
export function buildSandboxedAdSrcDoc(adCode: string): string {
  const snippet = normalizeAdCode(adCode);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<base target="_blank" rel="noopener noreferrer" />
<style>
  *, *::before, *::after { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: transparent;
    font-family: system-ui, -apple-system, sans-serif;
  }
  .ad-frame-root {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
  }
  .ad-frame-root img {
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
  }
</style>
</head>
<body>
  <div class="ad-frame-root">${snippet}</div>
</body>
</html>`;
}

export const SAMPLE_HTML_AD_CODE = `<a href="https://livenow24x7.com" style="display:flex;align-items:center;justify-content:space-between;width:100%;height:100%;padding:14px 20px;background:linear-gradient(120deg,#0f172a 0%,#1e3a8a 60%,#b91c1c 100%);color:#ffffff;text-decoration:none;border-radius:4px;">
  <div>
    <div style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.85;">Sponsored Partner Spotlight</div>
    <div style="font-size:18px;font-weight:700;margin-top:4px;">Digital India Cloud & AI Summit 2026</div>
    <div style="font-size:12px;opacity:0.9;margin-top:2px;">Register for complimentary industry passes · New Delhi</div>
  </div>
  <span style="background:#ffffff;color:#0f172a;font-size:12px;font-weight:700;padding:8px 14px;border-radius:3px;white-space:nowrap;">Register Now →</span>
</a>`;
