"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { GripVertical, ChevronUp, ChevronDown, Search, X } from "lucide-react";
import { InstagramRow } from "./instagram-row";
import { instagramPostsReorderAction } from "../actions";
import { haptic } from "../../fx";

type Option = { value: string; label: string };
type FilterTab = "all" | "unsorted" | "hidden";

interface Post {
  id:                string;
  permalink:         string;
  shortcode:         string;
  typ:               string;
  aktiv:             boolean;
  kategorie_id:      number | null;
  kategorie_name?:   string | null;
  produkt_id:        string | null;
  brand_id:          string | null;
  titel:             string | null;
  kanal_gepostet_am: string | null;
  bild_url?:         string | null;
  has_telegram_video?: boolean;
}

/* ──────────────────────────────────────────────────────────────────────────
 * InstagramList — Filter-, Such- und Drag-sortierbare Liste der Archiv-Posts.
 *
 * Filter-Tabs: «Все», «Без категории» (Schnell-Triage für Bot-Entwürfe),
 * «Скрытые» + Live-Suchfeld. Drag/Pfeil-Sortierung ist nur im ungefilterten
 * Modus aktiv, damit keine Teil-Reihenfolgen die Gesamtsortierung überschreiben.
 * ────────────────────────────────────────────────────────────────────────── */
