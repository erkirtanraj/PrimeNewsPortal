import type {
  EditablePageConfig,
  FooterConfig,
  FooterLinkItem,
  PageContentSection,
  SiteSettings,
  UserAccountPageConfig,
} from '../types/news.ts';
import { sanitizeSafeUrl } from './editorial.ts';

const MAX_PAGES = 30;
const MAX_SECTIONS_PER_PAGE = 25;
const MAX_FOOTER_LINKS = 20;

export function buildDefaultSitePages(): EditablePageConfig[] {
  return [
    {
      slug: 'about',
      titleEn: 'About Our Newsroom',
      titleHi: 'हमारे न्यूज़ रूम के बारे में',
      subtitleEn: 'Independent bilingual digital journalism committed to accuracy and public accountability.',
      subtitleHi: 'सटीकता और जन-जवाबदेही के प्रति समर्पित स्वतंत्र द्विभाषी डिजिटल पत्रकारिता।',
      seoDescription: 'Learn about the Livenow24x7.com newsroom, editorial desks, and regional bureaus.',
      enabled: true,
      isSystem: true,
      showContactBox: true,
      showContactForm: false,
      sections: [
        {
          id: 'about-1',
          headingEn: 'Independent Bilingual Journalism',
          headingHi: 'स्वतंत्र द्विभाषी पत्रकारिता',
          bodyEn:
            'We publish verified national, regional state, economic, sports, and technology reporting simultaneously in Hindi and English with named correspondents and clear sourcing.',
          bodyHi:
            'हम हिंदी और अंग्रेज़ी दोनों में नामित संवाददाताओं और स्पष्ट स्रोतों के साथ सत्यापित राष्ट्रीय, क्षेत्रीय, आर्थिक, खेल और तकनीकी समाचार प्रकाशित करते हैं।',
        },
        {
          id: 'about-2',
          headingEn: 'Regional Bureaus',
          headingHi: 'क्षेत्रीय ब्यूरो',
          bodyEn:
            'Our state desks cover New Delhi, Bihar, Uttar Pradesh, Jharkhand, Rajasthan, and Maharashtra alongside dedicated parliamentary and financial reporting teams.',
          bodyHi:
            'हमारे राज्य डेस्क नई दिल्ली, बिहार, उत्तर प्रदेश, झारखंड, राजस्थान और महाराष्ट्र के साथ-साथ समर्पित संसदीय और वित्तीय रिपोर्टिंग टीमों को कवर करते हैं।',
        },
      ],
    },
    {
      slug: 'contact',
      titleEn: 'Contact Editorial Desk & News Tips',
      titleHi: 'संपादकीय डेस्क से संपर्क करें',
      subtitleEn: 'Reach our assignment desk, ombudsman, syndication team, or submit a news tip.',
      subtitleHi: 'हमारे असाइनमेंट डेस्क, संपादकीय टीम से संपर्क करें या समाचार सुझाव भेजें।',
      seoDescription: 'Contact the Livenow24x7.com editorial desk, news tips line, and corrections team.',
      enabled: true,
      isSystem: true,
      showContactBox: true,
      showContactForm: true,
      contactFormHeadingEn: 'Submit a Correction or News Tip',
      contactFormHeadingHi: 'सुधार अनुरोध या न्यूज़ टिप भेजें',
      contactSuccessMessageEn: 'Thank you. Your message has been logged for our duty desk editor.',
      contactSuccessMessageHi: 'धन्यवाद। आपका संदेश हमारे ड्यूटी डेस्क संपादक को भेज दिया गया है।',
      sections: [
        {
          id: 'contact-1',
          headingEn: 'Newsroom Inquiries & Corrections',
          headingHi: 'न्यूज़ रूम पूछताछ और सुधार',
          bodyEn:
            'Reach our assignment desk, ombudsman, or syndication team directly. Every reader correction request is reviewed within 24 hours.',
          bodyHi:
            'हमारे असाइनमेंट डेस्क, लोकपाल या सिंडिकेशन टीम से सीधे संपर्क करें। पाठकों के प्रत्येक सुधार अनुरोध की 24 घंटे के भीतर समीक्षा की जाती है।',
        },
      ],
    },
    {
      slug: 'editorial-policy',
      titleEn: 'Editorial Policy & Verification Standards',
      titleHi: 'संपादकीय नीति एवं सत्यापन मानक',
      subtitleEn: 'How our reporters verify facts, source documents, and uphold newsroom independence.',
      subtitleHi: 'हमारे संवाददाता तथ्यों का सत्यापन कैसे करते हैं और संपादकीय स्वतंत्रता बनाए रखते हैं।',
      seoDescription: 'Read our two-source verification standards and editorial independence charter.',
      enabled: true,
      isSystem: true,
      showContactBox: true,
      showContactForm: false,
      sections: [
        {
          id: 'editorial-1',
          headingEn: 'Two-Source Verification',
          headingHi: 'दो-स्रोत सत्यापन मानक',
          bodyEn:
            'Every breaking alert and investigative report requires documentary proof or corroboration from two independent sources prior to publication.',
          bodyHi:
            'प्रकाशन से पहले हर ब्रेकिंग अलर्ट और खोजी रिपोर्ट के लिए दस्तावेज़ी प्रमाण या दो स्वतंत्र स्रोतों की पुष्टि आवश्यक होती है।',
        },
        {
          id: 'editorial-2',
          headingEn: 'Separation of News and Advertising',
          headingHi: 'समाचार और विज्ञापन का पृथक्करण',
          bodyEn:
            'Commercial partnerships and sponsored content are labeled transparently and never influence newsroom coverage or rankings.',
          bodyHi:
            'व्यावसायिक साझेदारी और प्रायोजित सामग्री को पारदर्शी रूप से लेबल किया जाता है और यह कभी भी संपादकीय कवरेज को प्रभावित नहीं करती।',
        },
      ],
    },
    {
      slug: 'corrections-policy',
      titleEn: 'Corrections & Accountability Policy',
      titleHi: 'सुधार एवं जवाबदेही नीति',
      subtitleEn: 'Transparent handling of factual amendments and revision timestamps.',
      subtitleHi: 'तथ्यात्मक संशोधनों और अपडेट समय-चिह्न का पारदर्शी प्रबंधन।',
      seoDescription: 'Our policy on issuing prompt, transparent factual corrections and clarifications.',
      enabled: true,
      isSystem: true,
      showContactBox: true,
      showContactForm: false,
      sections: [
        {
          id: 'corrections-1',
          headingEn: 'Prompt, Transparent Updates',
          headingHi: 'त्वरित और पारदर्शी सुधार',
          bodyEn:
            'When factual errors occur, we amend the article promptly, preserve revision timestamps, and append a dated correction notice detailing what changed.',
          bodyHi:
            'यदि किसी लेख में तथ्यात्मक त्रुटि होती है, तो हम उसे तुरंत सुधारते हैं, संशोधन समय सुरक्षित रखते हैं और परिवर्तन का स्पष्ट नोटिस जोड़ते हैं।',
        },
      ],
    },
    {
      slug: 'privacy-policy',
      titleEn: 'Privacy Policy & Reader Data Protection',
      titleHi: 'गोपनीयता नीति एवं डेटा सुरक्षा',
      subtitleEn: 'How we protect reader privacy, cookies, bookmarks, and consent choices.',
      subtitleHi: 'हम पाठकों की गोपनीयता, कुकीज़, बुकमार्क और सहमति विकल्पों की सुरक्षा कैसे करते हैं।',
      seoDescription: 'Read our privacy policy covering reader accounts, cookies, and advertising consent.',
      enabled: true,
      isSystem: true,
      showContactBox: true,
      showContactForm: false,
      sections: [
        {
          id: 'privacy-1',
          headingEn: 'Minimal Collection & User Control',
          headingHi: 'न्यूनतम डेटा संग्रह और उपयोगकर्ता नियंत्रण',
          bodyEn:
            'Public journalism is freely readable without creating an account. Optional reader bookmarks and preferences are stored strictly under owner-isolated database rules.',
          bodyHi:
            'सार्वजनिक समाचार बिना खाता बनाए निःशुल्क पढ़े जा सकते हैं। वैकल्पिक पाठक बुकमार्क और प्राथमिकताएँ केवल खाताधारक के सुरक्षित नियंत्रण में सहेजी जाती हैं।',
        },
        {
          id: 'privacy-2',
          headingEn: 'Advertising & Consent Choices',
          headingHi: 'विज्ञापन और सहमति विकल्प',
          bodyEn:
            'You can update your ad personalization and cookie preferences at any time using the Privacy & Ad Choices control in the site footer.',
          bodyHi:
            'आप किसी भी समय फ़ुटर में उपलब्ध गोपनीयता व विज्ञापन विकल्प के माध्यम से अपनी सहमति प्राथमिकताएँ बदल सकते हैं।',
        },
      ],
    },
    {
      slug: 'terms',
      titleEn: 'Terms & Conditions',
      titleHi: 'नियम एवं शर्तें',
      subtitleEn: 'Guidelines for reading, quoting, commenting, and using our digital services.',
      subtitleHi: 'हमारे डिजिटल प्लेटफ़ॉर्म के उपयोग, उद्धरण और टिप्पणी दिशानिर्देश।',
      seoDescription: 'Terms of use and community commenting guidelines.',
      enabled: true,
      isSystem: true,
      showContactBox: true,
      showContactForm: false,
      sections: [
        {
          id: 'terms-1',
          headingEn: 'Content Usage & Community Conduct',
          headingHi: 'सामग्री उपयोग एवं सामुदायिक आचरण',
          bodyEn:
            'Readers may share links and brief quotations with attribution. Comments containing spam, abusive language, or impersonation are automatically filtered or removed.',
          bodyHi:
            'पाठक उचित श्रेय के साथ लिंक और संक्षिप्त उद्धरण साझा कर सकते हैं। स्पैम, अभद्र भाषा या भ्रामक टिप्पणियों को हटा दिया जाता है।',
        },
      ],
    },
    {
      slug: 'advertiser-disclosure',
      titleEn: 'Advertiser & Monetization Disclosure',
      titleHi: 'विज्ञापन प्रकटीकरण नीति',
      subtitleEn: 'Clear labeling of display banners, ad networks, and sponsored partner features.',
      subtitleHi: 'डिस्प्ले बैनर, विज्ञापन नेटवर्क और प्रायोजित पार्टनर सामग्री की स्पष्ट पहचान।',
      seoDescription: 'How advertisements, Google AdSense, and sponsored stories are disclosed.',
      enabled: true,
      isSystem: true,
      showContactBox: true,
      showContactForm: false,
      sections: [
        {
          id: 'disclosure-1',
          headingEn: 'Transparent Advertising Slots',
          headingHi: 'पारदर्शी विज्ञापन स्लॉट',
          bodyEn:
            'Display banners, Google AdSense, Google Ad Manager placements, and sponsored modules are marked explicitly as Advertisement or Sponsored Partner Feature.',
          bodyHi:
            'डिस्प्ले बैनर, Google AdSense, Google Ad Manager और प्रायोजित मॉड्यूल स्पष्ट रूप से विज्ञापन या प्रायोजित सामग्री के रूप में चिह्नित होते हैं।',
        },
      ],
    },
  ];
}

