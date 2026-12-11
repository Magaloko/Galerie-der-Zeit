import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import TgOrderDetail from "@/app/(telegram)/tg/orders/[id]/page";
import TgOrders from "@/app/(telegram)/tg/orders/page";
import OrderNotFound from "@/app/(telegram)/tg/orders/[id]/not-found";
import ProductNotFound from "@/app/(telegram)/tg/produkt/[slug]/not-found";

const mocks = vi.hoisted(() => ({ session: vi.fn(), order: vi.fn() }));
vi.mock("@/lib/telegram/webapp-session", () => ({ getWebAppSession: mocks.session }));
vi.mock("@/lib/db/orders", () => ({ orderById: mocks.order, ordersFuerCustomerVorschau: vi.fn() }));
vi.mock("@/lib/db/customers", () => ({ customerById: vi.fn() }));
vi.mock("@/app/(telegram)/tg/auth-gate", () => ({
  TelegramAuthGate: ({ children }: { children: React.ReactNode }) => children,
}));

const orderId = "12345678-1234-1234-1234-123456789abc";
const params = { params: Promise.resolve({ id: orderId }) };

beforeEach(() => {
  mocks.session.mockReset();
  mocks.order.mockReset();
});

it("offers the Mini App profile on both guest order entry points", async () => {
  mocks.session.mockResolvedValue(null);
  const list = renderToStaticMarkup(await TgOrders());
  const detail = renderToStaticMarkup(await TgOrderDetail(params));
  for (const html of [list, detail]) {
    expect(html).toContain('href="/tg/profil"');
    expect(html).toContain("Мой профиль");
  }
  expect(mocks.order).not.toHaveBeenCalled();
});

it("checks a valid order against the authenticated customer and hides absent or foreign orders", async () => {
  mocks.session.mockResolvedValue({ customerId: "customer" });
  mocks.order.mockResolvedValueOnce(null).mockResolvedValueOnce({ customer_id: "another-customer" });
  await expect(TgOrderDetail(params)).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
  await expect(TgOrderDetail(params)).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
  expect(mocks.order).toHaveBeenCalledWith(orderId, { customerId: "customer" });
  expect(renderToStaticMarkup(<OrderNotFound />)).toContain('href="/tg/orders"');
});

it("renders an owned order and keeps the back link inside Telegram", async () => {
  mocks.session.mockResolvedValue({ customerId: "customer" });
  mocks.order.mockResolvedValue({
    customer_id: "customer", order_number: 42, status: "paid", waehrung: "KZT",
    erstellt_am: "2026-01-01", subtotal_cents: 50000, tax_total_cents: 0, total_cents: 50000,
  });
  const html = renderToStaticMarkup(await TgOrderDetail(params));
  expect(html).toContain("GDT-42");
  expect(html).toContain('href="/tg/orders"');
  expect(html).not.toContain('href="/tg/profil"');
});

it("rejects malformed order links before looking up order data and keeps a catalog path for missing products", async () => {
  await expect(TgOrderDetail({ params: Promise.resolve({ id: "bad-id" }) })).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
  expect(mocks.order).not.toHaveBeenCalled();
  expect(renderToStaticMarkup(<ProductNotFound />)).toContain('href="/tg"');
});
