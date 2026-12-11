// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { productSchema, storeSchema, websiteSchema } from "@/lib/seo/schemas";
import { __resetSiteUrlCache } from "@/lib/site-url";
afterEach(() => { vi.unstubAllEnvs(); __resetSiteUrlCache(); });

describe("truthful online storefront metadata", () => {
  it("does not publish a physical shop or a legacy template address", () => {
    const legacy = { address: { street: "Musterstraße 1", locality: "Алматы" }, email: "shop@example.test" };
    const shop = storeSchema(legacy);
    expect(shop["@type"]).toBe("OnlineStore");
    expect(shop).not.toHaveProperty("address");
    expect(shop).toHaveProperty("areaServed.name", "Казахстан");
    expect(shop.email).toBe(legacy.email);
  });

  it("declares only the language actually served on public URLs", () => {
    expect(websiteSchema().inLanguage).toEqual(["ru-KZ"]);
  });

  it("does not invent a manufacturer for an unbranded vintage item", () => {
    const item = productSchema({ id: "1", slug: "pendant", name: "Подвеска", images: [], price: 100000, currency: "KZT", inStock: true });
    expect(item).not.toHaveProperty("brand");
    expect(item.offers.seller.name).toBe("Galerie der Zeit");
    expect(item.offers.priceCurrency).toBe("KZT");
  });

  it("keeps a supplied manufacturer distinct from the seller", () => {
    const item = productSchema({ id: "2", slug: "watch", name: "Часы", brand: "Cartier", images: [], price: 750000, currency: "KZT", inStock: true });
    expect(item.brand?.name).toBe("Cartier");
    expect(item.offers.seller.name).toBe("Galerie der Zeit");
  });
});

it("uses the normalized canonical host for all structured-data URLs", () => {
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://shop.example.test/");
  vi.stubEnv("NEXTAUTH_URL", "https://auth.example.test");
  __resetSiteUrlCache();
  expect(storeSchema({}).url).toBe("https://shop.example.test");
  expect(websiteSchema().url).toBe("https://shop.example.test");
  expect(productSchema({ id: "3", slug: "pearl", name: "Жемчуг", images: [], price: 10, currency: "KZT", inStock: true }).offers.url).toBe("https://shop.example.test/katalog/pearl");
});
