import { query } from "./index";
import { cacheDel } from "@/lib/redis/cache";
import { alleWechselkurse, wechselkursAktualisieren, umrechnen, type Waehrung } from "./wechselkurse";
import { revalidatePublicCatalogCache } from "@/lib/cache/public-catalog";
import { generateSlug, uniqueSlug } from "@/lib/utils/slug";
import type { ReestrProduktRaw } from "@/lib/reestr/finance";

/**
 * Lädt alle nicht-archivierten Produkte für den Excel-/Finanz-Reestr.
 * Kein 20er-Paging, da alle Summen, Gewinnanteile, Kategorien und Rankings
 * über den vollständigen Bestand konsistent berechnet werden müssen.
 */
export async function reestrProdukteLaden(limit = 500): Promise<ReestrProduktRaw[]> {
  const safeLimit = Math.min(2000, Math.max(1, limit));
  const result = await query<ReestrProduktRaw>(
    `SELECT
       p.id,
       p.name,
       NULLIF(p.name_i18n->>'en', '') AS name_en,
       p.slug,
       p.artikel_code,
       p.kategorie_id,
       k.name AS kategorie_name,
       COALESCE(
         NULLIF(p.meta #>> '{einkauf,wert}', '')::float,
         p.einkaufspreis::float
       ) AS einkaufspreis,
       p.preis::float AS preis,
       p.waehrung,
       p.lagerbestand,
       p.verkauft,
       p.aktiv,
       (p.reserviert_bis IS NOT NULL AND p.reserviert_bis > now() AND p.verkauft = false) AS reserviert,
       COALESCE(
         p.hauptbild_url,
         (SELECT pb.url FROM sebo.produktbilder pb
          WHERE pb.produkt_id = p.id AND pb.ist_hauptbild = true
          LIMIT 1)
       ) AS hauptbild_url,
       NULLIF(p.meta->>'versandstandort', '') AS versandstandort,
       NULLIF(p.meta->>'reestr_note', '') AS reestr_note,
       NULLIF(p.meta->>'reestr_status', '') AS reestr_status,
       COALESCE(
         NULLIF(p.meta->>'verkauft_am', ''),
         (SELECT to_char(COALESCE(o.bezahlt_am, o.erstellt_am) AT TIME ZONE 'UTC', 'YYYY-MM-DD')
          FROM sebo.order_items oi
          JOIN sebo.orders o ON o.id = oi.order_id
          WHERE oi.produkt_id = p.id
            AND o.status NOT IN ('cancelled', 'refunded')
          ORDER BY COALESCE(o.bezahlt_am, o.erstellt_am) DESC
          LIMIT 1)
       ) AS verkauft_am,
       p.erstellt_am,
       p.aktualisiert_am
     FROM sebo.produkte p
     LEFT JOIN sebo.kategorien k ON k.id = p.kategorie_id
     WHERE NULLIF(p.meta->>'admin_archived_at', '') IS NULL
     ORDER BY p.erstellt_am DESC, p.id ASC
     LIMIT $1`,
    [safeLimit],
  );
  return result.rows;
}

/**
 * Aktualisiert Einkaufspreis (EUR), Verkaufspreis, Währung, Lagerbestand,
 * Kategorie oder Notiz direkt aus der Finanz-Tabelle.
 * Respektiert sales-integrity: `verkauft` wird hier niemals direkt mutiert.
 */
