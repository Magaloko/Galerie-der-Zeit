import { describe, expect, it } from "vitest";
import { stripePaidEffectsRequired, stripePaidSessionDecision } from "../checkout/stripe-webhook";

const order = { total_cents: 12_345, waehrung: "KZT" };
const paid = {
  payment_status: "paid",
  payment_intent: "pi_ok",
  amount_total: 12_345,
  currency: "kzt",
};

describe("stripePaidSessionDecision", () => {
  it("lässt asynchron noch unbezahlte Sessions pending", () => {
    expect(stripePaidSessionDecision({ ...paid, payment_status: "unpaid" }, order).kind)
      .toBe("awaiting");
  });

  it("fordert bei Betrag, Währung oder fehlendem Payment-Intent Reconciliation", () => {
    expect(stripePaidSessionDecision({ ...paid, amount_total: 12_344 }, order).kind).toBe("reconcile");
    expect(stripePaidSessionDecision({ ...paid, currency: "eur" }, order).kind).toBe("reconcile");
    expect(stripePaidSessionDecision({ ...paid, payment_intent: null }, order).kind).toBe("reconcile");
  });

  it("resumiert Paid-Effekte auch nach einem Crash hinter dem CAS", () => {
    expect(stripePaidEffectsRequired("transitioned")).toBe(true);
    expect(stripePaidEffectsRequired("already-paid")).toBe(true);
    expect(stripePaidEffectsRequired("advanced")).toBe(false);
  });

  it("erlaubt Paid nur bei vollständig übereinstimmender Session", () => {
    expect(stripePaidSessionDecision(paid, order)).toEqual({
      kind: "mark_paid",
      paymentIntent: "pi_ok",
    });
  });
});
