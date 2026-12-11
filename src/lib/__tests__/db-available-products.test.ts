import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getTestPool, setupTestSchema, teardownTestDb, testDbAvailable } from "./test-db";
import { __setPoolForTesting } from "../db";
import { katalogProdukte } from "../db/produkte-public";
import { alleKategorien } from "../db/kategorien";

describe.skipIf(!testDbAvailable())("available public catalogue (PostgreSQL)", () => {
  let categoryId: number;
  let otherCategoryId: number;
  beforeAll(async () => {
    await setupTestSchema();
    __setPoolForTesting(getTestPool());
  }, 60_000);
  afterAll(async () => {
    __setPoolForTesting(null);
    await teardownTestDb();
  });
  beforeEach(async () => {
    const db = getTestPool()!;
    await db.query("TRUNCATE sebo.produkte, sebo.kategorien RESTART IDENTITY CASCADE");
    const categories = await db.query(`INSERT INTO sebo.kategorien (name,slug,aktiv)
      VALUES ('Jewelry','jewelry',true), ('Other','other',true) RETURNING id`);
    [categoryId, otherCategoryId] = categories.rows.map(r => r.id);
  });
  async function piece(slug: string, changes: Record<string, unknown> = {}) {
    const fields = { name: slug, slug, preis: 100, kategorie_id: categoryId, aktiv: true,
      b2c_mode: "visible", lagerbestand: 1, verkauft: false, veroeffentlicht_am: new Date(),
      zustand: "gut", era: "Art Deco", material: "Silver", ...changes };
    await getTestPool()!.query(`INSERT INTO sebo.produkte (${Object.keys(fields).join(",")})
      VALUES (${Object.keys(fields).map((_, i) => `$${i + 1}`).join(",")})`, Object.values(fields));
  }

  it("includes unreserved and expired reservations, retains teasers, and excludes all unavailable/private states", async () => {
    await piece("never-reserved");
    await piece("expired", { reserviert_bis: "2000-01-01T00:00:00Z" });
    await piece("just-expired", { reserviert_bis: new Date() });
    await piece("teaser", { b2c_mode: "teaser" });
    await piece("reserved", { reserviert_bis: "2099-01-01T00:00:00Z" });
    await piece("hidden", { b2c_mode: "hidden" });
    await piece("inactive", { aktiv: false });
    await piece("sold", { verkauft: true });
    await piece("empty-stock", { lagerbestand: 0 });
    await piece("unpublished", { veroeffentlicht_am: null });
    const result = await katalogProdukte({ nur_verfuegbar: true, sortierung: "name" });
    expect(result.items.map(p => p.slug)).toEqual(["expired", "just-expired", "never-reserved", "teaser"]);
    expect(result.gesamt).toBe(4);
    expect(result.items.every(p => p.reserviert === false)).toBe(true);
  });

  it("preserves reserved products and reservation badges in the default and explicitly unfiltered catalogue", async () => {
    await piece("available");
    await piece("reserved", { reserviert_bis: "2099-01-01T00:00:00Z" });
    for (const params of [{}, { nur_verfuegbar: false }]) {
      const result = await katalogProdukte(params);
      expect(result.gesamt).toBe(2);
      expect(result.items.find(p => p.slug === "reserved")?.reserviert).toBe(true);
      expect(result.items.find(p => p.slug === "available")?.reserviert).toBe(false);
    }
  });

  it("counts only available products for category facets without changing the default category counts", async () => {
    await piece("available");
    await piece("expired", { reserviert_bis: "2000-01-01T00:00:00Z" });
    await piece("reserved", { reserviert_bis: "2099-01-01T00:00:00Z" });
    await piece("all-reserved-category", { kategorie_id: otherCategoryId, reserviert_bis: "2099-01-01T00:00:00Z" });
    await piece("hidden", { b2c_mode: "hidden" });
    const defaults = await alleKategorien();
    expect(defaults.find(k => k.id === categoryId)?.anzahl).toBe(3);
    expect(defaults.find(k => k.id === otherCategoryId)?.anzahl).toBe(1);
    const available = await alleKategorien(true);
    expect(available.find(k => k.id === categoryId)?.anzahl).toBe(2);
    expect(available.find(k => k.id === otherCategoryId)?.anzahl).toBe(0);
    expect((await alleKategorien(false)).map(k => k.anzahl)).toEqual(defaults.map(k => k.anzahl));
  });

  it("applies availability before counting and pagination while retaining the other public filters", async () => {
    await piece("silver-first", { preis: 100, originalpreis: 200 });
    await piece("silver-reserved", { preis: 150, originalpreis: 250, reserviert_bis: "2099-01-01T00:00:00Z" });
    await piece("silver-second", { preis: 200, originalpreis: 300 });
    await piece("silver-third", { preis: 300, originalpreis: 400 });
    await piece("silver-other-category", { kategorie_id: otherCategoryId, originalpreis: 200 });
    await piece("silver-wrong-condition", { zustand: "sehr_gut", originalpreis: 200 });
    await piece("silver-wrong-era", { era: "Modern", originalpreis: 200 });
    await piece("silver-no-discount");
    await piece("silver-expensive", { preis: 500, originalpreis: 600 });
    await piece("gold", { material: "Gold", originalpreis: 200 });
    const params = { nur_verfuegbar: true, suche: "silver", kategorie: "jewelry", zustand: "gut",
      era: "Deco", material: "Silver", nur_reduziert: true, min_preis: 100, max_preis: 300,
      sortierung: "preis_asc", limit: 1 };
    const result = await katalogProdukte({ ...params, seite: 2 });
    expect(result.gesamt).toBe(3);
    expect(result.seiten).toBe(3);
    expect(result.items.map(p => p.slug)).toEqual(["silver-second"]);
    const byCategoryId = await katalogProdukte({ ...params, kategorie: undefined, kategorie_id: categoryId, seite: 3 });
    expect(byCategoryId.gesamt).toBe(3);
    expect(byCategoryId.items.map(p => p.slug)).toEqual(["silver-third"]);
  });
});
