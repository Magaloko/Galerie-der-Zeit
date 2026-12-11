import { query, withTransaction } from "./index";
import { randomUUID } from "node:crypto";

export async function vipWorklist(previewId: string) {
  return (await query<{
    id: string; customer_id: string; customer_name: string; status: string;
    zugewiesen_an: string | null; owner_name: string | null; beschreibung: string | null;
    faellig_am: Date | null;
  }>(`SELECT t.id, t.customer_id, COALESCE(NULLIF(trim(concat_ws(' ', c.vorname, c.nachname)), ''), c.email) AS customer_name,
      t.status, t.zugewiesen_an, b.name AS owner_name, t.beschreibung, t.faellig_am
    FROM sebo.tasks t JOIN sebo.vip_interests i ON i.id = t.vip_interest_id
    JOIN sebo.customers c ON c.id = t.customer_id LEFT JOIN sebo.benutzer b ON b.id = t.zugewiesen_an
    WHERE i.preview_id = $1 AND i.withdrawn_at IS NULL
    ORDER BY CASE WHEN t.status IN ('offen','in_arbeit') THEN 0 ELSE 1 END, t.faellig_am NULLS LAST, t.id`, [previewId])).rows;
}

export async function updateVipTask(adminId: string, taskId: string, status: string, note: string, claim: boolean) {
  return withTransaction(async client => {
  const interest = await client.query(`SELECT i.id FROM sebo.vip_interests i JOIN sebo.tasks t ON t.vip_interest_id = i.id
    WHERE t.id = $1 AND i.withdrawn_at IS NULL FOR UPDATE OF i`, [taskId]);
  if (!interest.rows[0]) throw new Error("Interest no longer active");
  const result = await client.query<{ preview_id: string }>(`UPDATE sebo.tasks t SET status = $3::varchar,
    beschreibung = $4, zugewiesen_an = CASE WHEN $5 THEN $1::uuid ELSE t.zugewiesen_an END,
    erledigt_am = CASE WHEN $3::varchar = 'erledigt' THEN now() ELSE NULL END
    FROM sebo.vip_interests i WHERE t.id = $2 AND i.id = t.vip_interest_id
      AND i.withdrawn_at IS NULL RETURNING i.preview_id`, [adminId, taskId, status, note, claim]);
  if (!result.rows[0]) throw new Error("Interest no longer active");
  return result.rows[0].preview_id;
  });
}

/** Explicit admin transition; row lock makes double taps create only one draft. */
export async function vipToProductDraft(previewId: string, existingCode?: string) {
  return withTransaction(async client => {
    const result = await client.query<{
      produkt_id: string | null; title: string; description: string;
      vip_price_amount: string | null; vip_price_currency: string | null;
    }>("SELECT produkt_id, title, description, vip_price_amount, vip_price_currency FROM sebo.vip_previews WHERE id = $1 FOR UPDATE", [previewId]);
    const preview = result.rows[0];
    if (!preview || !preview.title.trim()) throw new Error("Preview unavailable");
    if (preview.produkt_id) return preview.produkt_id;
    if (existingCode) {
      const matches = await client.query<{ id: string }>('SELECT id FROM sebo.produkte WHERE artikel_code = $1 ORDER BY id LIMIT 2 FOR UPDATE', [existingCode]);
      if (matches.rows.length !== 1) throw new Error('Product code must identify exactly one product');
      const productId = matches.rows[0].id;
      await client.query("UPDATE sebo.vip_previews SET produkt_id = $2, status = 'withdrawn', zurueckgezogen_am = now() WHERE id = $1", [previewId, productId]);
      return productId;
    }
    const id = randomUUID();
    await client.query(`INSERT INTO sebo.produkte(id, name, slug, beschreibung, preis, waehrung,
      lagerbestand, zustand, aktiv, b2c_mode, verkauft, veroeffentlicht_am)
      VALUES ($1, $2, $3, $4, $5, $6, 0, 'gut', false, 'hidden', false, now())`,
    [id, preview.title, `vip-${id}`, preview.description, preview.vip_price_amount ?? 0, preview.vip_price_currency ?? 'KZT']);
    await client.query("UPDATE sebo.vip_previews SET produkt_id = $2, status = 'withdrawn', zurueckgezogen_am = now() WHERE id = $1", [previewId, id]);
    return id;
  });
}

export async function linkedVipProduct(previewId: string) {
  return (await query<{ produkt_id: string | null }>("SELECT produkt_id FROM sebo.vip_previews WHERE id = $1", [previewId])).rows[0]?.produkt_id ?? null;
}
