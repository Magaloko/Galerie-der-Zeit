import { query } from "./index";

// ---------------------------------------------------------------------------
// Übersichts-Statistiken (Dashboard)
// ---------------------------------------------------------------------------
export interface UebersichtStats {
  produkte_gesamt:        number;
  produkte_verfuegbar:    number;
  produkte_verkauft:      number;
  produkte_featured:      number;
  produkte_niedrig:       number;
  produkte_sourcing_offen: number;
  produkte_mit_quelle:    number;
  sourcing_marge_avg:     number;
  kategorien:             number;
  kontakt_neu:            number;
  kontakt_gesamt:         number;
  wunschliste_eintraege:  number;
  wunschliste_user:       number;
  durchschnittspreis:     number;
  gesamtwert:             number;
  bestellungen_pending:   number;
  bestellungen_paid:      number;
  bestellungen_fulfilled: number;
  bestellungen_heute_versandt: number;
  umsatz_gesamt_cents:    number;
  umsatz_heute_cents:     number;
  umsatz_30tage_cents:    number;
}

export async function uebersichtStats(): Promise<UebersichtStats> {
  const result = await query<UebersichtStats>(`
    SELECT
      (SELECT COUNT(*)::int FROM sebo.produkte)                                          AS produkte_gesamt,
      (SELECT COUNT(*)::int FROM sebo.produkte WHERE lagerbestand > 0 AND verkauft = false) AS produkte_verfuegbar,
      (SELECT COUNT(*)::int FROM sebo.produkte WHERE verkauft = true)                    AS produkte_verkauft,
      (SELECT COUNT(*)::int FROM sebo.produkte WHERE featured = true)                    AS produkte_featured,
      (SELECT COUNT(*)::int FROM sebo.produkte
         WHERE lagerbestand BETWEEN 1 AND 5 AND verkauft = false)                        AS produkte_niedrig,
      (SELECT COUNT(*)::int FROM sebo.produkte
         WHERE NOT (
           COALESCE(meta, '{}'::jsonb) ? 'sourcing'
           AND NULLIF(meta #>> '{sourcing,source_url}', '') IS NOT NULL
           AND NULLIF(meta #>> '{sourcing,cost_usd}', '') IS NOT NULL
           AND NULLIF(meta #>> '{sourcing,margin_percent}', '') IS NOT NULL
         ))                                                                              AS produkte_sourcing_offen,
      (SELECT COUNT(*)::int FROM sebo.produkte
         WHERE NULLIF(meta #>> '{sourcing,source_url}', '') IS NOT NULL)                  AS produkte_mit_quelle,
      (SELECT COALESCE(AVG(NULLIF(meta #>> '{sourcing,margin_percent}', '')::float), 0)
         FROM sebo.produkte
         WHERE NULLIF(meta #>> '{sourcing,margin_percent}', '') IS NOT NULL)              AS sourcing_marge_avg,
      (SELECT COUNT(*)::int FROM sebo.kategorien WHERE aktiv = true)                     AS kategorien,
      (SELECT COUNT(*)::int FROM sebo.kontaktanfragen WHERE status = 'neu')              AS kontakt_neu,
      (SELECT COUNT(*)::int FROM sebo.kontaktanfragen)                                   AS kontakt_gesamt,
      (SELECT COUNT(*)::int FROM sebo.wunschliste)                                       AS wunschliste_eintraege,
      (SELECT COUNT(DISTINCT session_token)::int FROM sebo.wunschliste)                  AS wunschliste_user,
      (SELECT COALESCE(AVG(preis), 0)::float FROM sebo.produkte WHERE verkauft = false)  AS durchschnittspreis,
      (SELECT COALESCE(SUM(preis), 0)::float FROM sebo.produkte WHERE verkauft = false)  AS gesamtwert,
      (SELECT COUNT(*)::int FROM sebo.orders WHERE status = 'pending' AND admin_archived_at IS NULL) AS bestellungen_pending,
      (SELECT COUNT(*)::int FROM sebo.orders WHERE status = 'paid')                      AS bestellungen_paid,
      (SELECT COUNT(*)::int FROM sebo.orders WHERE status = 'fulfilled')                 AS bestellungen_fulfilled,
      (SELECT COUNT(*)::int FROM sebo.orders
         WHERE versendet_am >= CURRENT_DATE AND versendet_am < CURRENT_DATE + INTERVAL '1 day') AS bestellungen_heute_versandt,
      (SELECT COALESCE(SUM(total_cents), 0)::bigint FROM sebo.orders
         WHERE status IN ('paid','fulfilled','completed'))                               AS umsatz_gesamt_cents,
      (SELECT COALESCE(SUM(total_cents), 0)::bigint FROM sebo.orders
         WHERE status IN ('paid','fulfilled','completed')
           AND bezahlt_am >= CURRENT_DATE AND bezahlt_am < CURRENT_DATE + INTERVAL '1 day') AS umsatz_heute_cents,
      (SELECT COALESCE(SUM(total_cents), 0)::bigint FROM sebo.orders
         WHERE status IN ('paid','fulfilled','completed')
           AND bezahlt_am >= now() - interval '30 days')                                 AS umsatz_30tage_cents
  `);
  return result.rows[0];
}


