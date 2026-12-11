// @vitest-environment jsdom
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ProductMiniClient } from "@/app/(telegram)/tg/produkt/[slug]/product-client";
import { CartClient } from "@/app/(telegram)/tg/cart/cart-client";

const { push, add, clear, fetchMock, state } = vi.hoisted(() => ({
  push: vi.fn(), add: vi.fn(), clear: vi.fn(), fetchMock: vi.fn(),
  state: { items: [] as Array<Record<string, unknown>> },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("next/link", () => ({ default: ({ href, ...props }: React.ComponentProps<"a">) => <a href={href} {...props} /> }));
vi.mock("next/image", () => ({ default: () => null }));
vi.mock("@/lib/cart", () => ({ useCart: (select: (s: unknown) => unknown) => select({ ...state, hinzufuegen: add, leeren: clear, entfernen: vi.fn() }) }));
vi.mock("@/hooks/use-cart-sync", () => ({ useCartSync: () => {} }));
vi.mock("@/app/(telegram)/tg/fx", () => ({ haptic: () => {}, confettiBurst: () => {} }));

const callbacks = new Set<() => void>();
const main = { setText: vi.fn(), show: vi.fn(), hide: vi.fn(), onClick: (cb: () => void) => callbacks.add(cb), offClick: (cb: () => void) => callbacks.delete(cb) };
const product = { produktId: "p1", slug: "watch", name: "Часы Cartier", bildUrl: null, preisCents: 75000000, lagerbestand: 1, verkauft: false, waehrung: "KZT" as const };
beforeEach(() => {
  vi.clearAllMocks(); callbacks.clear(); state.items = []; vi.useFakeTimers();
  Object.defineProperty(window, "Telegram", { configurable: true, value: { WebApp: { MainButton: main, version: "8.0" } } });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

it("shares visible and native add-to-cart guard and navigates only once", () => {
  render(<ProductMiniClient {...product} />);
  fireEvent.click(screen.getByRole("button", { name: /В корзину/ }));
  act(() => { callbacks.forEach(cb => cb()); });
  expect(add).toHaveBeenCalledTimes(1);
  expect(add).toHaveBeenCalledWith(expect.objectContaining({ produkt_id: "p1", einzelpreis_cents: 75000000 }));
  act(() => { vi.advanceTimersByTime(350); });
  expect(push).toHaveBeenCalledExactlyOnceWith("/tg/cart");
});

it.each([
  { reserviert: true, verkauft: false, lagerbestand: 1, label: "Зарезервировано" },
  { reserviert: false, verkauft: true, lagerbestand: 1, label: "Продано" },
  { reserviert: false, verkauft: false, lagerbestand: 0, label: "Нет в наличии" },
])("prevents product purchase in unavailable state $label", ({ label, ...status }) => {
  render(<ProductMiniClient {...product} {...status} />);
  expect(screen.getByRole("button", { name: label }).hasAttribute("disabled")).toBe(true);
  act(() => { callbacks.forEach(cb => cb()); });
  expect(add).not.toHaveBeenCalled();
});

it("uses an inquiry for teaser/showcase products and preserves product context", () => {
  render(<ProductMiniClient {...product} anfrageOnly />);
  fireEvent.click(screen.getByRole("button", { name: "Уточнить цену и заказать" }));
  expect(push).toHaveBeenCalledExactlyOnceWith("/tg/kontakt?produkt=p1&slug=watch&name=" + encodeURIComponent("Часы Cartier"));
  expect(add).not.toHaveBeenCalled();
  expect(main.setText).not.toHaveBeenCalledWith(expect.stringContaining("750"));
});

it("keeps the visible purchase action usable without native MainButton support", () => {
  Object.defineProperty(window, "Telegram", { configurable: true, value: undefined });
  render(<ProductMiniClient {...product} />);
  fireEvent.click(screen.getByRole("button", { name: /В корзину/ }));
  expect(add).toHaveBeenCalledTimes(1);
});

it("makes stale native product callbacks inert after unmount", () => {
  const view = render(<ProductMiniClient {...product} />);
  const old = [...callbacks][0];
  view.unmount();
  old();
  expect(add).not.toHaveBeenCalled();
  expect(push).not.toHaveBeenCalled();
});

function cart() {
  state.items = [{ produkt_id: "p1", name: "Часы Cartier", slug: "watch", menge: 1, einzelpreis_cents: 75000000, waehrung: "KZT" }];
  return render(<CartClient />);
}

it("shares native/visible checkout guard and preserves cart after invoice creation", async () => {
  let resolve!: (r: unknown) => void;
  fetchMock.mockReturnValue(new Promise(r => { resolve = r; }));
  cart();
  fireEvent.click(screen.getByRole("button", { name: /Перейти к оплате/ }));
  act(() => { callbacks.forEach(cb => cb()); });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock).toHaveBeenCalledWith("/api/telegram/checkout", expect.objectContaining({ method: "POST" }));
  await act(async () => { resolve({ ok: true }); });
  expect(clear).not.toHaveBeenCalled();
  expect(screen.getByRole("status").textContent).toContain("Счёт отправлен в Telegram");
});

it("shows checkout errors and allows an explicit retry", async () => {
  fetchMock.mockResolvedValueOnce({ ok: false, json: async () => ({ error: "Товар уже зарезервирован" }) })
    .mockResolvedValueOnce({ ok: true });
  cart();
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: /Перейти к оплате/ })); });
  expect(screen.getByRole("alert").textContent).toContain("Товар уже зарезервирован");
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: /Перейти к оплате/ })); });
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(clear).not.toHaveBeenCalled();
});

it("does not create an invoice for mixed currencies", () => {
  state.items = [
    { produkt_id: "p1", name: "A", menge: 1, einzelpreis_cents: 1000, waehrung: "KZT" },
    { produkt_id: "p2", name: "B", menge: 1, einzelpreis_cents: 1000, waehrung: "EUR" },
  ];
  render(<CartClient />);
  fireEvent.click(screen.getByRole("button", { name: /Перейти к оплате/ }));
  expect(fetchMock).not.toHaveBeenCalled();
  expect(screen.getByRole("alert").textContent).toContain("разных валютах");
});

it("shows successful checkout without relying on the optional Telegram haptic API", async () => {
  Object.defineProperty(window, "Telegram", { configurable: true, value: undefined });
  fetchMock.mockResolvedValue({ ok: true });
  cart();
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: /Перейти к оплате/ })); });
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByRole("status").textContent).toContain("Счёт отправлен в Telegram");
});
