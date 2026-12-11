"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Search, X, Loader2, Sparkles, SlidersHorizontal, BookOpen, MapPin, ArrowRight } from "lucide-react";
import { formatPreis, rabattProzent } from "@/lib/utils/preis";
import { HeartToggle } from "./heart-toggle";
import type { ProduktListItem } from "@/types/produkt";
import "./catalog-ui.css";
import { CatalogThemeSwitcher, useCatalogTheme } from "./catalog-theme";
import { DiscoveryDeck } from "./discovery-deck";
import { buildDiscoveryQuery } from "@/lib/discovery/model";
import "./discovery.css";

type KatChip = { slug: string; name: string; anzahl: number };
type EraFacet = { era: string; anzahl: number };
type MaterialFacet = { material: string; anzahl: number };

const SORT_OPTIONS: { value: string; label: string }[] = [
  { value: "neu",        label: "Newest first" },
  { value: "preis_asc",  label: "Price: low to high" },
  { value: "preis_desc", label: "Price: high to low" },
  { value: "name",       label: "By name" },
];

const ZUSTAND_OPTIONS: { value: string; label: string }[] = [
  { value: "",            label: "Any" },
  { value: "sehr_gut",    label: "Excellent" },
  { value: "gut",         label: "Good" },
  { value: "akzeptabel",  label: "Fair" },
  { value: "restauriert", label: "Restored" },
];

function shortLocation(loc?: string | null): string {
  const s = (loc ?? "").toLowerCase();
  if (s.includes("алматы") || s.includes("almaty") || s.includes("казахстан")) {
    return "In Stock • Ready to Ship";
  }
  return "Vienna • On Order";
}

function cardRibbonText(p: ProduktListItem): string {
  const cat = (p.kategorie_name ?? "Collection").toUpperCase();
  const s = (p.versandstandort ?? "").toLowerCase();
  const origin = s.includes("алматы") || s.includes("almaty") ? "IN STOCK" : "VIENNA";
  return `${cat} • ${origin}`;
}

