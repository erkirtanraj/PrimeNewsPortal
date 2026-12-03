import type {
  Category,
  Language,
  MenuItemConfig,
  MenuSubItemConfig,
  NavigationMenusConfig,
} from '../types/news';
import { sanitizeSafeUrl } from './editorial';

export interface NetworkTabItem {
  id: string;
  labelEn: string;
  labelHi: string;
  to: string;
  isBrand?: boolean;
  openInNewTab?: boolean;
}

export interface HeaderDropdownItem {
  id?: string;
  labelEn: string;
  labelHi: string;
  to: string;
  openInNewTab?: boolean;
}

export interface HeaderNavTab {
  id: string;
  labelEn: string;
  labelHi: string;
  to: string;
  highlightGold?: boolean;
  openInNewTab?: boolean;
  matchPrefixes: string[];
  children?: HeaderDropdownItem[];
}

export interface TrendingTopicTab {
  id: string;
  labelEn: string;
  labelHi: string;
  to: string;
  query?: string;
  openInNewTab?: boolean;
}

export function isExternalMenuUrl(url: string): boolean {
  return /^https?:\/\//i.test(url.trim());
}

/**
 * Formats a Date into crisp IST header string like "Nov 28, 2026 | 16:19 IST"
 */
export function formatIstDateTime(date: Date): string {
  const istMs = date.getTime() + 5.5 * 60 * 60 * 1000;
  const ist = new Date(istMs);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = months[ist.getUTCMonth()];
  const day = String(ist.getUTCDate()).padStart(2, '0');
  const year = ist.getUTCFullYear();
  const hours = String(ist.getUTCHours()).padStart(2, '0');
  const minutes = String(ist.getUTCMinutes()).padStart(2, '0');
  return `${month} ${day}, ${year} | ${hours}:${minutes} IST`;
}

export function getTopNetworkLinks(brandNameEn: string, brandNameHi: string): NetworkTabItem[] {
  return [
    { id: 'brand', labelEn: brandNameEn, labelHi: brandNameHi, to: '/', isBrand: true },
    { id: 'epaper', labelEn: 'E-Paper', labelHi: 'ई-पेपर', to: '/photos' },
    { id: 'india', labelEn: 'India Today', labelHi: 'भारत समाचार', to: '/category/india-news' },
    { id: 'world', labelEn: 'World', labelHi: 'दुनिया', to: '/category/world-news' },
    { id: 'business', labelEn: 'Business', labelHi: 'बिज़नेस', to: '/category/business-news' },
    { id: 'bihar', labelEn: 'Bihar Desk', labelHi: 'बिहार डेस्क', to: '/category/bihar-news' },
    { id: 'up', labelEn: 'UP Desk', labelHi: 'यूपी डेस्क', to: '/category/uttar-pradesh-news' },
    { id: 'delhi', labelEn: 'Delhi NCR', labelHi: 'दिल्ली', to: '/category/delhi-news' },
    { id: 'sports', labelEn: 'Sports Desk', labelHi: 'खेल डेस्क', to: '/category/cricket' },
    { id: 'tech', labelEn: 'Tech & Auto', labelHi: 'टेक व ऑटो', to: '/category/technology' },
    { id: 'jobs', labelEn: 'Jobs', labelHi: 'रोजगार', to: '/category/jobs-employment' },
    { id: 'cms', labelEn: 'Newsroom CMS', labelHi: 'संपादकीय CMS', to: '/admin' },
  ];
}

