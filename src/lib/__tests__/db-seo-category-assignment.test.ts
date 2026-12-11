import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getTestPool, setupTestSchema, teardownTestDb, testDbAvailable } from "./test-db";

const migration = readFileSync(new URL("../../../sql/127_seo_product_category_assignments.sql", import.meta.url), "utf8");
const jewelry = [
  "004aa1c1-fdbf-4e74-8892-5cc9be6998aa", "082bf7a4-ed22-478b-86c4-0fe38dc9ece6",
  "9a2abef4-de14-4f91-b656-cf571ae09989", "5fbeefd3-aa4b-4cac-9c51-bf35f962d774",
  "d9516a24-84c0-43ea-a28d-21016bf6543c",
];
const watch = "a4c2abc3-39b2-4599-9e94-66cc78d24f17";
const unrelated = "ffffffff-ffff-4fff-8fff-ffffffffffff";

describe.skipIf(!testDbAvailable())("owner-approved product category assignment migration (PostgreSQL)", () => {
  let source: number;
  let targetJewelry: number;
  let targetWatch: number;
  let other: number;
  beforeAll(setupTestSchema, 60_000);
  afterAll(teardownTestDb);
  beforeEach(async () => {
    const db = getTestPool()!;
    await db.query("TRUNCATE sebo.produkte, sebo.kategorien RESTART IDENTITY CASCADE");
    const result = await db.query(`INSERT INTO sebo.kategorien (name,slug,aktiv) VALUES
      ('Inactive source','schmuck',false), ('Jewelry','edelschmuck',true),
      ('Watches','uhren',true), ('Unrelated','other',true) RETURNING id`);
    [source, targetJewelry, targetWatch, other] = result.rows.map(r => r.id);
  });

  async function seed() {
    const db = getTestPool()!;
    for (const [index, id] of [...jewelry, watch, unrelated].entries()) {
      await db.query(`INSERT INTO sebo.produkte
        (id,name,slug,kategorie_id,preis,lagerbestand,aktiv,b2c_mode,veroeffentlicht_am,kanal_sync_fehler)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW(),'Preserve sync state')`,
      [id, `Fixture ${index}`, `fixture-${index}`, source, 100 + index, index + 1, index !== 0, index === 1 ? "hidden" : "visible"]);
    }
  }
  async function snapshot() {
    return (await getTestPool()!.query("SELECT to_jsonb(p) AS product FROM sebo.produkte p ORDER BY id")).rows.map(r => r.product);
  }

  it("assigns exactly five jewelry pieces and one watch, preserves all other fields and rows, and is idempotent", async () => {
    await seed();
    const before = await snapshot();
    const categoriesBefore = (await getTestPool()!.query("SELECT * FROM sebo.kategorien ORDER BY id")).rows;
    await getTestPool()!.query(migration);
    const after = await snapshot();
    for (const product of after) {
      const original = before.find(row => row.id === product.id)!;
      const expectedCategory = product.id === watch ? targetWatch : jewelry.includes(product.id) ? targetJewelry : source;
      expect(product.kategorie_id).toBe(expectedCategory);
      const { kategorie_id: _oldCategory, aktualisiert_am: _oldTimestamp, ...oldFields } = original;
      const { kategorie_id: _newCategory, aktualisiert_am: _newTimestamp, ...newFields } = product;
      expect(newFields).toEqual(oldFields);
      if (product.id === unrelated) expect(product).toEqual(original);
    }
    expect((await getTestPool()!.query("SELECT * FROM sebo.kategorien ORDER BY id")).rows).toEqual(categoriesBefore);
    await getTestPool()!.query(migration);
    expect(await snapshot()).toEqual(after);
  });

  it("skips a fresh database with none of the six IDs even when source and targets are absent", async () => {
    await getTestPool()!.query("DELETE FROM sebo.kategorien");
    await expect(getTestPool()!.query(migration)).resolves.toBeDefined();
    expect(await snapshot()).toEqual([]);
  });

  it("leaves already-correct assignments unchanged even when the old source category is now active", async () => {
    await seed();
    await getTestPool()!.query("UPDATE sebo.produkte SET kategorie_id = $1 WHERE id = ANY($2::uuid[])", [targetJewelry, jewelry]);
    await getTestPool()!.query("UPDATE sebo.produkte SET kategorie_id = $1 WHERE id = $2", [targetWatch, watch]);
    await getTestPool()!.query("UPDATE sebo.kategorien SET aktiv = true WHERE id = $1", [source]);
    const before = await snapshot();
    await getTestPool()!.query(migration);
    expect(await snapshot()).toEqual(before);
  });

  it.each(["unexpected category", "missing target", "inactive target", "active source"])("rolls back the whole migration on %s", async (scenario) => {
    await seed();
    const db = getTestPool()!;
    if (scenario === "unexpected category") {
      await db.query("UPDATE sebo.produkte SET kategorie_id = $1 WHERE id = $2", [other, jewelry[4]]);
    } else if (scenario === "missing target") {
      await db.query("DELETE FROM sebo.kategorien WHERE id = $1", [targetWatch]);
    } else if (scenario === "inactive target") {
      await db.query("UPDATE sebo.kategorien SET aktiv = false WHERE id = $1", [targetWatch]);
    } else {
      await db.query("UPDATE sebo.kategorien SET aktiv = true WHERE id = $1", [source]);
    }
    const before = await snapshot();
    await expect(db.query(migration)).rejects.toThrow(/SEO category assignment/);
    expect(await snapshot()).toEqual(before);
  });
});
