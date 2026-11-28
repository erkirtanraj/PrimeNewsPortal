import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSandboxedAdSrcDoc,
  normalizeAdCode,
  normalizeAdCodeHeight,
  normalizeAdCreativeType,
  sanitizeAdImageUrl,
  validateAdCreativeInput,
} from './ad-creative';

test('sanitizeAdImageUrl permits relative paths, https URLs, and raster base64 data URIs while blocking scripts and SVG', () => {
  assert.equal(
    sanitizeAdImageUrl('/src/assets/images/banner.jpg'),
    '/src/assets/images/banner.jpg'
  );
  assert.equal(
    sanitizeAdImageUrl('https://cdn.example.com/ad-728x90.png'),
    'https://cdn.example.com/ad-728x90.png'
  );
  const pngData = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  assert.equal(sanitizeAdImageUrl(pngData), pngData);

  // Blocked dangerous schemes & active content
  assert.equal(sanitizeAdImageUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeAdImageUrl('//evil.example.com/ad.png'), '');
  assert.equal(sanitizeAdImageUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(
    sanitizeAdImageUrl('data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9ImFsZXJ0KDEpIj48L3N2Zz4='),
    ''
  );
});

test('validateAdCreativeInput enforces creative-specific requirements', () => {
  assert.equal(
    validateAdCreativeInput({ creativeType: 'image', imageUrl: '' }).valid,
    false
  );
  assert.equal(
    validateAdCreativeInput({ creativeType: 'image', imageUrl: '/src/assets/images/ad.jpg' }).valid,
    true
  );
  assert.equal(
    validateAdCreativeInput({ creativeType: 'code', adCode: '  ' }).valid,
    false
  );
  assert.equal(
    validateAdCreativeInput({ creativeType: 'code', adCode: '<div>Ad Banner</div>' }).valid,
    true
  );
  assert.equal(
    validateAdCreativeInput({ creativeType: 'text', headlineEn: 'Green Bonds 2026' }).valid,
    true
  );
});

test('normalizeAdCreativeType, normalizeAdCodeHeight, and buildSandboxedAdSrcDoc behave deterministically', () => {
  assert.equal(normalizeAdCreativeType('image'), 'image');
  assert.equal(normalizeAdCreativeType('code'), 'code');
  assert.equal(normalizeAdCreativeType('unknown'), 'text');

  assert.equal(normalizeAdCodeHeight(undefined, 'header'), 100);
  assert.equal(normalizeAdCodeHeight(undefined, 'sidebar'), 260);
  assert.equal(normalizeAdCodeHeight(20, 'sidebar'), 60);
  assert.equal(normalizeAdCodeHeight(9999, 'sidebar'), 600);

  const doc = buildSandboxedAdSrcDoc('<div>Promo</div>');
  assert.ok(doc.includes('<!doctype html>'));
  assert.ok(doc.includes('<base target="_blank" rel="noopener noreferrer" />'));
  assert.ok(doc.includes('<div>Promo</div>'));
  assert.equal(normalizeAdCode('  <ins></ins>  '), '<ins></ins>');
});
