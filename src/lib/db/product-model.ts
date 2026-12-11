import { query } from "./index";

export interface ProductCollection {
  id: string;
  title: string;
  handle: string;
  beschreibung: string | null;
  aktiv: boolean;
  metadata: Record<string, unknown>;
  erstellt_am: string;
  aktualisiert_am: string;
  produkt_count?: number;
}

export interface ProductOption {
  id: string;
  produkt_id: string;
  title: string;
  handle: string;
  sortierung: number;
  metadata: Record<string, unknown>;
  erstellt_am: string;
  values?: ProductOptionValue[];
}

export interface ProductOptionValue {
  id: string;
  option_id: string;
  value: string;
  sortierung: number;
  metadata: Record<string, unknown>;
  erstellt_am: string;
}

export interface ProductVariant {
  id: string;
  produkt_id: string;
  produkt_name?: string;
  produkt_slug?: string;
  title: string;
  sku: string | null;
  barcode: string | null;
  preis_cents: number | null;
  waehrung: string | null;
  inventory_quantity: number;
  allow_backorder: boolean;
  manage_inventory: boolean;
  aktiv: boolean;
  option_values: Record<string, string>;
  metadata: Record<string, unknown>;
  erstellt_am: string;
  aktualisiert_am: string;
}

export interface ProductModelSummary {
  collections: number;
  active_collections: number;
  products_in_collections: number;
  products_with_options: number;
  options: number;
  option_values: number;
  variants: number;
  active_variants: number;
}

export async function productModelSummary(): Promise<ProductModelSummary> {
  const r = await query<ProductModelSummary>(`
    SELECT
      (SELECT COUNT(*)::int FROM sebo.product_collections) AS collections,
      (SELECT COUNT(*)::int FROM sebo.product_collections WHERE aktiv = true) AS active_collections,
      (SELECT COUNT(DISTINCT produkt_id)::int FROM sebo.product_collection_products) AS products_in_collections,
      (SELECT COUNT(DISTINCT produkt_id)::int FROM sebo.product_options) AS products_with_options,
      (SELECT COUNT(*)::int FROM sebo.product_options) AS options,
      (SELECT COUNT(*)::int FROM sebo.product_option_values) AS option_values,
      (SELECT COUNT(*)::int FROM sebo.product_variants) AS variants,
      (SELECT COUNT(*)::int FROM sebo.product_variants WHERE aktiv = true) AS active_variants
  `);
  return r.rows[0] ?? {
    collections: 0,
    active_collections: 0,
    products_in_collections: 0,
    products_with_options: 0,
    options: 0,
    option_values: 0,
    variants: 0,
    active_variants: 0,
  };
}

export async function productCollectionsListe(): Promise<ProductCollection[]> {
  const r = await query<ProductCollection>(`
    SELECT pc.*, COUNT(pcp.produkt_id)::int AS produkt_count
    FROM sebo.product_collections pc
    LEFT JOIN sebo.product_collection_products pcp ON pcp.collection_id = pc.id
    GROUP BY pc.id
    ORDER BY pc.aktiv DESC, pc.title ASC
  `);
  return r.rows;
}

export async function productVariantsListe(limit = 80): Promise<ProductVariant[]> {
  const r = await query<ProductVariant>(`
    SELECT pv.*, p.name AS produkt_name, p.slug AS produkt_slug
    FROM sebo.product_variants pv
    JOIN sebo.produkte p ON p.id = pv.produkt_id
    ORDER BY pv.aktualisiert_am DESC
    LIMIT $1
  `, [limit]);
  return r.rows;
}

export async function productOptionsByProduct(produktId: string): Promise<ProductOption[]> {
  const options = await query<ProductOption>(
    `SELECT * FROM sebo.product_options WHERE produkt_id = $1 ORDER BY sortierung, title`,
    [produktId]
  );
  if (options.rows.length === 0) return [];
  const values = await query<ProductOptionValue>(
    `SELECT pov.*
     FROM sebo.product_option_values pov
     JOIN sebo.product_options po ON po.id = pov.option_id
     WHERE po.produkt_id = $1
     ORDER BY pov.sortierung, pov.value`,
    [produktId]
  );
  return options.rows.map(o => ({ ...o, values: values.rows.filter(v => v.option_id === o.id) }));
}

