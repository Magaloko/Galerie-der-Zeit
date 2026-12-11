import { beforeAll, describe, expect, it } from "vitest";
import { getTestPool, setupTestSchema, testDbAvailable } from "./test-db";

describe.skipIf(!testDbAvailable())("VIP-Vorschau-Schema", () => {
  beforeAll(async () => {
    await setupTestSchema();
  });

  it("stellt alle VIP-Tabellen mit den erforderlichen Spalten bereit", async () => {
    const pool = getTestPool()!;
    const columns = await pool.query<{ table_name: string; column_name: string }>(`
      SELECT table_name, column_name
        FROM information_schema.columns
       WHERE table_schema = 'sebo'
         AND table_name IN ('vip_previews', 'vip_preview_images', 'vip_memberships', 'vip_interests')
    `);
    const found = new Set(columns.rows.map(({ table_name, column_name }) => `${table_name}.${column_name}`));

    for (const column of [
      "vip_previews.id", "vip_previews.source_url", "vip_previews.source_platform",
      "vip_previews.sourcing_candidate_id", "vip_previews.title", "vip_previews.description",
      "vip_previews.vip_price_amount", "vip_previews.vip_price_currency",
      "vip_previews.image_rights_confirmed", "vip_previews.status", "vip_previews.erstellt_von",
      "vip_previews.freigegeben_von", "vip_previews.freigegeben_am", "vip_previews.zurueckgezogen_am",
      "vip_previews.aktualisiert_am", "vip_preview_images.preview_id", "vip_preview_images.object_key",
      "vip_preview_images.sort_order", "vip_memberships.customer_id", "vip_interests.preview_id",
      "vip_interests.customer_id", "vip_interests.interested_at", "vip_interests.withdrawn_at",
    ]) expect(found).toContain(column);
  });

  it("erzwingt pro Vorschau und Kunde genau ein Interesse", async () => {
    const pool = getTestPool()!;
    const index = await pool.query<{ indexdef: string }>(`
      SELECT indexdef FROM pg_indexes
       WHERE schemaname = 'sebo' AND indexname = 'idx_vip_interests_pair'
    `);
    expect(index.rows[0]?.indexdef).toMatch(/UNIQUE[\s\S]*\(preview_id, customer_id\)/i);
  });

  it("schützt alle VIP-Tabellen mit Service-only-RLS", async () => {
    const pool = getTestPool()!;
    const result = await pool.query<{
      tablename: string;
      relrowsecurity: boolean;
      qual: string | null;
      with_check: string | null;
    }>(`
      SELECT p.tablename, c.relrowsecurity, p.qual, p.with_check
        FROM pg_policies p
        JOIN pg_class c ON c.relname = p.tablename
        JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = p.schemaname
       WHERE p.schemaname = 'sebo'
         AND p.tablename IN ('vip_previews', 'vip_preview_images', 'vip_memberships', 'vip_interests')
    `);
    expect(result.rows).toHaveLength(4);
    for (const row of result.rows) {
      expect(row.relrowsecurity).toBe(true);
      expect(row.qual).toMatch(/auth\.role\(\) = 'service_role'/);
      expect(row.with_check).toMatch(/auth\.role\(\) = 'service_role'/);
    }
  });
});
