"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BookOpen, Clock, Film, Search, X, ArrowRight } from "lucide-react";
import { haptic } from "../fx";
import styles from "./tg-journal.module.css";

export interface TgJournalListItem {
  id: string;
  slug: string;
  titel: string;
  excerpt: string | null;
  cover_bild_url: string | null;
  tags: string[];
  veroeffentlicht_am: string | null;
  aufrufe: number;
  readMin: number;
}

export function TelegramJournalListClient({ posts }: { posts: TgJournalListItem[] }) {
  const [query, setQuery] = useState("");
  const [activeTag, setActiveTag] = useState<string>("");

  const topTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of posts) {
      for (const t of p.tags) {
        const clean = t.trim();
        if (!clean) continue;
        counts.set(clean, (counts.get(clean) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([tag]) => tag);
  }, [posts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return posts.filter(p => {
      if (activeTag && !p.tags.includes(activeTag)) return false;
      if (!q) return true;
      return (
        p.titel.toLowerCase().includes(q) ||
        (p.excerpt ?? "").toLowerCase().includes(q) ||
        p.tags.some(t => t.toLowerCase().includes(q))
      );
    });
  }, [posts, query, activeTag]);

  const formatDate = (iso: string | null) => {
    if (!iso) return null;
    try {
      return new Date(iso).toLocaleDateString("en-US", {
        day: "numeric",
        month: "long",
      });
    } catch {
      return null;
    }
  };

  return (
    <main className={styles.listPage}>
      <div className={styles.listContainer}>
        <header className={styles.listHeader}>
          <div className={styles.eyebrowRow}>
            <span className={styles.diamond} aria-hidden="true" />
            <span>STORIES & GUIDES</span>
            <span className={styles.diamond} aria-hidden="true" />
          </div>
          <div className={styles.titleRow}>
            <h1 className={styles.pageTitle}>Journal</h1>
            <span className={styles.count}>
              {filtered.length} {pluralStati(filtered.length)}
            </span>
          </div>
        </header>

        {/* Unified 4-button switch: All · In Stock · Feed · Journal */}
        <nav className={styles.segmentedNav} aria-label="Catalog sections">
          <Link href="/tg" className={styles.segLink}>
            All
          </Link>
          <Link href="/tg/dostupnye" className={styles.segLink}>
            In Stock
          </Link>
          <Link href="/tg/instagram" className={styles.segLink}>
            <Film className="w-3.5 h-3.5 shrink-0" style={{ color: "#9E8350" }} aria-hidden="true" />
            Feed
          </Link>
          <Link
            href="/tg/journal"
            className={`${styles.segLink} ${styles.segLinkActive}`}
            aria-current="page"
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Journal
          </Link>
        </nav>

        {/* Search articles */}
        <div className={styles.searchWrap}>
          <Search className={styles.searchIcon} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search topics: silver, gemstones, hallmarks, markets…"
            aria-label="Search journal"
            className={styles.searchInput}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className={styles.clearBtn}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Tags */}
        {topTags.length > 0 && (
          <div className={styles.tagStrip}>
            <button
              type="button"
              onClick={() => {
                haptic("light");
                setActiveTag("");
              }}
              className={`${styles.tagPill} ${!activeTag ? styles.tagPillActive : ""}`}
            >
              All topics
            </button>
            {topTags.map(tag => {
              const active = activeTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => {
                    haptic("light");
                    setActiveTag(active ? "" : tag);
                  }}
                  className={`${styles.tagPill} ${active ? styles.tagPillActive : ""}`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        )}

        {/* Список статей в винтажных золотых рамках */}
        {filtered.length === 0 ? (
          <div className={styles.emptyBox}>
            <p className={styles.emptyText}>No articles match your search yet.</p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setActiveTag("");
              }}
              className={styles.emptyReset}
            >
              Show all articles
            </button>
          </div>
        ) : (
          <div className={styles.cardList}>
            {filtered.map(post => {
              const dateLabel = formatDate(post.veroeffentlicht_am);
              return (
                <Link
                  key={post.id}
                  href={`/tg/journal/${encodeURIComponent(post.slug)}`}
                  onClick={() => haptic("light")}
                  className={styles.articleCard}
                >
                  <div className={styles.articleCardInner}>
                    <svg className={`${styles.cardCorner} ${styles.cardCornerTL}`} viewBox="0 0 28 28" fill="none" aria-hidden="true">
                      <path d="M2 26V10C2 5.58172 5.58172 2 10 2H26" stroke="#9E8350" strokeWidth="1.2" />
                      <circle cx="7.5" cy="7.5" r="1.3" fill="#9E8350" />
                    </svg>
                    <svg className={`${styles.cardCorner} ${styles.cardCornerTR}`} viewBox="0 0 28 28" fill="none" aria-hidden="true">
                      <path d="M2 26V10C2 5.58172 5.58172 2 10 2H26" stroke="#9E8350" strokeWidth="1.2" />
                      <circle cx="7.5" cy="7.5" r="1.3" fill="#9E8350" />
                    </svg>
                    <svg className={`${styles.cardCorner} ${styles.cardCornerBL}`} viewBox="0 0 28 28" fill="none" aria-hidden="true">
                      <path d="M2 26V10C2 5.58172 5.58172 2 10 2H26" stroke="#9E8350" strokeWidth="1.2" />
                      <circle cx="7.5" cy="7.5" r="1.3" fill="#9E8350" />
                    </svg>
                    <svg className={`${styles.cardCorner} ${styles.cardCornerBR}`} viewBox="0 0 28 28" fill="none" aria-hidden="true">
                      <path d="M2 26V10C2 5.58172 5.58172 2 10 2H26" stroke="#9E8350" strokeWidth="1.2" />
                      <circle cx="7.5" cy="7.5" r="1.3" fill="#9E8350" />
                    </svg>

                    {post.cover_bild_url && (
                      <div className={styles.cardCover}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={post.cover_bild_url} alt={post.titel} />
                      </div>
                    )}

                    <div className={styles.cardBody}>
                      {post.tags.length > 0 && (
                        <p className={styles.cardTags}>
                          <span className={styles.diamond} aria-hidden="true" />
                          <span>{post.tags.slice(0, 3).join(" • ")}</span>
                        </p>
                      )}
                      <h2 className={styles.cardTitle}>{post.titel}</h2>
                      {post.excerpt && <p className={styles.cardExcerpt}>{post.excerpt}</p>}
                      <div className={styles.cardFooter}>
                        <span className={styles.cardMeta}>
                          <Clock className="w-3.5 h-3.5" style={{ color: "#9E8350" }} />
                          <span>{post.readMin} min</span>
                          {dateLabel && (
                            <>
                              <span style={{ color: "#B69B66" }}>•</span>
                              <span>{dateLabel}</span>
                            </>
                          )}
                        </span>
                        <span className={styles.cardReadMore}>
                          Read <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}

function pluralStati(n: number): string {
  return n === 1 ? "article" : "articles";
}
