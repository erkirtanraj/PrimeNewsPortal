import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, Clock, HelpCircle, LogIn, LogOut, ShieldCheck, Sliders } from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { useDocumentSeo } from '../hooks/useDocumentSeo';
import { resolveUserAccountPageConfig } from '../lib/site-pages';

export function AccountPage() {
  const {
    lang,
    articles,
    categories,
    settings,
    firebaseUser,
    isFirebaseAdmin,
    signInWithGoogle,
    signOutReader,
    bookmarks,
    readingHistory,
    preferences,
    updatePreferences,
  } = usePortal();

  const [authError, setAuthError] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const acctCopy = resolveUserAccountPageConfig(settings);

  useDocumentSeo({
    title: `${lang === 'hi' ? acctCopy.titleHi : acctCopy.titleEn} | ${settings.brandNameEn}`,
    description: lang === 'hi' ? acctCopy.guestSubtitleHi : acctCopy.guestSubtitleEn,
    canonicalPath: '/account',
  });

  const handleGoogleLogin = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in cancelled or failed.');
    }
  };

  const togglePreferredCategory = async (slug: string) => {
    const exists = preferences.preferredCategories.includes(slug);
    const next = exists
      ? preferences.preferredCategories.filter((s) => s !== slug)
      : [...preferences.preferredCategories, slug];
    await updatePreferences({ preferredCategories: next });
    setSavedToast('Preferences updated.');
    setTimeout(() => setSavedToast(null), 2000);
  };

  const personalizedArticles = articles.filter((a) =>
    preferences.preferredCategories.includes(a.categorySlug)
  );

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 space-y-10">
      <header className="rgb-page-masthead p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider rgb-accent-text">
            {lang === 'hi' ? acctCopy.kickerHi : acctCopy.kickerEn}
          </p>
          <h1 className="font-editorial text-3xl font-bold text-neutral-950 dark:text-white">
            {lang === 'hi' ? acctCopy.titleHi : acctCopy.titleEn}
          </h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-300">
            {firebaseUser
              ? `Signed in as ${firebaseUser.displayName || firebaseUser.email} (${firebaseUser.email})`
              : lang === 'hi'
                ? acctCopy.guestSubtitleHi
                : acctCopy.guestSubtitleEn}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {firebaseUser ? (
            <>
              {isFirebaseAdmin && (
                <Link
                  to="/admin"
                  className="rgb-accent-bg h-10 px-4 inline-flex items-center gap-2 text-xs font-semibold"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Open Editorial CMS</span>
                </Link>
              )}
              <button
                type="button"
                onClick={signOutReader}
                className="h-10 px-4 inline-flex items-center gap-2 text-xs font-semibold bg-white dark:bg-[#121722] border rgb-accent-border rgb-hover-accent transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>{lang === 'hi' ? 'साइन आउट' : 'Sign Out'}</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleGoogleLogin}
              className="h-10 px-5 inline-flex items-center gap-2 text-xs font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b]"
            >
              <LogIn className="w-4 h-4" />
              <span>{lang === 'hi' ? 'Google से साइन इन करें' : 'Sign In with Google'}</span>
            </button>
          )}
        </div>
      </header>

      {authError && (
        <div role="alert" className="border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-800 dark:text-red-200">
          {authError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Personalization Preferences & For You Feed */}
        <div className="lg:col-span-7 space-y-8">
          <section className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-xl font-bold text-neutral-950 dark:text-white inline-flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#b91c1c]" />
                {lang === 'hi' ? acctCopy.preferencesHeadingHi : acctCopy.preferencesHeadingEn}
              </h2>
              {savedToast && <span className="text-xs font-semibold text-emerald-600">{savedToast}</span>}
            </div>

            <div className="flex flex-wrap gap-2">
              {categories.slice(0, 16).map((cat) => {
                const active = preferences.preferredCategories.includes(cat.slug);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => togglePreferredCategory(cat.slug)}
                    className={`px-3 py-1.5 text-xs font-semibold border transition-colors ${
                      active
                        ? 'border-[#b91c1c] bg-[#b91c1c] text-white'
                        : 'border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:border-[#b91c1c]'
                    }`}
                  >
                    {lang === 'hi' ? cat.nameHi : cat.nameEn}
                  </button>
                );
              })}
            </div>

            <label className="flex items-center gap-2.5 text-xs text-neutral-700 dark:text-neutral-300 pt-2 border-t border-neutral-100 dark:border-neutral-800 cursor-pointer">
              <input
                type="checkbox"
                checked={preferences.notificationsEnabled}
                onChange={(e) => updatePreferences({ notificationsEnabled: e.target.checked })}
                className="accent-[#b91c1c]"
              />
              <span>
                {lang === 'hi' ? acctCopy.notificationsLabelHi : acctCopy.notificationsLabelEn}
              </span>
            </label>
          </section>

          <section className="space-y-4">
            <h2 className="font-editorial text-2xl font-bold text-neutral-950 dark:text-white">
              {lang === 'hi' ? acctCopy.feedHeadingHi : acctCopy.feedHeadingEn}
            </h2>
            <div className="divide-y divide-neutral-200 dark:divide-neutral-800 border-t border-neutral-200 dark:border-neutral-800">
              {personalizedArticles.slice(0, 5).map((art) => (
                <Link
                  key={art.id}
                  to={`/news/${art.categorySlug}/${art.slug}`}
                  className="py-4 block group space-y-1"
                >
                  <p className="font-editorial text-lg font-bold text-neutral-950 dark:text-white group-hover:text-[#b91c1c]">
                    {lang === 'hi' ? art.titleHi : art.titleEn}
                  </p>
                  <p className="text-xs text-neutral-500">
                    {art.authorName} · {art.readTimeMinutes} min read
                  </p>
                </Link>
              ))}
            </div>
          </section>
        </div>

        {/* Right: Bookmarks, Reading History & Reader Support Info */}
        <div className="lg:col-span-5 space-y-8">
          <section className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-6 space-y-4">
            <h2 className="font-editorial text-xl font-bold text-neutral-950 dark:text-white inline-flex items-center gap-2">
              <Bookmark className="w-4 h-4 text-[#b91c1c]" />
              {lang === 'hi' ? acctCopy.bookmarksHeadingHi : acctCopy.bookmarksHeadingEn} ({bookmarks.length})
            </h2>
            {bookmarks.length === 0 ? (
              <p className="text-xs text-neutral-500">
                {lang === 'hi'
                  ? 'अभी कोई लेख सहेजा नहीं गया है। किसी भी समाचार पृष्ठ पर "सहेजें" पर क्लिक करें।'
                  : 'No saved articles yet. Click "Save" on any article to build your reading list.'}
              </p>
            ) : (
              <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {bookmarks.map((bm) => (
                  <Link
                    key={bm.articleId}
                    to={`/news/${bm.categorySlug}/${bm.slug}`}
                    className="py-3 first:pt-0 block hover:text-[#b91c1c]"
                  >
                    <p className="text-sm font-semibold leading-snug">
                      {lang === 'hi' ? bm.titleHi || bm.titleEn : bm.titleEn}
                    </p>
                    <p className="text-[11px] font-data text-neutral-500 mt-0.5">
                      Saved {new Date(bm.savedAt).toLocaleDateString()}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-6 space-y-4">
            <h2 className="font-editorial text-xl font-bold text-neutral-950 dark:text-white inline-flex items-center gap-2">
              <Clock className="w-4 h-4 text-neutral-500" />
              {lang === 'hi' ? acctCopy.historyHeadingHi : acctCopy.historyHeadingEn}
            </h2>
            {readingHistory.length === 0 ? (
              <p className="text-xs text-neutral-500">Articles you open will appear here for quick return.</p>
            ) : (
              <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {readingHistory.slice(0, 6).map((item) => (
                  <Link
                    key={item.articleId}
                    to={`/news/${item.categorySlug}/${item.slug}`}
                    className="py-2.5 first:pt-0 block hover:text-[#b91c1c]"
                  >
                    <p className="text-xs font-semibold leading-snug">
                      {lang === 'hi' ? item.titleHi || item.titleEn : item.titleEn}
                    </p>
                    <p className="text-[11px] font-data text-neutral-500">
                      {new Date(item.readAt).toLocaleTimeString()}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {acctCopy.supportBoxEnabled && (
            <section className="bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-6 space-y-2.5">
              <h2 className="font-editorial text-lg font-bold text-neutral-950 dark:text-white inline-flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-[#b91c1c]" />
                {lang === 'hi' ? acctCopy.supportTitleHi : acctCopy.supportTitleEn}
              </h2>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed whitespace-pre-line">
                {lang === 'hi' ? acctCopy.supportBodyHi : acctCopy.supportBodyEn}
              </p>
              {acctCopy.supportEmail && (
                <p className="text-xs font-data text-neutral-700 dark:text-neutral-300 pt-1">
                  {lang === 'hi' ? 'सहायता ईमेल:' : 'Support Email:'}{' '}
                  <a href={`mailto:${acctCopy.supportEmail}`} className="rgb-accent-text hover:underline">
                    {acctCopy.supportEmail}
                  </a>
                </p>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
