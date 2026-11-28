import { Link } from 'react-router-dom';
import { ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import { usePortal } from '../context/PortalContext';

export function ConsentBanner() {
  const {
    lang,
    adSettings,
    adConsent,
    updateAdConsent,
    consentModalOpen,
    setConsentModalOpen,
  } = usePortal();

  const shouldShow = consentModalOpen || (adSettings.consentRequired && !adConsent.decided);
  if (!shouldShow) return null;

  const choose = (mode: 'personalized' | 'non_personalized' | 'essential_only') => {
    updateAdConsent(mode);
    setConsentModalOpen(false);
  };

  return (
    <aside
      role="dialog"
      aria-label={lang === 'hi' ? 'गोपनीयता एवं विज्ञापन विकल्प' : 'Privacy and Ad Choices'}
      className="fixed bottom-3 left-3 right-3 sm:left-auto sm:right-5 sm:bottom-5 z-50 sm:max-w-lg bg-white dark:bg-[#101624] border border-neutral-300 dark:border-neutral-700 shadow-2xl p-4 sm:p-5 no-print"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 rgb-accent-text shrink-0" aria-hidden="true" />
          <h2 className="text-sm font-bold text-neutral-950 dark:text-white">
            {lang === 'hi' ? 'गोपनीयता और विज्ञापन प्राथमिकताएँ' : 'Privacy & Ad Preferences'}
          </h2>
        </div>
        {adConsent.decided && (
          <button
            type="button"
            onClick={() => setConsentModalOpen(false)}
            aria-label={lang === 'hi' ? 'बंद करें' : 'Close privacy choices'}
            className="p-1 text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <p className="mt-2 text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
        {lang === 'hi'
          ? 'हम स्वतंत्र पत्रकारिता को निःशुल्क रखने के लिए प्रासंगिक और साझेदार विज्ञापन दिखाते हैं। आप वैयक्तिकृत विज्ञापन, गैर-वैयक्तिकृत प्रासंगिक विज्ञापन या केवल आवश्यक सेटिंग चुन सकते हैं।'
          : 'We use contextual and partner advertisements to keep independent journalism free. Choose personalized ads, non-personalized contextual ads, or essential-only mode at any time.'}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-neutral-500 dark:text-neutral-400">
        <Link to="/page/privacy-policy" className="underline rgb-hover-accent">
          {lang === 'hi' ? 'गोपनीयता नीति' : 'Privacy Policy'}
        </Link>
        <span aria-hidden="true">·</span>
        <Link to="/page/advertiser-disclosure" className="underline rgb-hover-accent">
          {lang === 'hi' ? 'विज्ञापन प्रकटीकरण' : 'Advertiser Disclosure'}
        </Link>
        {adConsent.decided && (
          <>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-data text-neutral-700 dark:text-neutral-200">
              <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
              {adConsent.mode.replace('_', ' ')}
            </span>
          </>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => choose('personalized')}
          className="px-3.5 py-2 text-xs font-semibold text-white rgb-accent-bg hover:opacity-90 transition-opacity"
        >
          {lang === 'hi' ? 'सभी स्वीकार करें' : 'Accept Personalized Ads'}
        </button>
        <button
          type="button"
          onClick={() => choose('non_personalized')}
          className="px-3.5 py-2 text-xs font-semibold border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800"
        >
          {lang === 'hi' ? 'गैर-वैयक्तिकृत विज्ञापन' : 'Non-Personalized Only'}
        </button>
        <button
          type="button"
          onClick={() => choose('essential_only')}
          className="px-3 py-2 text-xs font-medium text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white"
        >
          {lang === 'hi' ? 'केवल आवश्यक' : 'Essential Only'}
        </button>
      </div>
    </aside>
  );
}
