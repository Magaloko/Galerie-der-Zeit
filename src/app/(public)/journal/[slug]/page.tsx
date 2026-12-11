import { notFound } from "next/navigation";
import Link from "next/link";
import { postBySlug, postAufrufenInkrement, aehnlichePosts } from "@/lib/db/journal";
import { markdownToHtml } from "@/lib/utils/markdown";
import { LandingBlocks } from "@/components/landing/landing-blocks";
import { blockText } from "@/lib/utils/i18n-text";
import { siteUrl } from "@/lib/site-url";
import { JournalPostCard } from "@/components/journal/post-card";
import { ArticleShareButton } from "@/components/journal/article-share-button";
import { Share2 } from "lucide-react";
import type { Metadata } from "next";
import { getDictionary } from "@/i18n";
import styles from "./journal-article.module.css";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = await postBySlug(slug).catch(() => null);
  if (!p) return { title: "Article Not Found" };
  return {
    title:       p.seo_titel ?? p.titel,
    description: p.seo_beschreibung ?? p.excerpt ?? undefined,
    alternates:  { canonical: `/journal/${p.slug}` },
    openGraph: {
      title:       p.seo_titel ?? p.titel,
      description: p.seo_beschreibung ?? p.excerpt ?? undefined,
      type:        "article",
      images:      p.cover_bild_url ? [{ url: p.cover_bild_url }] : undefined,
      publishedTime: p.veroeffentlicht_am ?? undefined,
      authors:     p.autor_name ? [p.autor_name] : undefined,
    },
  };
}

