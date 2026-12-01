import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDefaultFooterConfig,
  buildDefaultSitePages,
  buildDefaultUserAccountPageConfig,
  findSitePageBySlug,
  resolveFooterConfig,
  resolveUserAccountPageConfig,
  sanitizeFooterConfig,
  sanitizeSitePages,
  sanitizeUserAccountPageConfig,
} from './site-pages.ts';

test('buildDefaultSitePages includes all core institutional pages including contact and privacy-policy', () => {
  const pages = buildDefaultSitePages();
  const slugs = pages.map((p) => p.slug);
  assert.ok(slugs.includes('about'));
  assert.ok(slugs.includes('contact'));
  assert.ok(slugs.includes('privacy-policy'));
  assert.ok(slugs.includes('editorial-policy'));
  assert.ok(slugs.includes('corrections-policy'));
  assert.ok(slugs.includes('terms'));
  assert.ok(slugs.includes('advertiser-disclosure'));

  const contact = pages.find((p) => p.slug === 'contact');
  assert.equal(contact?.showContactForm, true);
  assert.ok((contact?.sections.length || 0) >= 1);
});

test('sanitizeSitePages normalizes slugs, strips invalid/duplicate entries, and preserves custom pages', () => {
  const sanitized = sanitizeSitePages([
    {
      slug: 'Privacy Policy!!',
      titleEn: 'Updated Privacy Policy',
      titleHi: 'अद्यतन गोपनीयता नीति',
      enabled: true,
      sections: [
        { id: 's1', headingEn: 'Data Rights', headingHi: 'डेटा अधिकार', bodyEn: 'Full details.', bodyHi: 'पूरा विवरण।' },
      ],
    },
    {
      // duplicate slug should be skipped
      slug: 'privacy-policy',
      titleEn: 'Duplicate Ignored',
      titleHi: 'Duplicate',
      enabled: true,
      sections: [],
    },
    {
      slug: 'grievance-officer',
      titleEn: 'Grievance Redressal Officer',
      titleHi: 'शिकायत निवारण अधिकारी',
      enabled: true,
      showContactForm: true,
      sections: [
        { id: 'g1', headingEn: 'How to File', headingHi: '', bodyEn: 'Write to us within 7 days.', bodyHi: '' },
      ],
    },
  ]);

  assert.equal(sanitized.length, 2);
  assert.equal(sanitized[0].slug, 'privacy-policy');
  assert.equal(sanitized[0].titleEn, 'Updated Privacy Policy');
  assert.equal(sanitized[1].slug, 'grievance-officer');
  assert.equal(sanitized[1].sections[0].headingHi, 'How to File');
  assert.equal(findSitePageBySlug({ sitePages: sanitized }, 'grievance-officer')?.titleEn, 'Grievance Redressal Officer');
});

test('sanitizeFooterConfig blocks javascript/data URLs and normalizes link ordering', () => {
  const defaults = buildDefaultFooterConfig({
    brandNameEn: 'Livenow24x7.com',
    taglineEn: 'Live News',
    taglineHi: 'लाइव न्यूज़',
  });

  const clean = sanitizeFooterConfig(
    {
      ...defaults,
      copyrightTextEn: '© {year} Livenow24x7.com Media Network',
      policyLinks: [
        { id: 'bad1', labelEn: 'XSS', labelHi: 'XSS', to: 'javascript:alert(1)', enabled: true, order: 1 },
        { id: 'bad2', labelEn: 'Data', labelHi: 'Data', to: 'data:text/html,hi', enabled: true, order: 2 },
        { id: 'ok2', labelEn: 'Terms', labelHi: 'नियम', to: '/page/terms', enabled: true, order: 10 },
        { id: 'ok1', labelEn: 'Privacy', labelHi: 'गोपनीयता', to: '/page/privacy-policy', enabled: true, order: 3 },
      ],
    },
    defaults
  );

  assert.equal(clean.policyLinks.length, 2);
  assert.equal(clean.policyLinks[0].id, 'ok1');
  assert.equal(clean.policyLinks[0].order, 1);
  assert.equal(clean.policyLinks[1].id, 'ok2');
  assert.equal(clean.policyLinks[1].order, 2);
  assert.equal(
    resolveFooterConfig({ brandNameEn: 'Livenow24x7.com', taglineEn: '', taglineHi: '', footerConfig: clean }).copyrightTextEn,
    '© {year} Livenow24x7.com Media Network'
  );
});

test('sanitizeUserAccountPageConfig validates support email and preserves edited bilingual copy', () => {
  const defaults = buildDefaultUserAccountPageConfig({ contactEmail: 'editorial@livenow24x7.com' });
  const sanitized = sanitizeUserAccountPageConfig(
    {
      titleEn: 'My Livenow24x7 Profile',
      titleHi: 'मेरी Livenow24x7 प्रोफ़ाइल',
      supportBoxEnabled: true,
      supportTitleEn: 'Reader Helpdesk',
      supportEmail: 'not-an-email',
    },
    defaults
  );

  assert.equal(sanitized.titleEn, 'My Livenow24x7 Profile');
  assert.equal(sanitized.titleHi, 'मेरी Livenow24x7 प्रोफ़ाइल');
  assert.equal(sanitized.supportTitleEn, 'Reader Helpdesk');
  assert.equal(sanitized.supportEmail, 'editorial@livenow24x7.com');

  const resolved = resolveUserAccountPageConfig({
    contactEmail: 'editorial@livenow24x7.com',
    userAccountPage: sanitized,
  });
  assert.equal(resolved.titleEn, 'My Livenow24x7 Profile');
});
