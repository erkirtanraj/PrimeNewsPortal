import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowDownUp, Radio, Star } from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { useDocumentSeo } from '../hooks/useDocumentSeo';
import { EditorialImage } from '../components/EditorialImage';

export function LivePage() {
  const { slug } = useParams<{ slug?: string }>();
  const { lang, liveEvents, settings } = usePortal();
  const [newestFirst, setNewestFirst] = useState(true);
  const [keyOnly, setKeyOnly] = useState(false);

  const selectedEvent = slug
    ? liveEvents.find((e) => e.slug === slug)
    : liveEvents[0];

  useDocumentSeo({
    title: selectedEvent
      ? `${lang === 'hi' ? selectedEvent.titleHi : selectedEvent.titleEn} | ${settings.brandNameEn}`
      : `Live Coverage | ${settings.brandNameEn}`,
    description: selectedEvent
      ? lang === 'hi'
        ? selectedEvent.summaryHi
        : selectedEvent.summaryEn
      : 'Real-time verified live blogs from Parliament, elections, and sports.',
    canonicalPath: slug ? `/live/${slug}` : '/live',
  });

  const orderedUpdates = useMemo(() => {
    if (!selectedEvent) return [];
    let list = [...selectedEvent.updates];
    if (keyOnly) list = list.filter((u) => u.isKeyUpdate);
    list.sort((a, b) =>
      newestFirst
        ? Date.parse(b.createdAt) - Date.parse(a.createdAt)
        : Date.parse(a.createdAt) - Date.parse(b.createdAt)
    );
    return list;
  }, [selectedEvent, newestFirst, keyOnly]);

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Live Blog Main Stream */}
        <div className="lg:col-span-8 space-y-6">
          {selectedEvent ? (
            <>
              <header className="space-y-4 border-b border-neutral-200 dark:border-neutral-800 pb-6">
                <div className="flex items-center gap-3 text-xs">
                  <span
                    className={`inline-flex items-center gap-1.5 font-bold uppercase tracking-wider ${
                      selectedEvent.status === 'live'
                        ? 'text-[#b91c1c] dark:text-red-400'
                        : 'text-neutral-600 dark:text-neutral-400'
                    }`}
                  >
                    <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                    {selectedEvent.status === 'live'
                      ? lang === 'hi'
                        ? 'लाइव जारी है'
                        : 'LIVE NOW'
                      : lang === 'hi'
                        ? 'कवरेज पूर्ण'
                        : 'COMPLETED COVERAGE'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-data text-neutral-500">
                    {lang === 'hi' ? 'अंतिम अपडेट:' : 'Updated'}{' '}
                    {new Date(selectedEvent.updatedAt).toLocaleTimeString()}
                  </span>
                </div>

                <h1 className="font-editorial text-3xl sm:text-4xl font-bold leading-tight text-neutral-950 dark:text-white">
                  {lang === 'hi' ? selectedEvent.titleHi : selectedEvent.titleEn}
                </h1>
                <p className="text-base text-neutral-600 dark:text-neutral-300 leading-relaxed">
                  {lang === 'hi' ? selectedEvent.summaryHi : selectedEvent.summaryEn}
                </p>

                <div className="aspect-[16/9] overflow-hidden bg-neutral-200 dark:bg-neutral-900">
                  <EditorialImage
                    src={selectedEvent.featuredImage}
                    alt={lang === 'hi' ? selectedEvent.titleHi : selectedEvent.titleEn}
                    priority
                  />
                </div>
              </header>

              {/* Controls: Newest/Oldest & Key Highlights */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setNewestFirst((v) => !v)}
                    className="h-9 px-3 inline-flex items-center gap-1.5 text-xs font-semibold border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#121722] hover:border-[#b91c1c]"
                  >
                    <ArrowDownUp className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {newestFirst
                        ? lang === 'hi'
                          ? 'नवीनतम पहले'
                          : 'Newest First'
                        : lang === 'hi'
                          ? 'प्रारंभ से'
                          : 'Oldest First'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setKeyOnly((v) => !v)}
                    aria-pressed={keyOnly}
                    className={`h-9 px-3 inline-flex items-center gap-1.5 text-xs font-semibold border transition-colors ${
                      keyOnly
                        ? 'border-[#b91c1c] bg-[#b91c1c] text-white'
                        : 'border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#121722]'
                    }`}
                  >
                    <Star className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{lang === 'hi' ? 'केवल मुख्य अपडेट' : 'Key Updates Only'}</span>
                  </button>
                </div>
                <span className="text-xs font-data text-neutral-500">
                  {orderedUpdates.length} {lang === 'hi' ? 'अपडेट' : 'entries'}
                </span>
              </div>

              {/* Timestamped Timeline */}
              <div className="space-y-4">
                {orderedUpdates.map((upd) => (
                  <article
                    key={upd.id}
                    className={`border p-5 space-y-2.5 bg-white dark:bg-[#121722] ${
                      upd.isKeyUpdate
                        ? 'border-[#b91c1c]/60 dark:border-red-500/50'
                        : 'border-neutral-200 dark:border-neutral-800'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                      <div className="flex items-center gap-2">
                        <time className="font-data font-semibold text-neutral-900 dark:text-neutral-100">
                          {new Date(upd.createdAt).toLocaleTimeString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </time>
                        {upd.isKeyUpdate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-bold text-[#b91c1c] dark:text-red-400">
                              {lang === 'hi' ? 'मुख्य बिंदु' : 'Key Highlight'}
                            </span>
                          </>
                        )}
                      </div>
                      <span>{upd.authorName}</span>
                    </div>
                    <h2 className="font-editorial text-xl font-bold text-neutral-950 dark:text-white leading-snug">
                      {lang === 'hi' ? upd.headlineHi : upd.headlineEn}
                    </h2>
                    <p className="text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed">
                      {lang === 'hi' ? upd.bodyHi : upd.bodyEn}
                    </p>
                  </article>
                ))}
              </div>
            </>
          ) : (
            <p className="text-sm text-neutral-500">No live coverage events available.</p>
          )}
        </div>

        {/* All Live Events Sidebar */}
        <aside className="lg:col-span-4 space-y-5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
            {lang === 'hi' ? 'सभी लाइव कवरेज' : 'All Live Blogs'}
          </h2>
          <div className="space-y-4">
            {liveEvents.map((ev) => (
              <Link
                key={ev.id}
                to={`/live/${ev.slug}`}
                className={`block border p-4 space-y-2 transition-colors ${
                  selectedEvent?.id === ev.id
                    ? 'border-[#b91c1c] bg-white dark:bg-[#121722]'
                    : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121722] hover:border-neutral-400'
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span
                    className={`font-bold uppercase ${
                      ev.status === 'live' ? 'text-[#b91c1c] dark:text-red-400' : 'text-neutral-500'
                    }`}
                  >
                    {ev.status === 'live' ? 'LIVE' : 'COMPLETED'}
                  </span>
                  <span className="font-data text-neutral-500">{ev.updates.length} updates</span>
                </div>
                <p className="font-editorial text-base font-bold text-neutral-950 dark:text-white leading-snug">
                  {lang === 'hi' ? ev.titleHi : ev.titleEn}
                </p>
              </Link>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
