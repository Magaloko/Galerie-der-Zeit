import { unstable_cache } from "next/cache";
import { query } from "./index";
import { dateienFuerProdukt, zertifikateFuerProdukt } from "./produkt-medien";
import {
  PUBLIC_CATALOG_REVALIDATE_SECONDS,
  PUBLIC_PRODUCTS_TAG,
} from "@/lib/cache/public-catalog";
import type { Produkt, ProduktListItem, PaginierteProdukte } from "@/types/produkt";

// ---------------------------------------------------------------------------
// Öffentliche Produkt-Queries (nur verfügbare, nicht-verkaufte Artikel)
// ---------------------------------------------------------------------------

/**
 * Basis-Filter für öffentliche Produkte
 * - lagerbestand > 0, nicht verkauft, veröffentlicht
 * - b2c_mode ≠ 'hidden' (visible + teaser sind sichtbar; teaser ohne Preis im UI)
 */
const BASE_FILTER = `
  p.aktiv = true
  AND p.lagerbestand > 0
  AND p.verkauft   = false
  AND p.veroeffentlicht_am IS NOT NULL
  AND p.b2c_mode != 'hidden'
`;

/**
 * Katalog-Filter inkl. verkaufter Stücke (ohne Preis im UI, mit „Найти похожий"-Anfrage).
 * Nur aktive, veröffentlichte, nicht versteckte Artikel — Entwürfe & archivierte
 * Excel-Zeilen (aktiv=false / b2c_mode='hidden') bleiben unsichtbar.
 */
const CATALOG_FILTER = `
  p.aktiv = true
  AND p.veroeffentlicht_am IS NOT NULL
  AND p.b2c_mode != 'hidden'
  AND (p.verkauft = true OR p.lagerbestand > 0)
`;

/** Next published catalogue item; wrap at the end without linking to private stock. */
export async function naechstesOeffentlichesProdukt(id: string): Promise<{ slug: string } | null> {
  const result = await query<{ slug: string }>(
    `WITH catalog AS (
       SELECT p.id, p.slug,
         row_number() OVER (ORDER BY p.veroeffentlicht_am DESC, p.id DESC) AS position
       FROM sebo.produkte p WHERE ${BASE_FILTER}
     )
     SELECT slug FROM catalog WHERE id <> $1
     ORDER BY CASE WHEN position > (SELECT position FROM catalog WHERE id = $1)
       THEN 0 ELSE 1 END, position
     LIMIT 1`,
    [id],
  );
  return result.rows[0] ?? null;
}

