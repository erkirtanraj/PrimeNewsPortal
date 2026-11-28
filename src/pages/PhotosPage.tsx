import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Camera, ChevronLeft, ChevronRight, Download, Maximize2, X } from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { useDocumentSeo } from '../hooks/useDocumentSeo';
import { EditorialImage } from '../components/EditorialImage';

export function PhotosPage() {
  const { slug } = useParams<{ slug?: string }>();
  const navigate = useNavigate();
  const { lang, galleries, settings } = usePortal();

  const activeGallery = slug ? galleries.find((g) => g.slug === slug) : null;
  const [slideIndex, setSlideIndex] = useState(0);
  const [storyModeOpen, setStoryModeOpen] = useState(false);

  useEffect(() => {
    setSlideIndex(0);
    if (activeGallery?.isVisualStory) {
      setStoryModeOpen(false);
    }
  }, [slug, activeGallery?.isVisualStory]);

  useDocumentSeo({
    title: activeGallery
      ? `${lang === 'hi' ? activeGallery.titleHi : activeGallery.titleEn} | ${settings.brandNameEn}`
      : `Photo Galleries & Visual Stories | ${settings.brandNameEn}`,
    description: activeGallery
      ? lang === 'hi'
        ? activeGallery.descriptionHi
        : activeGallery.descriptionEn
      : 'Photojournalism essays and swipeable full-screen visual stories from across India.',
    canonicalPath: slug ? `/photos/${slug}` : '/photos',
  });

  if (activeGallery) {
    const slides = activeGallery.slides;
    const currentSlide = slides[slideIndex] || slides[0];

    const goPrev = () => setSlideIndex((i) => (i > 0 ? i - 1 : slides.length - 1));
    const goNext = () => setSlideIndex((i) => (i < slides.length - 1 ? i + 1 : 0));

    return (
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 pb-5">
          <div className="space-y-1.5">
            <Link to="/photos" className="text-xs font-semibold text-[#b91c1c] hover:underline">
              ← {lang === 'hi' ? 'सभी फोटो गैलरी' : 'All Photo Stories'}
            </Link>
            <h1 className="font-editorial text-2xl sm:text-4xl font-bold text-neutral-950 dark:text-white">
              {lang === 'hi' ? activeGallery.titleHi : activeGallery.titleEn}
            </h1>
            <p className="text-sm text-neutral-600 dark:text-neutral-400 max-w-2xl">
              {lang === 'hi' ? activeGallery.descriptionHi : activeGallery.descriptionEn}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setStoryModeOpen(true)}
            className="h-10 px-4 inline-flex items-center gap-2 text-xs font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b] whitespace-nowrap"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>{lang === 'hi' ? 'फुल-स्क्रीन विजुअल स्टोरी' : 'Open Full-Screen Visual Story'}</span>
          </button>
        </div>

        {/* Interactive Gallery Lightbox Frame */}
        {currentSlide && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-8 space-y-4">
              <div className="relative aspect-[16/10] bg-neutral-950 overflow-hidden">
                <EditorialImage
                  src={currentSlide.imageUrl}
                  alt={lang === 'hi' ? currentSlide.headlineHi : currentSlide.headlineEn}
                  priority
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Previous slide"
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 bg-black/70 text-white flex items-center justify-center hover:bg-black"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Next slide"
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 bg-black/70 text-white flex items-center justify-center hover:bg-black"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
                <div className="absolute bottom-3 right-3 bg-black/75 text-white font-data text-xs px-2.5 py-1">
                  {slideIndex + 1} / {slides.length}
                </div>
              </div>

              {/* Thumbnail Strip */}
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2.5">
                {slides.map((sl, idx) => (
                  <button
                    key={sl.id}
                    type="button"
                    onClick={() => setSlideIndex(idx)}
                    aria-label={`View slide ${idx + 1}: ${sl.headlineEn}`}
                    className={`aspect-[4/3] overflow-hidden border-2 ${
                      idx === slideIndex ? 'border-[#b91c1c]' : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <EditorialImage src={sl.imageUrl} alt={sl.headlineEn} />
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-4 space-y-4 bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-6">
              <p className="font-data text-xs text-[#b91c1c] dark:text-red-400 font-semibold">
                Frame {slideIndex + 1} of {slides.length}
              </p>
              <h2 className="font-editorial text-2xl font-bold text-neutral-950 dark:text-white leading-snug">
                {lang === 'hi' ? currentSlide.headlineHi : currentSlide.headlineEn}
              </h2>
              <p className="text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed">
                {lang === 'hi' ? currentSlide.captionHi : currentSlide.captionEn}
              </p>
              <p className="text-xs text-neutral-500 pt-3 border-t border-neutral-100 dark:border-neutral-800">
                {lang === 'hi' ? 'फोटोग्राफर:' : 'Photographer:'} {currentSlide.photographer}
              </p>
              {currentSlide.downloadAllowed ? (
                <a
                  href={currentSlide.imageUrl}
                  download={`${activeGallery.slug}-${slideIndex + 1}.jpg`}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold border border-neutral-300 dark:border-neutral-700 hover:border-[#b91c1c]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{lang === 'hi' ? 'तस्वीर डाउनलोड करें' : 'Download Press Image'}</span>
                </a>
              ) : (
                <p className="text-[11px] text-neutral-500">
                  {lang === 'hi'
                    ? 'यह फ़ोटो केवल संपादकीय प्रदर्शन के लिए लाइसेंस प्राप्त है।'
                    : 'Editorial display only — download restricted by photographer rights.'}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Full-Screen Visual Story Overlay */}
        {storyModeOpen && currentSlide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Visual story player"
            className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-4"
          >
            <div className="relative w-full max-w-md aspect-[9/16] max-h-[90vh] bg-neutral-950 overflow-hidden border border-neutral-800 flex flex-col">
              {/* Progress Indicator Bars */}
              <div className="absolute top-3 left-3 right-3 z-20 flex gap-1.5">
                {slides.map((s, i) => (
                  <div key={s.id} className="h-1 flex-1 bg-white/30 overflow-hidden">
                    <div
                      className={`h-full bg-white transition-all ${
                        i <= slideIndex ? 'w-full' : 'w-0'
                      }`}
                    />
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setStoryModeOpen(false)}
                aria-label="Close visual story"
                className="absolute top-6 right-3 z-20 w-9 h-9 bg-black/70 text-white flex items-center justify-center hover:bg-black"
              >
                <X className="w-5 h-5" />
              </button>

              <EditorialImage
                src={currentSlide.imageUrl}
                alt={currentSlide.headlineEn}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-black/30" />

              <div className="absolute bottom-0 inset-x-0 p-6 space-y-3 text-white z-10">
                <p className="font-data text-xs text-red-400 uppercase tracking-wider">
                  {activeGallery.isVisualStory ? 'Visual Story' : 'Photo Essay'} · {slideIndex + 1}/{slides.length}
                </p>
                <h2 className="font-editorial text-2xl font-bold leading-snug">
                  {lang === 'hi' ? currentSlide.headlineHi : currentSlide.headlineEn}
                </h2>
                <p className="text-sm text-neutral-200 leading-relaxed">
                  {lang === 'hi' ? currentSlide.captionHi : currentSlide.captionEn}
                </p>
                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={goPrev}
                    className="px-3.5 py-2 text-xs font-semibold bg-white/15 hover:bg-white/25"
                  >
                    ← Prev
                  </button>
                  <button
                    type="button"
                    onClick={goNext}
                    className="px-3.5 py-2 text-xs font-semibold bg-[#b91c1c] hover:bg-[#991b1b]"
                  >
                    Next →
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      <header className="border-b border-neutral-200 dark:border-neutral-800 pb-6 space-y-2">
        <h1 className="font-editorial text-3xl sm:text-4xl font-bold text-neutral-950 dark:text-white">
          {lang === 'hi' ? 'फोटो गैलरी और विजुअल स्टोरीज़' : 'Photo Galleries & Visual Stories'}
        </h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          {lang === 'hi'
            ? 'भारत भर से हमारी फोटो पत्रकारिता टीम की चुनिंदा कहानियाँ।'
            : 'Field photojournalism and full-screen swipeable visual stories from our regional bureaus.'}
        </p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
        {galleries.map((gal) => (
          <article
            key={gal.id}
            className="group bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 flex flex-col"
          >
            <button
              type="button"
              onClick={() => navigate(`/photos/${gal.slug}`)}
              className="relative aspect-[4/3] overflow-hidden bg-neutral-900 text-left"
            >
              <EditorialImage
                src={gal.coverImage}
                alt={lang === 'hi' ? gal.titleHi : gal.titleEn}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <div className="absolute bottom-3 left-3 bg-black/75 text-white px-2.5 py-1 text-xs inline-flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{gal.slides.length} frames</span>
              </div>
            </button>
            <div className="p-5 space-y-2 flex-1">
              <p className="text-xs font-semibold text-[#b91c1c] dark:text-red-400">
                {gal.isVisualStory
                  ? lang === 'hi'
                    ? 'विजुअल स्टोरी'
                    : 'Visual Story'
                  : lang === 'hi'
                    ? 'फोटो निबंध'
                    : 'Photo Gallery'}
              </p>
              <h2 className="font-editorial text-xl font-bold leading-snug text-neutral-950 dark:text-white">
                <Link to={`/photos/${gal.slug}`} className="hover:text-[#b91c1c]">
                  {lang === 'hi' ? gal.titleHi : gal.titleEn}
                </Link>
              </h2>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                {lang === 'hi' ? gal.descriptionHi : gal.descriptionEn}
              </p>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
