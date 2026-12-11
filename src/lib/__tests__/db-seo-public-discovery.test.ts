import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getTestPool, setupTestSchema, teardownTestDb, testDbAvailable } from "./test-db";
import { __setPoolForTesting } from "../db";
import { alleKategorien } from "../db/kategorien";
import { katalogProdukte, oeffentlichesProduktBySlug, naechstesOeffentlichesProdukt } from "../db/produkte-public";
import { brandProdukte } from "../db/brands";
import { landingProdukteBySlugs } from "../db/landing-pages";
import sitemap from "@/app/sitemap";
import robots from "@/app/robots";
import { __resetSiteUrlCache } from "../site-url";

describe.skipIf(!testDbAvailable())("public search discovery (PostgreSQL)", () => {
  let activeId: number;
  let inactiveId: number;
  beforeAll(async () => {
    await setupTestSchema();
    __setPoolForTesting(getTestPool());
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://public.example/");
    vi.stubEnv("NEXTAUTH_URL", "https://auth.example");
    __resetSiteUrlCache();
  }, 60_000);
  afterAll(async () => {
    __setPoolForTesting(null);
    await teardownTestDb();
    vi.unstubAllEnvs();
    __resetSiteUrlCache();
  });
  beforeEach(async () => {
    const db = getTestPool()!;
    await db.query("TRUNCATE sebo.produkte, sebo.kategorien RESTART IDENTITY CASCADE");
    const cats = await db.query(`INSERT INTO sebo.kategorien (name, slug, aktiv)
      VALUES ('Public category','public-category',true), ('Private category','private-category',false),
      ('Empty category','empty-category',true) RETURNING id`);
    [activeId, inactiveId] = cats.rows.map(r => r.id);
  });

  async function piece(slug: string, changes: Record<string, unknown> = {}) {
    const fields = { name: slug, slug, preis: 100, kategorie_id: activeId, aktiv: true,
      b2c_mode: "visible", lagerbestand: 1, verkauft: false, veroeffentlicht_am: new Date(), ...changes };
    await getTestPool()!.query(`INSERT INTO sebo.produkte (${Object.keys(fields).join(",")})
      VALUES (${Object.keys(fields).map((_, i) => `$${i + 1}`).join(",")})`, Object.values(fields));
  }

  it("browses the public catalogue in publication order and wraps after the last item", async () => {
    await piece("newest", { veroeffentlicht_am: new Date("2026-11-19") });
    await piece("middle", { veroeffentlicht_am: new Date("2026-11-18") });
    await piece("oldest", { veroeffentlicht_am: new Date("2026-11-17") });
    const newest = await oeffentlichesProduktBySlug("newest");
    const oldest = await oeffentlichesProduktBySlug("oldest");
    expect(await naechstesOeffentlichesProdukt(newest!.id)).toEqual({ slug: "middle" });
    expect(await naechstesOeffentlichesProdukt(oldest!.id)).toEqual({ slug: "newest" });
  });

  it("never links to the same item, a draft, hidden, inactive, sold or empty-stock product", async () => {
    await piece("only-public");
    await piece("hidden-next", { b2c_mode: "hidden" });
    await piece("draft-next", { veroeffentlicht_am: null });
    await piece("inactive-next", { aktiv: false });
    await piece("sold-next", { verkauft: true });
    await piece("empty-next", { lagerbestand: 0 });
    const current = await oeffentlichesProduktBySlug("only-public");
    expect(await naechstesOeffentlichesProdukt(current!.id)).toBeNull();
    await piece("public-teaser", { b2c_mode: "teaser" });
    expect(await naechstesOeffentlichesProdukt(current!.id)).toEqual({ slug: "public-teaser" });
  });

  it("only discovers public available products and populated active categories on the canonical host", async () => {
    await piece("visible");
    await piece("teaser", { b2c_mode: "teaser" });
    await piece("inactive", { aktiv: false });
    await piece("hidden", { b2c_mode: "hidden" });
    await piece("draft", { veroeffentlicht_am: null });
    await piece("sold", { verkauft: true });
    await piece("empty-stock", { lagerbestand: 0 });
    await piece("public-private-category", { kategorie_id: inactiveId });
    const urls = (await sitemap()).map(entry => entry.url);
    expect(urls.filter(url => url.includes("/katalog/")).sort()).toEqual([
      "https://public.example/katalog/visible", "https://public.example/katalog/teaser",
      "https://public.example/katalog/public-private-category",
    ].sort());
    expect(urls.filter(url => url.includes("/kategorien/"))).toEqual([
      "https://public.example/kategorien/public-category",
    ]);
    expect(urls).toContain("https://public.example/dostavka");
    expect(robots().sitemap).toBe("https://public.example/sitemap.xml");
    for (const slug of ["visible", "teaser", "public-private-category"]) {
      expect(await oeffentlichesProduktBySlug(slug)).not.toBeNull();
    }
    expect((await alleKategorien()).find(c => c.id === activeId)?.anzahl).toBe(2);
    expect((await alleKategorien()).find(c => c.id === inactiveId)).toBeUndefined();
  });

  it("keeps public products in the catalogue while withholding inactive category names and direct category filters", async () => {
    await piece("private-category-piece", { kategorie_id: inactiveId });
    const catalogue = await katalogProdukte({});
    expect(catalogue.items.map(p => p.slug)).toEqual(["private-category-piece"]);
    expect(catalogue.items[0].kategorie_name).toBeNull();
    const detail = await oeffentlichesProduktBySlug("private-category-piece");
    expect(detail?.kategorie_name).toBeNull();
    expect(detail?.kategorie_slug).toBeNull();
    expect(detail?.kategorie_id).toBeNull();
    expect((await katalogProdukte({ kategorie: "private-category" })).gesamt).toBe(0);
    expect((await katalogProdukte({ kategorie_id: inactiveId })).gesamt).toBe(0);
  });

  it("keeps public brand and landing products while withholding their inactive category labels", async () => {
    const brand = await getTestPool()!.query(
      "INSERT INTO sebo.brands (name, slug) VALUES ('Discovery brand', 'discovery-brand') RETURNING id",
    );
    await piece("private-brand-piece", { kategorie_id: inactiveId, brand_id: brand.rows[0].id });
    await piece("active-brand-piece", { brand_id: brand.rows[0].id });
    const byBrand = await brandProdukte(brand.rows[0].id);
    expect(byBrand.map(p => p.slug).sort()).toEqual(["active-brand-piece", "private-brand-piece"]);
    expect.soft(byBrand.find(p => p.slug === "private-brand-piece")?.kategorie_name).toBeNull();
    expect(byBrand.find(p => p.slug === "active-brand-piece")?.kategorie_name).toBe("Public category");
    const landing = await landingProdukteBySlugs(["private-brand-piece", "active-brand-piece"]);
    expect(landing.map(p => p.slug)).toEqual(["private-brand-piece", "active-brand-piece"]);
    expect(landing[0].kategorie_name).toBeNull();
    expect(landing[1].kategorie_name).toBe("Public category");
  });
});
