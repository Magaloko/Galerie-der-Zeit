import { afterAll, beforeAll, expect, it, describe } from "vitest";
import { getTestPool, setupTestSchema, teardownTestDb, testDbAvailable } from "./test-db";
import { __setPoolForTesting } from "../db";
import { instagramPostsPublic, instagramPostsFuerProdukt, instagramPostsAlle } from "../db/instagram-archive";
import { brandInstagram } from "../db/brands";

describe.skipIf(!testDbAvailable())("Instagram public product visibility (PostgreSQL)", () => {
  beforeAll(async () => {
    await setupTestSchema();
    __setPoolForTesting(getTestPool());
  }, 60_000);
  afterAll(async () => {
    __setPoolForTesting(null);
    await teardownTestDb();
  });

  it("retains archive posts while withholding unavailable product data in all public consumers", async () => {
    const db = getTestPool()!;
    const brand = (await db.query("INSERT INTO sebo.brands (name, slug) VALUES ('Archive brand', 'archive-brand') RETURNING id")).rows[0];
    const cases = [
      { name: "Visible", mode: "visible", active: true, stock: 1, sold: false, published: "2026-01-01" },
      { name: "Teaser", mode: "teaser", active: true, stock: 1, sold: false, published: "2026-01-01" },
      { name: "Hidden", mode: "hidden", active: true, stock: 1, sold: false, published: "2026-01-01" },
      { name: "Inactive", mode: "visible", active: false, stock: 1, sold: false, published: "2026-01-01" },
      { name: "Sold", mode: "visible", active: true, stock: 1, sold: true, published: "2026-01-01" },
      { name: "Empty", mode: "visible", active: true, stock: 0, sold: false, published: "2026-01-01" },
      { name: "Draft", mode: "visible", active: true, stock: 1, sold: false, published: null },
    ];
    const ids: string[] = [];
    for (const [i, c] of cases.entries()) {
      const product = (await db.query(`INSERT INTO sebo.produkte
        (name, slug, preis, b2c_mode, aktiv, lagerbestand, verkauft, veroeffentlicht_am, hauptbild_url)
        VALUES ($1, $2, 100, $3, $4, $5, $6, $7, $8) RETURNING id`,
        [c.name, c.name.toLowerCase(), c.mode, c.active, c.stock, c.sold, c.published, `/uploads/${c.name}.jpg`])).rows[0];
      ids.push(product.id);
      await db.query(`INSERT INTO sebo.instagram_posts (permalink, shortcode, produkt_id, brand_id, titel, sortierung)
        VALUES ($1, $2, $3, $4, $5, $6)`, [`https://www.instagram.com/p/test${i}/`, `test${i}`, product.id, brand.id, `Post ${i}`, i]);
    }
    await db.query("INSERT INTO sebo.instagram_posts (permalink, shortcode, titel, brand_id, sortierung) VALUES ('https://www.instagram.com/p/unlinked/', 'unlinked', 'Unlinked post', $1, 20)", [brand.id]);

    for (const rows of [await instagramPostsPublic(), await brandInstagram(brand.id)]) {
      expect(rows).toHaveLength(8);
      expect(rows.filter(p => p.produkt_slug).map(p => p.produkt_name)).toEqual(["Visible", "Teaser"]);
      for (const row of rows.slice(2)) {
        expect(row.produkt_slug).toBeNull();
        expect(row.produkt_name).toBeNull();
        expect(row.produkt_bild_url).toBeNull();
        expect(row.produkt_id).toBeNull();
      }
    }
    const hiddenProductPosts = await instagramPostsFuerProdukt(ids[2]);
    expect(hiddenProductPosts[0].produkt_name).toBeNull();
    expect(hiddenProductPosts[0].produkt_bild_url).toBeNull();
    expect((await instagramPostsAlle()).find(p => p.produkt_id === ids[2])?.produkt_name).toBe("Hidden");

    await db.query("UPDATE sebo.produkte SET b2c_mode = 'hidden' WHERE id = $1", [ids[0]]);
    expect((await instagramPostsPublic()).filter(p => p.produkt_slug).map(p => p.produkt_name)).toEqual(["Teaser"]);
  });
});