/** Fotografierte, verfügbare Stücke mit sichtbarem Preis; Bestand füllt Featured auf. */
export async function startseitenProdukte(limit = 4): Promise<ProduktListItem[]> {
    const safeLimit = Math.min(48, Math.max(1, Math.trunc(limit) || 4));
    // Match next.config.ts image origins/paths before LIMIT so broken legacy
    // references cannot displace a usable gallery photo or consume a place.
    const supportedImage = "^(/(uploads|images)/[^?#[:space:]]+|https://[A-Za-z0-9-]+[.]apps[.]dadakaev[.]tech/uploads/[^[:space:]]+|https://[A-Za-z0-9-]+[.]supabase[.]co/storage/v1/object/public/[^[:space:]]+)$";
    const imageSql = (column: "p.hauptbild_url" | "url_medium" | "url") =>
      `(CASE WHEN BTRIM(${column}) ~ $1 AND BTRIM(${column}) !~* $2 THEN BTRIM(${column}) END)`;
    const legacyImage = imageSql("p.hauptbild_url");
    const galleryImage = `COALESCE(${imageSql("url_medium")}, ${imageSql("url")})`;
    const result = await query<ProduktListItem>(
      `SELECT p.id, p.name, p.slug, CASE WHEN p.meta->>'versandstandort' IN ('almaty','austria') THEN p.meta->>'versandstandort' ELSE 'unknown' END AS versandstandort, p.artikel_code, p.preis, p.originalpreis, p.waehrung,
         k.name AS kategorie_name, p.zustand, p.aktiv, p.b2c_mode, p.lagerbestand,
         p.verkauft, p.featured, p.erstellt_am, p.era, p.material, p.herkunft,
         false AS reserviert,
         (SELECT COUNT(*)::int FROM sebo.produktbilder WHERE produkt_id = p.id) AS bilder_count,
         COALESCE(${legacyImage}, _pb.fb_url) AS hauptbild_url
       FROM sebo.produkte p
       LEFT JOIN sebo.kategorien k ON k.id = p.kategorie_id AND k.aktiv = true
       LEFT JOIN LATERAL (
         SELECT ${galleryImage} AS fb_url
         FROM sebo.produktbilder
         WHERE produkt_id = p.id
           AND ${galleryImage} IS NOT NULL
         ORDER BY ist_hauptbild DESC, sortierung, erstellt_am, id
         LIMIT 1
       ) _pb ON true
       WHERE ${BASE_FILTER}
         AND p.b2c_mode = 'visible'
         AND (p.reserviert_bis IS NULL OR p.reserviert_bis <= now())
         AND COALESCE(${legacyImage}, _pb.fb_url) IS NOT NULL
       ORDER BY p.featured DESC, p.veroeffentlicht_am DESC, p.id DESC
       LIMIT $3`,
      [supportedImage, "(^|/)([.]|%2e){1,2}(/|$|[?#])", safeLimit],
    );
    return result.rows;
}

/** Featured-Produkte für bestehende öffentliche Verbraucher */
async function featuredProdukteUncached(limit = 8): Promise<ProduktListItem[]> {
  // Bild-Resolution-Reihenfolge (COALESCE):
  //  1. Legacy: p.hauptbild_url (alte Form-Field-Uploads)
  //  2. Neu: ist_hauptbild=true aus produktbilder (mit url_medium für Perf)
  //  3. Fallback: irgendein Bild des Produkts (sortiert nach sortierung)
  // Wenn kein Bild existiert → NULL (Frontend zeigt Placeholder, KEIN
  // willkürliches Hero-Stack-Bild).
  const result = await query<ProduktListItem>(
    `SELECT
       p.id, p.name, p.slug, CASE WHEN p.meta->>'versandstandort' IN ('almaty','austria') THEN p.meta->>'versandstandort' ELSE 'unknown' END AS versandstandort, p.preis, p.originalpreis, p.waehrung,
       k.name AS kategorie_name,
       p.zustand, p.lagerbestand, p.verkauft, p.featured, p.b2c_mode,
       p.erstellt_am,
       p.era, p.material, p.herkunft,
       (p.reserviert_bis IS NOT NULL AND p.reserviert_bis > now() AND p.verkauft = false) AS reserviert,
       _bc.bilder_count,
       COALESCE(p.hauptbild_url, _pb.fb_url) AS hauptbild_url
     FROM sebo.produkte p
     LEFT JOIN sebo.kategorien k ON k.id = p.kategorie_id AND k.aktiv = true
     -- Bild-Anzahl: einmal per LATERAL statt korrelierter Subquery pro Zeile
     LEFT JOIN LATERAL (
       SELECT COUNT(*)::int AS bilder_count
         FROM sebo.produktbilder
        WHERE produkt_id = p.id
     ) _bc ON true
     -- Fallback-Hauptbild: prio-1 ist p.hauptbild_url (denormalisiert), LATERAL nur bei NULL
     LEFT JOIN LATERAL (
       SELECT COALESCE(url_medium, url) AS fb_url
         FROM sebo.produktbilder
        WHERE produkt_id = p.id
        ORDER BY ist_hauptbild DESC, sortierung, erstellt_am
        LIMIT 1
     ) _pb ON true
     WHERE ${BASE_FILTER} AND p.featured = true
     ORDER BY p.veroeffentlicht_am DESC
     LIMIT $1`,
    [limit]
  );
  return result.rows;
}

