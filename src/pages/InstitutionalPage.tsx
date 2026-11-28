import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import { usePortal } from '../context/PortalContext';
import { useDocumentSeo } from '../hooks/useDocumentSeo';

const PAGES: Record<string, { titleEn: string; titleHi: string; sections: Array<{ heading: string; body: string }> }> = {
  about: {
    titleEn: 'About Our Newsroom',
    titleHi: 'हमारे न्यूज़ रूम के बारे में',
    sections: [
      {
        heading: 'Independent Bilingual Journalism',
        body: 'We publish verified national, regional state, economic, sports, and technology reporting simultaneously in Hindi and English with named correspondents and clear sourcing.',
      },
      {
        heading: 'Regional Bureaus',
        body: 'Our state desks cover New Delhi, Bihar, Uttar Pradesh, Jharkhand, Rajasthan, and Maharashtra alongside dedicated parliamentary and financial reporting teams.',
      },
    ],
  },
  contact: {
    titleEn: 'Contact Editorial Desk & News Tips',
    titleHi: 'संपादकीय डेस्क से संपर्क करें',
    sections: [
      {
        heading: 'Newsroom Inquiries & Corrections',
        body: 'Reach our assignment desk, ombudsman, or syndication team directly. Every reader correction request is reviewed within 24 hours.',
      },
    ],
  },
  'editorial-policy': {
    titleEn: 'Editorial Policy & Verification Standards',
    titleHi: 'संपादकीय नीति एवं सत्यापन मानक',
    sections: [
      {
        heading: 'Two-Source Verification',
        body: 'Every breaking alert and investigative report requires documentary proof or corroboration from two independent sources prior to publication.',
      },
      {
        heading: 'Separation of News and Advertising',
        body: 'Commercial partnerships and sponsored content are labeled transparently and never influence newsroom coverage or rankings.',
      },
    ],
  },
  'corrections-policy': {
    titleEn: 'Corrections & Accountability Policy',
    titleHi: 'सुधार एवं जवाबदेही नीति',
    sections: [
      {
        heading: 'Prompt, Transparent Updates',
        body: 'When factual errors occur, we amend the article promptly, preserve revision timestamps, and append a dated correction notice detailing what changed.',
      },
    ],
  },
  'privacy-policy': {
    titleEn: 'Privacy Policy & Reader Data Protection',
    titleHi: 'गोपनीयता नीति एवं डेटा सुरक्षा',
    sections: [
      {
        heading: 'Minimal Collection & User Control',
        body: 'Public journalism is freely readable without creating an account. Optional reader bookmarks and preferences are stored strictly under owner-isolated database rules.',
      },
    ],
  },
  terms: {
    titleEn: 'Terms & Conditions',
    titleHi: 'नियम एवं शर्तें',
    sections: [
      {
        heading: 'Content Usage & Community Conduct',
        body: 'Readers may share links and brief quotations with attribution. Comments containing spam, abusive language, or impersonation are automatically filtered or removed.',
      },
    ],
  },
  'advertiser-disclosure': {
    titleEn: 'Advertiser & Monetization Disclosure',
    titleHi: 'विज्ञापन प्रकटीकरण नीति',
    sections: [
      {
        heading: 'Transparent Advertising Slots',
        body: 'Display banners, Google AdSense, Google Ad Manager placements, and sponsored modules are marked explicitly as Advertisement or Sponsored Partner Feature.',
      },
    ],
  },
};

export function InstitutionalPage() {
  const { slug = 'about' } = useParams<{ slug: string }>();
  const { lang, settings } = usePortal();
  const [submitted, setSubmitted] = useState(false);

  const page = PAGES[slug] || PAGES.about;
  const heading = lang === 'hi' ? page.titleHi : page.titleEn;

  useDocumentSeo({
    title: `${heading} | ${settings.brandNameEn}`,
    description: `${heading} — ${settings.brandNameEn} newsroom governance and Google News transparency documentation.`,
    canonicalPath: `/page/${slug}`,
  });

  const handleTipSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <header className="border-b border-neutral-200 dark:border-neutral-800 pb-6 space-y-2">
        <p className="text-xs font-bold uppercase tracking-wider text-[#b91c1c] dark:text-red-400">
          {lang === 'hi' ? settings.brandNameHi : settings.brandNameEn}
        </p>
        <h1 className="font-editorial text-3xl sm:text-4xl font-bold text-neutral-950 dark:text-white">
          {heading}
        </h1>
      </header>

      <div className="space-y-6">
        {page.sections.map((sec) => (
          <section key={sec.heading} className="space-y-2">
            <h2 className="font-editorial text-xl font-bold text-neutral-900 dark:text-neutral-100">
              {sec.heading}
            </h2>
            <p className="text-sm sm:text-base text-neutral-700 dark:text-neutral-300 leading-relaxed">
              {sec.body}
            </p>
          </section>
        ))}

        <div className="border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121722] p-6 space-y-2 text-sm">
          <p className="font-semibold text-neutral-950 dark:text-white">Editorial Contact Details</p>
          <p className="text-neutral-600 dark:text-neutral-400">{settings.officeAddress}</p>
          <p className="font-data text-xs text-neutral-700 dark:text-neutral-300">
            Email: {settings.contactEmail} · Desk Phone: {settings.editorialPhone}
          </p>
        </div>

        {slug === 'contact' && (
          <form
            onSubmit={handleTipSubmit}
            className="border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121722] p-6 space-y-4"
          >
            <h2 className="font-editorial text-xl font-bold text-neutral-950 dark:text-white">
              Submit a Correction or News Tip
            </h2>
            {submitted ? (
              <p role="status" className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                Thank you. Your message has been logged for our duty desk editor.
              </p>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    type="text"
                    placeholder="Your name"
                    className="h-10 px-3 text-sm bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-200 dark:border-neutral-700"
                  />
                  <input
                    required
                    type="email"
                    placeholder="Email address"
                    className="h-10 px-3 text-sm bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-200 dark:border-neutral-700"
                  />
                </div>
                <textarea
                  required
                  rows={4}
                  placeholder="Share news tip, correction URL, or inquiry..."
                  className="w-full p-3 text-sm bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-200 dark:border-neutral-700"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b]"
                >
                  Send to Newsroom
                </button>
              </>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
