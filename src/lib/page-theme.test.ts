import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PAGE_THEMES,
  contrastRatio,
  resolveCategoryThemeKey,
  resolvePageTheme,
} from './page-theme';

test('resolvePageTheme assigns distinct RGB palettes for every major route', () => {
  assert.equal(resolvePageTheme('/').key, 'home');
  assert.equal(resolvePageTheme('/live').key, 'live');
  assert.equal(resolvePageTheme('/live/parliament-bill-2026').key, 'live');
  assert.equal(resolvePageTheme('/video').key, 'video');
  assert.equal(resolvePageTheme('/live-tv').key, 'video');
  assert.equal(resolvePageTheme('/photos').key, 'photos');
  assert.equal(resolvePageTheme('/photos/ganga-ghats').key, 'photos');
  assert.equal(resolvePageTheme('/search?q=railways').key, 'search');
  assert.equal(resolvePageTheme('/account').key, 'account');
  assert.equal(resolvePageTheme('/page/about').key, 'institutional');
  assert.equal(resolvePageTheme('/admin').key, 'admin');
});

test('category and article routes resolve desk-specific RGB color palettes', () => {
  assert.equal(resolvePageTheme('/category/india-news').key, 'india');
  assert.equal(resolvePageTheme('/category/bihar-news').key, 'states');
  assert.equal(resolvePageTheme('/category/cricket').key, 'sports');
  assert.equal(resolvePageTheme('/category/business-news').key, 'business');
  assert.equal(resolvePageTheme('/category/technology').key, 'tech');
  assert.equal(resolvePageTheme('/category/bollywood').key, 'culture');
  assert.equal(resolvePageTheme('/category/opinion').key, 'opinion');
  assert.equal(resolvePageTheme('/news/cricket/india-wins-test').key, 'sports');
  assert.equal(resolvePageTheme('/news/bihar-news/vande-bharat').key, 'states');
  assert.equal(resolveCategoryThemeKey('jobs-employment'), 'business');
});

test('every page RGB theme passes WCAG AA contrast (>= 4.5:1) in both light and dark modes', () => {
  const white: [number, number, number] = [255, 255, 255];
  const darkSurface: [number, number, number] = [11, 14, 20];

  for (const spec of Object.values(PAGE_THEMES)) {
    for (const triplet of [spec.rgbPrimary, spec.rgbSecondary, spec.rgbTertiary, spec.rgbDarkInk]) {
      for (const ch of triplet) {
        assert.ok(ch >= 0 && ch <= 255, `${spec.key} channel out of range: ${ch}`);
      }
    }

    const lightBtnContrast = contrastRatio(white, spec.rgbPrimary);
    assert.ok(
      lightBtnContrast >= 4.5,
      `Theme "${spec.key}" rgbPrimary (${spec.rgbPrimary.join(',')}) fails white text AA contrast: ${lightBtnContrast.toFixed(2)}`
    );

    const darkInkContrast = contrastRatio(spec.rgbDarkInk, darkSurface);
    assert.ok(
      darkInkContrast >= 4.5,
      `Theme "${spec.key}" rgbDarkInk (${spec.rgbDarkInk.join(',')}) fails dark surface AA contrast: ${darkInkContrast.toFixed(2)}`
    );
  }
});
