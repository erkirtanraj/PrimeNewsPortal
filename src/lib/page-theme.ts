export type PageThemeKey =
  | 'home'
  | 'india'
  | 'states'
  | 'business'
  | 'sports'
  | 'tech'
  | 'culture'
  | 'opinion'
  | 'live'
  | 'video'
  | 'photos'
  | 'search'
  | 'account'
  | 'institutional'
  | 'admin';

export interface PageThemeSpec {
  key: PageThemeKey;
  labelEn: string;
  labelHi: string;
  /** Primary RGB channels (light-mode text/button accent — guaranteed >=4.5:1 with white text) */
  rgbPrimary: [number, number, number];
  /** Secondary RGB channels for refined chromatic RGB header & page wash blends */
  rgbSecondary: [number, number, number];
  /** Tertiary RGB channels completing the Red-Green-Blue chromatic accent rail */
  rgbTertiary: [number, number, number];
  /** Optical-compensated luminous RGB ink for dark mode surfaces (#0B0E14) */
  rgbDarkInk: [number, number, number];
}

export const PAGE_THEMES: Record<PageThemeKey, PageThemeSpec> = {
  home: {
    key: 'home',
    labelEn: 'Front Page',
    labelHi: 'मुख्य पृष्ठ',
    rgbPrimary: [185, 28, 28],
    rgbSecondary: [29, 78, 216],
    rgbTertiary: [5, 122, 85],
    rgbDarkInk: [248, 113, 113],
  },
  india: {
    key: 'india',
    labelEn: 'National Desk',
    labelHi: 'राष्ट्रीय डेस्क',
    rgbPrimary: [190, 24, 34],
    rgbSecondary: [194, 65, 12],
    rgbTertiary: [30, 64, 175],
    rgbDarkInk: [252, 129, 129],
  },
  states: {
    key: 'states',
    labelEn: 'Regional Bureaus',
    labelHi: 'राज्य ब्यूरो',
    rgbPrimary: [67, 56, 202],
    rgbSecondary: [37, 99, 235],
    rgbTertiary: [14, 116, 144],
    rgbDarkInk: [165, 180, 252],
  },
  sports: {
    key: 'sports',
    labelEn: 'Sports & Cricket',
    labelHi: 'खेल और क्रिकेट',
    rgbPrimary: [4, 120, 87],
    rgbSecondary: [13, 148, 136],
    rgbTertiary: [29, 78, 216],
    rgbDarkInk: [52, 211, 153],
  },
  business: {
    key: 'business',
    labelEn: 'Business & Economy',
    labelHi: 'व्यापार व अर्थव्यवस्था',
    rgbPrimary: [29, 78, 216],
    rgbSecondary: [3, 105, 161],
    rgbTertiary: [4, 120, 87],
    rgbDarkInk: [96, 165, 250],
  },
  tech: {
    key: 'tech',
    labelEn: 'Technology & Auto',
    labelHi: 'टेक्नोलॉजी व ऑटो',
    rgbPrimary: [14, 116, 144],
    rgbSecondary: [37, 99, 235],
    rgbTertiary: [79, 70, 229],
    rgbDarkInk: [56, 189, 248],
  },
  culture: {
    key: 'culture',
    labelEn: 'Entertainment & Culture',
    labelHi: 'मनोरंजन व जीवनशैली',
    rgbPrimary: [162, 28, 175],
    rgbSecondary: [190, 24, 93],
    rgbTertiary: [109, 40, 217],
    rgbDarkInk: [232, 121, 249],
  },
  opinion: {
    key: 'opinion',
    labelEn: 'Opinion & Features',
    labelHi: 'विचार एवं विशेष',
    rgbPrimary: [161, 72, 10],
    rgbSecondary: [185, 28, 28],
    rgbTertiary: [15, 118, 110],
    rgbDarkInk: [251, 191, 36],
  },
  live: {
    key: 'live',
    labelEn: 'Live Coverage',
    labelHi: 'लाइव कवरेज',
    rgbPrimary: [200, 30, 30],
    rgbSecondary: [217, 70, 15],
    rgbTertiary: [37, 99, 235],
    rgbDarkInk: [248, 113, 113],
  },
  video: {
    key: 'video',
    labelEn: 'Videos & Live TV',
    labelHi: 'वीडियो व लाइव टीवी',
    rgbPrimary: [37, 99, 235],
    rgbSecondary: [79, 70, 229],
    rgbTertiary: [14, 116, 144],
    rgbDarkInk: [96, 165, 250],
  },
  photos: {
    key: 'photos',
    labelEn: 'Photo Stories',
    labelHi: 'फोटो स्टोरीज़',
    rgbPrimary: [109, 40, 217],
    rgbSecondary: [162, 28, 175],
    rgbTertiary: [37, 99, 235],
    rgbDarkInk: [196, 181, 253],
  },
  search: {
    key: 'search',
    labelEn: 'Search Archive',
    labelHi: 'समाचार खोज',
    rgbPrimary: [15, 118, 110],
    rgbSecondary: [2, 132, 199],
    rgbTertiary: [67, 56, 202],
    rgbDarkInk: [45, 212, 191],
  },
  account: {
    key: 'account',
    labelEn: 'Reader Account',
    labelHi: 'पाठक खाता',
    rgbPrimary: [30, 64, 175],
    rgbSecondary: [15, 118, 110],
    rgbTertiary: [109, 40, 217],
    rgbDarkInk: [147, 197, 253],
  },
  institutional: {
    key: 'institutional',
    labelEn: 'Editorial Standards',
    labelHi: 'संपादकीय मानक',
    rgbPrimary: [146, 64, 14],
    rgbSecondary: [51, 65, 85],
    rgbTertiary: [15, 118, 110],
    rgbDarkInk: [251, 191, 36],
  },
  admin: {
    key: 'admin',
    labelEn: 'Newsroom CMS',
    labelHi: 'संपादकीय CMS',
    rgbPrimary: [185, 28, 28],
    rgbSecondary: [30, 64, 175],
    rgbTertiary: [4, 120, 87],
    rgbDarkInk: [248, 113, 113],
  },
};