// ---------------------------------------------------------------------------
// Betriebs-/Artikelpflege-Kennzahlen fuer interne Wochenentscheidungen
// ---------------------------------------------------------------------------
export interface BetriebsStats {
  entwuerfe_gesamt: number;
  sofort_pruefbar: number;
  ohne_hauptbild: number;
  ohne_beschreibung: number;
  ohne_kategorie: number;
  ohne_profitdaten: number;
  niedrige_marge: number;
  aktive_verkaufbar: number;
  nachfrage_30tage: number;
  checkout_starts_30tage: number;
  checkout_failures_30tage: number;
  sourcing_offen: number;
}

export async function betriebsStats(): Promise<BetriebsStats> {
  const result = await query<BetriebsStats>(`
    SELECT
      (SELECT COUNT(*)::int FROM sebo.produkte WHERE aktiv = false AND verkauft = false) AS entwuerfe_gesamt,
      (SELECT COUNT(*)::int FROM sebo.produkte
        WHERE aktiv = false AND verkauft = false
          AND NULLIF(name, '') IS NOT NULL
          AND kategorie_id IS NOT NULL
          AND preis > 0
          AND lagerbestand >= 0
          AND NULLIF(zustand, '') IS NOT NULL
          AND NULLIF(waehrung, '') IS NOT NULL
          AND NULLIF(hauptbild_url, '') IS NOT NULL
          AND (NULLIF(kurzbeschreibung, '') IS NOT NULL OR NULLIF(beschreibung, '') IS NOT NULL)
      ) AS sofort_pruefbar,
      (SELECT COUNT(*)::int FROM sebo.produkte WHERE verkauft = false AND NULLIF(hauptbild_url, '') IS NULL) AS ohne_hauptbild,
      (SELECT COUNT(*)::int FROM sebo.produkte
        WHERE verkauft = false
          AND (NULLIF(kurzbeschreibung, '') IS NULL AND (beschreibung IS NULL OR length(trim(beschreibung)) < 20))
      ) AS ohne_beschreibung,
      (SELECT COUNT(*)::int FROM sebo.produkte WHERE verkauft = false AND kategorie_id IS NULL) AS ohne_kategorie,
      (SELECT COUNT(*)::int FROM sebo.produkte
        WHERE verkauft = false
          AND (einkaufspreis IS NULL OR NOT (COALESCE(meta, '{}'::jsonb) ? 'profit'))
      ) AS ohne_profitdaten,
      (SELECT COUNT(*)::int FROM sebo.produkte
        WHERE verkauft = false
          AND einkaufspreis IS NOT NULL
          AND preis IS NOT NULL
          AND preis > 0
          AND ((preis - einkaufspreis) / preis) < 0.25
      ) AS niedrige_marge,
      (SELECT COUNT(*)::int FROM sebo.produkte
        WHERE aktiv = true AND verkauft = false AND lagerbestand > 0 AND b2c_mode = 'visible'
      ) AS aktive_verkaufbar,
      (SELECT COUNT(*)::int FROM sebo.crm_events
        WHERE erstellt_am >= now() - interval '30 days'
          AND typ IN ('product_viewed','product_contact_clicked','product_favorited','cart_item_added')
      ) AS nachfrage_30tage,
      (SELECT COUNT(*)::int FROM sebo.crm_events
        WHERE erstellt_am >= now() - interval '30 days' AND typ = 'checkout_started'
      ) AS checkout_starts_30tage,
      (SELECT COUNT(*)::int FROM sebo.crm_events
        WHERE erstellt_am >= now() - interval '30 days' AND typ = 'checkout_failed'
      ) AS checkout_failures_30tage,
      (SELECT COUNT(*)::int FROM sebo.sourcing_candidates WHERE status IN ('new','watching','negotiating')) AS sourcing_offen
  `);
  return result.rows[0];
}

