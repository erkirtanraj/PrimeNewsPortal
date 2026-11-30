import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Bookmark,
  Check,
  Copy,
  Flag,
  MessageSquare,
  Printer,
  Share2,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { usePortal } from '../context/PortalContext';
import { useDocumentSeo } from '../hooks/useDocumentSeo';
import {
  buildBreadcrumbJsonLd,
  buildNewsArticleJsonLd,
  findAuthorBySlug,
  getAuthorSlug,
  getCategoryLabel,
} from '../lib/editorial';
import { DEFAULT_AUTHORS } from '../data/seedData';
import { EditorialImage } from '../components/EditorialImage';
import { AdSlot } from '../components/AdSlot';
import { RelatedStories } from '../components/RelatedStories';
import type { Article, CommentItem } from '../types/news';

function renderRichBody(body: string, fontScale: number, categorySlug?: string) {
  const blocks = body.split(/\n\n+/);
  const textSizeClass =
    fontScale === 0 ? 'text-sm leading-relaxed' : fontScale === 2 ? 'text-lg leading-loose' : 'text-base leading-relaxed';
  const nonEmptyCount = blocks.filter((b) => b.trim().length > 0).length;
  const insertAfterIndex = nonEmptyCount >= 4 ? 2 : 1;

  return blocks.map((rawBlock, index) => {
    const block = rawBlock.trim();
    if (!block) return null;

    if (block.startsWith('## ')) {
      return (
        <h2
          key={index}
          className="font-editorial text-2xl font-bold text-neutral-950 dark:text-white pt-4 pb-1"
        >
          {block.slice(3)}
        </h2>
      );
    }

    if (block.startsWith('> ')) {
      return (
        <blockquote
          key={index}
          className="my-6 py-5 border-y border-neutral-200 dark:border-neutral-800 font-editorial italic text-xl text-neutral-800 dark:text-neutral-200 leading-relaxed"
        >
          {block.replace(/^>\s*/, '')}
        </blockquote>
      );
    }

    if (block.startsWith('|')) {
      const rows = block
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.startsWith('|') && !/^\|[\s:|-]+\|$/.test(line));
      if (rows.length > 0) {
        const parsed = rows.map((r) =>
          r
            .slice(1, -1)
            .split('|')
            .map((cell) => cell.trim())
        );
        const [header, ...bodyRows] = parsed;
        return (
          <div key={index} className="my-6 overflow-x-auto border border-neutral-200 dark:border-neutral-800">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-neutral-100 dark:bg-[#161C29] border-b border-neutral-200 dark:border-neutral-800">
                  {header.map((col, i) => (
                    <th key={i} className="px-4 py-2.5 font-semibold text-neutral-900 dark:text-neutral-100">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {bodyRows.map((row, rIdx) => (
                  <tr key={rIdx} className="bg-white dark:bg-[#111622]">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="px-4 py-2.5 text-neutral-700 dark:text-neutral-300 font-data">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }
    }

    if (block.startsWith('- ')) {
      const items = block
        .split('\n')
        .map((l) => l.replace(/^-\s*/, '').trim())
        .filter(Boolean);
      return (
        <ul key={index} className={`list-disc pl-6 space-y-2 text-neutral-800 dark:text-neutral-200 ${textSizeClass}`}>
          {items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      );
    }

    const isLeadParagraph = index === 0;
    return (
      <React.Fragment key={index}>
        <p
          className={`text-neutral-800 dark:text-neutral-200 ${textSizeClass} ${
            isLeadParagraph
              ? 'first-letter:font-editorial first-letter:text-5xl first-letter:font-bold first-letter:float-left first-letter:mr-3 first-letter:leading-none first-letter:text-neutral-950 dark:first-letter:text-white'
              : ''
          }`}
        >
          {block}
        </p>
        {index === insertAfterIndex && (
          <AdSlot placement="article_between_paragraphs" categorySlug={categorySlug} className="my-6" />
        )}
      </React.Fragment>
    );
  });
}

export function ArticlePage() {
  const { slug } = useParams<{ category: string; slug: string }>();
  const {
    lang,
    articles,
    categories,
    settings,
    isBookmarked,
    toggleBookmark,
    recordRead,
    firebaseUser,
  } = usePortal();

  const [article, setArticle] = useState<Article | null>(
    () => articles.find((a) => a.slug === slug) || null
  );
  const [related, setRelated] = useState<Article[]>([]);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [notFound, setNotFound] = useState(false);

  const [fontScale, setFontScale] = useState<0 | 1 | 2>(1);
  const [speaking, setSpeaking] = useState(false);
  const [copied, setCopied] = useState(false);

  // Comment form state
  const [commentName, setCommentName] = useState(firebaseUser?.displayName || '');
  const [commentText, setCommentText] = useState('');
  const [commentStatus, setCommentStatus] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  useEffect(() => {
    if (firebaseUser?.displayName && !commentName) {
      setCommentName(firebaseUser.displayName);
    }
  }, [firebaseUser, commentName]);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setNotFound(false);

    fetch(`/api/v1/news/${encodeURIComponent(slug)}`)
      .then((res) => {
        if (!res.ok) throw new Error('Not found');
        return res.json();
      })
      .then((payload) => {
        if (cancelled) return;
        setArticle(payload.data);
        setRelated(payload.related || []);
        setComments(payload.comments || []);
        if (payload.data) recordRead(payload.data);
      })
      .catch(() => {
        if (cancelled) return;
        const fallback = articles.find((a) => a.slug === slug);
        if (fallback) {
          setArticle(fallback);
          setRelated(articles.filter((a) => a.id !== fallback.id).slice(0, 4));
          recordRead(fallback);
        } else {
          setNotFound(true);
        }
      });

    return () => {
      cancelled = true;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [slug, articles, recordRead]);

  const title = article ? (lang === 'hi' ? article.titleHi : article.titleEn) : 'Article';
  const summary = article ? (lang === 'hi' ? article.summaryHi : article.summaryEn) : '';
  const body = article ? (lang === 'hi' ? article.bodyHi : article.bodyEn) : '';
  const catLabel = article ? getCategoryLabel(categories, article.categorySlug, lang) : '';

  const jsonLd = useMemo(() => {
    if (!article || typeof window === 'undefined') return undefined;
    return [
      buildNewsArticleJsonLd(article, settings, window.location.origin, lang),
      buildBreadcrumbJsonLd(
        [
          { name: lang === 'hi' ? 'होम' : 'Home', path: '/' },
          { name: catLabel, path: `/category/${article.categorySlug}` },
          { name: title, path: `/news/${article.categorySlug}/${article.slug}` },
        ],
        window.location.origin
      ),
    ];
  }, [article, settings, lang, catLabel, title]);

  useDocumentSeo({
    title: article ? `${article.seoTitle || title} | ${settings.brandNameEn}` : settings.brandNameEn,
    description: article?.seoDescription || summary,
    canonicalPath: article ? `/news/${article.categorySlug}/${article.slug}` : undefined,
    ogType: 'article',
    jsonLd,
  });

  const handleToggleSpeech = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(`${title}. ${summary}. ${body.slice(0, 2200)}`);
    utterance.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    setSpeaking(true);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!article) return;
    setCommentStatus(null);
    if (commentText.trim().length < 3) {
      setCommentStatus({ type: 'err', msg: 'Please write at least 3 characters before posting.' });
      return;
    }
    try {
      const res = await fetch('/api/v1/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          articleId: article.id,
          userName: commentName.trim() || 'Reader',
          userId: firebaseUser?.uid || undefined,
          content: commentText.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCommentStatus({ type: 'err', msg: data.error || 'Could not post comment.' });
        return;
      }
      if (data.data?.status === 'approved') {
        setComments((prev) => [data.data, ...prev]);
      }
      setCommentText('');
      setCommentStatus({ type: 'ok', msg: data.message || 'Comment posted.' });
    } catch {
      setCommentStatus({ type: 'err', msg: 'Network error posting comment.' });
    }
  };

  const handleReact = async (commentId: string, action: 'like' | 'dislike' | 'report') => {
    try {
      const res = await fetch(`/api/v1/comments/${commentId}/react`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) return;
      const { data } = await res.json();
      setComments((prev) => prev.map((c) => (c.id === commentId ? data : c)));
    } catch {
      // ignore
    }
  };

  const handleReplySubmit = async (commentId: string) => {
    if (replyText.trim().length < 3) return;
    try {
      const res = await fetch(`/api/v1/comments/${commentId}/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userName: commentName.trim() || 'Reader',
          userId: firebaseUser?.uid || undefined,
          content: replyText.trim(),
        }),
      });
      if (!res.ok) return;
      const { data } = await res.json();
      setComments((prev) => prev.map((c) => (c.id === commentId ? data : c)));
      setReplyText('');
      setReplyOpenId(null);
    } catch {
      // ignore
    }
  };

  if (notFound || !article) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-editorial text-3xl font-bold text-neutral-950 dark:text-white">
          {lang === 'hi' ? 'समाचार उपलब्ध नहीं है' : 'Article not found'}
        </h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          {lang === 'hi'
            ? 'यह रिपोर्ट हटा दी गई है या इसका लिंक बदल दिया गया है।'
            : 'This report may have been moved or archived.'}
        </p>
        <Link
          to="/"
          className="inline-block px-5 py-2.5 text-sm font-semibold text-white bg-[#b91c1c]"
        >
          {lang === 'hi' ? 'होमपेज पर लौटें' : 'Return to Front Page'}
        </Link>
      </div>
    );
  }

  const bookmarked = isBookmarked(article.id);
  const shareUrl = typeof window !== 'undefined' ? encodeURIComponent(window.location.href) : '';
  const shareTitle = encodeURIComponent(title);
  const trendingSidebar = [...articles].sort((a, b) => b.views - a.views).slice(0, 5);

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8">
      {/* Above Article Headline Placement */}
      <AdSlot placement="article_above_headline" categorySlug={article.categorySlug} className="mb-6" />

      {/* Breadcrumb Navigation */}
      <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
        <Link to="/" className="rgb-hover-accent transition-colors">{lang === 'hi' ? 'होम' : 'Home'}</Link>
        <span aria-hidden="true">/</span>
        <Link to={`/category/${article.categorySlug}`} className="rgb-hover-accent font-medium text-neutral-700 dark:text-neutral-300 transition-colors">
          {catLabel}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="truncate max-w-xs">{title}</span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Main Editorial Reading Column (8 cols) */}
        <article className="lg:col-span-8 space-y-6">
          {/* Distinct Sponsored Content Disclosure Banner (strict editorial separation) */}
          {article.isSponsored && (
            <aside
              aria-label={lang === 'hi' ? 'प्रायोजित सामग्री प्रकटीकरण' : 'Sponsored Content Disclosure'}
              className="border-2 border-amber-400/80 dark:border-amber-600/70 bg-amber-50/90 dark:bg-amber-950/35 px-5 py-4 space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300">
                  {lang === 'hi' ? 'प्रायोजित पार्टनर सामग्री' : 'Sponsored Partner Feature'}
                  {article.sponsorName ? ` · ${article.sponsorName}` : ''}
                </span>
                {article.sponsorUrl && (
                  <a
                    href={article.sponsorUrl}
                    target="_blank"
                    rel="sponsored noopener noreferrer"
                    className="text-xs font-semibold text-amber-900 dark:text-amber-200 underline hover:opacity-80"
                  >
                    {lang === 'hi' ? 'पार्टनर वेबसाइट देखें' : 'Visit Partner Site'}
                  </a>
                )}
              </div>
              <p className="text-xs text-amber-950/90 dark:text-amber-100/90 leading-relaxed">
                {lang === 'hi'
                  ? article.sponsorDisclaimerHi ||
                    'यह एक प्रायोजित सामग्री है जिसे व्यावसायिक साझेदार के सहयोग से प्रस्तुत किया गया है। Livenow24x7.com का संपादकीय डेस्क इसके निर्माण में शामिल नहीं है।'
                  : article.sponsorDisclaimerEn ||
                    'This is a paid partner feature produced with a commercial sponsor. Livenow24x7.com newsroom editors were not involved in its creation.'}
              </p>
            </aside>
          )}

          <header className="rgb-page-masthead p-6 sm:p-7 space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
              <Link
                to={`/category/${article.categorySlug}`}
                className="font-bold rgb-accent-text hover:underline"
              >
                {catLabel}
              </Link>
              {article.isSponsored && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-amber-700 dark:text-amber-400">
                    {lang === 'hi' ? 'प्रायोजित सामग्री' : 'Sponsored Partner Feature'}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-data">{article.readTimeMinutes} {lang === 'hi' ? 'मिनट पढ़ें' : 'min read'}</span>
              <span aria-hidden="true">·</span>
              <span className="font-data tabular-nums">{article.views.toLocaleString()} {lang === 'hi' ? 'व्यूज़' : 'views'}</span>
            </div>

            <h1 className="font-editorial text-3xl sm:text-4xl lg:text-[2.6rem] font-bold leading-tight text-neutral-950 dark:text-white">
              {title}
            </h1>

            <p className="text-base sm:text-lg text-neutral-600 dark:text-neutral-300 leading-relaxed">
              {summary}
            </p>

            {/* Author Byline & Utility Controls */}
            <div className="pt-4 border-t border-neutral-200/80 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                  {article.isSponsored && article.sponsorName ? (
                    article.sponsorName
                  ) : (
                    <Link
                      to={`/author/${getAuthorSlug(article)}`}
                      className="hover:text-[#b91c1c] dark:hover:text-red-400 hover:underline transition-colors"
                    >
                      {article.authorName}
                    </Link>
                  )}
                </p>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  {article.authorRole} · {lang === 'hi' ? 'प्रकाशित:' : 'Published'}{' '}
                  <span className="font-data">
                    {new Date(article.publishedAt).toLocaleString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </span>
                </p>
              </div>

              {/* Reader Controls: Text Size, Audio TTS, Bookmark, Print, Share */}
              <div className="flex items-center flex-wrap gap-2 no-print">
                <div role="group" aria-label="Text size" className="inline-flex border border-neutral-200 dark:border-neutral-700">
                  <button
                    type="button"
                    onClick={() => setFontScale(0)}
                    aria-label="Small text size"
                    className={`px-2.5 py-1.5 text-xs font-semibold ${fontScale === 0 ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950' : 'text-neutral-700 dark:text-neutral-300'}`}
                  >
                    A-
                  </button>
                  <button
                    type="button"
                    onClick={() => setFontScale(1)}
                    aria-label="Default text size"
                    className={`px-2.5 py-1.5 text-xs font-semibold border-x border-neutral-200 dark:border-neutral-700 ${fontScale === 1 ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950' : 'text-neutral-700 dark:text-neutral-300'}`}
                  >
                    A
                  </button>
                  <button
                    type="button"
                    onClick={() => setFontScale(2)}
                    aria-label="Large text size"
                    className={`px-2.5 py-1.5 text-xs font-semibold ${fontScale === 2 ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950' : 'text-neutral-700 dark:text-neutral-300'}`}
                  >
                    A+
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleToggleSpeech}
                  className="h-8 px-3 inline-flex items-center gap-1.5 text-xs font-semibold border border-neutral-200 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 hover:border-[#b91c1c]"
                >
                  {speaking ? <VolumeX className="w-3.5 h-3.5 text-[#b91c1c]" /> : <Volume2 className="w-3.5 h-3.5" />}
                  <span>{speaking ? (lang === 'hi' ? 'रोकें' : 'Stop Audio') : (lang === 'hi' ? 'सुनें' : 'Listen')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleBookmark(article)}
                  aria-pressed={bookmarked}
                  className={`h-8 px-3 inline-flex items-center gap-1.5 text-xs font-semibold border transition-colors ${
                    bookmarked
                      ? 'border-[#b91c1c] bg-red-50 dark:bg-red-950/40 text-[#b91c1c] dark:text-red-300'
                      : 'border-neutral-200 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 hover:border-[#b91c1c]'
                  }`}
                >
                  <Bookmark className={`w-3.5 h-3.5 ${bookmarked ? 'fill-current' : ''}`} />
                  <span>{bookmarked ? (lang === 'hi' ? 'सहेजा गया' : 'Saved') : (lang === 'hi' ? 'सहेजें' : 'Save')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  aria-label="Print article"
                  className="h-8 px-2.5 inline-flex items-center border border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:border-[#b91c1c]"
                >
                  <Printer className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </header>

          {/* Featured Photo & Caption */}
          <figure className="space-y-2">
            <div className="aspect-[16/9] overflow-hidden bg-neutral-200 dark:bg-neutral-900">
              <EditorialImage
                src={article.featuredImage}
                alt={article.imageAlt || title}
                priority
                className="w-full h-full object-cover"
              />
            </div>
            <figcaption className="text-xs text-neutral-500 dark:text-neutral-400 flex flex-wrap justify-between gap-2">
              <span>{article.imageCaption}</span>
              <span className="font-medium">{lang === 'hi' ? 'फोटो:' : 'Credit:'} {article.imageCredit}</span>
            </figcaption>
          </figure>

          {/* Share Bar */}
          <div className="flex flex-wrap items-center gap-3 py-3 border-y border-neutral-200 dark:border-neutral-800 text-xs no-print">
            <span className="inline-flex items-center gap-1.5 font-semibold text-neutral-600 dark:text-neutral-400">
              <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
              {lang === 'hi' ? 'साझा करें:' : 'Share:'}
            </span>
            <a
              href={`https://wa.me/?text=${shareTitle}%20${shareUrl}`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              WhatsApp
            </a>
            <span aria-hidden="true">·</span>
            <a
              href={`https://twitter.com/intent/tweet?text=${shareTitle}&url=${shareUrl}`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-neutral-800 dark:text-neutral-200 hover:underline"
            >
              X (Twitter)
            </a>
            <span aria-hidden="true">·</span>
            <a
              href={`https://www.facebook.com/sharer/sharer.php?u=${shareUrl}`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-blue-700 dark:text-blue-400 hover:underline"
            >
              Facebook
            </a>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1 font-semibold text-neutral-700 dark:text-neutral-300 hover:text-[#b91c1c]"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? (lang === 'hi' ? 'लिंक कॉपी हुआ' : 'Link Copied') : (lang === 'hi' ? 'लिंक कॉपी करें' : 'Copy Link')}</span>
            </button>
          </div>

          {/* Below Headline Placement */}
          <AdSlot placement="article_below_headline" categorySlug={article.categorySlug} />

          {/* Article Body (65-75ch optimal reading measure) */}
          <div className="max-w-[70ch] space-y-5">
            {renderRichBody(body, fontScale, article.categorySlug)}
          </div>

          {/* Non-intrusive After-Content Ad Placement */}
          <AdSlot placement="article_after_content" categorySlug={article.categorySlug} className="my-8" />

          {/* Tags as clean unboxed typographic links */}
          {article.tags.length > 0 && (
            <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center gap-3 text-xs">
              <span className="font-bold uppercase tracking-wider text-neutral-500">
                {lang === 'hi' ? 'टैग्स:' : 'Topics:'}
              </span>
              {article.tags.map((tag, i) => (
                <React.Fragment key={tag}>
                  <Link
                    to={`/search?q=${encodeURIComponent(tag)}`}
                    className="font-medium text-neutral-700 dark:text-neutral-300 hover:text-[#b91c1c] dark:hover:text-red-400 hover:underline"
                  >
                    #{tag}
                  </Link>
                  {i < article.tags.length - 1 && (
                    <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">·</span>
                  )}
                </React.Fragment>
              ))}
            </div>
          )}

          {/* Author / Commercial Partner Attribution Box */}
          {(() => {
            const authorSlug = getAuthorSlug(article);
            const resolvedProfile = !article.isSponsored
              ? findAuthorBySlug(authorSlug, articles, DEFAULT_AUTHORS)?.author
              : null;
            const authorBio =
              (lang === 'hi'
                ? article.authorBioHi || resolvedProfile?.bioHi
                : article.authorBio || resolvedProfile?.bioEn) ||
              `${article.authorRole} reporting for ${settings.brandNameEn}.`;
            const initials = article.authorName
              .trim()
              .split(/\s+/)
              .map((p) => p[0])
              .slice(0, 2)
              .join('')
              .toUpperCase();

            return (
              <div className="border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121722] p-5 flex flex-col sm:flex-row sm:items-start gap-4">
                {!article.isSponsored && (
                  <Link
                    to={`/author/${authorSlug}`}
                    aria-label={article.authorName}
                    className="shrink-0 w-14 h-14 bg-[#b91c1c] text-white font-editorial text-lg font-bold flex items-center justify-center border border-neutral-900 dark:border-neutral-200 hover:opacity-90 transition-opacity"
                  >
                    {article.authorAvatar || resolvedProfile?.avatarUrl ? (
                      <EditorialImage
                        src={article.authorAvatar || resolvedProfile?.avatarUrl || ''}
                        alt={article.authorName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      initials
                    )}
                  </Link>
                )}
                <div className="flex-1 space-y-1.5 min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                    {article.isSponsored
                      ? lang === 'hi'
                        ? 'व्यावसायिक पार्टनर विवरण'
                        : 'Commercial Partner Attribution'
                      : lang === 'hi'
                        ? 'रिपोर्टर परिचय'
                        : 'About the Correspondent'}
                  </p>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    {article.isSponsored && article.sponsorName ? (
                      <p className="font-editorial text-lg font-bold text-neutral-950 dark:text-white">
                        {article.sponsorName}
                      </p>
                    ) : (
                      <Link
                        to={`/author/${authorSlug}`}
                        className="font-editorial text-lg font-bold text-neutral-950 dark:text-white hover:text-[#b91c1c] dark:hover:text-red-400 hover:underline"
                      >
                        {article.authorName}
                      </Link>
                    )}
                    {!article.isSponsored && (
                      <Link
                        to={`/author/${authorSlug}`}
                        className="text-xs font-semibold text-[#b91c1c] dark:text-red-400 hover:underline"
                      >
                        {lang === 'hi' ? 'प्रोफ़ाइल और सभी रिपोर्ट देखें →' : 'View profile & all stories →'}
                      </Link>
                    )}
                  </div>
                  {!article.isSponsored && (
                    <p className="text-xs font-medium text-neutral-600 dark:text-neutral-300">
                      {lang === 'hi'
                        ? article.authorRoleHi || resolvedProfile?.roleHi || article.authorRole
                        : article.authorRole}
                      {resolvedProfile?.location ? ` · ${resolvedProfile.location}` : ''}
                    </p>
                  )}
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                    {authorBio}
                  </p>
                </div>
              </div>
            );
          })()}

          {/* Dynamic Related Stories Grid (Category & Tag String Matching) */}
          <RelatedStories
            currentArticle={article}
            initialRelated={related}
            limit={4}
            variant="grid"
          />

          {/* Comments & Community Discussion */}
          <section id="comments" aria-labelledby="comments-heading" className="pt-6 border-t border-neutral-200 dark:border-neutral-800 space-y-6 no-print">
            <div className="flex items-center justify-between">
              <h2 id="comments-heading" className="font-editorial text-2xl font-bold text-neutral-950 dark:text-white inline-flex items-center gap-2">
                <MessageSquare className="w-5 h-5" aria-hidden="true" />
                {lang === 'hi' ? 'पाठक चर्चा' : 'Reader Discussion'} ({comments.length})
              </h2>
            </div>

            {article.commentsEnabled ? (
              <form onSubmit={handleCommentSubmit} className="space-y-3 bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-800 p-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="comment-name" className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                      {lang === 'hi' ? 'आपका नाम' : 'Display Name'}
                    </label>
                    <input
                      id="comment-name"
                      type="text"
                      value={commentName}
                      onChange={(e) => setCommentName(e.target.value)}
                      placeholder={lang === 'hi' ? 'अपना नाम लिखें' : 'Enter your name'}
                      className="w-full h-10 px-3 text-sm bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-200 dark:border-neutral-700 focus:outline-none focus:border-[#b91c1c]"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="comment-body" className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1">
                    {lang === 'hi' ? 'आपकी टिप्पणी' : 'Your Comment'}
                  </label>
                  <textarea
                    id="comment-body"
                    rows={3}
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder={lang === 'hi' ? 'तथ्यपरक और सभ्य टिप्पणी लिखें...' : 'Share a constructive, fact-based perspective...'}
                    className="w-full p-3 text-sm bg-neutral-50 dark:bg-[#0B0E14] border border-neutral-200 dark:border-neutral-700 focus:outline-none focus:border-[#b91c1c]"
                  />
                </div>
                {commentStatus && (
                  <p
                    role="status"
                    className={`text-xs font-medium ${
                      commentStatus.type === 'err' ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {commentStatus.msg}
                  </p>
                )}
                <button
                  type="submit"
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b] transition-colors"
                >
                  {lang === 'hi' ? 'टिप्पणी पोस्ट करें' : 'Post Comment'}
                </button>
              </form>
            ) : (
              <p className="text-sm text-neutral-500">
                {lang === 'hi' ? 'इस समाचार पर टिप्पणियाँ बंद हैं।' : 'Comments are closed for this article.'}
              </p>
            )}

            <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {comments.map((cmt) => (
                <div key={cmt.id} className="py-5 space-y-3">
                  <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
                    <span className="font-semibold text-neutral-900 dark:text-neutral-100">{cmt.userName}</span>
                    <span className="font-data">{new Date(cmt.createdAt).toLocaleDateString()}</span>
                  </div>
                  <p className="text-sm text-neutral-800 dark:text-neutral-200 leading-relaxed">{cmt.content}</p>
                  <div className="flex items-center gap-4 text-xs text-neutral-600 dark:text-neutral-400">
                    <button
                      type="button"
                      onClick={() => handleReact(cmt.id, 'like')}
                      className="inline-flex items-center gap-1 hover:text-neutral-950 dark:hover:text-white"
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                      <span className="font-data">{cmt.likes}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReact(cmt.id, 'dislike')}
                      className="inline-flex items-center gap-1 hover:text-neutral-950 dark:hover:text-white"
                    >
                      <ThumbsDown className="w-3.5 h-3.5" />
                      <span className="font-data">{cmt.dislikes}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setReplyOpenId(replyOpenId === cmt.id ? null : cmt.id)}
                      className="hover:text-[#b91c1c] font-medium"
                    >
                      {lang === 'hi' ? 'उत्तर दें' : 'Reply'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReact(cmt.id, 'report')}
                      className="inline-flex items-center gap-1 hover:text-red-600"
                    >
                      <Flag className="w-3 h-3" />
                      <span>{lang === 'hi' ? 'रिपोर्ट' : 'Report'}</span>
                    </button>
                  </div>

                  {replyOpenId === cmt.id && (
                    <div className="pl-4 pt-2 flex gap-2">
                      <input
                        type="text"
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder={lang === 'hi' ? 'उत्तर लिखें...' : 'Write a reply...'}
                        className="flex-1 h-9 px-3 text-xs bg-white dark:bg-[#121722] border border-neutral-200 dark:border-neutral-700"
                      />
                      <button
                        type="button"
                        onClick={() => handleReplySubmit(cmt.id)}
                        className="px-3 h-9 text-xs font-semibold text-white bg-neutral-900 dark:bg-[#b91c1c]"
                      >
                        {lang === 'hi' ? 'भेजें' : 'Send'}
                      </button>
                    </div>
                  )}

                  {cmt.replies.length > 0 && (
                    <div className="pl-6 space-y-2.5 pt-2 border-t border-neutral-100 dark:border-neutral-800/60">
                      {cmt.replies.map((rep) => (
                        <div key={rep.id} className="space-y-1">
                          <p className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                            {rep.userName} · <span className="font-normal text-neutral-500 font-data">{new Date(rep.createdAt).toLocaleDateString()}</span>
                          </p>
                          <p className="text-xs text-neutral-700 dark:text-neutral-300">{rep.content}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        </article>

        {/* Sidebar (4 cols) */}
        <aside className="lg:col-span-4 space-y-8 no-print">
          <AdSlot placement="article_sidebar" categorySlug={article.categorySlug} />

          <RelatedStories
            currentArticle={article}
            initialRelated={related}
            limit={4}
            variant="sidebar"
          />

          <div className="border-t border-neutral-200 dark:border-neutral-800 pt-5 space-y-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
              {lang === 'hi' ? 'अभी ट्रेंडिंग' : 'Trending Now'}
            </h2>
            <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {trendingSidebar.map((item, idx) => (
                <Link
                  key={item.id}
                  to={`/news/${item.categorySlug}/${item.slug}`}
                  className="py-3 first:pt-0 flex items-start gap-3 group"
                >
                  <span className="font-data text-sm font-semibold text-[#b91c1c] dark:text-red-400">
                    0{idx + 1}.
                  </span>
                  <span className="font-editorial text-sm font-bold leading-snug text-neutral-900 dark:text-neutral-100 group-hover:text-[#b91c1c] dark:group-hover:text-red-400">
                    {lang === 'hi' ? item.titleHi : item.titleEn}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {/* Article Footer Placement */}
      <AdSlot placement="article_footer" categorySlug={article.categorySlug} className="mt-10" />
    </div>
  );
}