export function buildDefaultFooterConfig(
  settings?: Pick<SiteSettings, 'brandNameEn' | 'taglineEn' | 'taglineHi'>
): FooterConfig {
  const brand = settings?.brandNameEn || 'Livenow24x7.com';
  return {
    aboutTextEn:
      settings?.taglineEn || 'Independent Indian Digital Journalism · Hindi & English',
    aboutTextHi:
      settings?.taglineHi || 'स्वतंत्र भारतीय डिजिटल पत्रकारिता · हिन्दी एवं अंग्रेज़ी',
    showRegionalDesks: true,
    regionalHeadingEn: 'Regional State Desks',
    regionalHeadingHi: 'राज्यों के डेस्क',
    sectionsHeadingEn: 'Editorial Sections',
    sectionsHeadingHi: 'समाचार अनुभाग',
    sectionLinks: [
      { id: 'fsec-1', labelEn: 'India News', labelHi: 'देश', to: '/category/india-news', enabled: true, order: 1 },
      { id: 'fsec-2', labelEn: 'World News', labelHi: 'दुनिया', to: '/category/world-news', enabled: true, order: 2 },
      { id: 'fsec-3', labelEn: 'Business & Markets', labelHi: 'बिज़नेस', to: '/category/business-news', enabled: true, order: 3 },
      { id: 'fsec-4', labelEn: 'Cricket & Sports', labelHi: 'क्रिकेट', to: '/category/cricket', enabled: true, order: 4 },
      { id: 'fsec-5', labelEn: 'Jobs & Railways', labelHi: 'नौकरी-रोजगार', to: '/category/jobs-employment', enabled: true, order: 5 },
      { id: 'fsec-6', labelEn: 'Technology', labelHi: 'टेक्नोलॉजी', to: '/category/technology', enabled: true, order: 6 },
      { id: 'fsec-7', labelEn: 'Opinion & Analysis', labelHi: 'विचार', to: '/category/opinion', enabled: true, order: 7 },
    ],
    policiesHeadingEn: 'Editorial Standards & Policies',
    policiesHeadingHi: 'संपादकीय मानक व नीतियाँ',
    policyLinks: [
      { id: 'fpol-1', labelEn: 'About Us', labelHi: 'हमारे बारे में', to: '/page/about', enabled: true, order: 1 },
      { id: 'fpol-2', labelEn: 'Contact Newsroom', labelHi: 'संपर्क करें', to: '/page/contact', enabled: true, order: 2 },
      { id: 'fpol-3', labelEn: 'Editorial Policy', labelHi: 'संपादकीय नीति', to: '/page/editorial-policy', enabled: true, order: 3 },
      { id: 'fpol-4', labelEn: 'Corrections Policy', labelHi: 'सुधार नीति', to: '/page/corrections-policy', enabled: true, order: 4 },
      { id: 'fpol-5', labelEn: 'Privacy Policy', labelHi: 'गोपनीयता नीति', to: '/page/privacy-policy', enabled: true, order: 5 },
      { id: 'fpol-6', labelEn: 'Terms & Conditions', labelHi: 'नियम व शर्तें', to: '/page/terms', enabled: true, order: 6 },
      { id: 'fpol-7', labelEn: 'Advertiser Disclosure', labelHi: 'विज्ञापन प्रकटीकरण', to: '/page/advertiser-disclosure', enabled: true, order: 7 },
      { id: 'fpol-8', labelEn: 'Advertise With Us', labelHi: 'हमारे साथ विज्ञापन दें', to: '/advertise', enabled: true, order: 8, highlight: true },
    ],
    copyrightTextEn: `© {year} ${brand}. All rights reserved.`,
    copyrightTextHi: `© {year} ${brand}. सर्वाधिकार सुरक्षित।`,
    showUtilityLinks: true,
    showSocialLinks: true,
  };
}

