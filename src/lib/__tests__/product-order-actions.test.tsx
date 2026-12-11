import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
vi.mock("@/components/produkte/add-to-cart-button", () => ({ AddToCartButton: () => <button>В корзину</button> }));
import { ProductOrderActions } from "@/components/produkte/product-order-actions";

const product = { id: "p1", slug: "watch", name: "Часы Cartier", preis: 750000, waehrung: "KZT" as const, hauptbildUrl: null, lagerbestand: 1, verkauft: false };
it("offers cart for an available shop product", () => {
  const html = renderToStaticMarkup(<ProductOrderActions produkt={product} kaufenAktiv />);
  expect(html).toContain("В корзину");
  expect(html).toContain("не резервирует");
});
it.each([{ kaufenAktiv: false, b2c_mode: "visible" as const }, { kaufenAktiv: true, b2c_mode: "teaser" as const }])("uses a contextual request for inquiry-only products %j", ({ kaufenAktiv, b2c_mode }) => {
  const html = renderToStaticMarkup(<ProductOrderActions produkt={{ ...product, b2c_mode }} kaufenAktiv={kaufenAktiv} />);
  expect(html).not.toContain("В корзину");
  expect(html).toContain("Уточнить цену и заказать");
  expect(html).toContain("produkt=p1");
  expect(html).toContain("intent=reserve");
  expect(new URL(html.match(/href="([^"]+)"/)![1].replaceAll("&amp;", "&"), "https://shop.test").searchParams.get("name")).toBe(product.name);
  expect(html).not.toContain("750000");
});
it.each([{ reserviert: true }, { verkauft: true }, { lagerbestand: 0 }])("withholds order actions for unavailable products %j", status => {
  const html = renderToStaticMarkup(<ProductOrderActions produkt={{ ...product, ...status }} kaufenAktiv />);
  expect(html).not.toContain("В корзину");
  expect(html).not.toContain("intent=reserve");
  expect(html).toContain("/dostupnye");
});
it("offers a find-similar request without price for sold products", () => {
  const html = renderToStaticMarkup(<ProductOrderActions produkt={{ ...product, verkauft: true }} kaufenAktiv />);
  expect(html).toContain("Продано");
  expect(html).toContain("Найти такой же или похожий");
  expect(html).toContain("intent=find_similar");
  expect(html).toContain("produkt=p1");
  expect(html).not.toContain("750000");
});
