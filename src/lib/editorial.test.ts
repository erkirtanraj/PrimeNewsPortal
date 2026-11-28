import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBreadcrumbJsonLd,
  buildNewsArticleJsonLd,
  canTransitionArticleStatus,
  estimateReadingTime,
  formatDuration,
  generateSlug,
  getActiveBreakingNews,
  moderateCommentContent,
  sanitizeSafeUrl,
  searchArticles,
} from './editorial';
import type { Article, BreakingNewsItem } from '../types/news';

const SAMPLE_ARTICLES: Article[] = [
  {
    id: 'art-1',
    slug: 'parliament-winter-session-digital-bill',
    titleEn: 'Parliament Winter Session Passes Digital Infrastructure Bill',
    titleHi: 'संसद के शीतकालीन सत्र में डिजिटल इन्फ्रास्ट्रक्चर विधेयक पारित',
    summaryEn: 'Lawmakers approve national broadband and railway telemetry modernization.',
    summaryHi: 'सांसदों ने राष्ट्रीय ब्रॉडबैंड और रेलवे आधुनिकीकरण को मंजूरी दी।',
    bodyEn: 'New Delhi: Detailed report on the railway and broadband corridor expansion across India.',
    bodyHi: 'नई दिल्ली: भारत भर में रेलवे और ब्रॉडबैंड कॉरिडोर विस्तार की विस्तृत रिपोर्ट।',
    categorySlug: 'india-news',
    tags: ['parliament', 'railway', 'infrastructure'],
    authorId: 'auth-1',
    authorName: 'Ananya Deshmukh',
    authorRole: 'Senior Political Correspondent',
    featuredImage: '/src/assets/images/hero.jpg',
    imageAlt: 'Parliament House',
    imageCaption: 'Kartavya Path at dusk',
    imageCredit: 'Samachar Setu Bureau',
    status: 'published',
    language: 'both',
    isBreaking: true,
    isFeatured: true,
    isTrending: true,
    isEditorsPick: true,
    isSponsored: false,
    commentsEnabled: true,
    homepagePriority: 1,
    views: 4200,
    readTimeMinutes: 4,
    publishedAt: '2026-11-28T06:00:00.000Z',
    createdAt: '2026-11-28T05:00:00.000Z',
    updatedAt: '2026-11-28T06:00:00.000Z',
  },
  {
    id: 'art-2',
    slug: 'draft-unreleased-report',
    titleEn: 'Draft Railway Recruitment Internal Note',
    titleHi: 'रेलवे भर्ती ड्राफ्ट नोट',
    summaryEn: 'Internal draft not ready for readers.',
    summaryHi: 'अप्रकाशित ड्राफ्ट।',
    bodyEn: 'Draft body',
    bodyHi: 'ड्राफ्ट सामग्री',
    categorySlug: 'jobs-employment',
    tags: ['railway'],
    authorId: 'auth-2',
    authorName: 'Rohan Verma',
    authorRole: 'Reporter',
    featuredImage: '/src/assets/images/rail.jpg',
    imageAlt: 'Train',
    imageCaption: 'Train',
    imageCredit: 'Desk',
    status: 'draft',
    language: 'both',
    isBreaking: false,
    isFeatured: false,
    isTrending: false,
    isEditorsPick: false,
    isSponsored: false,
    commentsEnabled: true,
    homepagePriority: 10,
    views: 0,
    readTimeMinutes: 1,
    publishedAt: '2026-11-28T06:00:00.000Z',
    createdAt: '2026-11-28T05:00:00.000Z',
    updatedAt: '2026-11-28T06:00:00.000Z',
  },
];

test('generateSlug handles English, punctuation, and Hindi Devanagari transliteration', () => {
  assert.equal(
    generateSlug('India High-Speed Rail Corridor 2026!'),
    'india-high-speed-rail-corridor-2026'
  );
  assert.equal(generateSlug('भारत समाचार', '101'), 'bharat-samachar-101');
  assert.equal(generateSlug('!!!'), 'news-report');
});

test('estimateReadingTime computes accurate minimum 1 minute reading time', () => {
  assert.equal(estimateReadingTime('Short news flash'), 1);
  const longText = new Array(630).fill('journalism').join(' ');
  assert.equal(estimateReadingTime(longText), 3);
});

test('sanitizeSafeUrl blocks javascript and data URIs while permitting relative and https URLs', () => {
  assert.equal(sanitizeSafeUrl('javascript:alert(1)'), '#');
  assert.equal(sanitizeSafeUrl('data:text/html,<script>alert(1)</script>'), '#');
  assert.equal(sanitizeSafeUrl('/news/india/report'), '/news/india/report');
  assert.equal(sanitizeSafeUrl('https://samacharsetu.in/live'), 'https://samacharsetu.in/live');
});