export function buildDefaultUserAccountPageConfig(
  settings?: Pick<SiteSettings, 'contactEmail'>
): UserAccountPageConfig {
  return {
    kickerEn: 'Personalized Reader Desk',
    kickerHi: 'व्यक्तिगत समाचार प्रोफ़ाइल',
    titleEn: 'Reader Account & Personalization',
    titleHi: 'मेरा पाठक खाता',
    guestSubtitleEn:
      'Sign in with Google to sync bookmarks and category preferences securely to Firestore.',
    guestSubtitleHi:
      'क्लाउड पर बुकमार्क और व्यक्तिगत न्यूज़ फ़ीड सहेजने के लिए Google से साइन इन करें।',
    preferencesHeadingEn: 'Preferred Desks & Notifications',
    preferencesHeadingHi: 'आपकी पसंद की श्रेणियाँ',
    notificationsLabelEn: 'Enable breaking news and morning policy brief alerts',
    notificationsLabelHi: 'ब्रेकिंग न्यूज़ और लाइव अपडेट नोटिफिकेशन सक्षम करें',
    feedHeadingEn: 'Your Personalized Feed',
    feedHeadingHi: 'आपके लिए चुनिंदा खबरें',
    bookmarksHeadingEn: 'Saved Bookmarks',
    bookmarksHeadingHi: 'सहेजे गए लेख',
    historyHeadingEn: 'Reading History',
    historyHeadingHi: 'पठन इतिहास',
    supportBoxEnabled: true,
    supportTitleEn: 'Reader Account & Privacy Support',
    supportTitleHi: 'पाठक खाता एवं सहायता',
    supportBodyEn:
      'Your reading list, bookmarks, and topic preferences stay private to your account. Contact our reader desk for account or data deletion inquiries.',
    supportBodyHi:
      'आपकी पठन सूची, बुकमार्क और पसंद की श्रेणियाँ पूरी तरह निजी रहती हैं। खाते या डेटा सहायता के लिए हमारे पाठक डेस्क से संपर्क करें।',
    supportEmail: settings?.contactEmail || 'editorial@livenow24x7.com',
  };
}

