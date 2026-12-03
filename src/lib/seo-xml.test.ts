import test from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeXml,
  generateImageSitemapXml,
  generateNewsSitemapXml,
  generateRobotsTxt,
  generateSitemapIndexXml,
} from './seo-xml';
import type { Article, Category } from '../types/news';

const MOCK_CATEGORIES: Category[] = [
  {
    id: 'cat-1',
    slug: 'india-news',
    nameEn: 'India News',
    nameHi: 'देश',
    descriptionEn: 'National coverage',
    descriptionHi: 'राष्ट्रीय समाचार',
    isRegional: false,
    commentsEnabled: true,
    order: 1,
  },
];

const MOCK_ARTICLES: Article[] = [
  {
    id: 'a1',
    slug: 'budget-2026-highlights',
    titleEn: 'Union Budget 2026 & Growth Roadmap <Live>',
    titleHi: 'केंद्रीय बजट 2026',
    summaryEn: 'Key tax & rail highlights.',
    summaryHi: 'प्रमुख बिंदु',
    bodyEn: 'Full analysis.',
    bodyHi: 'विश्लेषण',
    categorySlug: 'india-news',
    tags: ['budget'],
    authorId: 'u1',
    authorName: 'Bureau',
    authorRole: 'Editor',
    featuredImage: '/src/assets/images/hero.jpg',
    imageAlt: 'Parliament & Budget',
    imageCaption: 'Budget Day',
    imageCredit: 'Press',
    status: 'published',
    language: 'both',
    isBreaking: false,
    isFeatured: true,
    isTrending: true,
    isEditorsPick: false,
    isSponsored: false,
    commentsEnabled: true,
    homepagePriority: 1,
    views: 500,
    readTimeMinutes: 3,
    publishedAt: '2026-11-28T05:00:00.000Z',
    createdAt: '2026-11-28T04:00:00.000Z',
    updatedAt: '2026-11-28T05:30:00.000Z',
  },
];

test('escapeXml properly escapes XML special characters', () => {
  assert.equal(escapeXml('A & B <C> "D" \'E\''), 'A &amp; B &lt;C&gt; &quot;D&quot; &apos;E&apos;');
});

test('generateRobotsTxt disallows admin routes and lists all sitemaps', () => {
  const robots = generateRobotsTxt('https://livenow24x7.com/');
  assert.match(robots, /Disallow: \/admin/);
  assert.match(robots, /Sitemap: https:\/\/livenow24x7\.com\/sitemap-news\.xml/);
});

test('generateSitemapIndexXml includes categories and published articles', () => {
  const xml = generateSitemapIndexXml('https://livenow24x7.com', MOCK_ARTICLES, MOCK_CATEGORIES);
  assert.match(xml, /https:\/\/livenow24x7\.com\/category\/india-news/);
  assert.match(xml, /https:\/\/livenow24x7\.com\/news\/india-news\/budget-2026-highlights/);
});

test('generateNewsSitemapXml escapes XML entities and includes Google News namespace', () => {
  const xml = generateNewsSitemapXml(
    'https://livenow24x7.com',
    MOCK_ARTICLES,
    { brandNameEn: 'Livenow24x7.com' },
    '2026-11-28T08:00:00.000Z'
  );
  assert.match(xml, /xmlns:news="http:\/\/www\.google\.com\/schemas\/sitemap-news\/0\.9"/);
  assert.match(xml, /Union Budget 2026 &amp; Growth Roadmap &lt;Live&gt;/);
});

test('generateImageSitemapXml emits image:image tags', () => {
  const xml = generateImageSitemapXml('https://livenow24x7.com', MOCK_ARTICLES);
  assert.match(xml, /<image:loc>https:\/\/livenow24x7\.com\/src\/assets\/images\/hero\.jpg<\/image:loc>/);
});