export function TelegramCatalogClient({
  produkte,
  gesamt,
  kategorien,
  neuheiten,
  suche,
  aktiveKategorie,
  sortierung,
  minPreis,
  maxPreis,
  preisRange,
  eras,
  aktiveEra,
  aktiverZustand,
  materialien,
  aktivesMaterial,
  nurReduziert,
  nurVerfuegbar = false,
  waehrung,
  ansicht,
}: {
  produkte:        (ProduktListItem & { era?: string | null })[];
  gesamt:          number;
  kategorien:      KatChip[];
  neuheiten:       (ProduktListItem & { era?: string | null })[];
  suche:           string;
  aktiveKategorie: string;
  sortierung:      string;
  minPreis:        number | null;
  maxPreis:        number | null;
  preisRange:      { min: number; max: number };
  eras:            EraFacet[];
  aktiveEra:       string;
  aktiverZustand:  string;
  materialien:     MaterialFacet[];
  aktivesMaterial: string;
  nurReduziert:    boolean;
  nurVerfuegbar?:  boolean;
  waehrung:        "KZT" | "EUR" | "USD" | "RUB";
  ansicht?: "grid" | "discover";
}) {
  const router = useRouter();
  const catalogTheme = useCatalogTheme();
  const [pending, startTransition] = useTransition();
  const [term, setTerm] = useState(suche);
  const [preisOffen, setPreisOffen] = useState(false);
  const [minFeld, setMinFeld] = useState(minPreis !== null ? String(minPreis) : "");
  const [maxFeld, setMaxFeld] = useState(maxPreis !== null ? String(maxPreis) : "");

  const navigate = (next: {
    q?: string; kat?: string; sort?: string; min?: string; max?: string;
    era?: string; zustand?: string; material?: string; sale?: boolean; view?: "grid" | "discover";
  }) => {
    if (debounceRef.current) { clearTimeout(debounceRef.current); debounceRef.current = null; }
    const params = new URLSearchParams();
    const q    = next.q        ?? term;
    const kat  = next.kat      ?? aktiveKategorie;
    const srt  = next.sort     ?? sortierung;
    const mn   = next.min      ?? (minPreis !== null ? String(minPreis) : "");
    const mx   = next.max      ?? (maxPreis !== null ? String(maxPreis) : "");
    const er   = next.era      ?? aktiveEra;
    const zu   = next.zustand  ?? aktiverZustand;
    const mat  = next.material ?? aktivesMaterial;
    const sale = next.sale     ?? nurReduziert;
    if (q.trim()) params.set("q", q.trim());
    if (kat) params.set("kat", kat);
    if (srt && srt !== "neu") params.set("sort", srt);
    if (mn.trim() && Number(mn) >= 0) params.set("min", String(Math.floor(Number(mn))));
    if (mx.trim() && Number(mx) >= 0) params.set("max", String(Math.ceil(Number(mx))));
    if (er) params.set("era", er);
    if (zu) params.set("zustand", zu);
    if (mat) params.set("material", mat);
    if (sale) params.set("sale", "1");
    if (nurVerfuegbar) params.set("available", "1");
    const view = next.view ?? (next.kat !== undefined && next.kat !== aktiveKategorie ? undefined : ansicht);
    if (kat && view) params.set("view", view);
    const qs = params.toString();
    startTransition(() => router.push(qs ? `/tg?${qs}` : "/tg"));
  };

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (term.trim() === suche.trim()) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => navigate({ q: term }), 350);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term]);

  useEffect(() => { setTerm(suche); }, [suche]);
  useEffect(() => { setMinFeld(minPreis !== null ? String(minPreis) : ""); }, [minPreis]);
  useEffect(() => { setMaxFeld(maxPreis !== null ? String(maxPreis) : ""); }, [maxPreis]);

  const preisAktiv  = minPreis !== null || maxPreis !== null;
  const detailAktiv = preisAktiv || !!aktiveEra || !!aktiverZustand || !!aktivesMaterial || nurReduziert;
  const hatFilter   = !!suche || !!aktiveKategorie || detailAktiv;

  const alleZuruecksetzen = () => {
    setTerm(""); setMinFeld(""); setMaxFeld(""); setPreisOffen(false);
    navigate({ q: "", kat: "", min: "", max: "", era: "", zustand: "", material: "", sale: false });
  };

  if (aktiveKategorie && ansicht !== "grid") {
    const query = buildDiscoveryQuery({
      kat: aktiveKategorie, q: suche, sort: sortierung, min: minPreis, max: maxPreis,
      era: aktiveEra, zustand: aktiverZustand, material: aktivesMaterial, sale: nurReduziert,
    });
    return (
      <main className="tg-catalog discover-shell" data-catalog-theme={catalogTheme}>
        <header className="discover-header">
          <div>
            <p>Discover Pieces</p>
            <h1>{kategorien.find(k => k.slug === aktiveKategorie)?.name ?? "Gallery Pieces"}</h1>
          </div>
          <CatalogThemeSwitcher value={catalogTheme} />
        </header>
        <DiscoveryDeck
          key={query}
          query={query}
          onGrid={() => navigate({ view: "grid" })}
          onCategories={() => navigate({ kat: "" })}
        />
      </main>
    );
  }

  return (
    <main className="tg-catalog px-3 pt-3 pb-24" data-catalog-theme={catalogTheme}>
      {/* Compact 1-Row Brand + Theme Switcher */}
      <header className="tg-v-header">
        <h1 className="tg-v-brand">
          <span className="tg-v-wordmark">GALERIE</span>
          <span className="tg-v-wordmark-sub">der Zeit</span>
        </h1>
        <CatalogThemeSwitcher value={catalogTheme} />
      </header>

      {/* Availability 50/50 Toggle + Compact Journal Button */}
      <nav className="tg-v-nav-row" aria-label="Catalog sections">
        <div className="tg-v-segmented">
          <Link
            href="/tg"
            className={`tg-v-seg-item ${!nurVerfuegbar ? "is-active" : ""}`}
            aria-current={!nurVerfuegbar ? "page" : undefined}
          >
            All Pieces
          </Link>
          <Link
            href="/tg/dostupnye"
            className={`tg-v-seg-item ${nurVerfuegbar ? "is-active" : ""}`}
            aria-current={nurVerfuegbar ? "page" : undefined}
          >
            In Stock
          </Link>
        </div>
        <Link href="/tg/journal" className="tg-v-journal-btn">
          <BookOpen className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--gdt-gold-dark)" }} aria-hidden="true" />
          <span>Journal</span>
        </Link>
      </nav>

      {/* Search */}
      <div className="tg-v-search">
        <Search className="w-4 h-4 ml-3 shrink-0" style={{ color: "var(--gdt-gold-dark)" }} />
        <input
          type="search"
          inputMode="search"
          enterKeyHint="search"
          value={term}
          onChange={e => setTerm(e.target.value)}
          placeholder="Search catalog…"
        />
        {(pending || term) && (
          <button
            type="button"
            onClick={() => { setTerm(""); navigate({ q: "" }); }}
            className="mr-2 p-1.5 shrink-0"
            aria-label="Clear"
            style={{ touchAction: "manipulation", color: "var(--tg-theme-hint-color)" }}
          >
            {pending ? <Loader2 className="w-4 h-4 animate-spin" /> : <X className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* 50/50 Filter & Sort Row */}
      <div className="tg-v-controls-row">
        <button
          type="button"
          onClick={() => setPreisOffen(o => !o)}
          className="tg-v-control-box"
          aria-expanded={preisOffen}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" style={{ color: "var(--gdt-gold-dark)" }} />
          <span>Filters{detailAktiv ? " •" : ""}</span>
        </button>

        <div className="tg-v-sort-wrap">
          <select
            value={sortierung}
            onChange={e => navigate({ sort: e.target.value })}
            className="tg-v-control-box tg-v-sort-select"
            aria-label="Sort by"
          >
            {SORT_OPTIONS.map(o => (
              <option key={o.value} value={o.value} style={{ color: "#23211C", background: "#FBF8F1" }}>
                {o.label}
              </option>
            ))}
          </select>
          <svg className="tg-v-sort-chevron" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </div>
      </div>

      {/* Collapsible Filter Panel */}
      {preisOffen && (
        <div
          className="mb-3 p-3 space-y-3.5 rounded-lg"
          style={{
            background: "var(--tg-theme-section-bg-color)",
            border: "1px solid var(--gdt-gold)",
          }}
        >
          <button
            type="button"
            onClick={() => navigate({ sale: !nurReduziert })}
            className="w-full flex items-center justify-between px-3 py-2 rounded-md"
            style={{
              touchAction: "manipulation",
              background: nurReduziert ? "var(--gdt-bronze-bg)" : "var(--color-bone)",
              border: `1px solid ${nurReduziert ? "var(--gdt-bronze-bg)" : "var(--gdt-gold-soft)"}`,
            }}
            aria-pressed={nurReduziert}
          >
            <span className="text-[12px] font-medium"
              style={{ color: nurReduziert ? "var(--gdt-bronze-text)" : "var(--tg-theme-text-color)" }}>
              On sale only
            </span>
            <span className="text-[10px] uppercase font-medium"
              style={{ letterSpacing: "0.14em", color: nurReduziert ? "var(--gdt-bronze-text)" : "var(--tg-theme-hint-color)" }}>
              {nurReduziert ? "on" : "off"}
            </span>
          </button>

          {eras.length > 0 && (
            <div>
              <p className="text-[10px] uppercase font-medium mb-1.5"
                style={{ letterSpacing: "0.16em", color: "var(--tg-theme-hint-color)" }}>
                Era
              </p>
              <div className="flex flex-wrap gap-1.5">
                {eras.map(e => {
                  const aktiv = aktiveEra === e.era;
                  return (
                    <button
                      key={e.era}
                      type="button"
                      onClick={() => navigate({ era: aktiv ? "" : e.era })}
                      className={`tg-v-chip ${aktiv ? "is-active" : ""}`}
                    >
                      {e.era}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {materialien.length > 0 && (
            <div>
              <p className="text-[10px] uppercase font-medium mb-1.5"
                style={{ letterSpacing: "0.16em", color: "var(--tg-theme-hint-color)" }}>
                Material
              </p>
              <div className="flex flex-wrap gap-1.5">
                {materialien.map(m => {
                  const aktiv = aktivesMaterial === m.material;
                  return (
                    <button
                      key={m.material}
                      type="button"
                      onClick={() => navigate({ material: aktiv ? "" : m.material })}
                      className={`tg-v-chip ${aktiv ? "is-active" : ""}`}
                    >
                      {m.material}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <p className="text-[10px] uppercase font-medium mb-1.5"
              style={{ letterSpacing: "0.16em", color: "var(--tg-theme-hint-color)" }}>
              Condition
            </p>
            <div className="flex flex-wrap gap-1.5">
              {ZUSTAND_OPTIONS.map(z => {
                const aktiv = (aktiverZustand || "") === z.value;
                return (
                  <button
                    key={z.value || "alle"}
                    type="button"
                    onClick={() => navigate({ zustand: z.value })}
                    className={`tg-v-chip ${aktiv ? "is-active" : ""}`}
                  >
                    {z.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-[10px] uppercase font-medium mb-1.5"
              style={{ letterSpacing: "0.16em", color: "var(--tg-theme-hint-color)" }}>
              Price · {waehrung}
            </p>
            <div className="flex items-center gap-2">
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={minFeld}
                onChange={e => setMinFeld(e.target.value)}
                placeholder={preisRange.min ? `from ${preisRange.min}` : "from"}
                className="w-full bg-transparent px-2.5 py-2 text-sm outline-none rounded-md"
                style={{ border: "1px solid var(--gdt-gold-soft)", color: "var(--tg-theme-text-color)" }}
              />
              <span style={{ color: "var(--tg-theme-hint-color)" }}>—</span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={maxFeld}
                onChange={e => setMaxFeld(e.target.value)}
                placeholder={preisRange.max ? `to ${preisRange.max}` : "to"}
                className="w-full bg-transparent px-2.5 py-2 text-sm outline-none rounded-md"
                style={{ border: "1px solid var(--gdt-gold-soft)", color: "var(--tg-theme-text-color)" }}
              />
            </div>
            <div className="flex items-center gap-2 mt-2.5">
              <button
                type="button"
                onClick={() => navigate({ min: minFeld, max: maxFeld })}
                className="flex-1 py-2 text-[11px] uppercase font-medium rounded-md"
                style={{
                  letterSpacing: "0.16em",
                  background: "var(--gdt-bronze-bg)",
                  color: "var(--gdt-bronze-text)",
                  touchAction: "manipulation",
                }}
              >
                Apply
              </button>
              {preisAktiv && (
                <button
                  type="button"
                  onClick={() => { setMinFeld(""); setMaxFeld(""); navigate({ min: "", max: "" }); }}
                  className="py-2 px-3 text-[11px] uppercase font-medium rounded-md"
                  style={{
                    letterSpacing: "0.14em",
                    border: "1px solid var(--gdt-gold-soft)",
                    color: "var(--tg-theme-text-color)",
                    touchAction: "manipulation",
                  }}
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {detailAktiv && (
            <button
              type="button"
              onClick={alleZuruecksetzen}
              className="w-full py-1.5 text-[11px] uppercase font-medium"
              style={{ letterSpacing: "0.14em", color: "var(--tg-theme-link-color)", touchAction: "manipulation" }}
            >
              Reset all filters
            </button>
          )}
        </div>
      )}

      {/* Horizontal Parchment Category Pills (No Blue Scrollbar) */}
      {kategorien.length > 0 && (
        <div className="tg-hide-scroll flex gap-1.5 overflow-x-auto pb-1 mb-3">
          <Chip label="All categories" aktiv={!aktiveKategorie} onClick={() => navigate({ kat: "" })} />
          {kategorien.map(k => (
            <Chip
              key={k.slug}
              label={k.name}
              count={k.anzahl}
              aktiv={aktiveKategorie === k.slug}
              onClick={() => navigate({ kat: aktiveKategorie === k.slug ? "" : k.slug })}
            />
          ))}
        </div>
      )}

      {aktiveKategorie && (
        <button type="button" className="discover-control mb-3" onClick={() => navigate({ view: "discover" })}>
          <Sparkles aria-hidden="true" size={16} />
          Browse one by one
        </button>
      )}

      {/* New Arrivals Horizontal Strip in Vintage Gold Frames */}
      {neuheiten.length > 0 && (
        <section className="mb-4">
          <div className="tg-v-section-head">
            <h2 className="tg-v-eyebrow">
              <span className="tg-v-diamond" aria-hidden="true" />
              <span>New Arrivals</span>
              <span className="tg-v-diamond" aria-hidden="true" />
            </h2>
          </div>
          <div className="tg-hide-scroll grid auto-cols-[164px] grid-flow-col auto-rows-fr gap-2.5 overflow-x-auto pb-1.5 -mx-3 px-3">
            {neuheiten.map(n => (
              <VintageMiniCard key={n.id} produkt={n} compact />
            ))}
          </div>
        </section>
      )}

      {/* Main Catalog Header + Count */}
      <div className="tg-v-section-head">
        <h2 className="tg-v-eyebrow">
          <span className="tg-v-diamond" aria-hidden="true" />
          <span>{nurVerfuegbar ? "Available Now" : "Gallery Collection"}</span>
          <span className="tg-v-diamond" aria-hidden="true" />
        </h2>
        <span className="tg-v-count">
          {gesamt} {plural(gesamt)}
        </span>
      </div>

      {produkte.length === 0 ? (
        <div className="py-12 text-center">
          <p style={{ color: "var(--tg-theme-hint-color)" }}>
            {hatFilter ? "No pieces found." : nurVerfuegbar ? "No pieces currently in stock." : "Catalog is empty."}
          </p>
          {hatFilter && (
            <button
              type="button"
              onClick={alleZuruecksetzen}
              className="mt-3 text-[11px] uppercase font-medium underline"
              style={{ letterSpacing: "0.14em", color: "var(--tg-theme-link-color)", touchAction: "manipulation" }}
            >
              Reset filters
            </button>
          )}
        </div>
      ) : (
        <div
          className="grid auto-rows-fr grid-cols-2 gap-2.5 transition-opacity"
          style={{ opacity: pending ? 0.55 : 1 }}
        >
          {produkte.map(p => (
            <VintageMiniCard key={p.id} produkt={p} />
          ))}
        </div>
      )}

      {/* Slim Vintage Sourcing Link at Bottom */}
      <Link href="/tg/kontakt?intent=sourcing" className="tg-v-sourcing-bar mt-4">
        <span className="inline-flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--gdt-gold-dark)" }} aria-hidden="true" />
          <span>Bespoke Sourcing in Europe</span>
        </span>
        <ArrowRight className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--gdt-gold-dark)" }} aria-hidden="true" />
      </Link>
    </main>
  );
}

function plural(n: number): string {
  return n === 1 ? "piece" : "pieces";
}

function Chip({
  label, count, aktiv, onClick,
}: { label: string; count?: number; aktiv: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`tg-v-chip ${aktiv ? "is-active" : ""}`}
    >
      {label}{count !== undefined ? ` · ${count}` : ""}
    </button>
  );
}

function CardCornerSvg({ pos }: { pos: "tl" | "tr" | "bl" | "br" }) {
  return (
    <svg className={`tg-v-card-corner ${pos}`} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <path d="M2 34V14C2 7.37258 7.37258 2 14 2H34" stroke="var(--gdt-gold-dark)" strokeWidth="1.2" />
      <path d="M6 28V15C6 10.0294 10.0294 6 15 6H28" stroke="var(--gdt-gold)" strokeWidth="0.9" />
      <circle cx="9.5" cy="9.5" r="1.4" fill="var(--gdt-gold-dark)" />
    </svg>
  );
}

function VintageMiniCard({
  produkt,
  compact = false,
}: {
  produkt: ProduktListItem & { era?: string | null };
  compact?: boolean;
}) {
  const waehrung = (produkt.waehrung as "KZT" | "EUR" | "USD" | "RUB" | undefined) ?? "USD";
  const rabatt = produkt.originalpreis ? rabattProzent(produkt.preis, produkt.originalpreis) : 0;
  const statusLabel = produkt.verkauft
    ? "Sold"
    : produkt.reserviert
      ? "Reserved"
      : rabatt > 0
        ? `−${rabatt}%`
        : null;

  return (
    <article className="tg-v-card" style={compact ? { width: 164 } : undefined}>
      <CardCornerSvg pos="tl" />
      <CardCornerSvg pos="tr" />
      <CardCornerSvg pos="bl" />
      <CardCornerSvg pos="br" />

      <div className="tg-v-card-inner">
        <div className="tg-v-card-ribbon">{cardRibbonText(produkt)}</div>

        <div className="tg-v-card-photo">
          <Link href={`/tg/produkt/${produkt.slug}`} className="block relative w-full h-full">
            {produkt.hauptbild_url ? (
              <Image
                src={produkt.hauptbild_url}
                alt={produkt.name}
                fill
                sizes={compact ? "152px" : "(max-width:768px) 50vw, 200px"}
                className="object-cover"
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center">
                <Sparkles className="w-5 h-5 opacity-25" style={{ color: "var(--tg-theme-hint-color)" }} />
              </div>
            )}
          </Link>

          {statusLabel && <span className="tg-v-card-status">{statusLabel}</span>}

          <HeartToggle produktId={produkt.id} overlay size={14} />
        </div>

        <Link href={`/tg/produkt/${produkt.slug}`} className="no-underline">
          <h3 className="tg-v-card-title">{produkt.name}</h3>
        </Link>

        <svg className="tg-v-card-scroll" viewBox="0 0 80 12" fill="none" aria-hidden="true">
          <path d="M4 6H26M54 6H76" stroke="var(--gdt-gold-soft)" strokeWidth="0.8" />
          <path d="M29 6C32 2 36 2 39 6C42 10 46 10 49 6" stroke="var(--gdt-gold-dark)" strokeWidth="1" strokeLinecap="round" />
          <circle cx="40" cy="6" r="1.4" fill="var(--gdt-gold-dark)" />
        </svg>

        <div className="tg-v-card-footer">
          <p className="tg-v-card-loc">
            <MapPin className="w-2.5 h-2.5 shrink-0" style={{ color: "var(--gdt-gold-dark)" }} aria-hidden="true" />
            <span>{shortLocation(produkt.versandstandort)}</span>
          </p>

          {produkt.verkauft ? (
            <p className="tg-v-card-sold">Sold</p>
          ) : (
            <>
              <p className="tg-v-card-price">
                {produkt.b2c_mode === "teaser" ? "Price on request" : formatPreis(produkt.preis, waehrung, true)}
              </p>
              {produkt.originalpreis && produkt.b2c_mode !== "teaser" && (
                <p className="tg-v-card-oldprice">
                  {formatPreis(produkt.originalpreis, waehrung, true)}
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </article>
  );
}
