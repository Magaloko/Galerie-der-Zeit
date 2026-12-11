import { katalogProdukte, katalogFilterFacetten } from "@/lib/db/produkte-public";
import { alleKategorien } from "@/lib/db/kategorien";
import { isFeatureEnabled } from "@/lib/db/feature-flags";
import { maskBestandListe } from "@/lib/utils/showcase-mask";
import { ProduktGrid } from "@/components/produkte/produkt-grid";
import { FilterGroup } from "@/components/catalog/filter-group";
import { PriceFilter } from "@/components/catalog/price-filter";
import { MobileFilterDrawer } from "@/components/catalog/mobile-filter-drawer";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import { getDictionary } from "@/i18n";
import { SortSelect } from "./sort-select";
import { PushSubscribeCustomer } from "@/components/push/push-subscribe-customer";
import styles from "./katalog-vintage.module.css";

export const metadata: Metadata = {
  title:       "Catalog",
  description: "Explore our curated European vintage jewelry, watches, and antiques. Filter by category, era, material, price, and condition.",
  alternates:  { canonical: "/katalog" },
};

interface Props {
  searchParams: Promise<Record<string, string>>;
}

/* ──────────────────────────────────────────────────────────────────────────
 * Katalog — Handoff B1 (Paper-BG).
 *
 * 2-col Grid: 260px Sidebar (bone bg, sticky) + 1fr Main (paper bg).
 * Main: 3-row Header (eyebrow / display-md H1 / sort row mit Result-Count).
 * Grid: ProduktKarte (4/5 ratio, Paper-Card mit Heart top-right).
 *
 * Mobile: Sidebar wird zu horizontal Chip-Rail + Bottom-Sheet-Filter-Trigger.
 * ────────────────────────────────────────────────────────────────────────── */
