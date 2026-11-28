import type { Article, Category, SiteSettings } from '../types/news';

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function generateRobotsTxt(origin: string): string {
  const base = origin.replace(/\/$/, '');
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /account',
    'Disallow: /advertise',
    'Disallow: /api/v1/admin/',
    'Disallow: /api/v1/advertisers/',
    'Disallow: /api/v1/ads/',
    '',
    `Sitemap: ${base}/sitemap.xml`,
    `Sitemap: ${base}/sitemap-news.xml`,
    `Sitemap: ${base}/sitemap-images.xml`,
  ].join('\n');
}

export function generateSitemapIndexXml(
  origin: string,
  articles: Article[],
  categories: Category[]
): string {
  const base = origin.replace(/\/$/, '');
  const published = articles.filter((a) => a.status === 'published' && !a.noindex);

  const staticPaths = ['/', '/live', '/video', '/live-tv', '/photos', '/page/about', '/page/contact', '/page/editorial-policy'];

  const urls: string[] = [];

  for (const path of staticPaths) {
    urls.push(
      `  <url>\n    <loc>${escapeXml(`${base}${path}`)}</loc>\n    <changefreq>hourly</changefreq>\n    <priority>${path === '/' ? '1.0' : '0.8'}</priority>\n  </url>`
    );
  }

  for (const cat of categories) {
    urls.push(
      `  <url>\n    <loc>${escapeXml(`${base}/category/${cat.slug}`)}</loc>\n    <changefreq>hourly</changefreq>\n    <priority>0.8</priority>\n  </url>`
    );
  }

  for (const article of published) {
    urls.push(
      `  <url>\n    <loc>${escapeXml(`${base}/news/${article.categorySlug}/${article.slug}`)}</loc>\n    <lastmod>${escapeXml(article.updatedAt)}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>${article.isFeatured ? '0.9' : '0.7'}</priority>\n  </url>`
    );
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
  ].join('\n');
}

export function generateNewsSitemapXml(
  origin: string,
  articles: Article[],
  settings: Pick<SiteSettings, 'brandNameEn'>,
  nowIso: string = new Date().toISOString()
): string {
  const base = origin.replace(/\/$/, '');
  const nowMs = Date.parse(nowIso);
  const cutoffMs = nowMs - 48 * 60 * 60 * 1000;

  // Google News sitemap includes only independent editorial articles published in the last 48 hours
  const published = articles.filter((a) => a.status === 'published' && !a.noindex && !a.isSponsored);
  const recent = published.filter((a) => Date.parse(a.publishedAt) >= cutoffMs);
  const list = (recent.length > 0 ? recent : published).slice(0, 100);

  const entries = list.map((article) => {
    const loc = `${base}/news/${article.categorySlug}/${article.slug}`;
    return [
      '  <url>',
      `    <loc>${escapeXml(loc)}</loc>`,
      '    <news:news>',
      '      <news:publication>',
      `        <news:name>${escapeXml(settings.brandNameEn)}</news:name>`,
      `        <news:language>${article.language === 'hi' ? 'hi' : 'en'}</news:language>`,
      '      </news:publication>',
      `      <news:publication_date>${escapeXml(article.publishedAt)}</news:publication_date>`,
      `      <news:title>${escapeXml(article.titleEn)}</news:title>`,
      '    </news:news>',
      '  </url>',
    ].join('\n');
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">',
    ...entries,
    '</urlset>',
  ].join('\n');
}

export function generateImageSitemapXml(origin: string, articles: Article[]): string {
  const base = origin.replace(/\/$/, '');
  const published = articles.filter((a) => a.status === 'published' && a.featuredImage);

  const entries = published.map((article) => {
    const loc = `${base}/news/${article.categorySlug}/${article.slug}`;
    const imgLoc = article.featuredImage.startsWith('http')
      ? article.featuredImage
      : `${base}${article.featuredImage}`;
    return [
      '  <url>',
      `    <loc>${escapeXml(loc)}</loc>`,
      '    <image:image>',
      `      <image:loc>${escapeXml(imgLoc)}</image:loc>`,
      `      <image:title>${escapeXml(article.imageAlt || article.titleEn)}</image:title>`,
      `      <image:caption>${escapeXml(article.imageCaption || article.summaryEn)}</image:caption>`,
      '    </image:image>',
      '  </url>',
    ].join('\n');
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    ...entries,
    '</urlset>',
  ].join('\n');
}