export async function reestrProduktFinanzenAktualisieren(
  id: string,
  patch: {
    name?: string;
    name_en?: string | null;
    einkaufspreis?: number | null;
    preis?: number;
    waehrung?: "KZT" | "EUR" | "USD" | "RUB";
    lagerbestand?: number;
    kategorie_id?: number | null;
    reestr_note?: string | null;
    verkauft?: boolean;
    reestr_status?: string | null;
    verkauft_am?: string | null;
  },
): Promise<boolean> {
  const fields: string[] = [];
  const values: unknown[] = [];
  let idx = 1;
  // Sammelt alle meta-Änderungen in einem sauberen JSONB-Ausdruck, damit sich
  // mehrere meta-Updates (einkauf, reestr_note, reestr_status) nicht überschreiben!
  let metaExpr = `COALESCE(meta, '{}'::jsonb)`;

  if (patch.name !== undefined) {
    fields.push(`name = $${idx++}`);
    values.push(patch.name);
    fields.push(`name_i18n = jsonb_set(COALESCE(name_i18n, '{}'::jsonb), '{ru}', to_jsonb($${idx++}::text), true)`);
    values.push(patch.name);
  }
  if (patch.name_en !== undefined) {
    const trimmedEn = patch.name_en?.trim() ?? "";
    if (trimmedEn) {
      fields.push(`name_i18n = jsonb_set(COALESCE(name_i18n, '{}'::jsonb), '{en}', to_jsonb($${idx++}::text), true)`);
      values.push(trimmedEn);
    } else {
      fields.push(`name_i18n = COALESCE(name_i18n, '{}'::jsonb) - 'en'`);
    }
  }

  if (patch.einkaufspreis !== undefined) {
    if (patch.einkaufspreis === null) {
      fields.push(`einkaufspreis = NULL`);
      metaExpr = `(${metaExpr} - 'einkauf')`;
    } else {
      // Dual-Write: Original-EUR in meta.einkauf + umgerechnet in Produktwährung in Spalte einkaufspreis
      const [kurse, curRes] = await Promise.all([
        alleWechselkurse(),
        query<{ waehrung: string }>(`SELECT waehrung FROM sebo.produkte WHERE id = $1`, [id]),
      ]);
      const eurKurs = kurse.find((k) => k.waehrung === "EUR")?.rate_to_kzt ?? 502.74;
      const targetWaehrung = (patch.waehrung ?? curRes.rows[0]?.waehrung ?? "KZT") as Waehrung;
      const converted = Math.round(umrechnen(patch.einkaufspreis, "EUR", targetWaehrung, kurse) * 100) / 100;
      const metaEinkauf = { wert: patch.einkaufspreis, waehrung: "EUR", kurs: eurKurs };

      fields.push(`einkaufspreis = $${idx++}`);
      values.push(converted);
      metaExpr = `jsonb_set(${metaExpr}, '{einkauf}', $${idx++}::jsonb, true)`;
      values.push(JSON.stringify(metaEinkauf));
    }
  }
  if (patch.preis !== undefined) {
    fields.push(`preis = $${idx++}`);
    values.push(patch.preis);
  }
  if (patch.waehrung !== undefined) {
    fields.push(`waehrung = $${idx++}`);
    values.push(patch.waehrung);
  }
  if (patch.lagerbestand !== undefined) {
    fields.push(`lagerbestand = $${idx++}`);
    values.push(patch.lagerbestand);
  }
  if (patch.kategorie_id !== undefined) {
    fields.push(`kategorie_id = $${idx++}`);
    values.push(patch.kategorie_id);
  }
  if (patch.verkauft !== undefined) {
    fields.push(`verkauft = $${idx++}`);
    values.push(patch.verkauft);
  }
  if (patch.reestr_note !== undefined) {
    const trimmed = patch.reestr_note?.trim() ?? "";
    if (trimmed) {
      metaExpr = `jsonb_set(${metaExpr}, '{reestr_note}', to_jsonb($${idx++}::text), true)`;
      values.push(trimmed);
    } else {
      metaExpr = `(${metaExpr} - 'reestr_note')`;
    }
  }
  if (patch.reestr_status !== undefined) {
    const trimmed = patch.reestr_status?.trim() ?? "";
    if (trimmed) {
      metaExpr = `jsonb_set(${metaExpr}, '{reestr_status}', to_jsonb($${idx++}::text), true)`;
      values.push(trimmed);
    } else {
      metaExpr = `(${metaExpr} - 'reestr_status')`;
    }
  }
  if (patch.verkauft_am !== undefined) {
    const trimmedDate = patch.verkauft_am?.trim() ?? "";
    if (trimmedDate) {
      metaExpr = `jsonb_set(${metaExpr}, '{verkauft_am}', to_jsonb($${idx++}::text), true)`;
      values.push(trimmedDate);
    } else {
      metaExpr = `(${metaExpr} - 'verkauft_am')`;
    }
  } else if (patch.verkauft === true) {
    const todayIso = new Date().toISOString().slice(0, 10);
    metaExpr = `jsonb_set(${metaExpr}, '{verkauft_am}', to_jsonb(COALESCE(NULLIF(meta->>'verkauft_am', ''), $${idx++}::text)), true)`;
    values.push(todayIso);
  } else if (patch.verkauft === false) {
    metaExpr = `(${metaExpr} - 'verkauft_am')`;
  }

  if (metaExpr !== `COALESCE(meta, '{}'::jsonb)`) {
    fields.push(`meta = ${metaExpr}`);
  }

  if (fields.length === 0) return false;

  fields.push(`aktualisiert_am = now()`);
  values.push(id);

  const res = await query(
    `UPDATE sebo.produkte SET ${fields.join(", ")} WHERE id = $${idx}`,
    values,
  );
  if ((res.rowCount ?? 0) > 0) {
    revalidatePublicCatalogCache();
    return true;
  }
  return false;
}

/**
 * Legt direkt aus dem Excel-Dropdown eine neue Produktkategorie an (oder liefert bestehende).
 */
export async function reestrKategorieAnlegen(name: string): Promise<{ id: number; name: string }> {
  const clean = name.trim();
  const existing = await query<{ id: number; name: string }>(
    `SELECT id, name FROM sebo.kategorien WHERE lower(name) = lower($1) LIMIT 1`,
    [clean],
  );
  if (existing.rows[0]) return existing.rows[0];

  let slug = generateSlug(clean);
  const dup = await query(`SELECT 1 FROM sebo.kategorien WHERE slug = $1`, [slug]);
  if ((dup.rowCount ?? 0) > 0) slug = uniqueSlug(clean);

  const inserted = await query<{ id: number; name: string }>(
    `INSERT INTO sebo.kategorien (name, slug, aktiv, sortierung)
     VALUES ($1, $2, true, 50)
     RETURNING id, name`,
    [clean, slug],
  );
  revalidatePublicCatalogCache();
  return inserted.rows[0];
}

/**
 * Aktualisiert den EUR/KZT-Wechselkurs in sebo.wechselkurse und invalidiert
 * den Redis-Cache, sodass alle Berechnungen sofort den neuen Kurs nutzen.
 */
export async function eurKursAktualisieren(rateToKzt: number): Promise<void> {
  await wechselkursAktualisieren("EUR", rateToKzt, "manuell");
  await cacheDel("wechselkurse:all");
}