export async function collectionErstellen(input: {
  title: string;
  handle: string;
  beschreibung?: string;
}): Promise<ProductCollection> {
  const r = await query<ProductCollection>(
    `INSERT INTO sebo.product_collections (title, handle, beschreibung, metadata)
     VALUES ($1,$2,$3,$4::jsonb)
     RETURNING *`,
    [input.title, slugHandle(input.handle), input.beschreibung ?? null, JSON.stringify({ source: "admin" })]
  );
  return r.rows[0];
}

export async function productOptionErstellen(input: {
  produkt_id: string;
  title: string;
  handle: string;
  values: string[];
}): Promise<ProductOption> {
  const option = await query<ProductOption>(
    `INSERT INTO sebo.product_options (produkt_id, title, handle)
     VALUES ($1,$2,$3)
     RETURNING *`,
    [input.produkt_id, input.title, slugHandle(input.handle)]
  );
  const row = option.rows[0];
  for (let i = 0; i < input.values.length; i++) {
    const value = input.values[i]?.trim();
    if (!value) continue;
    await query(
      `INSERT INTO sebo.product_option_values (option_id, value, sortierung)
       VALUES ($1,$2,$3)
       ON CONFLICT (option_id, value) DO NOTHING`,
      [row.id, value, i]
    );
  }
  return row;
}

export async function productVariantErstellen(input: {
  produkt_id: string;
  title: string;
  sku?: string;
  preis_cents?: number | null;
  waehrung?: string | null;
  inventory_quantity?: number;
  option_values?: Record<string, string>;
}): Promise<ProductVariant> {
  const r = await query<ProductVariant>(
    `INSERT INTO sebo.product_variants
       (produkt_id, title, sku, preis_cents, waehrung, inventory_quantity, option_values, metadata)
     VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb)
     RETURNING *`,
    [
      input.produkt_id,
      input.title,
      input.sku || null,
      input.preis_cents ?? null,
      input.waehrung || null,
      input.inventory_quantity ?? 0,
      JSON.stringify(input.option_values ?? {}),
      JSON.stringify({ source: "admin" }),
    ]
  );
  return r.rows[0];
}

export async function productVariantAktualisieren(input: {
  id: string;
  preis_cents?: number | null;
  waehrung?: string | null;
  inventory_quantity?: number;
  aktiv?: boolean;
  manage_inventory?: boolean;
  allow_backorder?: boolean;
}): Promise<ProductVariant> {
  const r = await query<ProductVariant>(
    `UPDATE sebo.product_variants
     SET preis_cents = $2,
         waehrung = $3,
         inventory_quantity = $4,
         aktiv = $5,
         manage_inventory = $6,
         allow_backorder = $7,
         aktualisiert_am = now()
     WHERE id = $1
     RETURNING *`,
    [
      input.id,
      input.preis_cents ?? null,
      input.waehrung || null,
      input.inventory_quantity ?? 0,
      input.aktiv ?? true,
      input.manage_inventory ?? true,
      input.allow_backorder ?? false,
    ]
  );
  if (!r.rows[0]) throw new Error("Variant nicht gefunden");
  return r.rows[0];
}

export async function productSuchTreffer(limit = 60): Promise<Array<{ id: string; name: string; slug: string; artikel_code: string | null; preis: number; waehrung: string | null }>> {
  const r = await query<Array<{ id: string; name: string; slug: string; artikel_code: string | null; preis: number; waehrung: string | null }>[number]>(
    `SELECT id, name, slug, artikel_code, preis, waehrung
     FROM sebo.produkte
     ORDER BY aktualisiert_am DESC NULLS LAST, erstellt_am DESC
     LIMIT $1`,
    [limit]
  );
  return r.rows;
}

function slugHandle(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100) || `item-${Date.now()}`;
}
