import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Captions, Play, Radio, Search } from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { useDocumentSeo } from '../hooks/useDocumentSeo';
import { buildVideoJsonLd, formatDuration, sanitizeSafeUrl } from '../lib/editorial';
import { selectAdForPlacement } from '../lib/ad-engine';
import { EditorialImage } from '../components/EditorialImage';
import { AdSlot } from '../components/AdSlot';

export function VideoPage({ isLiveTv = false }: { isLiveTv?: boolean }) {
  const { slug } = useParams<{ slug?: string }>();
  const { lang, videos, articles, ads, settings } = usePortal();

  const [playlistFilter, setPlaylistFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [showCaptions, setShowCaptions] = useState(true);
  const [playbackSpeed, setPlaybackSpeed] = useState('1x');
  const [autoplay, setAutoplay] = useState(false);
  const [prerollDismissed, setPrerollDismissed] = useState(false);

  const selectedVideo = slug ? videos.find((v) => v.slug === slug) : videos[0];

  useEffect(() => {
    setPrerollDismissed(false);
  }, [selectedVideo?.id]);

  const hasEligiblePreroll = useMemo(() => {
    if (!selectedVideo || isLiveTv) return false;
    return Boolean(
      selectAdForPlacement(ads, {
        placement: 'video_preroll',
        language: lang,
        device: 'desktop',
        categorySlug: selectedVideo.categorySlug,
      })
    );
  }, [ads, lang, selectedVideo, isLiveTv]);

  const jsonLd = useMemo(() => {
    if (!selectedVideo || isLiveTv || typeof window === 'undefined') return undefined;
    return buildVideoJsonLd(selectedVideo, window.location.origin, lang);
  }, [selectedVideo, isLiveTv, lang]);

  useDocumentSeo({
    title: isLiveTv
      ? `${lang === 'hi' ? 'लाइव टीवी' : 'Live TV'} — ${settings.liveTvChannelName} | ${settings.brandNameEn}`
      : selectedVideo
        ? `${lang === 'hi' ? selectedVideo.titleHi : selectedVideo.titleEn} | ${settings.brandNameEn}`
        : `Video News | ${settings.brandNameEn}`,
    description: isLiveTv
      ? lang === 'hi'
        ? settings.liveTvTitleHi
        : settings.liveTvTitleEn
      : selectedVideo
        ? lang === 'hi'
          ? selectedVideo.descriptionHi
          : selectedVideo.descriptionEn
        : 'Video reports, explainers, and short vertical news reels.',
    canonicalPath: isLiveTv ? '/live-tv' : slug ? `/video/${slug}` : '/video',
    ogType: 'video.other',
    jsonLd,
  });

  const playlists = useMemo(
    () => ['all', ...Array.from(new Set(videos.map((v) => v.playlist)))],
    [videos]
  );

  const filteredVideos = useMemo(() => {
    return videos.filter((v) => {
      if (playlistFilter !== 'all' && v.playlist !== playlistFilter) return false;
      if (query.trim()) {
        const blob = `${v.titleEn} ${v.titleHi} ${v.descriptionEn} ${v.playlist}`.toLowerCase();
        if (!blob.includes(query.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [videos, playlistFilter, query]);

  if (isLiveTv) {
    const safeStream = sanitizeSafeUrl(settings.liveTvStreamUrl);
    return (
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 space-y-8">
        <header className="rgb-page-masthead p-5 sm:p-6 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 text-xs font-bold uppercase tracking-wider rgb-accent-text">
              <Radio className="w-4 h-4" aria-hidden="true" />
              <span>{settings.liveTvChannelName}</span>
              <span aria-hidden="true">·</span>
              <span>{settings.liveTvActive ? (lang === 'hi' ? 'सीधा प्रसारण' : 'ON AIR') : 'OFF AIR'}</span>
            </div>
            <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-neutral-950 dark:text-white">
              {lang === 'hi' ? settings.liveTvTitleHi : settings.liveTvTitleEn}
            </h1>
          </div>
          <span className="text-xs font-data text-neutral-500 dark:text-neutral-400">
            {lang === 'hi' ? 'अधिकृत समाचार प्रसारण' : 'Authorized Broadcaster Feed'}
          </span>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 space-y-4">
            <div className="aspect-video bg-black border rgb-accent-border overflow-hidden">
              {safeStream !== '#' ? (
                <iframe
                  title={settings.liveTvChannelName}
                  src={safeStream}
                  className="w-full h-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-neutral-400 text-sm">
                  Configure an authorized stream URL in Newsroom CMS Settings.
                </div>
              )}
            </div>

            <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-neutral-950 dark:text-white">
              {lang === 'hi' ? settings.liveTvTitleHi : settings.liveTvTitleEn}
            </h1>
            <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
              {lang === 'hi'
                ? 'समाचार सेतु 24x7 न्यूज़ डेस्क से संसद, राज्यों, अर्थव्यवस्था और खेल के लाइव बुलेटिन।'
                : 'Continuous bulletin coverage from Parliament, state bureaus, markets, and sports desks.'}
            </p>
          </div>

          <aside className="lg:col-span-4 space-y-5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
              {lang === 'hi' ? 'संबंधित मुख्य समाचार' : 'Related Top Stories'}
            </h2>
            <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {articles.slice(0, 5).map((art) => (
                <Link
                  key={art.id}
                  to={`/news/${art.categorySlug}/${art.slug}`}
                  className="py-3.5 first:pt-0 block group space-y-1"
                >
                  <p className="font-editorial text-base font-bold leading-snug text-neutral-900 dark:text-neutral-100 group-hover:text-[#b91c1c]">
                    {lang === 'hi' ? art.titleHi : art.titleEn}
                  </p>
                  <p className="text-xs text-neutral-500 font-data">{art.authorName}</p>
                </Link>
              ))}
            </div>
          </aside>
        </div>
      </div>
    );
  }

  const embedUrl = selectedVideo?.youtubeId
    ? `https://www.youtube.com/embed/${selectedVideo.youtubeId}?rel=0${autoplay ? '&autoplay=1&mute=1' : ''}`
    : '';

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      <header className="rgb-page-masthead p-5 sm:p-6 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider rgb-accent-text">
            {lang === 'hi' ? 'वीडियो न्यूज़ व ब्रॉडकास्ट' : 'Video News & Broadcast Desk'}
          </p>
          <h2 className="font-editorial text-2xl sm:text-3xl font-bold text-neutral-950 dark:text-white">
            {lang === 'hi' ? 'विशेष रिपोर्ट, एक्सप्लेनर और शॉर्ट रील्स' : 'Field Reports, Explainers & News Reels'}
          </h2>
        </div>
        <Link to="/live-tv" className="rgb-accent-bg h-9 px-4 inline-flex items-center gap-2 text-xs font-semibold whitespace-nowrap">
          <Radio className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{lang === 'hi' ? 'लाइव टीवी देखें' : 'Watch Live TV'}</span>
        </Link>
      </header>

      {/* Active Video Player Section */}
      {selectedVideo && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 space-y-4">
            {!prerollDismissed && hasEligiblePreroll ? (
              <AdSlot
                placement="video_preroll"
                categorySlug={selectedVideo.categorySlug}
                onSkip={() => setPrerollDismissed(true)}
              />
            ) : (
              <div className="aspect-video bg-black overflow-hidden border rgb-accent-border">
                {embedUrl ? (
                  <iframe
                    title={lang === 'hi' ? selectedVideo.titleHi : selectedVideo.titleEn}
                    src={embedUrl}
                    className="w-full h-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                ) : (
                  <EditorialImage
                    src={selectedVideo.thumbnailUrl}
                    alt={selectedVideo.titleEn}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
            )}

            {/* Player Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 py-2 border-b border-neutral-200 dark:border-neutral-800 text-xs">
              <div className="flex items-center gap-3 text-neutral-600 dark:text-neutral-400 font-data">
                <span className="rgb-accent-text font-semibold">{selectedVideo.playlist}</span>
                <span aria-hidden="true">·</span>
                <span>{formatDuration(selectedVideo.durationSeconds)}</span>
                <span aria-hidden="true">·</span>
                <span>{selectedVideo.views.toLocaleString()} views</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowCaptions((v) => !v)}
                  aria-pressed={showCaptions}
                  className={`h-8 px-2.5 inline-flex items-center gap-1.5 border ${
                    showCaptions ? 'rgb-accent-border rgb-accent-text font-semibold' : 'border-neutral-200 dark:border-neutral-700'
                  }`}
                >
                  <Captions className="w-3.5 h-3.5" />
                  <span>CC</span>
                </button>
                <select
                  aria-label="Playback speed"
                  value={playbackSpeed}
                  onChange={(e) => setPlaybackSpeed(e.target.value)}
                  className="h-8 px-2 bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-700 text-xs font-data"
                >
                  <option value="0.75x">0.75x</option>
                  <option value="1x">1x</option>
                  <option value="1.25x">1.25x</option>
                  <option value="1.5x">1.5x</option>
                </select>
                <label className="inline-flex items-center gap-1.5 cursor-pointer pl-1">
                  <input
                    type="checkbox"
                    checked={autoplay}
                    onChange={(e) => setAutoplay(e.target.checked)}
                    className="accent-[#b91c1c]"
                  />
                  <span>{lang === 'hi' ? 'ऑटोप्ले' : 'Autoplay'}</span>
                </label>
              </div>
            </div>

            {/* Video Mid-Roll / Companion Strip */}
            <AdSlot placement="video_midroll" categorySlug={selectedVideo.categorySlug} />

            <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-neutral-950 dark:text-white">
              {lang === 'hi' ? selectedVideo.titleHi : selectedVideo.titleEn}
            </h1>
            <p className="text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">
              {lang === 'hi' ? selectedVideo.descriptionHi : selectedVideo.descriptionEn}
            </p>

            {showCaptions && (selectedVideo.captionsEn || selectedVideo.captionsHi) && (
              <div className="border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121722] p-4 space-y-1">
                <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                  {lang === 'hi' ? 'ट्रांसक्रिप्ट / कैप्शन' : 'Closed Captions Transcript'}
                </p>
                <p className="text-xs text-neutral-700 dark:text-neutral-300 font-data leading-relaxed">
                  {lang === 'hi'
                    ? selectedVideo.captionsHi || selectedVideo.captionsEn
                    : selectedVideo.captionsEn || selectedVideo.captionsHi}
                </p>
              </div>
            )}
          </div>

          {/* Up Next Queue & Video Sidebar Ad */}
          <aside className="lg:col-span-4 space-y-6">
            <AdSlot placement="video_sidebar" categorySlug={selectedVideo.categorySlug} />
            <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
              {lang === 'hi' ? 'अगला वीडियो' : 'Up Next'}
            </h2>
            <div className="space-y-4">
              {videos
                .filter((v) => v.id !== selectedVideo.id)
                .slice(0, 5)
                .map((vid) => (
                  <Link
                    key={vid.id}
                    to={`/video/${vid.slug}`}
                    className="group grid grid-cols-12 gap-3 items-start"
                  >
                    <div className="col-span-5 relative aspect-video overflow-hidden bg-neutral-900">
                      <EditorialImage src={vid.thumbnailUrl} alt={vid.titleEn} />
                      <span className="absolute bottom-1 right-1 bg-black/75 text-white font-data text-[10px] px-1">
                        {formatDuration(vid.durationSeconds)}
                      </span>
                    </div>
                    <div className="col-span-7 space-y-1">
                      <p className="font-editorial text-sm font-bold leading-snug text-neutral-900 dark:text-neutral-100 group-hover:text-[#b91c1c] line-clamp-2">
                        {lang === 'hi' ? vid.titleHi : vid.titleEn}
                      </p>
                      <p className="text-[11px] text-neutral-500 font-data">{vid.playlist}</p>
                    </div>
                  </Link>
                ))}
            </div>
          </aside>
        </section>
      )}

      {/* Below Video Recommendations Ad */}
      <AdSlot placement="video_recommendations" categorySlug={selectedVideo?.categorySlug} />

      {/* Video Search & Playlist Library */}
      <section className="border-t border-neutral-200 dark:border-neutral-800 pt-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-1 overflow-x-auto p-1 bg-neutral-100 dark:bg-[#131823] border border-neutral-200 dark:border-neutral-800">
            {playlists.map((pl) => (
              <button
                key={pl}
                type="button"
                onClick={() => setPlaylistFilter(pl)}
                className={`px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${
                  playlistFilter === pl
                    ? 'bg-white dark:bg-[#232B3D] text-neutral-950 dark:text-white'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                {pl === 'all' ? (lang === 'hi' ? 'सभी प्लेलिस्ट' : 'All Playlists') : pl}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={lang === 'hi' ? 'वीडियो खोजें...' : 'Filter videos...'}
              aria-label="Filter videos"
              className="w-full h-9 pl-3 pr-8 text-xs bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-700"
            />
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute right-2.5 top-2.5" aria-hidden="true" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredVideos.map((vid) => (
            <Link key={vid.id} to={`/video/${vid.slug}`} className="group block space-y-2.5">
              <div className="relative aspect-video overflow-hidden bg-neutral-900">
                <EditorialImage
                  src={vid.thumbnailUrl}
                  alt={lang === 'hi' ? vid.titleHi : vid.titleEn}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-xs text-white">
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <Play className="w-3 h-3 fill-current" />
                    {vid.isShort ? 'Reel' : 'Report'}
                  </span>
                  <span className="font-data bg-black/70 px-1.5 py-0.5">{formatDuration(vid.durationSeconds)}</span>
                </div>
              </div>
              <h3 className="font-editorial text-lg font-bold leading-snug text-neutral-950 dark:text-white group-hover:text-[#b91c1c]">
                {lang === 'hi' ? vid.titleHi : vid.titleEn}
              </h3>
              <p className="text-xs text-neutral-500 font-data">
                {vid.playlist} · {vid.views.toLocaleString()} views
              </p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