export default async function JournalDetailPage({
  params,
}: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [post, { t, locale }] = await Promise.all([
    postBySlug(slug),
    getDictionary(),
  ]);
  if (!post || !post.veroeffentlicht) notFound();
  const bcp47 = "en-US";

  // View-Counter (best-effort, blocking nicht nötig)
  postAufrufenInkrement(slug).catch(() => {});

  // Block-Builder hat Vorrang; nur Bestandsposts ohne Blocks fallen auf Markdown
  // zurück (Abwärtskompatibilität).
  const hatBlocks = Array.isArray(post.blocks) && post.blocks.length > 0;

  // Reading-Time-Schätzung (200 Wörter/Min für RU-Texte)
  const textZumZaehlen = hatBlocks
    ? post.blocks
        .map((b) =>
          [
            blockText(b.titel, locale), blockText(b.subtitel, locale), blockText(b.text, locale),
            blockText(b.quote, locale), blockText(b.frage, locale), blockText(b.antwort, locale),
            blockText(b.caption, locale),
          ].join(" "),
        )
        .join(" ")
    : post.markdown;
  const wordCount = textZumZaehlen.split(/\s+/).filter(Boolean).length;
  const readMin   = Math.max(1, Math.round(wordCount / 200));

  // Related posts (gleicher Tag oder Fallback latest)
  const related = await aehnlichePosts(slug, post.tags, 3).catch(() => []);

  // Markdown → sanitiziertes HTML (DOMPurify, kein XSS via stored content) —
  // nur als Fallback, wenn keine Blocks vorhanden sind.
  const html = hatBlocks ? "" : markdownToHtml(post.markdown);

  const formattedDate = post.veroeffentlicht_am
    ? new Date(post.veroeffentlicht_am)
        .toLocaleDateString(bcp47, {
          day: "numeric",
          month: "long",
          year: "numeric",
        })
        .replace(/\s*г\.?$/, "")
    : null;
  const isoDate = post.veroeffentlicht_am
    ? new Date(post.veroeffentlicht_am).toISOString().slice(0, 10)
    : undefined;
  const authorLabel = post.autor_name?.trim() || "Galerie der Zeit";
  const shareUrl = siteUrl(`/journal/${post.slug}`);

  return (
    <div className={styles.page}>
      <article className={styles.article}>

        {/* ─── Top Utility Bar ──────────────────────────────── */}
        <nav className={styles.topbar} aria-label="Article navigation">
          <Link href="/journal" className={styles.back}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M19 12H5M12 19l-7-7 7-7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>{t.journal_seite.zurueck}</span>
          </Link>

          <ArticleShareButton
            title={post.titel}
            url={shareUrl}
            className={styles.share}
          />
        </nav>

        {/* ─── Editorial Header ─────────────────────────────── */}
        <header className={styles.header}>
          {post.tags.length > 0 && (
            <div className={styles.eyebrow}>
              <span className={styles.diamond} aria-hidden="true" />
              <span>{post.tags.join(" • ")}</span>
              <span className={styles.diamond} aria-hidden="true" />
            </div>
          )}

          <h1 className={styles.title}>{post.titel}</h1>

          <svg className={styles.flourish} viewBox="0 0 180 14" fill="none" aria-hidden="true">
            <path d="M10 7H66M114 7H170" stroke="#C8B182" strokeWidth="0.8" />
            <path d="M70 7C74 2 79 2 83 7C87 12 93 12 97 7C101 2 106 2 110 7" stroke="#9E8350" strokeWidth="1.1" strokeLinecap="round" />
            <circle cx="90" cy="7" r="1.8" fill="#9E8350" />
          </svg>

          {post.excerpt && (
            <p className={styles.deck}>{post.excerpt}</p>
          )}

          {/* Single-Line Metadata (ohne Aufruf-Zähler) */}
          <div className={styles.meta}>
            <svg width="12" height="15" viewBox="0 0 24 32" fill="none" aria-hidden="true">
              <rect x="2" y="2" width="20" height="28" rx="1.5" stroke="#B69B66" strokeWidth="1.6" />
              <path d="M6 6H18M6 26H18" stroke="#9E6240" strokeWidth="1.6" strokeLinecap="round" />
              <path d="M7 6C7 12 12 14 12 16C12 18 7 20 7 26M17 6C17 12 12 14 12 16C12 18 17 20 17 26" stroke="#9E6240" strokeWidth="1.4" />
            </svg>
            <span>{authorLabel}</span>
            {formattedDate && (
              <>
                <span className={styles.metaDot} aria-hidden="true">•</span>
                <time dateTime={isoDate}>{formattedDate}</time>
              </>
            )}
            <span className={styles.metaDot} aria-hidden="true">•</span>
            <span>{readMin} min read</span>
          </div>
        </header>

        {/* ─── Above-the-Fold Vintage Framed Cover Photo ────── */}
        {post.cover_bild_url && (
          <figure className={styles.cover}>
            <div className={styles.coverFrame}>
              <svg className={`${styles.corner} ${styles.cornerTopLeft}`} viewBox="0 0 28 28" fill="none" aria-hidden="true">
                <path d="M2 26V10C2 5.58172 5.58172 2 10 2H26" stroke="#9E8350" strokeWidth="1.2" />
                <circle cx="7.5" cy="7.5" r="1.3" fill="#9E8350" />
              </svg>
              <svg className={`${styles.corner} ${styles.cornerTopRight}`} viewBox="0 0 28 28" fill="none" aria-hidden="true">
                <path d="M2 26V10C2 5.58172 5.58172 2 10 2H26" stroke="#9E8350" strokeWidth="1.2" />
                <circle cx="7.5" cy="7.5" r="1.3" fill="#9E8350" />
              </svg>
              <svg className={`${styles.corner} ${styles.cornerBottomLeft}`} viewBox="0 0 28 28" fill="none" aria-hidden="true">
                <path d="M2 26V10C2 5.58172 5.58172 2 10 2H26" stroke="#9E8350" strokeWidth="1.2" />
                <circle cx="7.5" cy="7.5" r="1.3" fill="#9E8350" />
              </svg>
              <svg className={`${styles.corner} ${styles.cornerBottomRight}`} viewBox="0 0 28 28" fill="none" aria-hidden="true">
                <path d="M2 26V10C2 5.58172 5.58172 2 10 2H26" stroke="#9E8350" strokeWidth="1.2" />
                <circle cx="7.5" cy="7.5" r="1.3" fill="#9E8350" />
              </svg>

              <div className={styles.coverViewport}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={post.cover_bild_url} alt={post.titel} />
              </div>
            </div>
          </figure>
        )}

        {/* ─── Article Body ─────────────────────────────────── */}
        <div className={styles.articleBody}>
          {hatBlocks ? (
            <LandingBlocks blocks={post.blocks} locale={locale} variant="journal" />
          ) : (
            <div className={styles.proseFrame}>
              <div
                className="journal-prose"
                dangerouslySetInnerHTML={{ __html: html }}
              />
            </div>
          )}
        </div>

        {/* ─── Share Strip ──────────────────────────────────── */}
        <ShareStrip slug={post.slug} titel={post.titel} />
      </article>

      {/* ─── Related Posts ───────────────────────────────────── */}
      {related.length > 0 && (
        <section className={styles.relatedSection}>
          <div className={styles.relatedInner}>
            <h2 className={styles.relatedEyebrow}>
              <span className={styles.diamond} aria-hidden="true" />
              <span>Related Articles</span>
              <span className={styles.diamond} aria-hidden="true" />
            </h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {related.map(r => (
                <JournalPostCard key={r.id} post={r} bcp47={bcp47} variant="compact" />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ─── Prose-Styles (scoped via .journal-prose) ──────── */}
      <style>{`
        .journal-prose {
          font-family: var(--font-sans);
          font-size: 17px;
          line-height: 1.75;
          color: var(--color-ink);
          max-width: none;
        }
        .journal-prose > p:first-of-type::first-letter {
          font-family: var(--font-display);
          font-size: 4.5em;
          float: left;
          line-height: 0.85;
          margin: 0.1em 0.12em 0 0;
          color: var(--color-coral);
        }
        .journal-prose p { margin: 1.25em 0; }
        .journal-prose h2 {
          font-family: var(--font-display);
          font-size: 1.7em;
          line-height: 1.2;
          margin: 2em 0 0.6em;
          color: var(--color-ink);
        }
        .journal-prose h3 {
          font-family: var(--font-display);
          font-size: 1.3em;
          line-height: 1.25;
          margin: 1.6em 0 0.5em;
          color: var(--color-ink);
        }
        .journal-prose a {
          color: var(--color-coral);
          text-decoration: underline;
          text-underline-offset: 3px;
          text-decoration-thickness: 1px;
          transition: opacity 150ms;
        }
        .journal-prose a:hover { opacity: 0.7; }
        .journal-prose strong { color: var(--color-ink); font-weight: 600; }
        .journal-prose em { font-family: var(--font-italic); font-style: italic; }
        .journal-prose blockquote {
          border-left: 3px solid var(--color-coral);
          padding-left: 1.25em;
          margin: 1.5em 0;
          font-family: var(--font-italic);
          font-style: italic;
          font-size: 1.15em;
          color: var(--color-ink-soft);
          line-height: 1.6;
        }
        .journal-prose ul, .journal-prose ol {
          padding-left: 1.5em;
          margin: 1em 0;
        }
        .journal-prose li { margin: 0.4em 0; }
        .journal-prose img {
          margin: 2em auto;
          max-width: 100%;
          height: auto;
        }
        .journal-prose hr {
          border: 0;
          height: 1px;
          background: var(--color-line);
          margin: 2.5em auto;
          width: 30%;
        }
        .journal-prose code {
          font-family: var(--font-mono);
          font-size: 0.9em;
          background: var(--color-bone);
          padding: 0.15em 0.4em;
          border: 1px solid var(--color-line);
        }
        .journal-prose pre {
          background: var(--color-bone);
          border: 1px solid var(--color-line);
          padding: 1em;
          overflow-x: auto;
          font-size: 14px;
          margin: 1.5em 0;
        }
        .journal-prose pre code {
          background: none;
          border: none;
          padding: 0;
        }
      `}</style>
    </div>
  );
}

/* ── Sub-Components ───────────────────────────────────────────────────── */

function ShareStrip({ slug, titel }: { slug: string; titel: string }) {
  return (
    <div className={styles.shareStrip}>
      <p className={styles.shareLabel}>
        <Share2 className="w-3.5 h-3.5" style={{ color: "#9E8350" }} /> Share article
      </p>
      <ShareButtons slug={slug} titel={titel} />
    </div>
  );
}

function ShareButtons({ slug, titel }: { slug: string; titel: string }) {
  const url     = siteUrl(`/journal/${slug}`);
  const enc     = encodeURIComponent;
  const tgLink  = `https://t.me/share/url?url=${enc(url)}&text=${enc(titel)}`;
  const waLink  = `https://wa.me/?text=${enc(`${titel} — ${url}`)}`;
  const items: Array<{ href: string; label: string }> = [
    { href: tgLink, label: "Telegram" },
    { href: waLink, label: "WhatsApp" },
  ];
  return (
    <div className={styles.shareButtons}>
      {items.map(({ href, label }) => (
        <a
          key={label}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className={styles.sharePill}
        >
          {label}
        </a>
      ))}
    </div>
  );
}