export function InstagramList({
  posts, kategorien, produkte, brands,
}: { posts: Post[]; kategorien: Option[]; produkte: Option[]; brands: Option[] }) {
  const router = useRouter();
  const [order, setOrder] = useState<Post[]>(posts);
  const sig = posts
    .map(p => `${p.id}:${p.aktiv}:${p.kategorie_id}:${p.produkt_id}:${p.brand_id}:${p.titel ?? ""}:${p.kanal_gepostet_am}:${p.bild_url ?? ""}:${p.has_telegram_video ? 1 : 0}`)
    .join("|");
  const [prevSig, setPrevSig] = useState(sig);
  if (sig !== prevSig) {
    setPrevSig(sig);
    setOrder(posts);
  }
  const [filter, setFilter] = useState<FilterTab>("all");
  const [search, setSearch] = useState("");
  const [, start] = useTransition();
  const draggingId = useRef<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const counts = useMemo(() => ({
    all: order.length,
    unsorted: order.filter(p => !p.kategorie_id).length,
    hidden: order.filter(p => !p.aktiv).length,
  }), [order]);

  const trimmedSearch = search.trim().toLowerCase();
  const visible = useMemo(() => {
    return order.filter(p => {
      if (filter === "unsorted" && p.kategorie_id !== null) return false;
      if (filter === "hidden" && p.aktiv) return false;
      if (trimmedSearch) {
        const hay = `${p.titel ?? ""} ${p.shortcode} ${p.kategorie_name ?? ""} ${p.permalink}`.toLowerCase();
        if (!hay.includes(trimmedSearch)) return false;
      }
      return true;
    });
  }, [order, filter, trimmedSearch]);

  const canReorder = filter === "all" && trimmedSearch.length === 0;

  const move = (e: PointerEvent) => {
    const id = draggingId.current;
    if (!id) return;
    const y = e.clientY;
    setOrder(prev => {
      const from = prev.findIndex(p => p.id === id);
      if (from < 0) return prev;
      let target = prev.length - 1;
      for (let i = 0; i < prev.length; i++) {
        const el = rowRefs.current.get(prev[i].id);
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (y < r.top + r.height / 2) { target = i; break; }
      }
      if (target === from) return prev;
      const next = prev.slice();
      const [moved] = next.splice(from, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const up = () => {
    window.removeEventListener("pointermove", move);
    const id = draggingId.current;
    draggingId.current = null;
    setDragId(null);
    if (!id) return;
    setOrder(curr => {
      start(async () => {
        const r = await instagramPostsReorderAction(curr.map(p => p.id));
        if (r.ok) { haptic("success"); router.refresh(); }
        else haptic("error");
      });
      return curr;
    });
  };

  const down = (id: string) => (e: React.PointerEvent) => {
    if (!canReorder) return;
    e.preventDefault();
    draggingId.current = id;
    setDragId(id);
    haptic("light");
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up, { once: true });
  };

  const moveStep = (id: string, dir: -1 | 1) => {
    if (!canReorder) return;
    setOrder(prev => {
      const from = prev.findIndex(p => p.id === id);
      const to   = from + dir;
      if (from < 0 || to < 0 || to >= prev.length) return prev;
      const next = prev.slice();
      [next[from], next[to]] = [next[to], next[from]];
      haptic("light");
      start(async () => {
        const r = await instagramPostsReorderAction(next.map(p => p.id));
        if (r.ok) { haptic("success"); router.refresh(); }
        else haptic("error");
      });
      return next;
    });
  };

  useEffect(() => () => { window.removeEventListener("pointermove", move); }, []);

  return (
    <div className="space-y-3">
      {/* Filter-Tabs + Suche */}
      <div className="space-y-2">
        <div className="flex gap-2 overflow-x-auto pb-0.5" style={{ scrollbarWidth: "none" }}>
          {([
            { id: "all" as const,      label: "Все",           count: counts.all },
            { id: "unsorted" as const, label: "Без категории", count: counts.unsorted },
            { id: "hidden" as const,   label: "Скрытые",       count: counts.hidden },
          ]).map(tab => {
            const active = filter === tab.id;
            const highlight = tab.id === "unsorted" && tab.count > 0 && !active;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => { haptic("light"); setFilter(tab.id); }}
                className="shrink-0 px-3 py-1.5 text-xs font-medium whitespace-nowrap"
                style={{
                  borderRadius: 999,
                  touchAction: "manipulation",
                  background: active
                    ? "#e8703a"
                    : highlight
                      ? "var(--tg-app-control)"
                      : "var(--tg-app-surface)",
                  color: active
                    ? "#0f1430"
                    : highlight
                      ? "var(--tg-admin-accent-text)"
                      : "var(--tg-app-text)",
                  border: `1px solid ${active ? "#e8703a" : highlight ? "var(--tg-admin-accent-text)" : "var(--tg-app-border)"}`,
                  fontWeight: active ? 600 : 500,
                }}
              >
                {tab.label} · {tab.count}
              </button>
            );
          })}
        </div>

        <div className="relative">
          <Search
            className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: "var(--tg-app-label)" }}
          />
          <input
            type="search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Поиск по названию, теме, коду…"
            className="w-full pl-9 pr-9 py-2 text-sm"
            style={{
              background: "var(--tg-app-control)",
              border: "1px solid var(--tg-app-border)",
              color: "var(--tg-app-text)",
              borderRadius: 10,
            }}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Очистить поиск"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1"
              style={{ color: "var(--tg-app-label)" }}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {canReorder && visible.length > 1 && (
          <p className="text-xs" style={{ color: "var(--tg-app-label)" }}>
            Перетащите ⠿ или используйте стрелки для изменения порядка
          </p>
        )}
      </div>

      {visible.length === 0 ? (
        <p className="py-8 text-center text-sm" style={{ color: "var(--tg-app-label)" }}>
          Ничего не найдено по этому фильтру.
        </p>
      ) : (
        <div className="space-y-2">
          {visible.map((p, idx) => (
            <div
              key={p.id}
              ref={el => { if (el) rowRefs.current.set(p.id, el); else rowRefs.current.delete(p.id); }}
              className="flex items-stretch gap-2"
              style={{
                opacity:    dragId === p.id ? 0.55 : 1,
                transition: dragId ? "none" : "opacity 120ms",
                touchAction: dragId ? "none" : undefined,
              }}
            >
              {canReorder && (
                <div className="shrink-0 flex flex-col items-stretch"
                  style={{ background: "var(--tg-app-surface)", border: "1px solid var(--tg-app-border)" }}>
                  <button type="button" onClick={() => moveStep(p.id, -1)} disabled={idx === 0}
                    className="flex items-center justify-center px-1 py-1 disabled:opacity-25"
                    aria-label="Вверх" style={{ touchAction: "manipulation", color: "var(--tg-app-label)" }}>
                    <ChevronUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onPointerDown={down(p.id)}
                    className="flex items-center justify-center px-1 py-0.5"
                    aria-label="Перетащить"
                    style={{ touchAction: "none", cursor: "grab", color: "var(--tg-app-label)" }}
                  >
                    <GripVertical className="w-4 h-4" />
                  </button>
                  <button type="button" onClick={() => moveStep(p.id, 1)} disabled={idx === visible.length - 1}
                    className="flex items-center justify-center px-1 py-1 disabled:opacity-25"
                    aria-label="Вниз" style={{ touchAction: "manipulation", color: "var(--tg-app-label)" }}>
                    <ChevronDown className="w-4 h-4" />
                  </button>
                </div>
              )}
              <div className="flex-1 min-w-0">
                <InstagramRow
                  id={p.id}
                  permalink={p.permalink}
                  shortcode={p.shortcode}
                  typ={p.typ}
                  aktiv={p.aktiv}
                  kategorieId={p.kategorie_id}
                  produktId={p.produkt_id}
                  brandId={p.brand_id}
                  titel={p.titel}
                  kanalGepostetAm={p.kanal_gepostet_am}
                  bildUrl={p.bild_url ?? null}
                  hasTelegramVideo={Boolean(p.has_telegram_video)}
                  kategorien={kategorien}
                  produkte={produkte}
                  brands={brands}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
