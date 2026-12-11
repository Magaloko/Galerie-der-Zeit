// @vitest-environment jsdom
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";

const spies = vi.hoisted(() => ({
  products: vi.fn(), categories: vi.fn(), sort: vi.fn(), client: vi.fn(),
  news: vi.fn(), instagram: vi.fn(), entry: vi.fn(), redirect: vi.fn(),
}));
vi.mock("@/lib/db/produkte-public", () => ({
  katalogProdukte: spies.products, neuheitenProdukte: spies.news,
  katalogFilterFacetten: async () => ({ standorte: [], eras: [], materialien: [] }),
  preisRange: async () => ({ min: 0, max: 100 }), eraFacets: async () => [], materialFacets: async () => [],
}));
vi.mock("@/lib/db/kategorien", () => ({ alleKategorien: spies.categories }));
vi.mock("@/lib/db/instagram-archive", () => ({ instagramPostsPublic: spies.instagram }));
vi.mock("@/lib/db/feature-flags", () => ({ isFeatureEnabled: async () => true }));
vi.mock("@/components/produkte/produkt-grid", () => ({ ProduktGrid: () => null }));
vi.mock("@/components/push/push-subscribe-customer", () => ({ PushSubscribeCustomer: () => null }));
vi.mock("@/app/(public)/katalog/sort-select", () => ({ SortSelect: (props: unknown) => { spies.sort(props); return null; } }));
vi.mock("@/app/(telegram)/tg/auth-gate", () => ({ TelegramAuthGate: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("@/app/(telegram)/tg/catalog-client", () => ({ TelegramCatalogClient: (props: unknown) => { spies.client(props); return null; } }));

vi.mock('@/lib/telegram/product-entry',()=>({productStartDestination:spies.entry}));
vi.mock('next/navigation',()=>({redirect:spies.redirect,useRouter:()=>({push:vi.fn()})}));
import KatalogPage from "@/app/(public)/katalog/page";
import TelegramPage from "@/app/(telegram)/tg/page";

beforeEach(() => {
  vi.clearAllMocks();
  spies.entry.mockResolvedValue(null);
  spies.redirect.mockImplementation(()=>{throw new Error('redirected')});
  spies.products.mockResolvedValue({ items: [], gesamt: 30, seite: 1, seiten: 2 });
  spies.categories.mockResolvedValue([{ id: 1, name: "Часы", slug: "uhren", aktiv: true, anzahl: 2 }]);
  spies.news.mockResolvedValue([]);
  spies.instagram.mockResolvedValue([]);
});

it("keeps website category, pagination, reset and sort within available products", async () => {
  const html = renderToStaticMarkup(await KatalogPage({ searchParams: Promise.resolve({ available: "1", suche: "Cartier" }) }));
  const doc = new DOMParser().parseFromString(html, "text/html");
  expect(doc.querySelector("h1")?.textContent).toBe("Доступные");
  expect(spies.products).toHaveBeenCalledWith(expect.objectContaining({ nur_verfuegbar: true, suche: "Cartier" }));
  expect(spies.categories).toHaveBeenCalledWith(true);
  expect(spies.sort).toHaveBeenCalledWith(expect.objectContaining({ baseQuery: expect.objectContaining({ available: "1", suche: "Cartier" }) }));
  const hrefs = Array.from(doc.querySelectorAll("a")).map(a => a.getAttribute("href")!);
  expect(hrefs).toContain("/katalog?available=1");
  expect(hrefs.some(h => h.includes("kategorie=uhren") && h.includes("available=1"))).toBe(true);
  expect(hrefs.some(h => h.includes("seite=2") && h.includes("available=1"))).toBe(true);
});

it("preserves the original website catalogue without the availability flag", async () => {
  renderToStaticMarkup(await KatalogPage({ searchParams: Promise.resolve({}) }));
  expect(spies.products.mock.calls[0][0]).not.toHaveProperty("nur_verfuegbar");
  expect(spies.categories).toHaveBeenCalledWith();
  expect(spies.sort.mock.calls[0][0].baseQuery).not.toHaveProperty("available");
});

it("loads Telegram available products and matching categories without unrelated strips", async () => {
  renderToStaticMarkup(await TelegramPage({ searchParams: Promise.resolve({ available: "1", kat: "uhren" }) }));
  expect(spies.products).toHaveBeenCalledWith(expect.objectContaining({ nur_verfuegbar: true, kategorie: "uhren" }));
  expect(spies.categories).toHaveBeenCalledWith(true);
  expect(spies.news).not.toHaveBeenCalled();
  expect(spies.instagram).not.toHaveBeenCalled();
  expect(spies.client).toHaveBeenCalledWith(expect.objectContaining({ nurVerfuegbar: true, aktiveKategorie: "uhren", neuheiten: [] }));
});

it("keeps Telegram new arrivals without loading Instagram highlights", async () => {
  renderToStaticMarkup(await TelegramPage({ searchParams: Promise.resolve({}) }));
  expect(spies.products.mock.calls[0][0]).not.toHaveProperty("nur_verfuegbar");
  expect(spies.categories).toHaveBeenCalledWith();
  expect(spies.news).toHaveBeenCalled();
  expect(spies.instagram).not.toHaveBeenCalled();
  expect(spies.client).toHaveBeenCalledWith(expect.objectContaining({ nurVerfuegbar: false }));
});

it('routes Telegram main-app product starts before rendering the catalogue',async()=>{
 spies.entry.mockResolvedValue('/tg/produkt/exact-product');
 await expect(TelegramPage({searchParams:Promise.resolve({tgWebAppStartParam:'item_11111111-1111-4111-8111-111111111111'})})).rejects.toThrow('redirected');
 expect(spies.redirect).toHaveBeenCalledWith('/tg/produkt/exact-product');expect(spies.products).not.toHaveBeenCalled();
});
it('keeps unavailable start entries on the catalogue',async()=>{
 await TelegramPage({searchParams:Promise.resolve({tgWebAppStartParam:'item_missing'})});
 expect(spies.redirect).not.toHaveBeenCalled();expect(spies.products).toHaveBeenCalled();
});