// ---------------------------------------------------------------------------
// Letzte Bestellungen für Dashboard-Widget
// ---------------------------------------------------------------------------
export interface DashboardOrder {
  id:             string;
  order_number:   number;
  customer_name:  string | null;
  customer_email: string;
  total_cents:    number;
  waehrung:       string | null;
  status:         string;
  erstellt_am:    string;
}

export async function letzteOrders(limit = 5): Promise<DashboardOrder[]> {
  const result = await query<DashboardOrder>(
    `SELECT id, order_number, customer_name, customer_email,
            total_cents, waehrung, status, erstellt_am
     FROM sebo.orders
     WHERE admin_archived_at IS NULL
     ORDER BY erstellt_am DESC
     LIMIT $1`,
    [limit]
  );
  return result.rows;
}

// ---------------------------------------------------------------------------
// Produkte mit niedrigem Bestand (1-5) für Dashboard-Widget
// ---------------------------------------------------------------------------
export interface NiedrigBestandProdukt {
  id:           string;
  name:         string;
  slug:         string;
  lagerbestand: number;
  preis:        number;
  waehrung:     string | null;
}

export async function niedrigBestand(limit = 5): Promise<NiedrigBestandProdukt[]> {
  const result = await query<NiedrigBestandProdukt>(
    `SELECT id, name, slug, lagerbestand, preis, waehrung
     FROM sebo.produkte
     WHERE lagerbestand BETWEEN 1 AND 5 AND verkauft = false AND aktiv = true
     ORDER BY lagerbestand ASC, name ASC
     LIMIT $1`,
    [limit]
  );
  return result.rows;
}

// ---------------------------------------------------------------------------
// Produkt-Timeline (letzte 30 Tage)
// ---------------------------------------------------------------------------
export interface TimelineEintrag {
  datum:  string;
  anzahl: number;
}

export async function produktTimeline(tage = 30): Promise<TimelineEintrag[]> {
  // generate_series statt RECURSIVE CTE — vermeidet date+interval-Typmismatch
  const result = await query<TimelineEintrag>(
    `
    SELECT
      to_char(d.datum, 'YYYY-MM-DD') AS datum,
      COUNT(p.id)::int               AS anzahl
    FROM generate_series(
           CURRENT_DATE - ($1::int - 1) * INTERVAL '1 day',
           CURRENT_DATE,
           INTERVAL '1 day'
         ) AS d(datum)
    LEFT JOIN sebo.produkte p ON DATE(p.erstellt_am) = d.datum::date
    GROUP BY d.datum
    ORDER BY d.datum
    `,
    [tage]
  );
  return result.rows;
}

// ---------------------------------------------------------------------------
// Verteilung nach Kategorien
// ---------------------------------------------------------------------------
export interface KategorieVerteilung {
  name:    string;
  anzahl:  number;
  wert:    number;   // Summe der Preise
}

export async function kategorieVerteilung(): Promise<KategorieVerteilung[]> {
  const result = await query<KategorieVerteilung>(
    `SELECT
       COALESCE(k.name, 'Ohne Kategorie') AS name,
       COUNT(p.id)::int                   AS anzahl,
       COALESCE(SUM(p.preis), 0)::float   AS wert
     FROM sebo.produkte p
     LEFT JOIN sebo.kategorien k ON k.id = p.kategorie_id
     WHERE p.verkauft = false
     GROUP BY k.name
     ORDER BY anzahl DESC`
  );
  return result.rows;
}

// ---------------------------------------------------------------------------
// Verteilung nach Zustand
// ---------------------------------------------------------------------------
export interface ZustandVerteilung {
  zustand: string;
  anzahl:  number;
}

export async function zustandVerteilung(): Promise<ZustandVerteilung[]> {
  const result = await query<ZustandVerteilung>(
    `SELECT zustand, COUNT(*)::int AS anzahl
     FROM sebo.produkte
     WHERE verkauft = false
     GROUP BY zustand
     ORDER BY anzahl DESC`
  );
  return result.rows;
}

