import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { Kategorie } from "@/types/produkt";

const categories = [
  { id: 1, name: "Populated category", slug: "populated", aktiv: true, anzahl: 2 },
  { id: 2, name: "Empty category", slug: "empty", aktiv: true, anzahl: 0 },
] as Kategorie[];

vi.mock("@/lib/db/kategorien", () => ({ alleKategorien: async () => categories }));
vi.mock("@/lib/db/produkte-public", () => ({ katalogProdukte: async () => ({ items: [], gesamt: 0, seite: 1, seiten: 0 }) }));
vi.mock("@/lib/db/feature-flags", () => ({ isFeatureEnabled: async () => true }));
vi.mock("@/lib/db/marketing-strings", () => ({ getMarketingStrings: async () => ({}) }));
vi.mock("@/lib/auth/config", () => ({ auth: async () => null }));
vi.mock("@/components/produkte/produkt-grid", () => ({ ProduktGrid: () => null }));
vi.mock("@/components/push/push-subscribe-customer", () => ({ PushSubscribeCustomer: () => null }));
vi.mock("@/app/(public)/katalog/sort-select", () => ({ SortSelect: () => null }));
vi.mock("@/components/layout/header", () => ({ Header: ({ kategorien }: { kategorien: Kategorie[] }) =>
  <nav>{kategorien.map(k => <a key={k.id} href={`/kategorien/${k.slug}`}>{k.name}</a>)}</nav> }));

import KatalogPage from "@/app/(public)/katalog/page";
import { generateMetadata } from "@/app/(public)/kategorien/[kategorie]/page";
import { SiteHeader } from "@/components/layout/site-header";

it("omits empty category filters in both catalogue layouts", async () => {
  const html = renderToStaticMarkup(await KatalogPage({ searchParams: Promise.resolve({}) }));
  expect(html.match(/Populated category/g)).toHaveLength(2);
  expect(html).not.toContain("Empty category");
});

it("withholds empty categories from the public header navigation", async () => {
  const html = renderToStaticMarkup(await SiteHeader());
  expect(html).toContain('/kategorien/populated');
  expect(html).not.toContain('/kategorien/empty');
});

it("keeps empty active category pages followable without indexing them", async () => {
  expect(await generateMetadata({ params: Promise.resolve({ kategorie: "empty" }) }))
    .toMatchObject({ title: "Empty category", robots: { index: false, follow: true } });
  expect((await generateMetadata({ params: Promise.resolve({ kategorie: "populated" }) })).robots)
    .not.toMatchObject({ index: false });
});