export const featuredProdukte = unstable_cache(
  featuredProdukteUncached,
  ["public-featured-produkte"],
  { tags: [PUBLIC_PRODUCTS_TAG], revalidate: PUBLIC_CATALOG_REVALIDATE_SECONDS },
);

/** Neuheiten — zuletzt veröffentlichte Stücke (für die „Новинки"-Strip im /tg-Einstieg).
 *  `ist_neu` markiert Stücke, die innerhalb der letzten 14 Tage veröffentlicht wurden. */
async function neuheitenProdukteUncached(limit = 8): Promise<ProduktListItem[]> {
  const result = await query<ProduktListItem>(
    `SELECT
       p.id, p.name, p.slug, CASE WHEN p.meta->>'versandstandort' IN ('almaty','austria') THEN p.meta->>'versandstandort' ELSE 'unknown' END AS versandstandort, p.preis, p.originalpreis, p.waehrung,
       k.name AS kategorie_name,
       p.zustand, p.lagerbestand, p.verkauft, p.featured, p.b2c_mode,
       p.erstellt_am, p.era, p.material, p.herkunft,
       (p.reserviert_bis IS NOT NULL AND p.reserviert_bis > now() AND p.verkauft = false) AS reserviert,
       (p.veroeffentlicht_am > now() - interval '14 days') AS ist_neu,
       _bc.bilder_count,
       COALESCE(p.hauptbild_url, _pb.fb_url) AS hauptbild_url
     FROM sebo.produkte p
     LEFT JOIN sebo.kategorien k ON k.id = p.kategorie_id AND k.aktiv = true
     -- Bild-Anzahl: einmal per LATERAL statt korrelierter Subquery pro Zeile
     LEFT JOIN LATERAL (
       SELECT COUNT(*)::int AS bilder_count
         FROM sebo.produktbilder
        WHERE produkt_id = p.id
     ) _bc ON true
     -- Fallback-Hauptbild: prio-1 ist p.hauptbild_url (denormalisiert), LATERAL nur bei NULL
     LEFT JOIN LATERAL (
       SELECT COALESCE(url_medium, url) AS fb_url
         FROM sebo.produktbilder
        WHERE produkt_id = p.id
        ORDER BY ist_hauptbild DESC, sortierung, erstellt_am
        LIMIT 1
     ) _pb ON true
     WHERE ${BASE_FILTER}
     ORDER BY p.veroeffentlicht_am DESC
     LIMIT $1`,
    [limit]
  );
  return result.rows;
}

export const neuheitenProdukte = unstable_cache(
  neuheitenProdukteUncached,
  ["public-neuheiten-produkte"],
  { tags: [PUBLIC_PRODUCTS_TAG], revalidate: PUBLIC_CATALOG_REVALIDATE_SECONDS },
);

export interface KatalogFacetten {
  standorte:   Array<{ value: "almaty" | "austria"; count: number }>;
  eras:        Array<{ value: string; count: number }>;
  materialien: Array<{ value: string; count: number }>;
}