const STATE_SLUGS = new Set([
  'bihar-news',
  'jharkhand-news',
  'uttar-pradesh-news',
  'delhi-news',
  'rajasthan-news',
  'maharashtra-news',
]);

const SPORTS_SLUGS = new Set(['sports-news', 'cricket']);
const BUSINESS_SLUGS = new Set(['business-news', 'education', 'jobs-employment']);
const TECH_SLUGS = new Set(['technology', 'automobile']);
const CULTURE_SLUGS = new Set(['entertainment', 'bollywood', 'lifestyle', 'viral-news']);
const OPINION_SLUGS = new Set(['opinion', 'health', 'religion']);

export function resolveCategoryThemeKey(categorySlug?: string | null): PageThemeKey {
  if (!categorySlug) return 'india';
  const slug = categorySlug.toLowerCase();
  if (STATE_SLUGS.has(slug)) return 'states';
  if (SPORTS_SLUGS.has(slug)) return 'sports';
  if (BUSINESS_SLUGS.has(slug)) return 'business';
  if (TECH_SLUGS.has(slug)) return 'tech';
  if (CULTURE_SLUGS.has(slug)) return 'culture';
  if (OPINION_SLUGS.has(slug)) return 'opinion';
  if (slug === 'photo-gallery') return 'photos';
  if (slug === 'video-news') return 'video';
  return 'india';
}

export function resolvePageTheme(pathname: string): PageThemeSpec {
  const clean = (pathname || '/').split('?')[0].replace(/\/+$/, '') || '/';

  if (clean === '/') return PAGE_THEMES.home;
  if (clean.startsWith('/admin')) return PAGE_THEMES.admin;
  if (clean.startsWith('/live-tv') || clean.startsWith('/video')) return PAGE_THEMES.video;
  if (clean.startsWith('/live')) return PAGE_THEMES.live;
  if (clean.startsWith('/photos')) return PAGE_THEMES.photos;
  if (clean.startsWith('/search')) return PAGE_THEMES.search;
  if (clean.startsWith('/account')) return PAGE_THEMES.account;
  if (clean.startsWith('/page/')) return PAGE_THEMES.institutional;

  const catMatch = clean.match(/^\/category\/([^/]+)/);
  if (catMatch) {
    return PAGE_THEMES[resolveCategoryThemeKey(catMatch[1])];
  }

  const newsMatch = clean.match(/^\/news\/([^/]+)/);
  if (newsMatch) {
    return PAGE_THEMES[resolveCategoryThemeKey(newsMatch[1])];
  }

  return PAGE_THEMES.home;
}

/** WCAG 2.1 relative luminance helper for contrast verification */
export function relativeLuminance([r, g, b]: [number, number, number]): number {
  const [rs, gs, bs] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

export function contrastRatio(
  fg: [number, number, number],
  bg: [number, number, number]
): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}
