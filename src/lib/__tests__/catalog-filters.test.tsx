// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const routerPush = vi.fn();
const katalogProdukteMock = vi.fn();
const katalogFilterFacettenMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: routerPush }),
}));

vi.mock("@/lib/db/produkte-public", () => ({
  katalogProdukte: (...args: unknown[]) => katalogProdukteMock(...args),
  katalogFilterFacetten: (...args: unknown[]) => katalogFilterFacettenMock(...args),
}));

vi.mock("@/lib/db/kategorien", () => ({
  alleKategorien: async () => [
    { id: 1, name: "Фарфор", slug: "farfor", anzahl: 12 },
  ],
}));

vi.mock("@/lib/db/feature-flags", () => ({
  isFeatureEnabled: async () => true,
}));

vi.mock("@/components/produkte/produkt-grid", () => ({
  ProduktGrid: () => <div data-testid="produkt-grid" />,
}));

vi.mock("@/components/push/push-subscribe-customer", () => ({
  PushSubscribeCustomer: () => null,
}));

import { PriceFilter } from "@/components/catalog/price-filter";
import { MobileFilterDrawer } from "@/components/catalog/mobile-filter-drawer";
import KatalogPage from "@/app/(public)/katalog/page";

afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  katalogProdukteMock.mockResolvedValue({
    items: [],
    gesamt: 3,
    seite: 1,
    limit: 24,
    seiten: 1,
  });
  katalogFilterFacettenMock.mockResolvedValue({
    standorte: [
      { value: "almaty", count: 2 },
      { value: "austria", count: 1 },
    ],
    eras: [{ value: "1960-е", count: 2 }],
    materialien: [{ value: "Фарфор", count: 3 }],
  });
});

describe("PriceFilter", () => {
  it("submits normalized min/max price preserving base query and swapping inverted bounds", () => {
    const onApply = vi.fn();
    render(
      <PriceFilter
        baseQuery={{ kategorie: "farfor", standort: "almaty" }}
        onApply={onApply}
      />,
    );

    fireEvent.change(screen.getByPlaceholderText("От"), { target: { value: "50000" } });
    fireEvent.change(screen.getByPlaceholderText("До"), { target: { value: "10000" } });
    fireEvent.click(screen.getByRole("button", { name: "Применить" }));

    expect(onApply).toHaveBeenCalledTimes(1);
    expect(routerPush).toHaveBeenCalledWith(
      "/katalog?kategorie=farfor&standort=almaty&seite=1&min_preis=10000&max_preis=50000",
    );
  });
});

describe("MobileFilterDrawer", () => {
  it("opens, renders filter content, and closes via Escape", () => {
    render(
      <MobileFilterDrawer activeCount={2} label="Фильтры">
        <p>Содержимое фильтров</p>
      </MobileFilterDrawer>,
    );

    const trigger = screen.getByRole("button", { name: /Фильтры/i });
    expect(trigger.textContent).toContain("2");

    fireEvent.click(trigger);
    expect(screen.getByRole("dialog", { name: "Фильтры" })).toBeTruthy();
    expect(screen.getByText("Содержимое фильтров")).toBeTruthy();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Фильтры" })).toBeNull();
  });
});

describe("KatalogPage filters & chips", () => {
  it("passes standort, era, material, and price params and renders human-readable chips", async () => {
    render(
      await KatalogPage({
        searchParams: Promise.resolve({
          standort: "almaty",
          era: "1960-е",
          material: "Фарфор",
          zustand: "sehr_gut",
          min_preis: "15000",
          max_preis: "90000",
        }),
      }),
    );

    expect(katalogProdukteMock).toHaveBeenCalledWith(
      expect.objectContaining({
        standort: "almaty",
        era: "1960-е",
        material: "Фарфор",
        zustand: "sehr_gut",
        min_preis: 15000,
        max_preis: 90000,
      }),
    );

    // Human-readable Zustand chip instead of raw enum "sehr_gut"
    expect(screen.queryByText("sehr_gut")).toBeNull();
    expect(screen.getByRole("link", { name: /^Превосходное ×$/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: /^В Алматы ×$/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: /^Эпоха: 1960-е ×$/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: /^Материал: Фарфор ×$/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Цена:/ })).toBeTruthy();
  });

  it("ignores invalid standort and non-numeric price query params", async () => {
    render(
      await KatalogPage({
        searchParams: Promise.resolve({
          standort: "mars",
          min_preis: "abc",
          max_preis: "-50",
        }),
      }),
    );

    expect(katalogProdukteMock).toHaveBeenCalledWith(
      expect.objectContaining({
        standort: undefined,
        min_preis: undefined,
        max_preis: undefined,
      }),
    );
  });
});