function normalizeSlug(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
}

function sanitizeSafeMenuLink(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().slice(0, 300);
  if (!trimmed) return null;
  const safe = sanitizeSafeUrl(trimmed);
  if (safe === '#') return null;
  return safe;
}

export function sanitizeSitePages(
  input: unknown,
  fallback?: EditablePageConfig[]
): EditablePageConfig[] {
  const base = fallback && fallback.length > 0 ? fallback : buildDefaultSitePages();
  if (!Array.isArray(input)) return base;

  const seenSlugs = new Set<string>();
  const sanitized: EditablePageConfig[] = [];

  for (const raw of input) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const slug = normalizeSlug(item.slug);
    if (!slug || slug.length < 2 || seenSlugs.has(slug)) continue;

    const titleEn = typeof item.titleEn === 'string' ? item.titleEn.trim().slice(0, 140) : '';
    const titleHi = typeof item.titleHi === 'string' ? item.titleHi.trim().slice(0, 140) : '';
    if (!titleEn && !titleHi) continue;

    seenSlugs.add(slug);

    const rawSections = Array.isArray(item.sections) ? item.sections : [];
    const sections: PageContentSection[] = [];
    for (let idx = 0; idx < rawSections.length && sections.length < MAX_SECTIONS_PER_PAGE; idx += 1) {
      const sec = rawSections[idx];
      if (!sec || typeof sec !== 'object') continue;
      const s = sec as Record<string, unknown>;
      const headingEn = typeof s.headingEn === 'string' ? s.headingEn.trim().slice(0, 160) : '';
      const headingHi = typeof s.headingHi === 'string' ? s.headingHi.trim().slice(0, 160) : '';
      const bodyEn = typeof s.bodyEn === 'string' ? s.bodyEn.trim().slice(0, 6000) : '';
      const bodyHi = typeof s.bodyHi === 'string' ? s.bodyHi.trim().slice(0, 6000) : '';
      if (!headingEn && !headingHi && !bodyEn && !bodyHi) continue;
      const id =
        typeof s.id === 'string' && s.id.trim()
          ? s.id.trim().slice(0, 64)
          : `${slug}-sec-${sections.length + 1}`;
      sections.push({
        id,
        headingEn: headingEn || headingHi,
        headingHi: headingHi || headingEn,
        bodyEn: bodyEn || bodyHi,
        bodyHi: bodyHi || bodyEn,
      });
    }

    sanitized.push({
      slug,
      titleEn: titleEn || titleHi,
      titleHi: titleHi || titleEn,
      subtitleEn: typeof item.subtitleEn === 'string' ? item.subtitleEn.trim().slice(0, 260) : undefined,
      subtitleHi: typeof item.subtitleHi === 'string' ? item.subtitleHi.trim().slice(0, 260) : undefined,
      seoDescription:
        typeof item.seoDescription === 'string' ? item.seoDescription.trim().slice(0, 320) : undefined,
      enabled: item.enabled !== false,
      isSystem: Boolean(item.isSystem),
      showContactBox: item.showContactBox !== false,
      showContactForm: Boolean(item.showContactForm),
      contactFormHeadingEn:
        typeof item.contactFormHeadingEn === 'string'
          ? item.contactFormHeadingEn.trim().slice(0, 140)
          : undefined,
      contactFormHeadingHi:
        typeof item.contactFormHeadingHi === 'string'
          ? item.contactFormHeadingHi.trim().slice(0, 140)
          : undefined,
      contactSuccessMessageEn:
        typeof item.contactSuccessMessageEn === 'string'
          ? item.contactSuccessMessageEn.trim().slice(0, 260)
          : undefined,
      contactSuccessMessageHi:
        typeof item.contactSuccessMessageHi === 'string'
          ? item.contactSuccessMessageHi.trim().slice(0, 260)
          : undefined,
      sections,
      updatedAt: new Date().toISOString(),
    });

    if (sanitized.length >= MAX_PAGES) break;
  }

  return sanitized.length > 0 ? sanitized : base;
}