export default async function KatalogPage({ searchParams }: Props) {
  const [sp, { t }] = await Promise.all([searchParams, getDictionary()]);

  const onlyAvailable = sp.available === "1";
  const standortParam: "almaty" | "austria" | undefined =
    sp.standort === "almaty"
      ? "almaty"
      : sp.standort === "austria"
        ? "austria"
        : undefined;
  const parsePrice = (raw?: string) => {
    if (!raw) return undefined;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? n : undefined;
  };
  const params = {
    available: onlyAvailable ? "1" : undefined,
    seite:      Math.max(1, parseInt(sp.seite ?? "1", 10) || 1),
    suche:      sp.suche      || undefined,
    kategorie:  sp.kategorie  || undefined,
    standort:   standortParam,
    zustand:    sp.zustand    || undefined,
    era:        sp.era        || undefined,
    material:   sp.material   || undefined,
    min_preis:  parsePrice(sp.min_preis),
    max_preis:  parsePrice(sp.max_preis),
    sortierung: sp.sortierung ?? "neu",
  };

  const [daten, alleKategorienDaten, kaufenAktiv, facetten] = await Promise.all([
    katalogProdukte({ ...params, ...(onlyAvailable && { nur_verfuegbar: true }) }),
    onlyAvailable ? alleKategorien(true) : alleKategorien(),
    isFeatureEnabled("kaufen_aktiv").catch(() => true),
    katalogFilterFacetten(onlyAvailable).catch(() => ({ standorte: [], eras: [], materialien: [] })),
  ]);
  const kategorien = alleKategorienDaten.filter(k => (k.anzahl ?? 0) > 0);

  // Schaufenster: exakten Bestand nicht in den Client-Payload geben.
  const items = maskBestandListe(daten.items, kaufenAktiv);

  const hatFilter = !!(
    params.suche ||
    params.kategorie ||
    params.standort ||
    params.zustand ||
    params.era ||
    params.material ||
    params.min_preis !== undefined ||
    params.max_preis !== undefined
  );

  const activeFilterCount = [
    params.suche,
    params.kategorie,
    params.standort,
    params.zustand,
    params.era,
    params.material,
    params.min_preis !== undefined || params.max_preis !== undefined ? "preis" : undefined,
  ].filter(Boolean).length;

  const buildUrl = (overrides: Record<string, string | undefined>) => {
    const merged = {
      ...Object.fromEntries(
        Object.entries(params)
          .filter(([, v]) => v !== undefined)
          .map(([k, v]) => [k, String(v)])
      ),
      ...overrides,
    };
    const qs = new URLSearchParams(
      Object.entries(merged).filter(([, v]) => v !== undefined) as [string, string][]
    );
    return `/katalog?${qs}`;
  };

  const baseQuery: Record<string, string> = Object.fromEntries(
    Object.entries(params)
      .filter(([k, v]) => v !== undefined && k !== "sortierung" && k !== "seite")
      .map(([k, v]) => [k, String(v)])
  );

  const priceBaseQuery: Record<string, string> = Object.fromEntries(
    Object.entries(params)
      .filter(([k, v]) => v !== undefined && k !== "min_preis" && k !== "max_preis" && k !== "seite")
      .map(([k, v]) => [k, String(v)])
  );

  const standortLabels: Record<"almaty" | "austria", string> = {
    almaty:  "In Stock · Ready to Ship",
    austria: "Ships from Vienna",
  };

  const zustandsItems = [
    { value: "sehr_gut",    label: "★★★★★ Excellent",  chipLabel: "Excellent" },
    { value: "gut",         label: "★★★★ Very Good",   chipLabel: "Very Good" },
    { value: "akzeptabel",  label: "★★★ Vintage",      chipLabel: "Vintage" },
    { value: "restauriert", label: "✦ Restored",       chipLabel: "Restored" },
  ];

  const zustandChipLabel = params.zustand
    ? (zustandsItems.find(z => z.value === params.zustand)?.chipLabel ?? params.zustand)
    : undefined;

  const preisChipLabel =
    params.min_preis !== undefined && params.max_preis !== undefined
      ? `Price: $${params.min_preis.toLocaleString("en-US")} – $${params.max_preis.toLocaleString("en-US")}`
      : params.min_preis !== undefined
        ? `Price: from $${params.min_preis.toLocaleString("en-US")}`
        : params.max_preis !== undefined
          ? `Price: up to $${params.max_preis.toLocaleString("en-US")}`
          : undefined;

  const filterBlocks = (
    <div className="space-y-6">
      {/* Standort (Almaty / Österreich) */}
      {(facetten.standorte.length > 0 || params.standort) && (
        <FilterGroup
          title="Availability & Shipping"
          items={[
            { label: t.katalog.kategorie_alle, href: buildUrl({ standort: undefined, seite: "1" }), active: !params.standort },
            ...facetten.standorte.map(s => ({
              label:  standortLabels[s.value],
              href:   buildUrl({ standort: s.value, seite: "1" }),
              count:  s.count,
              active: params.standort === s.value,
            })),
          ]}
          className="border-b"
        />
      )}

      {/* Kategorien */}
      <FilterGroup
        title={t.nav.kategorien}
        items={[
          { label: t.katalog.kategorie_alle, href: buildUrl({ kategorie: undefined, seite: "1" }), active: !params.kategorie },
          ...kategorien.map(k => ({
            label:  k.name,
            href:   buildUrl({ kategorie: k.slug, seite: "1" }),
            count:  k.anzahl,
            active: params.kategorie === k.slug,
          })),
        ]}
        className="border-b"
      />

      {/* Epoche */}
      {(facetten.eras.length > 0 || params.era) && (
        <FilterGroup
          title="Era"
          items={[
            { label: t.katalog.kategorie_alle, href: buildUrl({ era: undefined, seite: "1" }), active: !params.era },
            ...facetten.eras.map(e => ({
              label:  e.value,
              href:   buildUrl({ era: e.value, seite: "1" }),
              count:  e.count,
              active: params.era === e.value,
            })),
          ]}
          className="border-b"
        />
      )}

      {/* Material */}
      {(facetten.materialien.length > 0 || params.material) && (
        <FilterGroup
          title="Material"
          items={[
            { label: t.katalog.kategorie_alle, href: buildUrl({ material: undefined, seite: "1" }), active: !params.material },
            ...facetten.materialien.map(m => ({
              label:  m.value,
              href:   buildUrl({ material: m.value, seite: "1" }),
              count:  m.count,
              active: params.material === m.value,
            })),
          ]}
          className="border-b"
        />
      )}

      {/* Zustand */}
      <FilterGroup
        title={t.produkt.zustand}
        items={[
          { label: t.katalog.kategorie_alle, href: buildUrl({ zustand: undefined, seite: "1" }), active: !params.zustand },
          ...zustandsItems.map(z => ({
            label:  z.label,
            href:   buildUrl({ zustand: z.value, seite: "1" }),
            active: params.zustand === z.value,
          })),
        ]}
        className="border-b"
      />

      {/* Preis */}
      <PriceFilter
        key={`${params.min_preis ?? ""}-${params.max_preis ?? ""}`}
        minPreis={params.min_preis}
        maxPreis={params.max_preis}
        baseQuery={priceBaseQuery}
        className="border-b"
      />

      {/* Reset */}
      {hatFilter && (
        <Link
          href={onlyAvailable ? "/katalog?available=1" : "/katalog"}
          className="inline-block text-[11px] uppercase font-medium hover:opacity-80 transition-opacity"
          style={{ letterSpacing: "0.22em", color: "var(--color-coral)" }}
        >
          {t.katalog.zuruecksetzen} ×
        </Link>
      )}
    </div>
  );

  const countWord = daten.gesamt === 1 ? "piece" : "pieces";

  return (
    <div className={styles.page}>
      <div className="max-w-[1600px] mx-auto grid grid-cols-1 lg:grid-cols-[260px_1fr]">

        {/* ─── Sidebar (Desktop sticky) ────────────────────────────────── */}
        <aside className={`hidden lg:block ${styles.sidebar}`}>
          <div
            className="sticky top-0 overflow-y-auto p-8"
            style={{ maxHeight: "100vh" }}
          >
            <p
              className="text-[10px] uppercase font-medium mb-8"
              style={{ letterSpacing: "0.28em", color: "#9E6240" }}
            >
              {t.katalog.filter}
            </p>

            {filterBlocks}
          </div>
        </aside>

        {/* ─── Main ───────────────────────────────────────────────────── */}
        <div className={styles.main}>
          <div className={styles.container}>

            {/* Compact Vintage Header */}
            <header className={styles.top}>
              <div className={styles.eyebrow}>
                <svg className={styles.scroll} viewBox="0 0 32 10" fill="none" aria-hidden="true">
                  <path d="M2 5C7 5 9 2 14 2C18 2 18 8 22 8C26 8 28 4 30 4" stroke="#B69B66" strokeWidth="1" strokeLinecap="round" />
                </svg>
                <span>{t.katalog.untertitel ?? "Curated vintage finds"}</span>
                <svg className={`${styles.scroll} ${styles.scrollFlipped}`} viewBox="0 0 32 10" fill="none" aria-hidden="true">
                  <path d="M2 5C7 5 9 2 14 2C18 2 18 8 22 8C26 8 28 4 30 4" stroke="#B69B66" strokeWidth="1" strokeLinecap="round" />
                </svg>
              </div>

              <div className={styles.titleRow}>
                <h1 className={styles.title}>
                  {onlyAvailable ? "Available Now" : t.katalog.titel}
                </h1>
                <span className={styles.count}>
                  {daten.gesamt} {countWord}
                </span>
              </div>

              {onlyAvailable && (
                <p className={styles.availableNote}>
                  Pieces currently in stock and available to order. Sold, hidden, and reserved pieces are excluded.
                </p>
              )}
            </header>

            {/* Segmented Availability Toggle */}
            <nav className={styles.segmentedBar} aria-label="Catalog sections">
              <Link
                href="/katalog"
                className={!onlyAvailable ? `${styles.segBtn} ${styles.segBtnActive}` : styles.segBtn}
                aria-current={!onlyAvailable ? "page" : undefined}
              >
                All Pieces
              </Link>
              <Link
                href="/dostupnye"
                className={onlyAvailable ? `${styles.segBtn} ${styles.segBtnActive}` : styles.segBtn}
                aria-current={onlyAvailable ? "page" : undefined}
              >
                Available Now
              </Link>
            </nav>

            {/* 50/50 Filter & Sort Row */}
            <div className={styles.controlsRow}>
              <MobileFilterDrawer activeCount={activeFilterCount} label={t.katalog.filter} variant="vintage">
                {filterBlocks}
              </MobileFilterDrawer>

              <SortSelect
                variant="vintage"
                current={params.sortierung}
                baseQuery={baseQuery}
                labels={{
                  neu:        t.katalog.sortier_neu,
                  preis_asc:  t.katalog.sortier_preis_asc,
                  preis_desc: t.katalog.sortier_preis_desc,
                  name:       t.katalog.sortier_name,
                }}
              />
            </div>

            {/* Horizontal Vintage Category Pills */}
            <div className={`lg:hidden ${styles.categoryStrip}`} aria-label="Categories">
              <Link
                href={buildUrl({ kategorie: undefined, seite: "1" })}
                className={!params.kategorie ? `${styles.catPill} ${styles.catPillActive}` : styles.catPill}
              >
                {t.katalog.kategorie_alle}
              </Link>
              {kategorien.map(k => {
                const active = params.kategorie === k.slug;
                return (
                  <Link
                    key={k.id}
                    href={buildUrl({ kategorie: k.slug, seite: "1" })}
                    className={active ? `${styles.catPill} ${styles.catPillActive}` : styles.catPill}
                  >
                    {k.name}
                  </Link>
                );
              })}
            </div>

            {/* Slim New-Arrivals Notification Strip */}
            <div className={styles.notifyWrap}>
              <PushSubscribeCustomer variant="vintage" />
            </div>

            {/* Active Filter Chips */}
            {hatFilter && (
              <div className={styles.activeChips}>
                {params.suche && (
                  <ChipRemove label={`"${params.suche}"`} href={buildUrl({ suche: undefined, seite: "1" })} />
                )}
                {params.standort && (
                  <ChipRemove label={standortLabels[params.standort]} href={buildUrl({ standort: undefined, seite: "1" })} />
                )}
                {params.kategorie && (
                  <ChipRemove label={kategorien.find(k => k.slug === params.kategorie)?.name ?? params.kategorie} href={buildUrl({ kategorie: undefined, seite: "1" })} />
                )}
                {params.era && (
                  <ChipRemove label={`Era: ${params.era}`} href={buildUrl({ era: undefined, seite: "1" })} />
                )}
                {params.material && (
                  <ChipRemove label={`Material: ${params.material}`} href={buildUrl({ material: undefined, seite: "1" })} />
                )}
                {zustandChipLabel && (
                  <ChipRemove label={zustandChipLabel} href={buildUrl({ zustand: undefined, seite: "1" })} />
                )}
                {preisChipLabel && (
                  <ChipRemove label={preisChipLabel} href={buildUrl({ min_preis: undefined, max_preis: undefined, seite: "1" })} />
                )}
              </div>
            )}

            {/* Vintage Framed Grid */}
            <ProduktGrid
              vintage
              produkte={items}
              leerText={onlyAvailable ? (hatFilter ? "No available pieces match these filters" : "No pieces available right now") : t.katalog.keine_ergebnisse}
              leerUntertext={hatFilter ? t.katalog.versuche : t.home.leer_text}
              prioCount={4}
            />

            {/* Paginierung */}
            {daten.seiten > 1 && (
              <div className="flex items-center justify-center gap-6 pt-12">
                {daten.seite > 1 ? (
                  <Link
                    href={buildUrl({ seite: String(daten.seite - 1) })}
                    className="inline-flex items-center gap-2 text-[11px] uppercase font-medium hover:opacity-80 transition-opacity"
                    style={{ letterSpacing: "0.22em", color: "#2C2A24" }}
                  >
                    <ChevronLeft className="w-4 h-4" /> {t.aktion.zurueck}
                  </Link>
                ) : <span />}
                <span
                  className="text-[11px] uppercase"
                  style={{
                    fontFamily:    "var(--font-mono)",
                    letterSpacing: "0.22em",
                    color:         "#6E685B",
                  }}
                >
                  {String(daten.seite).padStart(2, "0")} / {String(daten.seiten).padStart(2, "0")}
                </span>
                {daten.seite < daten.seiten ? (
                  <Link
                    href={buildUrl({ seite: String(daten.seite + 1) })}
                    className="inline-flex items-center gap-2 text-[11px] uppercase font-medium hover:opacity-80 transition-opacity"
                    style={{ letterSpacing: "0.22em", color: "#2C2A24" }}
                  >
                    {t.aktion.weiter} <ChevronRight className="w-4 h-4" />
                  </Link>
                ) : <span />}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ChipRemove({ label, href }: { label: string; href: string }) {
  return (
    <Link href={href} className={styles.chipRemove}>
      {label} <span>×</span>
    </Link>
  );
}
