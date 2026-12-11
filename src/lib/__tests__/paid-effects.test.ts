import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  orderById: vi.fn(),
  coupon: vi.fn(),
  redeem: vi.fn(),
  credit: vi.fn(),
  settings: vi.fn(),
  points: vi.fn(),
  email: vi.fn(),
  paymentStatus: vi.fn(),
  reserveEffect: vi.fn(),
  completeEffect: vi.fn(),
  failEffect: vi.fn(),
  notify: vi.fn(),
}));

vi.mock("../db/orders", () => ({ orderById: mocks.orderById }));
vi.mock("../db/coupons", () => ({ couponNutzungVerbuchen: mocks.coupon }));
vi.mock("../db/loyalty", () => ({
  loyaltyPunkteEinloesen: mocks.redeem,
  loyaltyPunkteGutschreiben: mocks.credit,
  loyaltySettingsLaden: mocks.settings,
  loyaltyPunkteFuerBetrag: mocks.points,
}));
vi.mock("../email", () => ({ sendEmailStrict: mocks.email }));
vi.mock("../notifications/customer-telegram", () => ({ notifyOrderPaidStrict: mocks.notify }));
vi.mock("../db/order-payment", () => ({ orderSetPaymentStatus: mocks.paymentStatus }));
vi.mock("../db/paid-effects", () => ({
  paidEffectReserve: mocks.reserveEffect,
  paidEffectComplete: mocks.completeEffect,
  paidEffectFail: mocks.failEffect,
}));

import { orderPaidFinalisieren } from "../payment/paid-effects";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.settings.mockResolvedValue({});
  mocks.points.mockReturnValue(25);
  mocks.reserveEffect.mockImplementation(async (_orderId: string, effectType: string) => `lease-${effectType}`);
  mocks.completeEffect.mockResolvedValue(undefined);
  mocks.failEffect.mockResolvedValue(undefined);
  mocks.orderById.mockResolvedValue({
    id: "order-1",
    status: "paid",
    order_number: 42,
    customer_id: "customer-1",
    customer_email: "kunde@example.com",
    customer_name: "Kunde",
    coupon_id: "coupon-1",
    rabatt_cents: 500,
    pending_loyalty_points: 100,
    loyalty_discount_cents: 1000,
    subtotal_cents: 10000,
    total_cents: 8500,
    tax_total_cents: 0,
    waehrung: "KZT",
    items: [],
  });
});

describe("orderPaidFinalisieren", () => {
  it("finalisiert Coupon, Loyalty-Einlösung, Gutschrift und Mail providerneutral", async () => {
    await orderPaidFinalisieren("order-1");

    expect(mocks.coupon).toHaveBeenCalledWith(expect.objectContaining({ order_id: "order-1" }));
    expect(mocks.redeem).toHaveBeenCalledWith(expect.objectContaining({ orderId: "order-1", points: 100 }));
    expect(mocks.credit).toHaveBeenCalledWith(expect.objectContaining({ orderId: "order-1", points: 25 }));
    expect(mocks.email).toHaveBeenCalledWith(expect.objectContaining({
      to: [{ email: "kunde@example.com", name: "Kunde" }],
      tags: ["bestellung-bestaetigt"],
    }));
    expect(mocks.reserveEffect).toHaveBeenCalledTimes(5);
    expect(mocks.completeEffect).toHaveBeenCalledTimes(5);
    expect(mocks.completeEffect).toHaveBeenCalledWith("order-1", "email", "lease-email");
  });

  it("wirft Loyalty-Fehler für einen dauerhaften Retry weiter", async () => {
    mocks.redeem.mockRejectedValueOnce(new Error("loyalty down"));
    await expect(orderPaidFinalisieren("order-1")).rejects.toThrow("loyalty down");
    expect(mocks.email).not.toHaveBeenCalled();
  });

  it("markiert einen Telegram-Sendefehler retrybar statt completed", async () => {
    mocks.notify.mockRejectedValueOnce(new Error("telegram down"));
    await expect(orderPaidFinalisieren("order-1")).rejects.toThrow("telegram down");
    expect(mocks.failEffect).toHaveBeenCalledWith(
      "order-1",
      "notification",
      "lease-notification",
      expect.objectContaining({ message: "telegram down" }),
    );
    expect(mocks.completeEffect).not.toHaveBeenCalledWith(
      "order-1",
      "notification",
      "lease-notification",
    );
    expect(mocks.email).not.toHaveBeenCalled();
  });
});
