import React, { useEffect, useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { HEALTH_ARTICLES } from '../data/articles';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  MessageSquare,
  Upload,
  Zap,
} from 'lucide-react';
import { openWhatsApp, DEFAULT_MESSAGES } from '../utils/whatsapp';
import { ArticleTopicIcon, DoctorApprovedSealIcon } from '../components/common/LibraryIcons';

export default function ArticleDetailPage({ onOpenUploadModal }) {
  const { slug } = useParams();
  const article = HEALTH_ARTICLES.find((a) => a.slug === slug) || HEALTH_ARTICLES[0];
  const otherArticles = HEALTH_ARTICLES.filter((a) => a.slug !== article.slug);
  const [openFaqIdx, setOpenFaqIdx] = useState(0);

  // Extract H2 headings for the Table of Contents
  const headings = useMemo(() => {
    const matches = [...(article.content || '').matchAll(/<h2[^>]*>(.*?)<\/h2>/gi)];
    return matches.map((m, idx) => ({
      id: `section-${idx + 1}`,
      text: m[1].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&apos;/g, "'").trim(),
    }));
  }, [article.content]);

  // Inject anchor IDs into H2 tags for smooth TOC navigation
  const htmlWithAnchors = useMemo(() => {
    let idx = 0;
    return (article.content || '').replace(/<h2([^>]*)>/gi, (_match, attrs) => {
      idx += 1;
      return `<h2 id="section-${idx}"${attrs}>`;
    });
  }, [article.content]);

  // SEO document title & meta description
  useEffect(() => {
    if (!article) return;
    document.title = `${article.title} | Health Express Medical Guide`;
    let metaDesc = document.querySelector('meta[name="description"]');
    if (!metaDesc) {
      metaDesc = document.createElement('meta');
      metaDesc.setAttribute('name', 'description');
      document.head.appendChild(metaDesc);
    }
    metaDesc.setAttribute('content', article.summary || '');
  }, [article]);

  // Structured Data (Article + FAQPage)
  const articleSchema = useMemo(
    () => ({
      '@context': 'https://schema.org',
      '@type': 'MedicalWebPage',
      headline: article.title,
      description: article.summary,
      image: article.image,
      author: {
        '@type': 'Person',
        name: article.author || 'Health Express Medical Review Board',
      },
      publisher: {
        '@type': 'Organization',
        name: 'Health Express',
        url: 'https://healthexpress.care',
      },
      mainEntityOfPage: `https://healthexpress.care/health-library/${article.slug}`,
    }),
    [article]
  );

  const faqSchema = useMemo(() => {
    if (!article.faqs?.length) return null;
    return {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: article.faqs.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: {
          '@type': 'Answer',
          text: f.a,
        },
      })),
    };
  }, [article]);

  return (
    <div className="bg-slate-50/50 min-h-screen pb-16 text-left">
      <script type="application/ld+json">{JSON.stringify(articleSchema)}</script>
      {faqSchema && <script type="application/ld+json">{JSON.stringify(faqSchema)}</script>}

      {/* Compact Top Breadcrumb Bar */}
      <div className="bg-white border-b border-slate-200 py-3">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-3">
          <nav className="flex items-center gap-1.5 text-xs text-slate-500">
            <Link to="/health-library" className="hover:text-purple-700 font-semibold inline-flex items-center gap-1">
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Health Library</span>
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
            <span className="text-purple-700 font-medium">{article.category}</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-300 hidden sm:inline" />
            <span className="text-slate-800 font-semibold truncate max-w-xs sm:max-w-md hidden sm:inline">
              {article.title}
            </span>
          </nav>

          <span className="text-[11px] text-emerald-700 font-semibold inline-flex items-center gap-1.5">
            <DoctorApprovedSealIcon className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>Medically Reviewed Guide</span>
          </span>
        </div>
      </div>

      {/* Main 2-Column Content */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT MAIN ARTICLE COLUMN (8 cols) */}
          <article className="lg:col-span-8 bg-white border border-slate-200 p-5 sm:p-8 space-y-6">
            {/* Article Header */}
            <header className="space-y-3 border-b border-slate-100 pb-5">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-purple-50 border border-purple-200 text-purple-900 text-[11px] font-semibold uppercase tracking-wide">
                  <ArticleTopicIcon slug={article.slug} category={article.category} className="w-3.5 h-3.5 shrink-0" />
                  <span>{article.category}</span>
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                  <Clock className="w-3.5 h-3.5 text-purple-600" />
                  <span>{article.readTime}</span>
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                  <Calendar className="w-3.5 h-3.5 text-purple-600" />
                  <span>Published {article.publishedDate}</span>
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight leading-snug">
                {article.title}
              </h1>

              <p className="text-sm text-slate-600 leading-relaxed">{article.summary}</p>

              <div className="text-xs text-slate-600 font-medium pt-1">
                Reviewed by <strong className="text-slate-900">{article.author || 'Health Express Medical Board'}</strong>
              </div>
            </header>

            {/* Compact Featured Image */}
            <div className="border border-slate-200 overflow-hidden h-52 sm:h-64 bg-slate-100">
              <img
                src={article.image}
                alt={article.title}
                className="w-full h-full object-cover"
              />
            </div>

            {/* Key Takeaways Box */}
            {article.keyTakeaways?.length > 0 && (
              <div className="p-4 bg-purple-50/70 border border-purple-200/80 space-y-2">
                <div className="text-xs font-bold text-purple-900 flex items-center gap-1.5 uppercase tracking-wide">
                  <Zap className="w-3.5 h-3.5 fill-purple-700 text-purple-700" />
                  <span>Key Takeaways</span>
                </div>
                <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700">
                  {article.keyTakeaways.map((kt, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
                      <span>{kt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Structured Article Body + Tables */}
            <div
              className="text-slate-700 text-sm leading-relaxed space-y-4
                [&_h2]:text-lg [&_h2]:sm:text-xl [&_h2]:font-bold [&_h2]:text-slate-900 [&_h2]:pt-4 [&_h2]:pb-1 [&_h2]:border-b [&_h2]:border-slate-100
                [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-slate-900 [&_h3]:pt-2
                [&_p]:text-slate-700 [&_p]:leading-relaxed
                [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5
                [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-1.5
                [&_li]:text-slate-700
                [&_table]:w-full [&_table]:border-collapse [&_table]:my-4 [&_table]:text-xs [&_table]:border [&_table]:border-slate-200
                [&_thead]:bg-purple-50
                [&_th]:border [&_th]:border-slate-200 [&_th]:px-3.5 [&_th]:py-2.5 [&_th]:text-left [&_th]:font-bold [&_th]:text-purple-950
                [&_td]:border [&_td]:border-slate-200 [&_td]:px-3.5 [&_td]:py-2.5 [&_td]:align-top [&_td]:text-slate-700
                [&_tbody_tr:nth-child(even)]:bg-slate-50/70"
              dangerouslySetInnerHTML={{ __html: htmlWithAnchors }}
            />

            {/* Frequently Asked Questions */}
            {article.faqs?.length > 0 && (
              <section className="pt-4 border-t border-slate-200 space-y-3">
                <h2 className="text-lg font-bold text-slate-900">Frequently Asked Questions</h2>
                <div className="divide-y divide-slate-200 border border-slate-200">
                  {article.faqs.map((faq, idx) => {
                    const isOpen = openFaqIdx === idx;
                    return (
                      <div key={idx} className="bg-white">
                        <button
                          type="button"
                          onClick={() => setOpenFaqIdx(isOpen ? -1 : idx)}
                          className="w-full px-4 py-3 text-left flex items-center justify-between gap-3 hover:bg-slate-50 cursor-pointer"
                        >
                          <span className="text-xs sm:text-sm font-semibold text-slate-900">{faq.q}</span>
                          {isOpen ? (
                            <ChevronUp className="w-4 h-4 text-purple-700 shrink-0" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                        </button>
                        {isOpen && (
                          <div className="px-4 pb-3.5 text-xs sm:text-sm text-slate-600 leading-relaxed border-t border-slate-100 pt-2.5 bg-slate-50/50">
                            {faq.a}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </article>

          {/* RIGHT SIDEBAR (4 cols, sticky) */}
          <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-24">
            {/* Table of Contents */}
            {headings.length > 0 && (
              <div className="bg-white border border-slate-200 p-5 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-purple-700" />
                  <span>In This Guide</span>
                </h3>
                <ul className="space-y-2 text-xs">
                  {headings.map((h) => (
                    <li key={h.id}>
                      <a
                        href={`#${h.id}`}
                        className="text-slate-700 hover:text-purple-700 font-medium flex items-start gap-2 transition-colors"
                      >
                        <ChevronRight className="w-3.5 h-3.5 text-purple-500 shrink-0 mt-0.5" />
                        <span>{h.text}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Book Related Test CTA */}
            <div className="bg-purple-50 border border-purple-200 p-5 space-y-3.5">
              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-purple-800">
                  Home Sample Collection
                </span>
                <h3 className="text-base font-bold text-slate-900">
                  Need to book {article.relatedTest || 'this test'}?
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Our Care Managers help you book NABL-certified home collection or review your prescription in minutes.
                </p>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => openWhatsApp(DEFAULT_MESSAGES.test(article.title))}
                  className="w-full px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Inquire on WhatsApp</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenUploadModal}
                  className="w-full px-4 py-2.5 bg-purple-700 hover:bg-purple-800 text-white font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>Upload Prescription</span>
                </button>
              </div>
            </div>

            {/* Related Health Guides */}
            <div className="bg-white border border-slate-200 p-5 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                More Health Guides
              </h3>
              <div className="divide-y divide-slate-100">
                {otherArticles.map((other) => (
                  <Link
                    key={other.id}
                    to={`/health-library/${other.slug}`}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-2 group"
                  >
                    <div className="space-y-0.5">
                      <div className="text-[10px] font-semibold text-purple-700">{other.category}</div>
                      <div className="text-xs font-semibold text-slate-800 group-hover:text-purple-700 transition-colors leading-snug">
                        {other.title}
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-purple-700 shrink-0 mt-1" />
                  </Link>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
