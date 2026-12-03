import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDefaultNavigationMenus,
  isExternalMenuUrl,
  isHeaderTabActive,
  resolveHeaderNavTabs,
  resolveTopNetworkLinks,
  resolveTrendingTopicTabs,
  sanitizeNavigationMenus,
} from './header-nav';
import { DEFAULT_CATEGORIES } from '../data/seedData';

test('buildDefaultNavigationMenus builds populated header, top network, and trending menus', () => {
  const menus = buildDefaultNavigationMenus('Livenow24x7.com', 'Livenow24x7.com', DEFAULT_CATEGORIES);
  assert.ok(menus.headerMenu.length >= 6);
  assert.ok(menus.topNetworkMenu.length >= 8);
  assert.ok(menus.trendingTopicsMenu.length >= 8);

  const india = menus.headerMenu.find((m) => m.id === 'india');
  assert.ok(india);
  assert.ok(Array.isArray(india.children) && india.children.length >= 5);
});

test('sanitizeNavigationMenus blocks unsafe URLs, enforces order, and strips invalid entries', () => {
  const cleaned = sanitizeNavigationMenus({
    headerMenu: [
      { id: 'bad-js', labelEn: 'XSS', labelHi: 'XSS', to: 'javascript:alert(1)', enabled: true, order: 1 },
      { id: 'bad-data', labelEn: 'Data', labelHi: 'Data', to: 'data:text/html,hi', enabled: true, order: 2 },
      {
        id: 'budget',
        labelEn: 'Budget 2026',
        labelHi: 'बजट 2026',
        to: '/category/business-news',
        enabled: true,
        order: 10,
        highlightGold: true,
        children: [
          { id: 'sub-bad', labelEn: 'Bad', labelHi: 'Bad', to: 'javascript:void(0)', enabled: true },
          { id: 'sub-ok', labelEn: 'Markets', labelHi: 'बाज़ार', to: '/category/business-news', enabled: true },
        ],
      },
      { id: 'home', labelEn: 'Home', labelHi: 'होम', to: '/', enabled: true, order: 1 },
    ],
    topNetworkMenu: [
      { id: 'ext', labelEn: 'Live Portal', labelHi: 'लाइव', to: 'https://livenow24x7.com/live', enabled: true, order: 1, openInNewTab: true },
    ],
    trendingTopicsMenu: [
      { id: 't1', labelEn: 'Elections', labelHi: 'चुनाव', to: '/search?q=Elections', enabled: true, order: 1 },
    ],
  });

  assert.equal(cleaned.headerMenu.length, 2);
  assert.equal(cleaned.headerMenu[0].id, 'home');
  assert.equal(cleaned.headerMenu[0].order, 1);
  assert.equal(cleaned.headerMenu[1].id, 'budget');
  assert.equal(cleaned.headerMenu[1].order, 2);
  assert.equal(cleaned.headerMenu[1].highlightGold, true);
  assert.equal(cleaned.headerMenu[1].children?.length, 1);
  assert.equal(cleaned.headerMenu[1].children?.[0].id, 'sub-ok');
  assert.equal(isExternalMenuUrl(cleaned.topNetworkMenu[0].to), true);
  assert.equal(cleaned.trendingTopicsMenu[0].to, '/search?q=Elections');
});

test('resolvers hide disabled/on-hold items, respect custom order, and compute active prefix matches', () => {
  const customHeader = [
    {
      id: 'hidden-tab',
      labelEn: 'Hidden Tab',
      labelHi: 'छिपा टैब',
      to: '/category/cricket',
      enabled: false,
      order: 1,
    },
    {
      id: 'states',
      labelEn: 'States',
      labelHi: 'राज्य',
      to: '/category/bihar-news',
      enabled: true,
      order: 2,
      children: [
        { id: 'c1', labelEn: 'Bihar', labelHi: 'बिहार', to: '/category/bihar-news', enabled: true },
        { id: 'c2', labelEn: 'UP (Hidden)', labelHi: 'यूपी', to: '/category/uttar-pradesh-news', enabled: false },
      ],
    },
  ];

  const resolvedHeader = resolveHeaderNavTabs(DEFAULT_CATEGORIES, customHeader);
  assert.equal(resolvedHeader.length, 1);
  assert.equal(resolvedHeader[0].id, 'states');
  assert.equal(resolvedHeader[0].children?.length, 1);
  assert.equal(isHeaderTabActive(resolvedHeader[0], '/category/bihar-news'), true);
  assert.equal(isHeaderTabActive(resolvedHeader[0], '/category/uttar-pradesh-news'), false);

  const resolvedNetwork = resolveTopNetworkLinks('Livenow24x7.com', 'Livenow24x7.com', [
    { id: 'n2', labelEn: 'Second', labelHi: 'दूसरा', to: '/video', enabled: true, order: 2 },
    { id: 'n1', labelEn: 'First', labelHi: 'पहला', to: '/', enabled: true, order: 1, isBrand: true },
    { id: 'n3', labelEn: 'Held', labelHi: 'होल्ड', to: '/photos', enabled: false, order: 3 },
  ]);
  assert.deepEqual(
    resolvedNetwork.map((n) => n.id),
    ['n1', 'n2']
  );

  const resolvedTopics = resolveTrendingTopicTabs([], [
    { id: 'q1', labelEn: 'Budget', labelHi: 'बजट', to: '/search?q=Budget%202026', enabled: true, order: 1 },
  ]);
  assert.equal(resolvedTopics.length, 1);
  assert.equal(resolvedTopics[0].query, 'Budget 2026');
});