/** Verfügbare Filter-Facetten aus dem aktuellen öffentlichen Bestand */
async function katalogFilterFacettenUncached(nurVerfuegbar = false): Promise<KatalogFacetten> {
  const where = nurVerfuegbar
    ? `WHERE ${BASE_FILTER} AND (p.reserviert_bis IS NULL OR p.reserviert_bis <= now())`
    : `WHERE ${CATALOG_FILTER}`;

  const [standorteRes, erasRes, materialienRes] = await Promise.all([
    query<{ value: "almaty" | "austria"; count: number }>(
      `SELECT p.meta->>'versandstandort' AS value, COUNT(*)::int AS count
       FROM sebo.produkte p
       ${where}
         AND p.meta->>'versandstandort' IN ('almaty', 'austria')
       GROUP BY 1
       ORDER BY 1 ASC`
    ),
    query<{ value: string; count: number }>(
      `SELECT BTRIM(p.era) AS value, COUNT(*)::int AS count
       FROM sebo.produkte p
       ${where}
         AND p.era IS NOT NULL
         AND BTRIM(p.era) <> ''
       GROUP BY 1
       ORDER BY count DESC, value ASC
       LIMIT 12`
    ),
    query<{ value: string; count: number }>(
      `SELECT BTRIM(p.material) AS value, COUNT(*)::int AS count
       FROM sebo.produkte p
       ${where}
         AND p.material IS NOT NULL
         AND BTRIM(p.material) <> ''
       GROUP BY 1
       ORDER BY count DESC, value ASC
       LIMIT 12`
    ),
  ]);

  return {
    standorte:   standorteRes.rows,
    eras:        erasRes.rows,
    materialien: materialienRes.rows,
  };
}

export const katalogFilterFacetten = unstable_cache(
  katalogFilterFacettenUncached,
  ["public-katalog-filter-facetten"],
  { tags: [PUBLIC_PRODUCTS_TAG], revalidate: PUBLIC_CATALOG_REVALIDATE_SECONDS },
);

