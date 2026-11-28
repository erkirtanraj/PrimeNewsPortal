import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatIstDateTime,
  getHeaderNavTabs,
  getTopNetworkLinks,
  getTrendingTopicTabs,
  isHeaderTabActive,
} from './header-nav';
import { DEFAULT_CATEGORIES, TRENDING_SEARCH_KEYWORDS } from '../data/seedData';

test('formatIstDateTime formats UTC timestamps into exact IST display format', () => {
  // 2026-11-28T10:49:00Z + 05:30 = Nov 28, 2026 | 16:19 IST
  const d = new Date('2026-11-28T10:49:00.000Z');
  assert.equal(formatIstDateTime(d), 'Nov 28, 2026 | 16:19 IST');
});

test('getTopNetworkLinks leads with brand portal and includes core desk shortcuts', () => {
  const links = getTopNetworkLinks('Samachar Setu', 'समाचार सेतु');
  assert.ok(links.length >= 10);
  assert.equal(links[0].isBrand, true);
  assert.equal(links[0].labelEn, 'Samachar Setu');
  assert.equal(links[0].labelHi, 'समाचार सेतु');
  assert.ok(links.some((l) => l.to === '/admin'));
});

test('getHeaderNavTabs resolves grouped dropdowns and highlights specials tab in gold', () => {
  const tabs = getHeaderNavTabs(DEFAULT_CATEGORIES);
  assert.equal(tabs[0].id, 'home');
  assert.equal(tabs[1].highlightGold, true);
  const indiaTab = tabs.find((t) => t.id === 'india');
  assert.ok(indiaTab?.children && indiaTab.children.length >= 6);
  assert.equal(isHeaderTabActive(tabs[0], '/'), true);
  assert.equal(isHeaderTabActive(tabs[0], '/category/bihar-news'), false);
  assert.equal(isHeaderTabActive(indiaTab!, '/category/bihar-news'), true);
});

test('getTrendingTopicTabs builds deduplicated bilingual topic pills with valid routes', () => {
  const topics = getTrendingTopicTabs(TRENDING_SEARCH_KEYWORDS);
  assert.ok(topics.length >= 10 && topics.length <= 14);
  for (const topic of topics) {
    assert.ok(topic.labelEn.length > 0);
    assert.ok(topic.labelHi.length > 0);
    assert.ok(topic.to.startsWith('/'));
  }
});
