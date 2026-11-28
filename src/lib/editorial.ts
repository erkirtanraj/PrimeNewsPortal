import type {
  Article,
  ArticleStatus,
  BreakingNewsItem,
  Category,
  Language,
  SiteSettings,
  VideoItem,
} from '../types/news';

const DEVANAGARI_MAP: Record<string, string> = {
  अ: 'a', आ: 'aa', इ: 'i', ई: 'ee', उ: 'u', ऊ: 'oo', ए: 'e', ऐ: 'ai', ओ: 'o', औ: 'au',
  क: 'k', ख: 'kh', ग: 'g', घ: 'gh', च: 'ch', छ: 'chh', ज: 'j', झ: 'jh', ट: 't', ठ: 'th',
  ड: 'd', ढ: 'dh', ण: 'n', त: 't', थ: 'th', द: 'd', ध: 'dh', न: 'n', प: 'p', फ: 'ph',
  ब: 'b', भ: 'bh', म: 'm', य: 'y', र: 'r', ल: 'l', व: 'v', श: 'sh', ष: 'sh', स: 's',
  ह: 'h', 'ा': 'a', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'े': 'e', 'ै': 'ai',
  'ो': 'o', 'ौ': 'au', 'ं': 'n', 'ँ': 'n', '्': '', '़': '',
};

const DEVANAGARI_CONSONANTS = new Set([
  'क', 'ख', 'ग', 'घ', 'च', 'छ', 'ज', 'झ', 'ट', 'ठ', 'ड', 'ढ', 'ण',
  'त', 'थ', 'द', 'ध', 'न', 'प', 'फ', 'ब', 'भ', 'म', 'य', 'र', 'ल',
  'व', 'श', 'ष', 'स', 'ह',
]);
const DEVANAGARI_MATRAS = new Set(['ा', 'ि', 'ी', 'ु', 'ू', 'े', 'ै', 'ो', 'ौ', '्']);

/**
 * Generates a clean SEO slug from English or Hindi text.
 */
export function generateSlug(input: string, suffix?: string): string {
  const chars = Array.from(input.trim());
  const out: string[] = [];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1];
    if (ch in DEVANAGARI_MAP) {
      out.push(DEVANAGARI_MAP[ch]);
      if (
        DEVANAGARI_CONSONANTS.has(ch) &&
        next &&
        !DEVANAGARI_MATRAS.has(next) &&
        next !== ' ' &&
        next !== '-'
      ) {
        out.push('a');
      }
    } else {
      out.push(ch);
    }
  }
  const transliterated = out.join('');

  const base = transliterated
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 120);

  const cleanBase = base || 'news-report';
  if (!suffix) return cleanBase;
  const cleanSuffix = suffix.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16);
  return cleanSuffix ? `${cleanBase}-${cleanSuffix}` : cleanBase;
}

/**
 * Estimates reading time in minutes (minimum 1) using standard 210 WPM editorial pace.
 */