test('getActiveBreakingNews hides expired and inactive alerts and sorts by priority', () => {
  const items: BreakingNewsItem[] = [
    {
      id: 'b1',
      headlineEn: 'Expired Alert',
      headlineHi: 'समाप्त अलर्ट',
      priority: 1,
      active: true,
      expiresAt: '2026-11-27T00:00:00.000Z',
      createdAt: '2026-11-26T12:00:00.000Z',
    },
    {
      id: 'b2',
      headlineEn: 'Priority Two Alert',
      headlineHi: 'प्राथमिकता दो',
      priority: 2,
      active: true,
      expiresAt: '2026-11-29T00:00:00.000Z',
      createdAt: '2026-11-28T05:00:00.000Z',
    },
    {
      id: 'b3',
      headlineEn: 'Priority One Alert',
      headlineHi: 'प्राथमिकता एक',
      priority: 1,
      active: true,
      expiresAt: '2026-11-29T00:00:00.000Z',
      createdAt: '2026-11-28T04:00:00.000Z',
    },
    {
      id: 'b4',
      headlineEn: 'Disabled Alert',
      headlineHi: 'निष्क्रिय',
      priority: 1,
      active: false,
      expiresAt: '2026-11-29T00:00:00.000Z',
      createdAt: '2026-11-28T06:00:00.000Z',
    },
  ];

  const active = getActiveBreakingNews(items, '2026-11-28T08:00:00.000Z');
  assert.deepEqual(
    active.map((x) => x.id),
    ['b3', 'b2']
  );
});

test('canTransitionArticleStatus enforces Reporter vs Editor/Admin workflow permissions', () => {
  assert.equal(canTransitionArticleStatus('draft', 'in_review', 'Reporter'), true);
  assert.equal(canTransitionArticleStatus('draft', 'published', 'Reporter'), false);
  assert.equal(canTransitionArticleStatus('in_review', 'published', 'Editor'), true);
  assert.equal(canTransitionArticleStatus('published', 'archived', 'Admin'), true);
});

test('moderateCommentContent rejects spam terms and flags multi-link comments for review', () => {
  const clean = moderateCommentContent('Insightful ground report from New Delhi.');
  assert.equal(clean.allowed, true);
  assert.equal(clean.autoStatus, 'approved');

  const spam = moderateCommentContent('Visit spamlink for instant cash');
  assert.equal(spam.allowed, false);
  assert.equal(spam.autoStatus, 'rejected');

  const multiLink = moderateCommentContent('Check https://a.com and https://b.com now');
  assert.equal(multiLink.allowed, true);
  assert.equal(multiLink.autoStatus, 'pending');
});

test('searchArticles excludes unpublished drafts and ranks headline matches', () => {
  const results = searchArticles(SAMPLE_ARTICLES, {
    query: 'railway',
    nowIso: '2026-11-28T08:00:00.000Z',
  });
  assert.equal(results.length, 1);
  assert.equal(results[0].id, 'art-1');

  const hindiResults = searchArticles(SAMPLE_ARTICLES, {
    query: 'संसद',
    nowIso: '2026-11-28T08:00:00.000Z',
  });
  assert.equal(hindiResults.length, 1);
  assert.equal(hindiResults[0].id, 'art-1');
});

test('buildNewsArticleJsonLd and buildBreadcrumbJsonLd generate valid Schema.org structures', () => {
  const jsonLd = buildNewsArticleJsonLd(
    SAMPLE_ARTICLES[0],
    { brandNameEn: 'Samachar Setu' },
    'https://samacharsetu.in/',
    'en'
  );
  assert.equal(jsonLd['@type'], 'NewsArticle');
  assert.equal(
    jsonLd.mainEntityOfPage['@id'],
    'https://samacharsetu.in/news/india-news/parliament-winter-session-digital-bill'
  );
  assert.equal(jsonLd.author.name, 'Ananya Deshmukh');

  const crumbs = buildBreadcrumbJsonLd(
    [
      { name: 'Home', path: '/' },
      { name: 'India News', path: '/category/india-news' },
    ],
    'https://samacharsetu.in'
  );
  assert.equal(crumbs.itemListElement.length, 2);
  assert.equal(crumbs.itemListElement[1].position, 2);
});

test('formatDuration formats seconds into mm:ss and hh:mm:ss', () => {
  assert.equal(formatDuration(95), '1:35');
  assert.equal(formatDuration(3665), '1:01:05');
});
