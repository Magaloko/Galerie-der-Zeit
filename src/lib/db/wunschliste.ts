import { query } from "./index";
import type { ProduktListItem } from "@/types/produkt";

/** Alle Wunschlisten-Produkte eines Sessions-Token */
export async function wunschlisteProdukte(
  sessionToken: string
): Promise<ProduktListItem[]> {
  const result = await query<ProduktListItem>(
    `SELECT
       p.id, p.name, p.slug, CASE WHEN p.aktiv AND p.veroeffentlicht_am IS NOT NULL AND p.b2c_mode <> 'hidden' AND p.meta->>'versandstandort' IN ('almaty','austria') THEN p.meta->>'versandstandort' ELSE NULL END AS versandstandort,
       CASE WHEN p.b2c_mode = 'teaser' THEN 0 ELSE p.preis END AS preis,
       CASE WHEN p.b2c_mode = 'teaser' THEN NULL ELSE p.originalpreis END AS originalpreis, p.waehrung, p.b2c_mode,
       k.name AS kategorie_name,
       p.zustand, p.lagerbestand, p.verkauft, p.featured,
       p.erstellt_am,
       (p.reserviert_bis IS NOT NULL AND p.reserviert_bis > now() AND p.verkauft = false) AS reserviert,
       (SELECT pb.url FROM sebo.produktbilder pb
        WHERE pb.produkt_id = p.id AND pb.ist_hauptbild = true LIMIT 1)
        AS hauptbild_url
     FROM sebo.wunschliste w
     JOIN sebo.produkte p ON p.id = w.produkt_id
     LEFT JOIN sebo.kategorien k ON k.id = p.kategorie_id AND k.aktiv = true
     WHERE w.session_token = $1
       AND p.aktiv = true AND p.veroeffentlicht_am IS NOT NULL AND p.b2c_mode <> 'hidden'
     ORDER BY w.erstellt_am DESC`,
    [sessionToken]
  );
  return result.rows;
}

/** Wunschliste: Produkt hinzufügen (idempotent) */
export async function wunschlisteHinzufuegen(
  sessionToken: string,
  produktId: string
): Promise<boolean> {
  const inserted = await query(
    `INSERT INTO sebo.wunschliste (session_token, produkt_id)
     SELECT $1, p.id FROM sebo.produkte p
     WHERE p.id = $2 AND p.aktiv = true
       AND p.veroeffentlicht_am IS NOT NULL AND p.b2c_mode <> 'hidden'
     ON CONFLICT (session_token, produkt_id) DO NOTHING`,
    [sessionToken, produktId]
  );
  return inserted.rowCount === 1;
}

/** Wunschliste: Produkt entfernen */
export async function wunschlisteEntfernen(
  sessionToken: string,
  produktId: string
): Promise<void> {
  await query(
    `DELETE FROM sebo.wunschliste
     WHERE session_token = $1 AND produkt_id = $2`,
    [sessionToken, produktId]
  );
}

/** Produkt-IDs der Wunschliste (für Quick-Check) */
export async function wunschlisteIds(sessionToken: string): Promise<string[]> {
  const result = await query<{ produkt_id: string }>(
    `SELECT w.produkt_id FROM sebo.wunschliste w
     JOIN sebo.produkte p ON p.id = w.produkt_id
     WHERE w.session_token = $1 AND p.aktiv = true
       AND p.veroeffentlicht_am IS NOT NULL AND p.b2c_mode <> 'hidden'`,
    [sessionToken]
  );
  return result.rows.map(r => r.produkt_id);
}