/** Öffentlicher Katalog mit Filtern + Paginierung */
async function katalogProdukteUncached(params: {
  seite?:       number;
  limit?:       number;
  suche?:       string;
  kategorie?:   string;   // Slug
  kategorie_id?: number;
  zustand?:     string;
  standort?:    "almaty" | "austria";
  era?:         string;
  material?:    string;
  nur_reduziert?: boolean;
  nur_verfuegbar?: boolean;
  min_preis?:   number;
  max_preis?:   number;
  sortierung?:  string;
}): Promise<PaginierteProdukte> {
  const seite  = Math.max(1, params.seite ?? 1);
  const limit  = Math.min(48, params.limit ?? 24);
  const offset = (seite - 1) * limit;

  const conds: string[] = [params.nur_verfuegbar ? BASE_FILTER : CATALOG_FILTER];
  const vals:  unknown[] = [];
  let idx = 1;

  if (params.nur_verfuegbar) {
    conds.push(`(p.reserviert_bis IS NULL OR p.reserviert_bis <= now())`);
  }
  if (params.suche) {
    conds.push(
      `to_tsvector('simple',
         coalesce(p.name,'') || ' ' ||
         coalesce(p.kurzbeschreibung,'') || ' ' ||
         coalesce(p.beschreibung,'') || ' ' ||
         coalesce(p.era,'') || ' ' ||
         coalesce(p.material,'') || ' ' ||
         coalesce(p.herkunft,'') || ' ' ||
         coalesce(p.artikel_code,'') || ' ' ||
         sebo.fts_tags(p.tags)
       ) @@ plainto_tsquery('simple', $${idx++})`
    );
    vals.push(params.suche);
  }
  if (params.kategorie) {
    conds.push(`k.slug = $${idx++}`);
    vals.push(params.kategorie);
  }
  if (params.kategorie_id) {
    conds.push(`k.id = $${idx++}`);
    vals.push(params.kategorie_id);
  }
  if (params.zustand) {
    conds.push(`p.zustand = $${idx++}`);
    vals.push(params.zustand);
  }
  if (params.standort === "almaty" || params.standort === "austria") {
    conds.push(`p.meta->>'versandstandort' = $${idx++}`);
    vals.push(params.standort);
  }
  if (params.era) {
    conds.push(`p.era ILIKE $${idx++}`);
    vals.push(`%${params.era}%`);
  }
  if (params.material) {
    conds.push(`p.material ILIKE $${idx++}`);
    vals.push(`%${params.material}%`);
  }
  if (params.nur_reduziert) {
    // Reduziert = es gibt einen (höheren) Originalpreis; verkaufte Stücke ohne Preis ausschließen.
    conds.push(`p.verkauft = false AND p.originalpreis IS NOT NULL AND p.originalpreis > p.preis`);
  }
  if (params.min_preis !== undefined) {
    conds.push(`p.verkauft = false AND p.preis >= $${idx++}`);
    vals.push(params.min_preis);
  }
  if (params.max_preis !== undefined) {
    conds.push(`p.verkauft = false AND p.preis <= $${idx++}`);
    vals.push(params.max_preis);
  }

  const where = `WHERE ${conds.join(" AND ")}`;

  const orderMap: Record<string, string> = {
    neu:        "p.veroeffentlicht_am DESC",
    preis_asc:  "p.preis ASC",
    preis_desc: "p.preis DESC",
    name:       "p.name ASC",
  };
  const orderBy = orderMap[params.sortierung ?? "neu"] ?? "p.veroeffentlicht_am DESC";

  const [countRes, dataRes] = await Promise.all([
    query<{ gesamt: number }>(
      `SELECT COUNT(*)::int AS gesamt
       FROM sebo.produkte p
       LEFT JOIN sebo.kategorien k ON k.id = p.kategorie_id AND k.aktiv = true
       ${where}`,
      vals
    ),
    query<ProduktListItem>(
      `SELECT
         p.id, p.name, p.slug, CASE WHEN p.meta->>'versandstandort' IN ('almaty','austria') THEN p.meta->>'versandstandort' ELSE 'unknown' END AS versandstandort, p.preis, p.originalpreis, p.waehrung,
         k.name AS kategorie_name,
         p.zustand, p.lagerbestand, p.verkauft, p.featured, p.era, p.b2c_mode,
         p.erstellt_am,
         p.material, p.herkunft,
         (p.reserviert_bis IS NOT NULL AND p.reserviert_bis > now() AND p.verkauft = false) AS reserviert,
         _bc.bilder_count,
         COALESCE(p.hauptbild_url, _pb.fb_url) AS hauptbild_url
       FROM sebo.produkte p
       LEFT JOIN sebo.kategorien k ON k.id = p.kategorie_id AND k.aktiv = true
       -- Bild-Anzahl: einmal per LATERAL statt korrelierter Subquery pro Zeile
       LEFT JOIN LATERAL (
         SELECT COUNT(*)::int AS bilder_count
           FROM sebo.produktbilder
          WHERE produkt_id = p.id
       ) _bc ON true
       -- Fallback-Hauptbild: prio-1 ist p.hauptbild_url (denormalisiert), LATERAL nur bei NULL
       LEFT JOIN LATERAL (
         SELECT COALESCE(url_medium, url) AS fb_url
           FROM sebo.produktbilder
          WHERE produkt_id = p.id
          ORDER BY ist_hauptbild DESC, sortierung, erstellt_am
          LIMIT 1
       ) _pb ON true
       ${where}
       ORDER BY p.verkauft ASC, p.featured DESC, ${orderBy}, p.id ASC
       LIMIT $${idx} OFFSET $${idx + 1}`,
      [...vals, limit, offset]
    ),
  ]);

  const gesamt = countRes.rows[0]?.gesamt ?? 0;
  return { items: dataRes.rows, gesamt, seite, limit, seiten: Math.ceil(gesamt / limit) };
}

export const katalogProdukte = unstable_cache(
  katalogProdukteUncached,
  ["public-katalog-produkte"],
  { tags: [PUBLIC_PRODUCTS_TAG], revalidate: PUBLIC_CATALOG_REVALIDATE_SECONDS },
);