export function getHeaderNavTabs(categories: Category[]): HeaderNavTab[] {
  const bySlug = new Map(categories.map((c) => [c.slug, c]));
  const pick = (slugs: string[]): HeaderDropdownItem[] =>
    slugs
      .map((slug) => bySlug.get(slug))
      .filter((c): c is Category => Boolean(c))
      .map((c) => ({
        id: `sub-${c.slug}`,
        labelEn: c.nameEn,
        labelHi: c.nameHi,
        to: `/category/${c.slug}`,
      }));

  return [
    {
      id: 'home',
      labelEn: 'Home',
      labelHi: 'होम',
      to: '/',
      matchPrefixes: ['/'],
    },
    {
      id: 'specials',
      labelEn: 'LiveNow Specials',
      labelHi: 'लाइवनाउ विशेष',
      to: '/category/opinion',
      highlightGold: true,
      matchPrefixes: ['/category/opinion'],
    },
    {
      id: 'epaper',
      labelEn: 'E-Paper',
      labelHi: 'ई-पेपर',
      to: '/photos',
      matchPrefixes: ['/photos', '/category/photo-gallery'],
    },
    {
      id: 'videos',
      labelEn: 'Videos',
      labelHi: 'वीडियो',
      to: '/video',
      matchPrefixes: ['/video', '/live-tv', '/category/video-news'],
    },
    {
      id: 'india',
      labelEn: 'India',
      labelHi: 'भारत',
      to: '/category/india-news',
      matchPrefixes: [
        '/category/india-news',
        '/category/world-news',
        '/category/politics',
        '/category/crime-news',
        '/category/bihar-news',
        '/category/jharkhand-news',
        '/category/uttar-pradesh-news',
        '/category/delhi-news',
        '/category/rajasthan-news',
        '/category/maharashtra-news',
      ],
      children: pick([
        'india-news',
        'politics',
        'world-news',
        'crime-news',
        'bihar-news',
        'uttar-pradesh-news',
        'jharkhand-news',
        'delhi-news',
        'rajasthan-news',
        'maharashtra-news',
      ]),
    },
    {
      id: 'entertainment',
      labelEn: 'Entertainment',
      labelHi: 'मनोरंजन',
      to: '/category/entertainment',
      matchPrefixes: [
        '/category/entertainment',
        '/category/bollywood',
        '/category/lifestyle',
        '/category/viral-news',
        '/category/cricket',
        '/category/sports-news',
      ],
      children: pick([
        'entertainment',
        'bollywood',
        'lifestyle',
        'viral-news',
        'cricket',
        'sports-news',
      ]),
    },
    {
      id: 'dharma',
      labelEn: 'Dharma & Life',
      labelHi: 'धर्म',
      to: '/category/religion',
      matchPrefixes: [
        '/category/religion',
        '/category/health',
        '/category/education',
        '/category/jobs-employment',
        '/category/business-news',
        '/category/technology',
        '/category/automobile',
      ],
      children: pick([
        'religion',
        'health',
        'education',
        'jobs-employment',
        'business-news',
        'technology',
        'automobile',
      ]),
    },
  ];
}

export function isHeaderTabActive(tab: HeaderNavTab, pathname: string): boolean {
  const clean = (pathname || '/').split('?')[0].replace(/\/+$/, '') || '/';
  if (tab.to === '/' || tab.id === 'home') return clean === '/';
  if (isExternalMenuUrl(tab.to)) return false;
  return tab.matchPrefixes.some((prefix) => {
    const cleanPrefix = prefix.split('?')[0].replace(/\/+$/, '') || '/';
    if (cleanPrefix === '/') return clean === '/';
    return clean === cleanPrefix || clean.startsWith(`${cleanPrefix}/`);
  });
}

const BILINGUAL_TOPIC_MAP: Record<string, string> = {
  'Parliament Session': 'संसद सत्र',
  'Vande Bharat Sleeper': 'वंदे भारत स्लीपर',
  'Bihar Metro': 'बिहार मेट्रो',
  'UP Infrastructure': 'यूपी इन्फ्रास्ट्रक्चर',
  'Cricket Live': 'क्रिकेट लाइव',
  'RBI Policy': 'आरबीआई नीति',
  'Railway Jobs 2026': 'रेलवे भर्ती 2026',
  'AI Semiconductor': 'एआई सेमीकंडक्टर',
  'Kashi Heritage': 'काशी कॉरिडोर',
  'IPL Auction': 'आईपीएल नीलामी',
  'Sensex Nifty': 'सेंसेक्स निफ्टी',
};

