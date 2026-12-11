import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import { ru } from "@/i18n/messages/ru";

const { load, mini, gallery, enabled, next } = vi.hoisted(() => ({ load: vi.fn(), mini: vi.fn(), gallery: vi.fn(), enabled: vi.fn(), next: vi.fn() }));
vi.mock("@/lib/db/produkte-public", () => ({ oeffentlichesProduktBySlug: load, aehnlicheProdukte: async () => [], naechstesOeffentlichesProdukt: next }));
vi.mock("@/lib/db/instagram-archive", () => ({ instagramPostsFuerProdukt: async () => [] }));
vi.mock("@/lib/db/kategorie-attribute", () => ({ attributeFuerKategorie: async () => [] }));
vi.mock("@/lib/db/feature-flags", () => ({ isFeatureEnabled: enabled }));
vi.mock("@/lib/db/kontakt-kanaele", () => ({ kontaktKanaeleLaden: async () => null, whatsappUrl: () => null, telegramUrl: () => null }));
vi.mock("@/lib/db/system-einstellungen", () => ({ systemEinstellungenLaden: async () => null }));
vi.mock("@/i18n", () => ({ getLocale: async () => "ru", getDictionary: async () => ({ t: ru, locale: "ru" }) }));
vi.mock("@/app/(telegram)/tg/auth-gate", () => ({ TelegramAuthGate: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("@/app/(telegram)/tg/product-theme", () => ({ ProductTheme: ({ children }: { children: React.ReactNode }) => <main>{children}</main> }));
vi.mock("@/app/(telegram)/tg/heart-toggle", () => ({ HeartToggle: () => null }));
vi.mock("@/app/(telegram)/tg/produkt/[slug]/product-client", () => ({ ProductMiniClient: (props: unknown) => { mini(props); return <div>PRIMARY_ACTION</div>; } }));
vi.mock("@/components/produkte/image-gallery", () => ({ ImageGallery: (props: unknown) => { gallery(props); return <div>GALLERY</div>; } }));
vi.mock("@/components/produkte/produkt-story", () => ({ ProduktStory: () => <div>LONG_STORY</div> }));
vi.mock("@/components/produkte/produkt-detail-sidebar", () => ({ ProduktDetailSidebar: () => null }));
vi.mock("@/components/produkte/product-view-tracker", () => ({ ProductViewTracker: () => null }));
vi.mock("@/components/produkte/add-to-cart-button", () => ({ AddToCartButton: () => <button>В корзину</button> }));
import TelegramProduct from "@/app/(telegram)/tg/produkt/[slug]/page";
import WebProduct from "@/app/(public)/katalog/[slug]/page";

const product = { id: "p1", slug: "watch", name: "Часы", preis: 750000, waehrung: "KZT", aktiv: true, b2c_mode: "visible", verkauft: false, lagerbestand: 1, kurzbeschreibung: "Описание", hauptbild_url: "/main.png", rueckbild_url: "/back.png", bilder: [{ id: "one", url: "/main.png" }, { id: "two", url: "/detail.png" }], zustand: "gut", material: "Золото", abmessungen: { breite: 2.8 }, inhalt_blocks: [{ type: "text" }], dateien: [], zertifikate: [] };
beforeEach(() => { vi.clearAllMocks(); load.mockResolvedValue(product); enabled.mockResolvedValue(true); next.mockResolvedValue(null); });

it("puts catalogue and next-product navigation before the gallery", async () => {
  next.mockResolvedValue({ slug: "pearl-necklace" });
  const html = renderToStaticMarkup(await TelegramProduct({ params: Promise.resolve({ slug: "watch" }) }));
  expect(html).toContain('aria-label="Навигация по коллекции"');
  expect(html).toContain('href="/tg/produkt/pearl-necklace"');
  expect(html).toContain("Следующий товар");
  expect(html.indexOf("В каталог")).toBeLessThan(html.indexOf("GALLERY"));
});

it("keeps the catalogue return when there is no next product", async () => {
  const html = renderToStaticMarkup(await TelegramProduct({ params: Promise.resolve({ slug: "watch" }) }));
  expect(html).toContain("В каталог");
  expect(html).not.toContain("Следующий товар");
});

it("places the Telegram action and delivery before story and keeps legacy plus gallery photos", async () => {
  const html = renderToStaticMarkup(await TelegramProduct({ params: Promise.resolve({ slug: "watch" }) }));
  expect(html.indexOf("PRIMARY_ACTION")).toBeLessThan(html.indexOf("LONG_STORY"));
  expect(html.indexOf("Доставка в Казахстан")).toBeLessThan(html.indexOf("LONG_STORY"));
  expect(html).toContain("Хорошее"); expect(html).toContain("2.8 см");
  expect(gallery.mock.calls[0][0].bilder.map((p: { url: string }) => p.url)).toEqual(["/main.png", "/detail.png", "/back.png"]);
  expect(gallery.mock.calls[0][0].compact).toBe(true);
});

it("passes inquiry-only mode without private price or variant pricing for Telegram teasers", async () => {
  load.mockResolvedValue({ ...product, b2c_mode: "teaser", variants: [{ id: "private", preis_cents: 75000000 }] });
  const html = renderToStaticMarkup(await TelegramProduct({ params: Promise.resolve({ slug: "watch" }) }));
  expect(html).toContain("Цена по запросу");
  expect(mini).toHaveBeenCalledWith(expect.objectContaining({ anfrageOnly: true, preisCents: 0, variants: [] }));
});

it("shows the web purchase action before the long description and provides delivery details", async () => {
  const html = renderToStaticMarkup(await WebProduct({ params: Promise.resolve({ slug: "watch" }) }));
  expect(html.indexOf("В корзину")).toBeGreaterThan(html.indexOf("GALLERY"));
  expect(html.indexOf("В корзину")).toBeLessThan(html.indexOf("LONG_STORY"));
  expect(html).toContain('href="/dostavka"');
});

it("hides price and offers find-similar CTA on web and Telegram when product is sold", async () => {
  load.mockResolvedValue({ ...product, verkauft: true, lagerbestand: 0 });
  const webHtml = renderToStaticMarkup(await WebProduct({ params: Promise.resolve({ slug: "watch" }) }));
  expect(webHtml).toContain("Продано");
  expect(webHtml).toContain("Найти такой же или похожий");
  expect(webHtml).toContain("intent=find_similar");
  expect(webHtml).not.toContain("750 000");
  expect(webHtml).not.toContain("750000");

  const tgHtml = renderToStaticMarkup(await TelegramProduct({ params: Promise.resolve({ slug: "watch" }) }));
  expect(tgHtml).toContain("Продано");
  expect(tgHtml).toContain("Найти такой же или похожий");
  expect(tgHtml).toContain("intent=find_similar");
  expect(tgHtml).not.toContain("750 000");
  expect(tgHtml).not.toContain("750000");
  expect(mini).toHaveBeenCalledWith(expect.objectContaining({ verkauft: true, preisCents: 0, variants: [] }));
});
