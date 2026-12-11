import { query } from "./index";

export interface StockLocation {
  id: string;
  name: string;
  code: string;
  address: Record<string, unknown>;
  is_default: boolean;
  aktiv: boolean;
  erstellt_am: string;
  aktualisiert_am: string;
}

export interface InventoryLevelRow {
  id: string;
  produkt_id: string;
  produkt_name: string;
  produkt_slug: string;
  artikel_code: string | null;
  location_name: string;
  location_code: string;
  stocked_quantity: number;
  reserved_quantity: number;
  incoming_quantity: number;
  available_quantity: number;
  legacy_lagerbestand: number;
  aktualisiert_am: string;
}

export async function stockLocations(): Promise<StockLocation[]> {
  const r = await query<StockLocation>(
    `SELECT * FROM sebo.stock_locations ORDER BY is_default DESC, name ASC`
  );
  return r.rows;
}

export async function inventoryLevels(limit = 80): Promise<InventoryLevelRow[]> {
  const r = await query<InventoryLevelRow>(
    `SELECT
       il.id,
       p.id AS produkt_id,
       p.name AS produkt_name,
       p.slug AS produkt_slug,
       p.artikel_code,
       sl.name AS location_name,
       sl.code AS location_code,
       il.stocked_quantity,
       il.reserved_quantity,
       il.incoming_quantity,
       GREATEST(il.stocked_quantity - il.reserved_quantity, 0)::int AS available_quantity,
       p.lagerbestand AS legacy_lagerbestand,
       il.aktualisiert_am::text
     FROM sebo.inventory_levels il
     JOIN sebo.produkte p ON p.id = il.produkt_id
     JOIN sebo.stock_locations sl ON sl.id = il.location_id
     ORDER BY available_quantity ASC, p.name ASC
     LIMIT $1`,
    [limit]
  );
  return r.rows;
}

export async function inventorySummary(): Promise<{
  locations: number;
  tracked_products: number;
  total_stocked: number;
  total_reserved: number;
  total_available: number;
  low_stock: number;
}> {
  const r = await query<{
    locations: number;
    tracked_products: number;
    total_stocked: number;
    total_reserved: number;
    total_available: number;
    low_stock: number;
  }>(`
    SELECT
      (SELECT COUNT(*)::int FROM sebo.stock_locations WHERE aktiv = true) AS locations,
      (SELECT COUNT(DISTINCT produkt_id)::int FROM sebo.inventory_levels) AS tracked_products,
      COALESCE(SUM(stocked_quantity), 0)::int AS total_stocked,
      COALESCE(SUM(reserved_quantity), 0)::int AS total_reserved,
      COALESCE(SUM(GREATEST(stocked_quantity - reserved_quantity, 0)), 0)::int AS total_available,
      COUNT(*) FILTER (WHERE GREATEST(stocked_quantity - reserved_quantity, 0) BETWEEN 1 AND 5)::int AS low_stock
    FROM sebo.inventory_levels
  `);
  return r.rows[0] ?? { locations: 0, tracked_products: 0, total_stocked: 0, total_reserved: 0, total_available: 0, low_stock: 0 };
}
