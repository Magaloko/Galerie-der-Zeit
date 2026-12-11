// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TelegramCatalogClient } from "@/app/(telegram)/tg/catalog-client";
import { Header } from "@/components/layout/header";
import { ru } from "@/i18n/messages/ru";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), usePathname: () => "/katalog" }));
vi.mock("next/link", () => ({ default: ({ href, ...props }: React.ComponentProps<"a">) => <a href={href} {...props} /> }));
vi.mock("@/app/(telegram)/tg/heart-toggle", () => ({ HeartToggle: () => null }));
vi.mock("@/app/(telegram)/tg/catalog-theme", () => ({ useCatalogTheme: () => "light", CatalogThemeSwitcher: () => null }));
vi.mock("@/hooks/use-wunschliste", () => ({ useWunschliste: () => ({ ids: [] }) }));
vi.mock("@/components/layout/cart-badge", () => ({ CartBadge: () => null }));
vi.mock("@/components/layout/mobile-drawer", () => ({ MobileDrawer: () => null }));

const props = {
  produkte: [], gesamt: 0, kategorien: [{ slug: "uhren", name: "Часы", anzahl: 1 }], neuheiten: [],
  suche: "", aktiveKategorie: "", sortierung: "neu", minPreis: null, maxPreis: null,
  preisRange: { min: 0, max: 100 }, eras: [], aktiveEra: "", aktiverZustand: "",
  materialien: [], aktivesMaterial: "", nurReduziert: false, waehrung: "KZT" as const,
};
beforeEach(() => { vi.clearAllMocks(); vi.useFakeTimers(); window.history.replaceState({}, "", "/katalog?available=1"); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

it("retains availability through Telegram category selection and debounced search", () => {
  render(<TelegramCatalogClient {...props} nurVerfuegbar />);
  fireEvent.click(screen.getByRole("button", { name: /Часы/ }));
  expect(push).toHaveBeenLastCalledWith("/tg?kat=uhren&available=1");
  fireEvent.change(screen.getByPlaceholderText("Поиск по каталогу…"), { target: { value: "Cartier" } });
  act(() => { vi.advanceTimersByTime(350); });
  expect(push).toHaveBeenLastCalledWith("/tg?q=Cartier&available=1");
});

it("clears Telegram filters while remaining in the available section", () => {
  render(<TelegramCatalogClient {...props} nurVerfuegbar aktiveKategorie="uhren" suche="Cartier" ansicht="grid" />);
  fireEvent.click(screen.getByRole("button", { name: "Сбросить фильтры" }));
  expect(push).toHaveBeenLastCalledWith("/tg?available=1");
});

it("keeps ordinary Telegram catalogue navigation unchanged", () => {
  render(<TelegramCatalogClient {...props} />);
  expect(screen.queryByRole("link", { name: /Из Instagram/i })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Часы/ }));
  expect(push).toHaveBeenLastCalledWith("/tg?kat=uhren");
});
it('does not let an older search timer undo a newly selected category', () => {
  render(<TelegramCatalogClient {...props} nurVerfuegbar />);
  fireEvent.change(screen.getByPlaceholderText('Поиск по каталогу…'), { target: { value: 'Cartier' } });
  fireEvent.click(screen.getByRole('button', { name: /Часы/ }));
  expect(push).toHaveBeenLastCalledWith('/tg?q=Cartier&kat=uhren&available=1');
  act(() => { vi.advanceTimersByTime(350); });
  expect(push).toHaveBeenCalledTimes(1);
});

it.each([true, false])("preserves website search availability only inside that section (%s)", available => {
  window.history.replaceState({}, "", available ? "/katalog?available=1" : "/katalog");
  render(<Header t={ru} locale="ru" kaufenAktiv={false} />);
  fireEvent.click(screen.getAllByRole("button", { name: ru.nav.suche })[0]);
  const input = screen.getByPlaceholderText(ru.nav.suche_placeholder);
  fireEvent.change(input, { target: { value: "Cartier" } });
  fireEvent.submit(input.closest("form")!);
  expect(push).toHaveBeenLastCalledWith(available ? "/katalog?suche=Cartier&available=1" : "/katalog?suche=Cartier");
});
