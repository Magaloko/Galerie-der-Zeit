"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Film, Image as ImageIcon, Tv, ArrowRight, Loader2, ExternalLink,
  ShoppingBag, X, Search, MessageCircle, Sparkles, ChevronUp, ChevronDown,
  Pause, Play, Volume2, VolumeX, BookOpen,
} from "lucide-react";
import { InstagramIcon } from "@/components/produkte/instagram-icon";
import { buildInstagramCategoryTree } from "@/lib/utils/instagram-categories";
import { formatPreis } from "@/lib/utils/preis";
import { haptic } from "../fx";

type Chip = { id?: number; slug: string; name: string; anzahl: number };
type Post = {
  id:                string;
  permalink:         string;
  shortcode:         string;
  typ:               "p" | "reel" | "tv" | "story";
  titel:             string | null;
  kategorie_name:    string | null;
  brand_name:        string | null;
  produkt_slug:      string | null;
  produkt_name:      string | null;
  produkt_preis?:    number | null;
  produkt_waehrung?: string | null;
  bild_url:          string | null;
};

type StoryGroup = {
  key:   string;
  label: string;
  cover: string | null;
  items: Post[];
};

const PAGE_STEP = 24;
const VIDEO_RE = /\.(mp4|webm|mov|m4v)(\?|$)/i;
const isVideoUrl = (url: string | null | undefined) => Boolean(url && VIDEO_RE.test(url));
const isExternalIgUrl = (url: string | null | undefined) => Boolean(url && /^https?:\/\//i.test(url));

/* ──────────────────────────────────────────────────────────────────────────
 * Удобный Instagram внутри Mini App («Лента»):
 *   - Кружочки Сторис / Актуальное сверху (по категориям) + полноэкранный Stories-плеер
 *   - Липкие 2-уровневые категории сверху + переключатель Все / Reels / Посты / Сторис + В наличии
 *   - Компактная сетка 3×3 как в профиле Instagram
 *   - Полноэкранный свайп-просмотр вверх/вниз внутри выбранной категории с нативным видео
 *   - Прямой переход «К товару» или «Хочу похожее»
 * ────────────────────────────────────────────────────────────────────────── */
export function InstagramArchiveClient({
  posts,
  stories = [],
  kategorien,
  aktiveKategorie,
  aktiverTyp,
  suche,
  nurVerfuegbar,
  gesamt,
  hatMehr,
  limit,
  typCounts,
  verfuegbarAnzahl,
}: {
  posts:            Post[];
  stories?:         Post[];
  kategorien:       Chip[];
  aktiveKategorie:  string;
  aktiverTyp:       "" | "reel" | "p" | "story";
  suche:            string;
  nurVerfuegbar:    boolean;
  gesamt:           number;
  hatMehr:          boolean;
  limit:            number;
  typCounts:        { alle: number; reel: number; p: number; story?: number };
  verfuegbarAnzahl: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [storyViewer, setStoryViewer] = useState<{ group: StoryGroup; index: number } | null>(null);
  const [seenGroups, setSeenGroups] = useState<Set<string>>(() => new Set());
  const [term, setTerm] = useState(suche);
  const [prevSuche, setPrevSuche] = useState(suche);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  if (suche !== prevSuche) {
    setPrevSuche(suche);
    setTerm(suche);
  }

  useEffect(() => () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
  }, []);

  // Группируем Сторис по категориям для верхних кружочков «Актуальное».
  const storyGroups = useMemo<StoryGroup[]>(() => {
    if (!stories.length) return [];
    const map = new Map<string, StoryGroup>();
    for (const st of stories) {
      const label = st.kategorie_name?.trim() || "Stories";
      const key = label.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.items.push(st);
        if (!existing.cover && st.bild_url && !isVideoUrl(st.bild_url)) {
          existing.cover = st.bild_url;
        }
      } else {
        map.set(key, {
          key,
          label,
          cover: st.bild_url ?? null,
          items: [st],
        });
      }
    }
    return Array.from(map.values());
  }, [stories]);

  const navigate = (next: {
    kat?: string;
    typ?: "" | "reel" | "p" | "story";
    q?: string;
    available?: boolean;
    limit?: number;
  }) => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    setActiveIndex(null);
    const params = new URLSearchParams();
    const nextKat = next.kat ?? aktiveKategorie;
    const nextTyp = next.typ ?? aktiverTyp;
    const nextQ = (next.q ?? term).trim();
    const nextAvail = next.available ?? nurVerfuegbar;
    const nextLimit = next.limit ?? PAGE_STEP;

    if (nextKat) params.set("kat", nextKat);
    if (nextTyp) params.set("typ", nextTyp);
    if (nextQ) params.set("q", nextQ);
    if (nextAvail) params.set("available", "1");
    if (nextLimit > PAGE_STEP) params.set("limit", String(Math.min(100, nextLimit)));

    const qs = params.toString();
    startTransition(() => router.push(qs ? `/tg/instagram?${qs}` : "/tg/instagram"));
  };

  const onSearchChange = (value: string) => {
    setTerm(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      navigate({ q: value, limit: PAGE_STEP });
    }, 320);
  };

  const hasActiveFilters = Boolean(aktiveKategorie || aktiverTyp || suche || nurVerfuegbar);
  const storyCount = typCounts.story ?? stories.length;

  // Блокируем скролл страницы при открытом полноэкранном просмотре.
  const modalOpen = activeIndex !== null || storyViewer !== null;
  useEffect(() => {
    if (!modalOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [modalOpen]);

  const openStoryGroup = (group: StoryGroup) => {
    haptic("light");
    setSeenGroups(prev => {
      const next = new Set(prev);
      next.add(group.key);
      return next;
    });
    setStoryViewer({ group, index: 0 });
  };

  return (
    <main className="p-4 pb-24">
      <header className="mb-3 flex items-end justify-between gap-2">
        <div>
          <p className="text-[10px] uppercase font-medium mb-1"
            style={{ letterSpacing: "0.28em", color: "var(--tg-theme-link-color, var(--color-coral))" }}>
            ✦ From Instagram
          </p>
          <h1 style={{ fontFamily: "var(--font-display)", fontSize: 28, lineHeight: 1.05, color: "var(--tg-theme-text-color, var(--color-ink))" }}>
            Feed
          </h1>
        </div>
        <span className="text-xs pb-1" style={{ color: "var(--tg-theme-hint-color, var(--color-ink-mute))" }}>
          {gesamt} {pluralPublikationen(gesamt)}
        </span>
      </header>

      {/* Unified navigation toggle: All / In Stock / Feed / Journal */}
      <nav
        className="mb-3 grid grid-cols-4 gap-1 p-1 rounded-2xl"
        style={{ background: "var(--tg-theme-secondary-bg-color, rgba(0,0,0,0.05))", border: "1px solid var(--color-line)" }}
        aria-label="Catalog sections"
      >
        <Link
          href="/tg"
          className="flex min-h-10 items-center justify-center rounded-xl px-1.5 text-center text-xs font-medium transition-colors"
          style={{ color: "var(--tg-theme-text-color, var(--color-ink))" }}
        >
          All
        </Link>
        <Link
          href="/tg/dostupnye"
          className="flex min-h-10 items-center justify-center rounded-xl px-1.5 text-center text-xs font-medium transition-colors"
          style={{ color: "var(--tg-theme-text-color, var(--color-ink))" }}
        >
          In Stock
        </Link>
        <Link
          href="/tg/instagram"
          className="flex min-h-10 items-center justify-center gap-1 rounded-xl px-1.5 text-center text-xs font-medium transition-colors"
          style={{ background: "var(--color-coral)", color: "#fff" }}
          aria-current="page"
        >
          <Film className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Feed
        </Link>
        <Link
          href="/tg/journal"
          className="flex min-h-10 items-center justify-center gap-1 rounded-xl px-1.5 text-center text-xs font-medium transition-colors"
          style={{ color: "var(--tg-theme-text-color, var(--color-ink))" }}
        >
          <BookOpen className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--color-coral)" }} aria-hidden="true" />
          Journal
        </Link>
      </nav>

      {/* Stories / Highlights */}
      {storyGroups.length > 0 && (
        <section aria-label="Stories and highlights" className="mb-3">
          <div
            className="flex gap-3 overflow-x-auto pb-1 pt-0.5"
            style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
          >
            {storyGroups.map(group => {
              const seen = seenGroups.has(group.key);
              const coverIsVideo = isVideoUrl(group.cover);
              return (
                <button
                  key={group.key}
                  type="button"
                  onClick={() => openStoryGroup(group)}
                  className="flex flex-col items-center gap-1.5 shrink-0 w-[68px]"
                  style={{ touchAction: "manipulation" }}
                >
                  <span
                    className="relative p-[2.5px] rounded-full"
                    style={{
                      background: seen
                        ? "var(--color-line)"
                        : "linear-gradient(135deg, #e8703a 0%, #c8a96e 50%, #1b2566 100%)",
                    }}
                  >
                    <span
                      className="block w-[58px] h-[58px] rounded-full overflow-hidden border-2"
                      style={{
                        borderColor: "var(--tg-theme-bg-color, var(--color-paper, #fff))",
                        background: "var(--color-paper-warm, #f5f0e8)",
                      }}
                    >
                      {group.cover && !coverIsVideo ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img src={group.cover} alt={group.label} className="w-full h-full object-cover" />
                      ) : (
                        <span className="w-full h-full flex items-center justify-center" style={{ background: "#1b2566", color: "#f6f1e7" }}>
                          {coverIsVideo ? <Film className="w-5 h-5" /> : <Sparkles className="w-5 h-5" />}
                        </span>
                      )}
                    </span>
                    {group.items.length > 1 && (
                      <span
                        className="absolute -bottom-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 text-[9px] font-semibold rounded-full flex items-center justify-center"
                        style={{ background: "var(--color-coral)", color: "#fff" }}
                      >
                        {group.items.length}
                      </span>
                    )}
                  </span>
                  <span
                    className="text-[11px] leading-tight text-center line-clamp-1 w-full"
                    style={{ color: "var(--tg-theme-text-color, var(--color-ink))" }}
                  >
                    {group.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Поиск */}
      <div className="relative mb-3">
        <Search
          className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          style={{ color: "var(--tg-theme-hint-color, var(--color-ink-mute))" }}
        />
        <input
          type="search"
          value={term}
          onChange={e => onSearchChange(e.target.value)}
          placeholder="Search topics, makers, titles…"
          aria-label="Search Instagram feed"
          className="w-full pl-9 pr-9 py-2.5 text-sm"
          style={{
            borderRadius: 10,
            background: "var(--tg-theme-section-bg-color, #fff)",
            border: "1px solid var(--color-line)",
            color: "var(--tg-theme-text-color, var(--color-ink))",
          }}
        />
        {term && (
          <button
            type="button"
            onClick={() => { setTerm(""); navigate({ q: "", limit: PAGE_STEP }); }}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1"
            style={{ color: "var(--tg-theme-hint-color, var(--color-ink-mute))" }}
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Липкий блок фильтров: форматы + категории */}
      <div
        className="sticky top-0 z-10 -mx-4 px-4 pt-1 pb-2 mb-2"
        style={{ background: "var(--tg-theme-bg-color, var(--color-paper, #f5f1ea))" }}
      >
        {/* Переключатель форматов: Все / Reels / Посты / (Сторис) + В наличии */}
        <div className="flex items-center gap-2 mb-2 overflow-x-auto pb-0.5"
          style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}>
          <div
            role="tablist"
            aria-label="Post type"
            className="inline-flex shrink-0 p-0.5"
            style={{
              borderRadius: 999,
              background: "var(--tg-theme-secondary-bg-color, rgba(0,0,0,0.05))",
              border: "1px solid var(--color-line)",
            }}
          >
            {([
              { id: "" as const,      label: "All",     count: typCounts.alle },
              { id: "reel" as const,  label: "Reels",   count: typCounts.reel },
              { id: "p" as const,     label: "Posts",   count: typCounts.p },
              ...(storyCount > 0 || aktiverTyp === "story"
                ? [{ id: "story" as const, label: "Stories", count: storyCount }]
                : []),
            ]).map(opt => {
              const selected = aktiverTyp === opt.id;
              return (
                <button
                  key={opt.id || "all"}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => { haptic("light"); navigate({ typ: opt.id, limit: PAGE_STEP }); }}
                  className="px-3 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors"
                  style={{
                    borderRadius: 999,
                    touchAction: "manipulation",
                    background: selected ? "var(--color-coral)" : "transparent",
                    color: selected ? "#fff" : "var(--tg-theme-text-color, var(--color-ink))",
                  }}
                >
                  {opt.label}{opt.count > 0 ? ` · ${opt.count}` : ""}
                </button>
              );
            })}
          </div>

          {(verfuegbarAnzahl > 0 || nurVerfuegbar) && (
            <button
              type="button"
              aria-pressed={nurVerfuegbar}
              onClick={() => { haptic("light"); navigate({ available: !nurVerfuegbar, limit: PAGE_STEP }); }}
              className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium whitespace-nowrap"
              style={{
                borderRadius: 999,
                touchAction: "manipulation",
                background: nurVerfuegbar ? "var(--color-coral)" : "var(--tg-theme-section-bg-color, #fff)",
                color: nurVerfuegbar ? "#fff" : "var(--tg-theme-text-color, var(--color-ink))",
                border: `1px solid ${nurVerfuegbar ? "var(--color-coral)" : "var(--color-line)"}`,
              }}
            >
              <ShoppingBag className="w-3 h-3" />
              In Stock{verfuegbarAnzahl > 0 ? ` · ${verfuegbarAnzahl}` : ""}
            </button>
          )}

          {pending && <Loader2 className="w-4 h-4 animate-spin shrink-0 self-center"
            style={{ color: "var(--color-ink-mute)" }} />}
        </div>

        {/* Категории (2 уровня: главные категории + подкатегории) */}
        {(() => {
          const groups = buildInstagramCategoryTree(
            kategorien.map((k, idx) => ({ id: k.id ?? idx + 1, name: k.name, slug: k.slug, anzahl: k.anzahl })),
          ).filter(g => g.totalCount > 0);
          if (groups.length === 0) return null;

          const aktiveGroup = aktiveKategorie
            ? groups.find(g => g.slug === aktiveKategorie || g.children.some(c => c.slug === aktiveKategorie)) ?? null
            : null;

          return (
            <div className="space-y-1.5">
              <div className="flex gap-1.5 overflow-x-auto pb-0.5"
                style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}>
                <Chip
                  label="All topics"
                  aktiv={!aktiveKategorie}
                  onClick={() => { haptic("light"); navigate({ kat: "", limit: PAGE_STEP }); }}
                />
                {groups.map(g => {
                  const isSelected = aktiveGroup?.slug === g.slug;
                  return (
                    <Chip
                      key={g.slug}
                      label={g.name}
                      count={g.totalCount}
                      aktiv={isSelected}
                      onClick={() => {
                        haptic("light");
                        navigate({ kat: aktiveKategorie === g.slug ? "" : g.slug, limit: PAGE_STEP });
                      }}
                    />
                  );
                })}
              </div>

              {aktiveGroup && aktiveGroup.children.length > 0 && (
                <div
                  aria-label={`Subcategories: ${aktiveGroup.name}`}
                  className="flex gap-1.5 overflow-x-auto pb-0.5"
                  style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
                >
                  <SubChip
                    label={`All: ${aktiveGroup.name}`}
                    count={aktiveGroup.totalCount}
                    aktiv={aktiveKategorie === aktiveGroup.slug}
                    onClick={() => { haptic("light"); navigate({ kat: aktiveGroup.slug, limit: PAGE_STEP }); }}
                  />
                  {aktiveGroup.children.map(ch => (
                    <SubChip
                      key={ch.slug}
                      label={ch.label}
                      count={ch.anzahl}
                      aktiv={aktiveKategorie === ch.slug}
                      onClick={() => {
                        haptic("light");
                        navigate({ kat: aktiveKategorie === ch.slug ? aktiveGroup.slug : ch.slug, limit: PAGE_STEP });
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })()}
      </div>

      {/* Сетка 3×3 как в профиле Instagram */}
      {posts.length === 0 ? (
        <div className="py-16 text-center space-y-3">
          <p style={{ color: "var(--tg-theme-hint-color, var(--color-ink-mute))" }}>
            {hasActiveFilters ? "No posts match these filters yet." : "Nothing here yet."}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setTerm("");
                navigate({ kat: "", typ: "", q: "", available: false, limit: PAGE_STEP });
              }}
              className="px-4 py-2 text-xs uppercase font-medium"
              style={{
                letterSpacing: "0.14em",
                borderRadius: 999,
                border: "1px solid var(--color-coral)",
                color: "var(--color-coral)",
              }}
            >
              Reset filters
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-1" style={{ opacity: pending ? 0.55 : 1 }}>
            {posts.map((p, idx) => (
              <GridTile
                key={p.id}
                post={p}
                onOpen={() => { haptic("light"); setActiveIndex(idx); }}
              />
            ))}
          </div>

          {hatMehr && (
            <div className="mt-5 flex justify-center">
              <button
                type="button"
                disabled={pending}
                onClick={() => navigate({ limit: limit + PAGE_STEP })}
                className="px-5 py-2.5 text-xs uppercase font-medium disabled:opacity-50"
                style={{
                  letterSpacing: "0.14em",
                  borderRadius: 999,
                  background: "var(--tg-theme-section-bg-color, #fff)",
                  border: "1px solid var(--color-line)",
                  color: "var(--tg-theme-text-color, var(--color-ink))",
                  touchAction: "manipulation",
                }}
              >
                {pending ? "Loading…" : `Load more (${Math.max(0, gesamt - posts.length)})`}
              </button>
            </div>
          )}
        </>
      )}

      {/* Полноэкранный свайп-просмотр постов / рилсов */}
      {activeIndex !== null && posts[activeIndex] && (
        <FullscreenFeedViewer
          posts={posts}
          index={activeIndex}
          onChangeIndex={setActiveIndex}
          onClose={() => setActiveIndex(null)}
        />
      )}

      {/* Полноэкранный Stories-плеер */}
      {storyViewer && (
        <StoriesViewer
          group={storyViewer.group}
          index={storyViewer.index}
          onChangeIndex={idx => setStoryViewer(prev => (prev ? { ...prev, index: idx } : null))}
          onClose={() => setStoryViewer(null)}
        />
      )}
    </main>
  );
}

function pluralPublikationen(n: number): string {
  return n === 1 ? "post" : "posts";
}

function Chip({ label, count, aktiv, onClick }: {
  label: string; count?: number; aktiv: boolean; onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick}
      className="shrink-0 px-3 py-1.5 text-[11px] uppercase font-medium whitespace-nowrap"
      style={{
        letterSpacing: "0.12em", borderRadius: 999, touchAction: "manipulation",
        background: aktiv ? "var(--color-coral)" : "var(--tg-theme-section-bg-color, #fff)",
        color:      aktiv ? "#fff" : "var(--tg-theme-text-color, var(--color-ink))",
        border:     `1px solid ${aktiv ? "var(--color-coral)" : "var(--color-line)"}`,
      }}>
      {label}{count !== undefined ? ` · ${count}` : ""}
    </button>
  );
}

function SubChip({ label, count, aktiv, onClick }: {
  label: string; count?: number; aktiv: boolean; onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick}
      className="shrink-0 px-2.5 py-1 text-[11px] font-medium whitespace-nowrap"
      style={{
        borderRadius: 999, touchAction: "manipulation",
        background: aktiv ? "rgba(196,90,62,0.16)" : "var(--tg-theme-secondary-bg-color, rgba(0,0,0,0.04))",
        color:      aktiv ? "var(--color-coral)" : "var(--tg-theme-text-color, var(--color-ink))",
        border:     `1px solid ${aktiv ? "var(--color-coral)" : "var(--color-line)"}`,
      }}>
      {label}{count !== undefined ? ` · ${count}` : ""}
    </button>
  );
}

const TYP_LABEL: Record<string, string> = { reel: "Reel", tv: "IGTV", p: "Post", story: "Story" };
function TypIcon({ typ, className, style }: { typ: string; className?: string; style?: React.CSSProperties }) {
  if (typ === "reel") return <Film className={className} style={style} />;
  if (typ === "story") return <Sparkles className={className} style={style} />;
  if (typ === "tv") return <Tv className={className} style={style} />;
  return <ImageIcon className={className} style={style} />;
}

/* ── Плитка сетки 3×3 (Instagram-стиль 4:5) ── */
function GridTile({ post, onOpen }: { post: Post; onOpen: () => void }) {
  const video = isVideoUrl(post.bild_url);

  return (
    <button
      type="button"
      onClick={onOpen}
      className="relative w-full block text-left"
      style={{
        aspectRatio: "4/5", borderRadius: 4, overflow: "hidden", touchAction: "manipulation",
        background: post.bild_url
          ? "#141a33"
          : "linear-gradient(135deg,#f09433 0%,#e6683c 25%,#dc2743 50%,#cc2366 75%,#bc1888 100%)",
      }}
    >
      {post.bild_url ? (
        video ? (
          <video
            src={post.bild_url}
            muted
            playsInline
            preload="metadata"
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={post.bild_url}
            alt={post.titel ?? post.shortcode}
            className="absolute inset-0 w-full h-full object-cover"
            loading="lazy"
          />
        )
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 p-2 text-center">
          <InstagramIcon className="w-5 h-5" style={{ color: "rgba(255,255,255,0.92)" }} />
          <p className="text-[10px] leading-tight line-clamp-3" style={{ fontFamily: "var(--font-display)", color: "#fff" }}>
            {post.titel || post.shortcode}
          </p>
        </div>
      )}

      {/* Нежный градиент снизу с подписью */}
      {post.bild_url && post.titel && (
        <div
          className="absolute inset-x-0 bottom-0 px-1.5 py-1.5"
          style={{ background: "linear-gradient(to top, rgba(15,20,48,0.82), rgba(15,20,48,0))" }}
        >
          <p className="text-[10px] leading-tight line-clamp-2 text-white">
            {post.titel}
          </p>
        </div>
      )}

      {/* Иконка формата сверху слева */}
      <span
        className="absolute top-1 left-1 flex items-center justify-center w-5 h-5 rounded-full"
        style={{ background: "rgba(15,20,48,0.58)", backdropFilter: "blur(2px)" }}
      >
        <TypIcon typ={post.typ} className="w-2.5 h-2.5" style={{ color: "#fff" }} />
      </span>

      {/* Коралловый бейдж товара в наличии сверху справа */}
      {post.produkt_slug && (
        <span
          className="absolute top-1 right-1 flex items-center justify-center w-5 h-5 rounded-full shadow"
          style={{ background: "var(--color-coral)" }}
        >
          <ShoppingBag className="w-2.5 h-2.5" style={{ color: "#fff" }} />
        </span>
      )}
    </button>
  );
}

/* ── Полноэкранный свайп-просмотр (Reels / Посты) внутри категории ── */
function FullscreenFeedViewer({
  posts,
  index,
  onChangeIndex,
  onClose,
}: {
  posts:         Post[];
  index:         number;
  onChangeIndex: (i: number) => void;
  onClose:       () => void;
}) {
  const post = posts[index];
  const [muted, setMuted] = useState(false);
  const touchStartY = useRef<number | null>(null);

  const hasPrev = index > 0;
  const hasNext = index < posts.length - 1;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowDown" && hasNext) onChangeIndex(index + 1);
      else if (e.key === "ArrowUp" && hasPrev) onChangeIndex(index - 1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [index, hasPrev, hasNext, onChangeIndex, onClose]);

  const onTouchStart = (e: React.TouchEvent) => {
    touchStartY.current = e.touches[0]?.clientY ?? null;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartY.current === null) return;
    const endY = e.changedTouches[0]?.clientY ?? touchStartY.current;
    const delta = touchStartY.current - endY;
    touchStartY.current = null;
    if (delta > 55 && hasNext) {
      haptic("light");
      onChangeIndex(index + 1);
    } else if (delta < -55 && hasPrev) {
      haptic("light");
      onChangeIndex(index - 1);
    }
  };

  const typLabel = TYP_LABEL[post.typ] ?? post.typ;
  const video = isVideoUrl(post.bild_url);
  const priceText = post.produkt_preis != null
    ? formatPreis(Number(post.produkt_preis), (post.produkt_waehrung ?? "USD") as "USD")
    : null;
  const similarParams = new URLSearchParams({
    intent: "ig",
    ig_url: post.permalink,
    ...(post.titel ? { ig_title: post.titel } : {}),
  });

  return (
    <div
      className="fixed inset-0 z-[1000] flex flex-col justify-between"
      style={{ background: "#0d1124", color: "#fff" }}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      {/* Верхняя панель */}
      <div
        className="relative z-20 flex items-center justify-between px-4 pt-3 pb-2"
        style={{
          paddingTop: "calc(env(safe-area-inset-top, 0px) + 12px)",
          background: "linear-gradient(to bottom, rgba(13,17,36,0.85), rgba(13,17,36,0))",
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] uppercase font-semibold rounded-full"
            style={{ background: "rgba(255,255,255,0.14)", letterSpacing: "0.14em" }}>
            <TypIcon typ={post.typ} className="w-3 h-3" />
            {typLabel}
          </span>
          {post.kategorie_name && (
            <span className="text-xs truncate opacity-85">{post.kategorie_name}</span>
          )}
          <span className="text-[11px] opacity-60 shrink-0">
            {index + 1}/{posts.length}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {video && (
            <button
              type="button"
              onClick={() => setMuted(m => !m)}
              aria-label={muted ? "Unmute" : "Mute"}
              className="p-2 rounded-full"
              style={{ background: "rgba(255,255,255,0.14)" }}
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-full"
            style={{ background: "rgba(255,255,255,0.14)" }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Центральная медиа-область */}
      <div className="relative flex-1 min-h-0 flex items-center justify-center overflow-hidden">
        {post.bild_url ? (
          video ? (
            <video
              key={post.id}
              src={post.bild_url}
              autoPlay
              loop
              playsInline
              muted={muted}
              controls
              className="w-full h-full object-contain"
            />
          ) : (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              key={post.id}
              src={post.bild_url}
              alt={post.titel ?? post.shortcode}
              className="w-full h-full object-contain"
            />
          )
        ) : (
          <div className="flex flex-col items-center justify-center gap-3 p-8 text-center">
            <InstagramIcon className="w-12 h-12 opacity-85" />
            <p className="text-lg" style={{ fontFamily: "var(--font-display)" }}>
              {post.titel || post.shortcode}
            </p>
          </div>
        )}

        {/* Стрелки перелистывания вверх / вниз справа */}
        {posts.length > 1 && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-2">
            <button
              type="button"
              disabled={!hasPrev}
              onClick={() => { haptic("light"); onChangeIndex(index - 1); }}
              aria-label="Previous post"
              className="p-2.5 rounded-full disabled:opacity-25"
              style={{ background: "rgba(13,17,36,0.65)", border: "1px solid rgba(255,255,255,0.2)" }}
            >
              <ChevronUp className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={!hasNext}
              onClick={() => { haptic("light"); onChangeIndex(index + 1); }}
              aria-label="Next post"
              className="p-2.5 rounded-full disabled:opacity-25"
              style={{ background: "rgba(13,17,36,0.65)", border: "1px solid rgba(255,255,255,0.2)" }}
            >
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Нижняя панель с заголовком и кнопками действия */}
      <div
        className="relative z-20 px-4 pt-4 space-y-2.5"
        style={{
          paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 16px)",
          background: "linear-gradient(to top, rgba(13,17,36,0.96) 65%, rgba(13,17,36,0))",
        }}
      >
        {(post.titel || post.brand_name) && (
          <div>
            {post.brand_name && (
              <p className="text-[10px] uppercase tracking-widest opacity-70 mb-0.5">{post.brand_name}</p>
            )}
            {post.titel && (
              <p className="text-sm leading-snug line-clamp-3">{post.titel}</p>
            )}
          </div>
        )}

        <div className="flex flex-col gap-2">
          {post.produkt_slug ? (
            <Link
              href={`/tg/produkt/${post.produkt_slug}`}
              onClick={onClose}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs uppercase font-semibold"
              style={{ letterSpacing: "0.12em", background: "var(--color-coral)", color: "#fff" }}
            >
              <ShoppingBag className="w-4 h-4" />
              View Piece: {post.produkt_name ?? "details"}{priceText ? ` · ${priceText}` : ""}
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          ) : (
            <Link
              href={`/tg/kontakt?${similarParams.toString()}`}
              onClick={onClose}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs uppercase font-semibold"
              style={{ letterSpacing: "0.12em", background: "var(--color-coral)", color: "#fff" }}
            >
              <MessageCircle className="w-4 h-4" />
              Find Similar
            </Link>
          )}

          {isExternalIgUrl(post.permalink) && (
            <a
              href={post.permalink}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl text-xs font-medium"
              style={{ background: "rgba(255,255,255,0.12)", color: "#fff" }}
            >
              Open in Instagram
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Полноэкранный Stories-плеер (как в Instagram) ── */
function StoriesViewer({
  group,
  index,
  onChangeIndex,
  onClose,
}: {
  group:         StoryGroup;
  index:         number;
  onChangeIndex: (i: number) => void;
  onClose:       () => void;
}) {
  const story = group.items[index];
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const video = isVideoUrl(story?.bild_url);

  // Автоперелистывание фото-сторис через 6 секунд.
  useEffect(() => {
    if (!story || paused || video) return;
    const timer = setTimeout(() => {
      if (index < group.items.length - 1) onChangeIndex(index + 1);
      else onClose();
    }, 6000);
    return () => clearTimeout(timer);
  }, [story, paused, video, index, group.items.length, onChangeIndex, onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") {
        if (index < group.items.length - 1) onChangeIndex(index + 1);
        else onClose();
      } else if (e.key === "ArrowLeft" && index > 0) {
        onChangeIndex(index - 1);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [index, group.items.length, onChangeIndex, onClose]);

  if (!story) return null;

  const priceText = story.produkt_preis != null
    ? formatPreis(Number(story.produkt_preis), (story.produkt_waehrung ?? "USD") as "USD")
    : null;
  const similarParams = new URLSearchParams({
    intent: "ig",
    ig_url: story.permalink,
    ...(story.titel ? { ig_title: story.titel } : {}),
  });

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    if (x < rect.width * 0.35) {
      if (index > 0) { haptic("light"); onChangeIndex(index - 1); }
    } else {
      haptic("light");
      if (index < group.items.length - 1) onChangeIndex(index + 1);
      else onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1010] flex flex-col justify-between"
      style={{ background: "#0b0e1f", color: "#fff" }}
    >
      {/* Полоски прогресса + шапка */}
      <div
        className="relative z-20 px-3 pt-3 pb-2 space-y-2"
        style={{
          paddingTop: "calc(env(safe-area-inset-top, 0px) + 10px)",
          background: "linear-gradient(to bottom, rgba(11,14,31,0.85), rgba(11,14,31,0))",
        }}
      >
        <div className="flex gap-1">
          {group.items.map((item, i) => (
            <div key={item.id} className="h-[2.5px] flex-1 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.28)" }}>
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: i <= index ? "100%" : "0%",
                  background: i === index ? "var(--color-coral)" : "#fff",
                }}
              />
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold truncate">{group.label}</p>
            <p className="text-[10px] opacity-65">{index + 1} of {group.items.length}</p>
          </div>
          <div className="flex items-center gap-1.5">
            {video && (
              <button
                type="button"
                onClick={() => setMuted(m => !m)}
                aria-label={muted ? "Unmute" : "Mute"}
                className="p-2 rounded-full"
                style={{ background: "rgba(255,255,255,0.14)" }}
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            )}
            <button
              type="button"
              onClick={() => setPaused(p => !p)}
              aria-label={paused ? "Resume" : "Pause"}
              className="p-2 rounded-full"
              style={{ background: "rgba(255,255,255,0.14)" }}
            >
              {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close story"
              className="p-2 rounded-full"
              style={{ background: "rgba(255,255,255,0.14)" }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Сцена сторис (тап слева/справа листает) */}
      <div
        className="relative flex-1 min-h-0 flex items-center justify-center overflow-hidden cursor-pointer"
        onClick={handleStageClick}
      >
        {story.bild_url ? (
          video ? (
            <video
              key={story.id}
              src={story.bild_url}
              autoPlay
              playsInline
              muted={muted}
              onEnded={() => {
                if (index < group.items.length - 1) onChangeIndex(index + 1);
                else onClose();
              }}
              className="w-full h-full object-contain"
            />
          ) : (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              key={story.id}
              src={story.bild_url}
              alt={story.titel ?? group.label}
              className="w-full h-full object-contain"
            />
          )
        ) : (
          <p className="px-6 text-center text-lg" style={{ fontFamily: "var(--font-display)" }}>
            {story.titel ?? group.label}
          </p>
        )}
      </div>

      {/* Нижний CTA */}
      <div
        className="relative z-20 px-4 pt-3 space-y-2"
        style={{
          paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 16px)",
          background: "linear-gradient(to top, rgba(11,14,31,0.95) 60%, rgba(11,14,31,0))",
        }}
      >
        {story.titel && <p className="text-sm leading-snug">{story.titel}</p>}
        {story.produkt_slug ? (
          <Link
            href={`/tg/produkt/${story.produkt_slug}`}
            onClick={onClose}
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs uppercase font-semibold"
            style={{ letterSpacing: "0.12em", background: "var(--color-coral)", color: "#fff" }}
          >
            <ShoppingBag className="w-4 h-4" />
            View Piece: {story.produkt_name ?? "details"}{priceText ? ` · ${priceText}` : ""}
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        ) : (
          <Link
            href={`/tg/kontakt?${similarParams.toString()}`}
            onClick={onClose}
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs uppercase font-semibold"
            style={{ letterSpacing: "0.12em", background: "var(--color-coral)", color: "#fff" }}
          >
            <MessageCircle className="w-4 h-4" />
            Inquire About This Piece
          </Link>
        )}
      </div>
    </div>
  );
}