function sanitizeFooterLinkList(input: unknown, fallback: FooterLinkItem[]): FooterLinkItem[] {
  if (!Array.isArray(input)) return fallback;
  const out: FooterLinkItem[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < input.length && out.length < MAX_FOOTER_LINKS; i += 1) {
    const raw = input[i];
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const to = sanitizeSafeMenuLink(item.to);
    if (!to) continue;
    const labelEn = typeof item.labelEn === 'string' ? item.labelEn.trim().slice(0, 70) : '';
    const labelHi = typeof item.labelHi === 'string' ? item.labelHi.trim().slice(0, 70) : '';
    if (!labelEn && !labelHi) continue;
    let id =
      typeof item.id === 'string' && item.id.trim()
        ? item.id.trim().slice(0, 64)
        : `flink-${out.length + 1}`;
    if (seenIds.has(id)) id = `${id}-${out.length + 1}`;
    seenIds.add(id);

    out.push({
      id,
      labelEn: labelEn || labelHi,
      labelHi: labelHi || labelEn,
      to,
      enabled: item.enabled !== false,
      order: typeof item.order === 'number' && Number.isFinite(item.order) ? item.order : out.length + 1,
      highlight: Boolean(item.highlight),
      openInNewTab: Boolean(item.openInNewTab),
    });
  }

  return out
    .sort((a, b) => a.order - b.order)
    .map((item, idx) => ({ ...item, order: idx + 1 }));
}