export function estimateReadingTime(text: string): number {
  const words = text
    .replace(/[#*_>`|\-]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 210));
}

/**
 * Validates URLs to prevent XSS via javascript:, vbscript:, or data: schemes.
 */
export function sanitizeSafeUrl(url: string | undefined | null): string {
  if (!url) return '#';
  const trimmed = url.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Invalid URL
  }
  return '#';
}

/**
 * Filters out expired or inactive breaking news and orders by priority ascending (1 = highest),
 * then newest createdAt descending.
 */
export function getActiveBreakingNews(
  items: BreakingNewsItem[],
  nowIso: string = new Date().toISOString()
): BreakingNewsItem[] {
  const nowMs = Date.parse(nowIso);
  return items
    .filter((item) => {
      if (!item.active) return false;
      const expMs = Date.parse(item.expiresAt);
      if (Number.isNaN(expMs)) return true;
      return expMs > nowMs;
    })
    .sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
}

const ALLOWED_TRANSITIONS: Record<ArticleStatus, ArticleStatus[]> = {
  draft: ['draft', 'in_review', 'approved', 'scheduled', 'published', 'on_hold', 'archived'],
  in_review: ['draft', 'in_review', 'approved', 'scheduled', 'published', 'on_hold', 'archived'],
  approved: ['draft', 'in_review', 'approved', 'scheduled', 'published', 'on_hold', 'archived'],
  scheduled: ['draft', 'approved', 'scheduled', 'published', 'on_hold', 'archived'],
  published: ['draft', 'published', 'on_hold', 'archived'],
  on_hold: ['draft', 'in_review', 'approved', 'scheduled', 'published', 'on_hold', 'archived'],
  archived: ['draft', 'published', 'on_hold', 'archived'],
};

export function canTransitionArticleStatus(
  from: ArticleStatus,
  to: ArticleStatus,
  role: 'Admin' | 'Editor' | 'Reporter'
): boolean {
  if (!ALLOWED_TRANSITIONS[from]?.includes(to)) return false;
  if (role === 'Reporter') {
    return to === 'draft' || to === 'in_review';
  }
  return true;
}

const BLOCKED_WORDS = [
  'spamlink',
  'buyfollowers',
  'scamcash',
  'freebitcoin',
  'abusiveslur',
  'malware',
  'phishing',
];

export interface CommentModerationResult {
  allowed: boolean;
  autoStatus: 'approved' | 'pending' | 'rejected';
  flaggedTerms: string[];
  reason?: string;
}

export function moderateCommentContent(content: string): CommentModerationResult {
  const normalized = content.trim();
  if (normalized.length < 3) {
    return {
      allowed: false,
      autoStatus: 'rejected',
      flaggedTerms: [],
      reason: 'Comment must be at least 3 characters long.',
    };
  }
  if (normalized.length > 1500) {
    return {
      allowed: false,
      autoStatus: 'rejected',
      flaggedTerms: [],
      reason: 'Comment cannot exceed 1,500 characters.',
    };
  }
  const lower = normalized.toLowerCase();
  const flaggedTerms = BLOCKED_WORDS.filter((word) => lower.includes(word));
  if (flaggedTerms.length > 0) {
    return {
      allowed: false,
      autoStatus: 'rejected',
      flaggedTerms,
      reason: 'Comment contains blocked spam or prohibited keywords.',
    };
  }
  const urlMatches = normalized.match(/https?:\/\//gi) || [];
  if (urlMatches.length >= 2) {
    return {
      allowed: true,
      autoStatus: 'pending',
      flaggedTerms: ['multiple-links'],
      reason: 'Comments with multiple links require moderator approval.',
    };
  }
  return {
    allowed: true,
    autoStatus: 'approved',
    flaggedTerms: [],
  };
}

export interface SearchFilters {
  query: string;
  categorySlug?: string;
  language?: 'all' | Language;
  dateRange?: 'all' | '24h' | '7d' | '30d';
  nowIso?: string;
}

/**
 * Multi-field full-text relevance scorer across headlines, summaries, bodies, tags, and authors.
 */
export function searchArticles(articles: Article[], filters: SearchFilters): Article[] {
  const q = filters.query.trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  const nowMs = Date.parse(filters.nowIso || new Date().toISOString());

  const filtered = articles.filter((article) => {
    if (article.status !== 'published') return false;
    if (filters.categorySlug && filters.categorySlug !== 'all') {
      if (
        article.categorySlug !== filters.categorySlug &&
        article.subcategorySlug !== filters.categorySlug
      ) {
        return false;
      }
    }
    if (filters.language && filters.language !== 'all') {
      if (article.language !== 'both' && article.language !== filters.language) {
        return false;
      }
    }
    if (filters.dateRange && filters.dateRange !== 'all') {
      const pubMs = Date.parse(article.publishedAt);
      const diffHours = (nowMs - pubMs) / (1000 * 60 * 60);
      if (filters.dateRange === '24h' && diffHours > 24) return false;
      if (filters.dateRange === '7d' && diffHours > 24 * 7) return false;
      if (filters.dateRange === '30d' && diffHours > 24 * 30) return false;
    }
    return true;
  });

  if (tokens.length === 0) {
    return filtered.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  }

  const scored = filtered
    .map((article) => {
      let score = 0;
      const titleBlob = `${article.titleEn} ${article.titleHi}`.toLowerCase();
      const summaryBlob = `${article.summaryEn} ${article.summaryHi}`.toLowerCase();
      const bodyBlob = `${article.bodyEn} ${article.bodyHi}`.toLowerCase();
      const metaBlob = `${article.tags.join(' ')} ${article.authorName} ${article.categorySlug}`.toLowerCase();

      for (const token of tokens) {
        if (titleBlob.includes(token)) score += 10;
        if (summaryBlob.includes(token)) score += 5;
        if (metaBlob.includes(token)) score += 4;
        if (bodyBlob.includes(token)) score += 2;
      }
      return { article, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return Date.parse(b.article.publishedAt) - Date.parse(a.article.publishedAt);
    });

  return scored.map((entry) => entry.article);
}

/**
 * Formats seconds to mm:ss or hh:mm:ss for video durations.
 */
export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Generates valid Schema.org NewsArticle JSON-LD for SEO & Google News compliance.
 */
export function buildNewsArticleJsonLd(
  article: Article,
  settings: Pick<SiteSettings, 'brandNameEn'>,
  origin: string,
  lang: Language = 'en'
) {
  const cleanOrigin = origin.replace(/\/$/, '');
  const canonicalUrl =
    article.canonicalUrl || `${cleanOrigin}/news/${article.categorySlug}/${article.slug}`;
  const headline = lang === 'hi' ? article.titleHi : article.titleEn;
  const description =
    article.seoDescription || (lang === 'hi' ? article.summaryHi : article.summaryEn);
  const imageUrl = article.featuredImage.startsWith('http')
    ? article.featuredImage
    : `${cleanOrigin}${article.featuredImage}`;

  return {
    '@context': 'https://schema.org',
    '@type': article.isSponsored ? 'Article' : 'NewsArticle',
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': canonicalUrl,
    },
    headline: headline.slice(0, 110),
    description,
    image: [imageUrl],
    datePublished: article.publishedAt,
    dateModified: article.updatedAt,
    author: {
      '@type': article.isSponsored ? 'Organization' : 'Person',
      name: article.isSponsored ? (article.sponsorName || article.authorName) : article.authorName,
      ...(article.isSponsored ? {} : { jobTitle: article.authorRole }),
    },
    publisher: {
      '@type': 'NewsMediaOrganization',
      name: settings.brandNameEn,
    },
    ...(article.isSponsored && article.sponsorName
      ? {
          sponsor: {
            '@type': 'Organization',
            name: article.sponsorName,
          },
        }
      : {}),
    articleSection: article.categorySlug,
    keywords: article.tags.join(', '),
    inLanguage: lang === 'hi' ? 'hi-IN' : 'en-IN',
  };
}

export function buildBreadcrumbJsonLd(
  items: Array<{ name: string; path: string }>,
  origin: string
) {
  const cleanOrigin = origin.replace(/\/$/, '');
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: `${cleanOrigin}${item.path}`,
    })),
  };
}

export function buildVideoJsonLd(video: VideoItem, origin: string, lang: Language = 'en') {
  const cleanOrigin = origin.replace(/\/$/, '');
  return {
    '@context': 'https://schema.org',
    '@type': 'VideoObject',
    name: lang === 'hi' ? video.titleHi : video.titleEn,
    description: lang === 'hi' ? video.descriptionHi : video.descriptionEn,
    thumbnailUrl: video.thumbnailUrl.startsWith('http')
      ? video.thumbnailUrl
      : `${cleanOrigin}${video.thumbnailUrl}`,
    uploadDate: video.publishedAt,
    duration: `PT${Math.max(1, Math.floor(video.durationSeconds))}S`,
    interactionStatistic: {
      '@type': 'InteractionCounter',
      interactionType: 'https://schema.org/WatchAction',
      userInteractionCount: video.views,
    },
  };
}

export function getCategoryLabel(
  categories: Category[],
  slug: string,
  lang: Language
): string {
  const match = categories.find((c) => c.slug === slug);
  if (!match) return slug.replace(/-/g, ' ');
  return lang === 'hi' ? match.nameHi : match.nameEn;
}
