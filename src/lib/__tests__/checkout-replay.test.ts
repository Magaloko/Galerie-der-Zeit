import { describe, expect, it } from "vitest";
import { checkoutReplayDecision } from "../checkout/replay";
import type { Order } from "@/types/commerce";

function order(overrides: Partial<Order> = {}): Order {
  return {
    id: "o1",
    order_number: 1,
    customer_id: null,
    customer_email: "gast@test.kz",
    customer_name: null,
    status: "pending",
    subtotal_cents: 100,
    rabatt_cents: 0,
    versand_cents: 0,
    tax_total_cents: 0,
    total_cents: 100,
    waehrung: "KZT",
    billing_address: { strasse: "", plz: "", ort: "", land: "KZ" },
    shipping_address: { strasse: "", plz: "", ort: "", land: "KZ" },
    versandart: null,
    coupon_id: null,
    coupon_code_snapshot: null,
    customer_type_snapshot: "b2c",
    reverse_charge: false,
    ust_id_snapshot: null,
    stripe_session_id: null,
    stripe_payment_intent: null,
    bezahlt_am: null,
    versendet_am: null,
    tracking_nummer: null,
    tracking_url: null,
    storniert_am: null,
    storniert_grund: null,
    interne_notiz: null,
    kunden_notiz: null,
    erstellt_am: "2026-07-14T12:00:00.000Z",
    aktualisiert_am: "2026-07-14T12:00:00.000Z",
    ...overrides,
  };
}

const NOW = new Date("2026-07-14T12:05:00.000Z").getTime();

describe("checkoutReplayDecision", () => {
  it("führt eine pending Picker-Order zum Zahlungswähler zurück", () => {
    expect(checkoutReplayDecision(order(), true, NOW)).toBe("picker");
  });

  it("führt bezahlte oder abgeschlossene Orders zur Erfolgsseite", () => {
    expect(checkoutReplayDecision(order({ status: "paid" }), true, NOW)).toBe("success");
    expect(checkoutReplayDecision(order({ status: "completed" }), false, NOW)).toBe("success");
  });

  it("fordert für stornierte oder refundierte Orders einen neuen Versuch", () => {
    expect(checkoutReplayDecision(order({ status: "cancelled" }), true, NOW)).toBe("retry");
    expect(checkoutReplayDecision(order({ status: "refunded" }), false, NOW)).toBe("retry");
  });

  it("replayed eine vorhandene Stripe-Session", () => {
    expect(checkoutReplayDecision(order({ stripe_session_id: "cs_1" }), false, NOW)).toBe("stripe");
  });

  it("storniert einen Direct-Provider-Versuch niemals allein wegen seines Alters", () => {
    const fresh = order({ erstellt_am: "2026-07-14T12:04:30.000Z" });
    const stale = order({ erstellt_am: "2026-07-14T12:00:00.000Z" });
    expect(checkoutReplayDecision(fresh, false, NOW)).toBe("processing");
    expect(checkoutReplayDecision(stale, false, NOW)).toBe("processing");
  });
});
