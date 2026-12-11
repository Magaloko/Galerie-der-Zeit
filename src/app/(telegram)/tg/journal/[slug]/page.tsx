import { notFound } from "next/navigation";
import Link from "next/link";
import { Sparkles, ArrowRight } from "lucide-react";
import { postBySlug, postAufrufenInkrement, aehnlichePosts } from "@/lib/db/journal";
import { katalogProdukte } from "@/lib/db/produkte-public";
import { markdownToHtml } from "@/lib/utils/markdown";
import { LandingBlocks } from "@/components/landing/landing-blocks";
import { blockText } from "@/lib/utils/i18n-text";
import { formatPreis } from "@/lib/utils/preis";
import { TelegramAuthGate } from "../../auth-gate";
import webStyles from "@/app/(public)/journal/[slug]/journal-article.module.css";
import tgStyles from "../tg-journal.module.css";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = await postBySlug(slug).catch(() => null);
  return {
    title: post ? `${post.titel} · Journal` : "Article not found",
    robots: { index: false, follow: false },
  };
}

export default async function TelegramJournalDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = await postBySlug(slug).catch(() => null);
  if (!post || !post.veroeffentlicht) notFound();

  postAufrufenInkrement(slug).catch(() => {});

  const [related, verfuegbar] = await Promise.all([
    aehnlichePosts(slug, post.tags ?? [], 3).catch(() => []),
    katalogProdukte({ seite: 1, limit: 4, nur_verfuegbar: true, sortierung: "neu" }).catch(() => ({
      items: [],
      gesamt: 0,
      seite: 1,
      limit: 4,
      seiten: 0,
    })),
  ]);

  const hatBlocks = Array.isArray(post.blocks) && post.blocks.length > 0;
  const html = hatBlocks ? "" : markdownToHtml(post.markdown ?? "");

  const textZumZaehlen = hatBlocks
    ? post.blocks
        .map((b) =>
          [
            blockText(b.titel, "en"), blockText(b.subtitel, "en"), blockText(b.text, "en"),
            blockText(b.quote, "en"), blockText(b.frage, "en"), blockText(b.antwort, "en"),
            blockText(b.caption, "en"),
          ].join(" "),
        )
        .join(" ")
    : (post.markdown ?? "");
  const wordCount = textZumZaehlen.split(/\s+/).filter(Boolean).length;
  const readMin = Math.max(1, Math.round(wordCount / 200));

  const formattedDate = post.veroeffentlicht_am
    ? new Date(post.veroeffentlicht_am)
        .toLocaleDateString("en-US", {
          day: "numeric",
          month: "long",
          year: "numeric",
        })
    : null;
  const isoDate = post.veroeffentlicht_am
    ? new Date(post.veroeffentlicht_am).toISOString().slice(0, 10)
    : undefined;
  const authorLabel = post.autor_name?.trim() || "Galerie der Zeit";

  const deepLinkParam = `j_${post.slug}`.length <= 64 ? `j_${post.slug}` : `j_${post.id}`;
  const miniAppShareUrl = `https://t.me/galeriederzeit_bot?startapp=${encodeURIComponent(deepLinkParam)}`;
  const shareHref = `https://t.me/share/url?url=${encodeURIComponent(miniAppShareUrl)}&text=${encodeURIComponent(post.titel)}`;

  return (
    <TelegramAuthGate
      optional
      browserHref={`/journal/${encodeURIComponent(post.slug)}`}
      browserLabel="Read article on website"
    >
      <main className={webStyles.page}>
        <article className={`${webStyles.article} ${tgStyles.tgArticlePadding}`}>
          {/* ─── Top Utility Bar ────── */}
          <nav className={webStyles.topbar} aria-label="Article navigation">
            <Link href="/tg/journal" className={webStyles.back}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <path d="M19 12H5M12 19l-7-7 7-7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span>Journal</span>
            </Link>

            <a
              href={shareHref}
              target="_blank"
              rel="noopener noreferrer"
              className={webStyles.share}
              aria-label="Share article"
              title="Share article"
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" strokeLinecap="round" strokeLinejoin="round" />
                <polyline points="16 6 12 2 8 6" strokeLinecap="round" strokeLinejoin="round" />
                <line x1="12" y1="2" x2="12" y2="15" strokeLinecap="round" />
              </svg>
            </a>
          </nav>

          {/* ─── Editorial Header (identisch zur Website) ───── */}
          <header className={webStyles.header}>
            {post.tags.length > 0 && (
              <div className={webStyles.eyebrow}>
                <span className={webStyles.diamond} aria-hidden="true" />
                <span>{post.tags.join(" • ")}</span>
                <span className={webStyles.diamond} aria-hidden="true" />
              </div>
            )}

            <h1 className={webStyles.title}>{post.titel}</h1>

            <svg className={webStyles.flourish} viewBox="0 0 180 14" fill="none" aria-hidden="true">
              <path d="M10 7H66M114 7H170" stroke="#C8B182" strokeWidth="0.8" />
              <path d="M70 7C74 2 79 2 83 7C87 12 93 12 97 7C101 2 106 2 110 7" stroke="#9E8350" strokeWidth="1.1" strokeLinecap="round" />
              <circle cx="90" cy="7" r="1.8" fill="#9E8350" />
            </svg>

            {post.excerpt && <p className={webStyles.deck}>{post.excerpt}</p>}

            <div className={webStyles.meta}>
              <svg width="12" height="15" viewBox="0 0 24 32" fill="none" aria-hidden="true">
                <rect x="2" y="2" width="20" height="28" rx="1.5" stroke="#B69B66" strokeWidth="1.6" />
                <path d="M6 6H18M6 26H18" stroke="#9E6240" strokeWidth="1.6" strokeLinecap="round" />
                <path d="M7 6C7 12 12 14 12 16C12 18 7 20 7 26M17 6C17 12 12 14 12 16C12 18 17 20 17 26" stroke="#9E6240" strokeWidth="1.4" />
              </svg>
              <span>{authorLabel}</span>
              {formattedDate && (
                <>
                  <span className={webStyles.metaDot} aria-hidden="true">•</span>
                  <time dateTime={isoDate}>{formattedDate}</time>
                </>
              )}
              <span className={webStyles.metaDot} aria-hidden="true">•</span>
              <span>{readMin} min read</span>
            </div>
          </header>

          {/* ─── Above-the-Fold Vintage Framed Cover Photo ──── */}
          {post.cover_bild_url && (
            <figure className={webStyles.cover}>
              <div className={webStyles.coverFrame}>
                <svg className={`${webStyles.corner} ${webStyles.cornerTopLeft}`} viewBox="0 0 28 28" fill="none" aria-hidden="true">
                  <path d="M2 26V10C2 5.58172 5.58172 2 10 2H26" stroke="#9E8350" strokeWidth="1.2" />
                  <circle cx="7.5" cy="7.5" r="1.3" fill="#9E8350" />
                </svg>
                <svg className={`${webStyles.corner} ${webStyles.cornerTopRight}`} viewBox="0 0 28 28" fill="none" aria-hidden="true">
                  <path d="M2 26V10C2 5.58172 5.58172 2 10 2H26" stroke="#9E8350" strokeWidth="1.2" />
                  <circle cx="7.5" cy="7.5" r="1.3" fill="#9E8350" />
                </svg>
                <svg className={`${webStyles.corner} ${webStyles.cornerBottomLeft}`} viewBox="0 0 28 28" fill="none" aria-hidden="true">
                  <path d="M2 26V10C2 5.58172 5.58172 2 10 2H26" stroke="#9E8350" strokeWidth="1.2" />
                  <circle cx="7.5" cy="7.5" r="1.3" fill="#9E8350" />
                </svg>
                <svg className={`${webStyles.corner} ${webStyles.cornerBottomRight}`} viewBox="0 0 28 28" fill="none" aria-hidden="true">
                  <path d="M2 26V10C2 5.58172 5.58172 2 10 2H26" stroke="#9E8350" strokeWidth="1.2" />
                  <circle cx="7.5" cy="7.5" r="1.3" fill="#9E8350" />
                </svg>

                <div className={webStyles.coverViewport}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={post.cover_bild_url} alt={post.titel} />
                </div>
              </div>
            </figure>
          )}

          {/* ─── Full-Width Vintage Article Body ────────────── */}
          <div className={webStyles.articleBody}>
            {hatBlocks ? (
              <LandingBlocks blocks={post.blocks} locale="en" variant="journal" />
            ) : (
              <div className={webStyles.proseFrame}>
                <div className="tg-journal-prose" dangerouslySetInnerHTML={{ __html: html }} />
              </div>
            )}
          </div>

          {/* ─── Vintage CTA Card ───────────────────────────── */}
          <section className={tgStyles.ctaFrame}>
            <div className={tgStyles.ctaInner}>
              <div className={tgStyles.eyebrowRow}>
                <span className={tgStyles.diamond} aria-hidden="true" />
                <span>GALERIE DER ZEIT • VIENNA · WORLDWIDE</span>
                <span className={tgStyles.diamond} aria-hidden="true" />
              </div>
              <h2 className={tgStyles.ctaTitle}>Looking for a special vintage piece?</h2>
              <p className={tgStyles.ctaText}>
                Hand-selected across Europe, authenticated for hallmarks and purity by our Austrian jeweler, and shipped worldwide with care.
              </p>
              <div className={tgStyles.ctaActions}>
                <Link href="/tg/dostupnye" className={tgStyles.ctaPrimary}>
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" /> In Stock
                </Link>
                <Link href="/tg/kontakt?intent=sourcing" className={tgStyles.ctaSecondary}>
                  Order from Vienna
                </Link>
              </div>
            </div>
          </section>

          {/* ─── Live in-stock items ────── */}
          {verfuegbar.items.length > 0 && (
            <section className={tgStyles.extraSection}>
              <div className={tgStyles.extraHeader}>
                <h2 className={tgStyles.extraHeading}>
                  <span className={tgStyles.diamond} aria-hidden="true" />
                  <span>Available Now</span>
                  <span className={tgStyles.diamond} aria-hidden="true" />
                </h2>
                <Link href="/tg/dostupnye" className={tgStyles.extraAllLink}>
                  All <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </Link>
              </div>
              <div className={tgStyles.prodGrid}>
                {verfuegbar.items.map(item => (
                  <Link
                    key={item.id}
                    href={`/tg/produkt/${encodeURIComponent(item.slug)}`}
                    className={tgStyles.prodCard}
                  >
                    <div className={tgStyles.prodInner}>
                      <div className={tgStyles.prodPhoto}>
                        {item.hauptbild_url && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img src={item.hauptbild_url} alt={item.name} />
                        )}
                      </div>
                      <p className={tgStyles.prodTitle}>{item.name}</p>
                      <p className={tgStyles.prodPrice}>
                        {formatPreis(item.preis, item.waehrung as "KZT" | "EUR" | "USD" | "RUB")}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* ─── Похожие статьи ─────────────────────────────── */}
          {related.length > 0 && (
            <section className={tgStyles.extraSection}>
              <div className={tgStyles.extraHeader}>
                <h2 className={tgStyles.extraHeading}>
                  <span className={tgStyles.diamond} aria-hidden="true" />
                  <span>Read Also</span>
                  <span className={tgStyles.diamond} aria-hidden="true" />
                </h2>
              </div>
              <div className={tgStyles.relatedList}>
                {related.map(r => (
                  <Link
                    key={r.id}
                    href={`/tg/journal/${encodeURIComponent(r.slug)}`}
                    className={tgStyles.relatedItem}
                  >
                    {r.cover_bild_url && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={r.cover_bild_url} alt={r.titel} className={tgStyles.relatedThumb} />
                    )}
                    <p className={tgStyles.relatedTitle}>{r.titel}</p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <style>{`
            .tg-journal-prose {
              font-size: 15.5px;
              line-height: 1.72;
              color: #2C2A24;
            }
            .tg-journal-prose p { margin: 1.1em 0; }
            .tg-journal-prose h2 {
              font-family: var(--font-serif), Georgia, serif;
              font-size: 1.55rem;
              font-weight: 600;
              line-height: 1.2;
              margin: 1.7em 0 0.55em;
              color: #23211C;
            }
            .tg-journal-prose h3 {
              font-family: var(--font-serif), Georgia, serif;
              font-size: 1.25rem;
              font-weight: 600;
              line-height: 1.25;
              margin: 1.4em 0 0.45em;
              color: #23211C;
            }
            .tg-journal-prose strong { font-weight: 600; color: #23211C; }
            .tg-journal-prose blockquote {
              border-left: 2px solid #B69B66;
              padding: 0.4em 0 0.4em 1em;
              margin: 1.3em 0;
              font-style: italic;
              color: #5C533D;
            }
            .tg-journal-prose ul, .tg-journal-prose ol {
              padding-left: 1.35em;
              margin: 0.9em 0;
            }
            .tg-journal-prose li { margin: 0.35em 0; }
            .tg-journal-prose img {
              width: 100%;
              border: 1.5px solid #B69B66;
              border-radius: 4px;
              margin: 1.4em 0;
              height: auto;
            }
            .tg-journal-prose a {
              color: #9E6240;
              text-decoration: underline;
              text-underline-offset: 3px;
            }
            .tg-journal-prose hr {
              border: 0;
              height: 1px;
              background: #D8C7A6;
              margin: 2em auto;
              width: 35%;
            }
          `}</style>
        </article>
      </main>
    </TelegramAuthGate>
  );
}
