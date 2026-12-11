import { query, withTransaction } from "./index";
import type { Produktbild } from "@/types/produkt";

/** Alle Bilder eines Produkts (sortiert) */
export async function bilderFuerProdukt(produktId: string): Promise<Produktbild[]> {
  const result = await query<Produktbild>(
    `SELECT * FROM sebo.produktbilder
     WHERE produkt_id = $1
     ORDER BY sortierung, erstellt_am`,
    [produktId]
  );
  return result.rows;
}

/** Bild einfügen (inkl. WebP-Varianten aus der Upload-Pipeline) */
export async function bildEinfuegen(data: {
  produkt_id:    string;
  url:           string;
  url_thumb?:    string;
  url_medium?:   string;
  url_large?:    string;
  format?:       string;
  alt_text?:     string;
  ist_hauptbild: boolean;
  dateigroesse?: number;
  breite?:       number;
  hoehe?:        number;
  sha256?:       string;
}, execute: typeof query = query): Promise<Produktbild> {
  // Sortierungsnummer = max + 1
  const sortResult = await execute<{ max: number }>(
    `SELECT COALESCE(MAX(sortierung), -1) + 1 AS max
     FROM sebo.produktbilder WHERE produkt_id = $1`,
    [data.produkt_id]
  );
  const sortierung = sortResult.rows[0]?.max ?? 0;

  const result = await execute<Produktbild>(
    `INSERT INTO sebo.produktbilder
       (produkt_id, url, url_thumb, url_medium, url_large, format,
        alt_text, sortierung, ist_hauptbild, dateigroesse, breite, hoehe, sha256)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
     RETURNING *`,
    [
      data.produkt_id,
      data.url,
      data.url_thumb  ?? null,
      data.url_medium ?? null,
      data.url_large  ?? null,
      data.format     ?? null,
      data.alt_text   ?? null,
      sortierung,
      data.ist_hauptbild,
      data.dateigroesse ?? null,
      data.breite       ?? null,
      data.hoehe        ?? null,
      data.sha256       ?? null,
    ]
  );
  return result.rows[0];
}

/**
 * Dedup-Lookup: existiert bereits ein Bild mit diesem SHA-256?
 * Liefert das zugehörige Produkt (id + name) oder null.
 */
export async function bildSha256Existiert(
  sha256: string,
): Promise<{ produktId: string; produktName: string } | null> {
  if (!sha256) return null;
  const r = await query<{ produkt_id: string; name: string }>(
    `SELECT pb.produkt_id, p.name
       FROM sebo.produktbilder pb
       JOIN sebo.produkte p ON p.id = pb.produkt_id
      WHERE pb.sha256 = $1
      LIMIT 1`,
    [sha256],
  );
  const row = r.rows[0];
  return row ? { produktId: row.produkt_id, produktName: row.name } : null;
}

/** Alt-Text eines Bildes aktualisieren (Inline-Edit in der Galerie) */
export async function bildAltTextUpdate(id: string, altText: string): Promise<void> {
  await query(
    `UPDATE sebo.produktbilder SET alt_text = $1 WHERE id = $2`,
    [altText.slice(0, 200), id],
  );
}

/** Bild löschen */
export async function bildLoeschen(id: string): Promise<Produktbild | null> {
  return withTransaction(async client => {
    const image = (await client.query<{produkt_id:string}>('SELECT produkt_id FROM sebo.produktbilder WHERE id=$1', [id])).rows[0];
    if (!image) return null;
    await client.query('SELECT id FROM sebo.produkte WHERE id=$1 FOR UPDATE', [image.produkt_id]);
    const removed = (await client.query<Produktbild>('DELETE FROM sebo.produktbilder WHERE id=$1 RETURNING *', [id])).rows[0];
    if (!removed) return null;
    const main = (await client.query<{id:string;url:string}>(`SELECT id,url FROM sebo.produktbilder WHERE produkt_id=$1
      ORDER BY ist_hauptbild DESC,sortierung,erstellt_am LIMIT 1`, [image.produkt_id])).rows[0];
    await client.query('UPDATE sebo.produkte SET hauptbild_url=$2 WHERE id=$1', [image.produkt_id, main?.url ?? null]);
    if (main) await client.query('UPDATE sebo.produktbilder SET ist_hauptbild=(id=$2) WHERE produkt_id=$1', [image.produkt_id,main.id]);
    return removed;
  });
}

/** Reihenfolge der Bilder aktualisieren */
export async function bilderSortierungAktualisieren(
  updates: Array<{ id: string; sortierung: number }>
): Promise<void> {
  await withTransaction(async (client) => {
    for (const { id, sortierung } of updates) {
      await client.query(
        `UPDATE sebo.produktbilder SET sortierung = $1 WHERE id = $2`,
        [sortierung, id]
      );
    }
  });
}

/** Hauptbild setzen (setzt alle anderen auf false) */
export async function hauptbildSetzen(id: string, produktId: string): Promise<void> {
  await withTransaction(async (client) => {
    await client.query('SELECT id FROM sebo.produkte WHERE id=$1 FOR UPDATE', [produktId]);
    const image = (await client.query<{url:string}>('SELECT url FROM sebo.produktbilder WHERE id=$1 AND produkt_id=$2', [id,produktId])).rows[0];
    if (!image) throw new Error('Фото не принадлежит товару');
    await client.query(
      `UPDATE sebo.produktbilder SET ist_hauptbild = false WHERE produkt_id = $1`,
      [produktId]
    );
    await client.query(
      `UPDATE sebo.produktbilder SET ist_hauptbild = true WHERE id = $1 AND produkt_id=$2`,
      [id,produktId]
    );
    await client.query('UPDATE sebo.produkte SET hauptbild_url=$2 WHERE id=$1', [produktId,image.url]);
  });
}