export function sanitizeFooterConfig(
  input: unknown,
  fallback?: FooterConfig
): FooterConfig {
  const base = fallback || buildDefaultFooterConfig();
  if (!input || typeof input !== 'object') return base;
  const obj = input as Record<string, unknown>;

  return {
    aboutTextEn:
      typeof obj.aboutTextEn === 'string' ? obj.aboutTextEn.trim().slice(0, 280) : base.aboutTextEn,
    aboutTextHi:
      typeof obj.aboutTextHi === 'string' ? obj.aboutTextHi.trim().slice(0, 280) : base.aboutTextHi,
    showRegionalDesks:
      typeof obj.showRegionalDesks === 'boolean' ? obj.showRegionalDesks : base.showRegionalDesks,
    regionalHeadingEn:
      typeof obj.regionalHeadingEn === 'string' && obj.regionalHeadingEn.trim()
        ? obj.regionalHeadingEn.trim().slice(0, 80)
        : base.regionalHeadingEn,
    regionalHeadingHi:
      typeof obj.regionalHeadingHi === 'string' && obj.regionalHeadingHi.trim()
        ? obj.regionalHeadingHi.trim().slice(0, 80)
        : base.regionalHeadingHi,
    sectionsHeadingEn:
      typeof obj.sectionsHeadingEn === 'string' && obj.sectionsHeadingEn.trim()
        ? obj.sectionsHeadingEn.trim().slice(0, 80)
        : base.sectionsHeadingEn,
    sectionsHeadingHi:
      typeof obj.sectionsHeadingHi === 'string' && obj.sectionsHeadingHi.trim()
        ? obj.sectionsHeadingHi.trim().slice(0, 80)
        : base.sectionsHeadingHi,
    sectionLinks: sanitizeFooterLinkList(obj.sectionLinks, base.sectionLinks),
    policiesHeadingEn:
      typeof obj.policiesHeadingEn === 'string' && obj.policiesHeadingEn.trim()
        ? obj.policiesHeadingEn.trim().slice(0, 80)
        : base.policiesHeadingEn,
    policiesHeadingHi:
      typeof obj.policiesHeadingHi === 'string' && obj.policiesHeadingHi.trim()
        ? obj.policiesHeadingHi.trim().slice(0, 80)
        : base.policiesHeadingHi,
    policyLinks: sanitizeFooterLinkList(obj.policyLinks, base.policyLinks),
    copyrightTextEn:
      typeof obj.copyrightTextEn === 'string' && obj.copyrightTextEn.trim()
        ? obj.copyrightTextEn.trim().slice(0, 180)
        : base.copyrightTextEn,
    copyrightTextHi:
      typeof obj.copyrightTextHi === 'string' && obj.copyrightTextHi.trim()
        ? obj.copyrightTextHi.trim().slice(0, 180)
        : base.copyrightTextHi,
    showUtilityLinks:
      typeof obj.showUtilityLinks === 'boolean' ? obj.showUtilityLinks : base.showUtilityLinks,
    showSocialLinks:
      typeof obj.showSocialLinks === 'boolean' ? obj.showSocialLinks : base.showSocialLinks,
  };
}