// ---------------------------------------------------------------------------
// Preisanalyse: Histogramm (Buckets)
// ---------------------------------------------------------------------------
export interface PreisBucket {
  von:    number;
  bis:    number;
  label:  string;
  anzahl: number;
}

export async function preisHistogramm(): Promise<PreisBucket[]> {
  // Min/Max für sinnvolle Buckets
  const range = await query<{ min: number; max: number }>(
    `SELECT MIN(preis)::float AS min, MAX(preis)::float AS max
     FROM sebo.produkte WHERE verkauft = false`
  );
  const min = range.rows[0]?.min ?? 0;
  const max = range.rows[0]?.max ?? 1000;

  // 8 Buckets
  const bucketSize = Math.ceil((max - min) / 8) || 100;

  const result = await query<{ bucket: number; anzahl: number }>(
    `SELECT
       FLOOR((preis - $1) / $2)::int AS bucket,
       COUNT(*)::int                  AS anzahl
     FROM sebo.produkte
     WHERE verkauft = false
     GROUP BY bucket
     ORDER BY bucket`,
    [min, bucketSize]
  );

  return result.rows.map(r => {
    const von = min + r.bucket * bucketSize;
    const bis = von + bucketSize;
    return {
      von,
      bis,
      label:  `${Math.round(von)}–${Math.round(bis)} ₸`,
      anzahl: r.anzahl,
    };
  });
}

// ---------------------------------------------------------------------------
// Preisstatistik pro Kategorie
// ---------------------------------------------------------------------------
export interface PreisStatKategorie {
  kategorie:           string;
  anzahl:              number;
  min:                 number;
  max:                 number;
  durchschnitt:        number;
  median:              number;
}

export async function preisStatistikPerKategorie(): Promise<PreisStatKategorie[]> {
  const result = await query<PreisStatKategorie>(
    `SELECT
       COALESCE(k.name, 'Ohne Kategorie')                 AS kategorie,
       COUNT(p.id)::int                                   AS anzahl,
       MIN(p.preis)::float                                AS min,
       MAX(p.preis)::float                                AS max,
       AVG(p.preis)::float                                AS durchschnitt,
       PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY p.preis)::float AS median
     FROM sebo.produkte p
     LEFT JOIN sebo.kategorien k ON k.id = p.kategorie_id
     WHERE p.verkauft = false
     GROUP BY k.name
     HAVING COUNT(p.id) > 0
     ORDER BY anzahl DESC`
  );
  return result.rows;
}

// ---------------------------------------------------------------------------
// Top + Flop Produkte (nach Preis)
// ---------------------------------------------------------------------------
export interface TopProdukt {
  id:             string;
  name:           string;
  slug:           string;
  preis:          number;
  kategorie_name: string | null;
}

export async function teuersteProdukte(limit = 5): Promise<TopProdukt[]> {
  const result = await query<TopProdukt>(
    `SELECT p.id, p.name, p.slug, p.preis::float, k.name AS kategorie_name
     FROM sebo.produkte p
     LEFT JOIN sebo.kategorien k ON k.id = p.kategorie_id
     WHERE p.verkauft = false
     ORDER BY p.preis DESC
     LIMIT $1`,
    [limit]
  );
  return result.rows;
}

export async function guenstigsteProdukte(limit = 5): Promise<TopProdukt[]> {
  const result = await query<TopProdukt>(
    `SELECT p.id, p.name, p.slug, p.preis::float, k.name AS kategorie_name
     FROM sebo.produkte p
     LEFT JOIN sebo.kategorien k ON k.id = p.kategorie_id
     WHERE p.verkauft = false AND p.preis > 0
     ORDER BY p.preis ASC
     LIMIT $1`,
    [limit]
  );
  return result.rows;
}

// ---------------------------------------------------------------------------
// Letzte Aktivität: zuletzt hinzugefügte Produkte
// ---------------------------------------------------------------------------
export async function letzteProdukte(limit = 5) {
  const result = await query<{
    id: string; name: string; slug: string; preis: number; waehrung: string | null;
    zustand: string; erstellt_am: string;
  }>(
    `SELECT id, name, slug, preis::float, waehrung, zustand, erstellt_am
     FROM sebo.produkte
     ORDER BY erstellt_am DESC
     LIMIT $1`,
    [limit]
  );
  return result.rows;
}