export function getTrendingTopicTabs(trendingSearches: string[]): TrendingTopicTab[] {
  const baseTopics: TrendingTopicTab[] = [
    { id: 'topic-specials', labelEn: 'LiveNow Specials', labelHi: 'लाइवनाउ विशेष', to: '/category/opinion' },
    { id: 'topic-live', labelEn: 'Live Coverage', labelHi: 'लाइव कवरेज', to: '/live' },
    { id: 'topic-rail', labelEn: 'Rail Corridor Bill', labelHi: 'रेल कॉरिडोर बिल', to: '/search?q=Rail%20Corridor', query: 'Rail Corridor' },
    { id: 'topic-vande', labelEn: 'Vande Bharat', labelHi: 'वंदे भारत स्लीपर', to: '/search?q=Vande%20Bharat', query: 'Vande Bharat' },
    { id: 'topic-cricket', labelEn: 'Team India Cricket', labelHi: 'टीम इंडिया क्रिकेट', to: '/category/cricket' },
    { id: 'topic-rbi', labelEn: 'RBI & Sensex', labelHi: 'आरबीआई व सेंसेक्स', to: '/category/business-news' },
    { id: 'topic-bihar', labelEn: 'Bihar Elections & Civic', labelHi: 'बिहार समाचार', to: '/category/bihar-news' },
    { id: 'topic-up', labelEn: 'UP & Kashi', labelHi: 'काशी व यूपी', to: '/category/uttar-pradesh-news' },
    { id: 'topic-jobs', labelEn: 'Railway Jobs 2026', labelHi: 'रेलवे भर्ती 2026', to: '/category/jobs-employment' },
    { id: 'topic-ai', labelEn: 'India AI Chips', labelHi: 'एआई सेमीकंडक्टर', to: '/category/technology' },
    { id: 'topic-dharma', labelEn: 'Kashi & Faith', labelHi: 'धर्म-आस्था', to: '/category/religion' },
  ];

  const seen = new Set(baseTopics.map((t) => t.labelEn.toLowerCase()));
  const dynamicExtras: TrendingTopicTab[] = [];
  for (const term of trendingSearches) {
    const clean = term.trim();
    if (!clean || seen.has(clean.toLowerCase())) continue;
    seen.add(clean.toLowerCase());
    dynamicExtras.push({
      id: `trend-${clean.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      labelEn: clean,
      labelHi: BILINGUAL_TOPIC_MAP[clean] || clean,
      to: `/search?q=${encodeURIComponent(clean)}`,
      query: clean,
    });
  }

  return [...baseTopics, ...dynamicExtras].slice(0, 14);
}

/**
 * Generates editable default NavigationMenusConfig mirroring the current broadcast layout.
 */
export function buildDefaultNavigationMenus(
  brandNameEn: string,
  brandNameHi: string,
  categories: Category[]
): NavigationMenusConfig {
  const headerMenu: MenuItemConfig[] = getHeaderNavTabs(categories).map((tab, idx) => ({
    id: tab.id,
    labelEn: tab.labelEn,
    labelHi: tab.labelHi,
    to: tab.to,
    enabled: true,
    order: idx + 1,
    highlightGold: Boolean(tab.highlightGold),
    openInNewTab: false,
    children: (tab.children || []).map((child, childIdx) => ({
      id: child.id || `${tab.id}-sub-${childIdx + 1}`,
      labelEn: child.labelEn,
      labelHi: child.labelHi,
      to: child.to,
      enabled: true,
      openInNewTab: false,
    })),
  }));

  const topNetworkMenu: MenuItemConfig[] = getTopNetworkLinks(brandNameEn, brandNameHi).map(
    (item, idx) => ({
      id: item.id,
      labelEn: item.labelEn,
      labelHi: item.labelHi,
      to: item.to,
      enabled: true,
      order: idx + 1,
      isBrand: Boolean(item.isBrand),
      openInNewTab: false,
    })
  );

  const trendingTopicsMenu: MenuItemConfig[] = getTrendingTopicTabs([]).map((topic, idx) => ({
    id: topic.id,
    labelEn: topic.labelEn,
    labelHi: topic.labelHi,
    to: topic.to,
    enabled: true,
    order: idx + 1,
    openInNewTab: false,
  }));

  return {
    headerMenu,
    topNetworkMenu,
    trendingTopicsMenu,
  };
}

function sanitizeMenuPath(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().slice(0, 300);
  if (!trimmed) return null;
  const safe = sanitizeSafeUrl(trimmed);
  if (safe === '#') return null;
  return safe;
}

function sanitizeMenuId(raw: unknown, fallback: string): string {
  if (typeof raw === 'string') {
    const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64);
    if (cleaned.length >= 1) return cleaned;
  }
  return fallback;
}

function sanitizeSubItems(raw: unknown, parentId: string): MenuSubItemConfig[] {
  if (!Array.isArray(raw)) return [];
  const result: MenuSubItemConfig[] = [];
  const seenIds = new Set<string>();
  for (let i = 0; i < raw.length && result.length < 16; i++) {
    const item = raw[i] as Record<string, unknown> | null;
    if (!item || typeof item !== 'object') continue;
    const labelEn = typeof item.labelEn === 'string' ? item.labelEn.trim().slice(0, 60) : '';
    const labelHiRaw = typeof item.labelHi === 'string' ? item.labelHi.trim().slice(0, 60) : '';
    const labelHi = labelHiRaw || labelEn;
    const to = sanitizeMenuPath(item.to);
    if (!labelEn || !to) continue;
    let id = sanitizeMenuId(item.id, `${parentId}-sub-${result.length + 1}`);
    while (seenIds.has(id)) {
      id = `${id}-${result.length + 1}`;
    }
    seenIds.add(id);
    result.push({
      id,
      labelEn,
      labelHi,
      to,
      enabled: item.enabled !== false,
      openInNewTab: Boolean(item.openInNewTab),
    });
  }
  return result;
}

function sanitizeMenuList(
  raw: unknown,
  prefix: string,
  maxItems: number,
  allowChildren: boolean
): MenuItemConfig[] {
  if (!Array.isArray(raw)) return [];
  const items: MenuItemConfig[] = [];
  const seenIds = new Set<string>();
  for (let i = 0; i < raw.length && items.length < maxItems; i++) {
    const entry = raw[i] as Record<string, unknown> | null;
    if (!entry || typeof entry !== 'object') continue;
    const labelEn = typeof entry.labelEn === 'string' ? entry.labelEn.trim().slice(0, 60) : '';
    const labelHiRaw = typeof entry.labelHi === 'string' ? entry.labelHi.trim().slice(0, 60) : '';
    const labelHi = labelHiRaw || labelEn;
    const to = sanitizeMenuPath(entry.to);
    if (!labelEn || !to) continue;

    let id = sanitizeMenuId(entry.id, `${prefix}-${items.length + 1}`);
    while (seenIds.has(id)) {
      id = `${id}-${items.length + 1}`;
    }
    seenIds.add(id);

    const parsedOrder =
      typeof entry.order === 'number' && Number.isFinite(entry.order)
        ? Math.max(1, Math.round(entry.order))
        : items.length + 1;

    const menuItem: MenuItemConfig = {
      id,
      labelEn,
      labelHi,
      to,
      enabled: entry.enabled !== false,
      order: parsedOrder,
      highlightGold: Boolean(entry.highlightGold),
      isBrand: Boolean(entry.isBrand),
      openInNewTab: Boolean(entry.openInNewTab),
    };

    if (allowChildren) {
      menuItem.children = sanitizeSubItems(entry.children, id);
    }

    items.push(menuItem);
  }

  return items
    .sort((a, b) => a.order - b.order)
    .map((item, idx) => ({ ...item, order: idx + 1 }));
}

/**
 * Validates and sanitizes admin-submitted navigation menus on both client and server.
 */
export function sanitizeNavigationMenus(
  raw: unknown,
  fallback?: NavigationMenusConfig
): NavigationMenusConfig {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const headerMenu = Array.isArray(input.headerMenu)
    ? sanitizeMenuList(input.headerMenu, 'nav', 14, true)
    : fallback?.headerMenu || [];
  const topNetworkMenu = Array.isArray(input.topNetworkMenu)
    ? sanitizeMenuList(input.topNetworkMenu, 'net', 18, false)
    : fallback?.topNetworkMenu || [];
  const trendingTopicsMenu = Array.isArray(input.trendingTopicsMenu)
    ? sanitizeMenuList(input.trendingTopicsMenu, 'topic', 18, false)
    : fallback?.trendingTopicsMenu || [];

  return {
    headerMenu,
    topNetworkMenu,
    trendingTopicsMenu,
  };
}

export function resolveHeaderNavTabs(
  categories: Category[],
  customHeaderMenu?: MenuItemConfig[]
): HeaderNavTab[] {
  if (!Array.isArray(customHeaderMenu) || customHeaderMenu.length === 0) {
    return getHeaderNavTabs(categories);
  }
  const activeItems = [...customHeaderMenu]
    .filter((item) => item.enabled !== false)
    .sort((a, b) => a.order - b.order);

  return activeItems.map((item) => {
    const activeChildren: HeaderDropdownItem[] = (item.children || [])
      .filter((child) => child.enabled !== false)
      .map((child) => ({
        id: child.id,
        labelEn: child.labelEn,
        labelHi: child.labelHi,
        to: child.to,
        openInNewTab: child.openInNewTab,
      }));

    const prefixes = new Set<string>();
    if (!isExternalMenuUrl(item.to)) {
      prefixes.add(item.to);
    }
    for (const child of activeChildren) {
      if (!isExternalMenuUrl(child.to)) {
        prefixes.add(child.to);
      }
    }

    return {
      id: item.id,
      labelEn: item.labelEn,
      labelHi: item.labelHi,
      to: item.to,
      highlightGold: item.highlightGold,
      openInNewTab: item.openInNewTab,
      matchPrefixes: Array.from(prefixes),
      children: activeChildren.length > 0 ? activeChildren : undefined,
    };
  });
}

export function resolveTopNetworkLinks(
  brandNameEn: string,
  brandNameHi: string,
  customNetworkMenu?: MenuItemConfig[]
): NetworkTabItem[] {
  if (!Array.isArray(customNetworkMenu) || customNetworkMenu.length === 0) {
    return getTopNetworkLinks(brandNameEn, brandNameHi);
  }
  return [...customNetworkMenu]
    .filter((item) => item.enabled !== false)
    .sort((a, b) => a.order - b.order)
    .map((item) => ({
      id: item.id,
      labelEn: item.labelEn,
      labelHi: item.labelHi,
      to: item.to,
      isBrand: item.isBrand,
      openInNewTab: item.openInNewTab,
    }));
}

export function resolveTrendingTopicTabs(
  trendingSearches: string[],
  customTrendingMenu?: MenuItemConfig[]
): TrendingTopicTab[] {
  if (!Array.isArray(customTrendingMenu) || customTrendingMenu.length === 0) {
    return getTrendingTopicTabs(trendingSearches);
  }
  return [...customTrendingMenu]
    .filter((item) => item.enabled !== false)
    .sort((a, b) => a.order - b.order)
    .map((item) => {
      let query: string | undefined;
      if (item.to.startsWith('/search?')) {
        try {
          const parsed = new URL(item.to, 'https://livenow24x7.com');
          query = parsed.searchParams.get('q') || undefined;
        } catch {
          query = undefined;
        }
      }
      return {
        id: item.id,
        labelEn: item.labelEn,
        labelHi: item.labelHi,
        to: item.to,
        query,
        openInNewTab: item.openInNewTab,
      };
    });
}

export function getTabLabel(item: { labelEn: string; labelHi: string }, lang: Language): string {
  return lang === 'hi' ? item.labelHi : item.labelEn;
}
