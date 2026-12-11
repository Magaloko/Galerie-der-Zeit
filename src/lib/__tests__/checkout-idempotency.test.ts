import { describe, expect, it } from "vitest";
import {
  checkoutRequestHash,
  issueCheckoutIdempotencyKey,
  isCheckoutGuestId,
  stripeCheckoutIdempotencyKey,
  verifyCheckoutIdempotencyKey,
} from "../checkout/idempotency";
import { parseCheckoutCurrency } from "../checkout/currency";

const SECRET = "test-secret-that-is-long-enough-for-hmac";
const UUID = "550e8400-e29b-41d4-a716-446655440000";

describe("Checkout HTTP Idempotenz", () => {
  it("stellt einen signierten, an den Besitzer gebundenen Key aus", () => {
    const token = issueCheckoutIdempotencyKey("guest:browser-a", SECRET, () => UUID);
    expect(verifyCheckoutIdempotencyKey(token, "guest:browser-a", SECRET)).toBe(UUID);
  });

  it("weist denselben Token aus einer anderen Gast-Sitzung zurück", () => {
    const token = issueCheckoutIdempotencyKey("guest:browser-a", SECRET, () => UUID);
    expect(verifyCheckoutIdempotencyKey(token, "guest:browser-b", SECRET)).toBeNull();
  });

  it("weist frei gewählte und manipulierte Tokens zurück", () => {
    const token = issueCheckoutIdempotencyKey("customer:c1", SECRET, () => UUID);
    expect(verifyCheckoutIdempotencyKey("checkout-frei-gewaehlt", "customer:c1", SECRET)).toBeNull();
    expect(verifyCheckoutIdempotencyKey(`${token.slice(0, -1)}x`, "customer:c1", SECRET)).toBeNull();
  });

  it("erkennt nur UUID-v4-Werte als gültige Gast-Browser-ID", () => {
    expect(isCheckoutGuestId(UUID)).toBe(true);
    expect(isCheckoutGuestId("beschädigt")).toBe(false);
    expect(isCheckoutGuestId(null)).toBe(false);
  });

  it("bindet Provider-Idempotenz an die konkrete Order", () => {
    expect(stripeCheckoutIdempotencyKey("order-a")).toBe("checkout-order:order-a");
    expect(stripeCheckoutIdempotencyKey("order-a")).not.toBe(stripeCheckoutIdempotencyKey("order-b"));
  });

  it("bildet für semantisch gleiche Objekte unabhängig von Key-Reihenfolge denselben Hash", () => {
    const a = { picker: true, items: [{ produkt_id: "p1", menge: 1 }], subject: "customer:c1" };
    const b = { subject: "customer:c1", items: [{ menge: 1, produkt_id: "p1" }], picker: true };
    expect(checkoutRequestHash(a)).toBe(checkoutRequestHash(b));
  });

  it("bildet für einen veränderten Warenkorb einen anderen Hash", () => {
    const a = { picker: true, items: [{ produkt_id: "p1", menge: 1 }] };
    const b = { picker: true, items: [{ produkt_id: "p1", menge: 2 }] };
    expect(checkoutRequestHash(a)).not.toBe(checkoutRequestHash(b));
  });
});

describe("Checkout-Währung", () => {
  it.each(["KZT", "EUR", "USD", "RUB"] as const)("akzeptiert %s", currency => {
    expect(parseCheckoutCurrency(currency)).toBe(currency);
  });

  it.each(["GBP", "kzt", "", null, undefined])("weist %s fail-closed zurück", currency => {
    expect(parseCheckoutCurrency(currency)).toBeNull();
  });
});