export function sanitizeUserAccountPageConfig(
  input: unknown,
  fallback?: UserAccountPageConfig
): UserAccountPageConfig {
  const base = fallback || buildDefaultUserAccountPageConfig();
  if (!input || typeof input !== 'object') return base;
  const obj = input as Record<string, unknown>;

  const pickStr = (val: unknown, fb: string, maxLen: number) =>
    typeof val === 'string' && val.trim() ? val.trim().slice(0, maxLen) : fb;

  const rawEmail = typeof obj.supportEmail === 'string' ? obj.supportEmail.trim().slice(0, 160) : '';
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) ? rawEmail : base.supportEmail;

  return {
    kickerEn: pickStr(obj.kickerEn, base.kickerEn, 80),
    kickerHi: pickStr(obj.kickerHi, base.kickerHi, 80),
    titleEn: pickStr(obj.titleEn, base.titleEn, 120),
    titleHi: pickStr(obj.titleHi, base.titleHi, 120),
    guestSubtitleEn: pickStr(obj.guestSubtitleEn, base.guestSubtitleEn, 300),
    guestSubtitleHi: pickStr(obj.guestSubtitleHi, base.guestSubtitleHi, 300),
    preferencesHeadingEn: pickStr(obj.preferencesHeadingEn, base.preferencesHeadingEn, 100),
    preferencesHeadingHi: pickStr(obj.preferencesHeadingHi, base.preferencesHeadingHi, 100),
    notificationsLabelEn: pickStr(obj.notificationsLabelEn, base.notificationsLabelEn, 180),
    notificationsLabelHi: pickStr(obj.notificationsLabelHi, base.notificationsLabelHi, 180),
    feedHeadingEn: pickStr(obj.feedHeadingEn, base.feedHeadingEn, 100),
    feedHeadingHi: pickStr(obj.feedHeadingHi, base.feedHeadingHi, 100),
    bookmarksHeadingEn: pickStr(obj.bookmarksHeadingEn, base.bookmarksHeadingEn, 100),
    bookmarksHeadingHi: pickStr(obj.bookmarksHeadingHi, base.bookmarksHeadingHi, 100),
    historyHeadingEn: pickStr(obj.historyHeadingEn, base.historyHeadingEn, 100),
    historyHeadingHi: pickStr(obj.historyHeadingHi, base.historyHeadingHi, 100),
    supportBoxEnabled:
      typeof obj.supportBoxEnabled === 'boolean' ? obj.supportBoxEnabled : base.supportBoxEnabled,
    supportTitleEn: pickStr(obj.supportTitleEn, base.supportTitleEn, 120),
    supportTitleHi: pickStr(obj.supportTitleHi, base.supportTitleHi, 120),
    supportBodyEn: pickStr(obj.supportBodyEn, base.supportBodyEn, 600),
    supportBodyHi: pickStr(obj.supportBodyHi, base.supportBodyHi, 600),
    supportEmail: validEmail,
  };
}

export function resolveSitePages(settings: Pick<SiteSettings, 'sitePages'>): EditablePageConfig[] {
  if (Array.isArray(settings.sitePages) && settings.sitePages.length > 0) {
    return settings.sitePages;
  }
  return buildDefaultSitePages();
}

export function findSitePageBySlug(
  settings: Pick<SiteSettings, 'sitePages'>,
  slug: string
): EditablePageConfig | null {
  const clean = normalizeSlug(slug);
  const pages = resolveSitePages(settings);
  const exact = pages.find((p) => p.slug === clean);
  if (exact) return exact;
  return pages.find((p) => p.slug === 'about') || pages[0] || null;
}

export function resolveFooterConfig(
  settings: Pick<SiteSettings, 'brandNameEn' | 'taglineEn' | 'taglineHi' | 'footerConfig'>
): FooterConfig {
  const defaults = buildDefaultFooterConfig(settings);
  if (!settings.footerConfig) return defaults;
  return {
    ...defaults,
    ...settings.footerConfig,
    sectionLinks:
      Array.isArray(settings.footerConfig.sectionLinks)
        ? settings.footerConfig.sectionLinks
        : defaults.sectionLinks,
    policyLinks:
      Array.isArray(settings.footerConfig.policyLinks)
        ? settings.footerConfig.policyLinks
        : defaults.policyLinks,
  };
}

export function resolveUserAccountPageConfig(
  settings: Pick<SiteSettings, 'contactEmail' | 'userAccountPage'>
): UserAccountPageConfig {
  const defaults = buildDefaultUserAccountPageConfig(settings);
  if (!settings.userAccountPage) return defaults;
  return {
    ...defaults,
    ...settings.userAccountPage,
  };
}