/** Einzelnes Produkt per Slug (öffentlich) */
async function oeffentlichesProduktBySlugUncached(slug: string): Promise<Produkt | null> {
  const result = await query<Produkt>(
    `SELECT
       p.*, CASE WHEN p.meta->>'versandstandort' IN ('almaty','austria') THEN p.meta->>'versandstandort' ELSE 'unknown' END AS versandstandort,
       k.id AS kategorie_id,
       k.name AS kategorie_name,
       k.slug AS kategorie_slug,
       COALESCE(
         json_agg(
           DISTINCT jsonb_build_object(
             'id', pb.id, 'url', pb.url, 'alt_text', pb.alt_text,
             'sortierung', pb.sortierung, 'ist_hauptbild', pb.ist_hauptbild
           )
         ) FILTER (WHERE pb.id IS NOT NULL), '[]'
       ) AS bilder,
       COALESCE(
         json_agg(
           DISTINCT jsonb_build_object(
             'id', pv.id,
             'produkt_id', pv.produkt_id,
             'title', pv.title,
             'sku', pv.sku,
             'preis_cents', pv.preis_cents,
             'waehrung', pv.waehrung,
             'inventory_quantity', pv.inventory_quantity,
             'allow_backorder', pv.allow_backorder,
             'manage_inventory', pv.manage_inventory,
             'aktiv', pv.aktiv,
             'option_values', pv.option_values
           )
         ) FILTER (WHERE pv.id IS NOT NULL AND pv.aktiv = true), '[]'
       ) AS variants
     FROM sebo.produkte p
     LEFT JOIN sebo.kategorien k ON k.id = p.kategorie_id AND k.aktiv = true
     LEFT JOIN sebo.produktbilder pb ON pb.produkt_id = p.id
     LEFT JOIN sebo.product_variants pv ON pv.produkt_id = p.id
     WHERE p.slug = $1
       AND p.veroeffentlicht_am IS NOT NULL
       AND p.aktiv = true            -- Master-Schalter: aus = nirgends sichtbar (auch nicht per Direktlink)
       AND p.b2c_mode != 'hidden'    -- explizit versteckt = nur Admin-Zugriff
     GROUP BY p.id, k.id, k.name, k.slug`,
    [slug]
  );
  const produkt = result.rows[0];
  if (!produkt) return null;
  const [dateien, zertifikate] = await Promise.all([
    dateienFuerProdukt(produkt.id).catch(() => []),
    zertifikateFuerProdukt(produkt.id).catch(() => []),
  ]);
  return { ...produkt, dateien, zertifikate };
}

export const oeffentlichesProduktBySlug = unstable_cache(
  oeffentlichesProduktBySlugUncached,
  ["public-produkt-by-slug"],
  { tags: [PUBLIC_PRODUCTS_TAG], revalidate: PUBLIC_CATALOG_REVALIDATE_SECONDS },
);

/** Ähnliche Produkte (gleiche Kategorie, ähnlicher Preis) */
async function aehnlicheProdukteUncached(
  produktId: string,
  kategorieId: number | null,
  preis: number,
  limit = 4
): Promise<ProduktListItem[]> {
  const result = await query<ProduktListItem>(
    `SELECT
       p.id, p.name, p.slug, CASE WHEN p.meta->>'versandstandort' IN ('almaty','austria') THEN p.meta->>'versandstandort' ELSE 'unknown' END AS versandstandort, p.preis, p.originalpreis, p.waehrung,
       k.name AS kategorie_name, p.zustand, p.lagerbestand,
       p.verkauft, p.featured, p.erstellt_am,
       p.era, p.material, p.herkunft,
       (p.reserviert_bis IS NOT NULL AND p.reserviert_bis > now() AND p.verkauft = false) AS reserviert,
       _bc.bilder_count,
       COALESCE(p.hauptbild_url, _pb.fb_url) AS hauptbild_url
     FROM sebo.produkte p
     LEFT JOIN sebo.kategorien k ON k.id = p.kategorie_id AND k.aktiv = true
     -- Bild-Anzahl: einmal per LATERAL statt korrelierter Subquery pro Zeile
     LEFT JOIN LATERAL (
       SELECT COUNT(*)::int AS bilder_count
         FROM sebo.produktbilder
        WHERE produkt_id = p.id
     ) _bc ON true
     -- Fallback-Hauptbild: prio-1 ist p.hauptbild_url (denormalisiert), LATERAL nur bei NULL
     LEFT JOIN LATERAL (
       SELECT COALESCE(url_medium, url) AS fb_url
         FROM sebo.produktbilder
        WHERE produkt_id = p.id
        ORDER BY ist_hauptbild DESC, sortierung, erstellt_am
        LIMIT 1
     ) _pb ON true
     WHERE ${BASE_FILTER}
       AND p.id != $1
       AND ($2::int IS NULL OR p.kategorie_id = $2)
       AND ABS(p.preis - $3) / NULLIF($3, 0) <= 0.5
     ORDER BY ABS(p.preis - $3), p.featured DESC
     LIMIT $4`,
    [produktId, kategorieId, preis, limit]
  );
  return result.rows;
}

export const aehnlicheProdukte = unstable_cache(
  aehnlicheProdukteUncached,
  ["public-aehnliche-produkte"],
  { tags: [PUBLIC_PRODUCTS_TAG], revalidate: PUBLIC_CATALOG_REVALIDATE_SECONDS },
);

/** Preisrange für Filter-UI */
async function preisRangeUncached(): Promise<{ min: number; max: number }> {
  const result = await query<{ min: number; max: number }>(
    `SELECT MIN(preis)::float AS min, MAX(preis)::float AS max
     FROM sebo.produkte p
     WHERE ${BASE_FILTER}`
  );
  return result.rows[0] ?? { min: 0, max: 10000 };
}

export const preisRange = unstable_cache(
  preisRangeUncached,
  ["public-preis-range"],
  { tags: [PUBLIC_PRODUCTS_TAG], revalidate: PUBLIC_CATALOG_REVALIDATE_SECONDS },
);

/** Verfügbare Epochen (Era) mit Anzahl — für die Filter-Chips im Katalog.
 *  Nur Epochen mit mind. 1 sichtbaren Produkt; absteigend nach Häufigkeit. */
async function eraFacetsUncached(): Promise<{ era: string; anzahl: number }[]> {
  const result = await query<{ era: string; anzahl: number }>(
    `SELECT p.era AS era, COUNT(*)::int AS anzahl
       FROM sebo.produkte p
      WHERE ${BASE_FILTER}
        AND p.era IS NOT NULL AND btrim(p.era) <> ''
      GROUP BY p.era
      ORDER BY anzahl DESC, p.era ASC
      LIMIT 24`
  );
  return result.rows;
}

export const eraFacets = unstable_cache(
  eraFacetsUncached,
  ["public-era-facets"],
  { tags: [PUBLIC_PRODUCTS_TAG], revalidate: PUBLIC_CATALOG_REVALIDATE_SECONDS },
);

/** Verfügbare Materialien mit Anzahl — für die Filter-Chips im Katalog.
 *  Nur Materialien mit mind. 1 sichtbaren Produkt; absteigend nach Häufigkeit. */
async function materialFacetsUncached(): Promise<{ material: string; anzahl: number }[]> {
  const result = await query<{ material: string; anzahl: number }>(
    `SELECT p.material AS material, COUNT(*)::int AS anzahl
       FROM sebo.produkte p
      WHERE ${BASE_FILTER}
        AND p.material IS NOT NULL AND btrim(p.material) <> ''
      GROUP BY p.material
      ORDER BY anzahl DESC, p.material ASC
      LIMIT 24`
  );
  return result.rows;
}

export const materialFacets = unstable_cache(
  materialFacetsUncached,
  ["public-material-facets"],
  { tags: [PUBLIC_PRODUCTS_TAG], revalidate: PUBLIC_CATALOG_REVALIDATE_SECONDS },
);
