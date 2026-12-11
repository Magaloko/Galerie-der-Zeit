import { describe, expect, it } from "vitest";
import { checkoutAttemptForPayload } from "../checkout/client-attempt";

describe("checkoutAttemptForPayload", () => {
  it("behält den Key für denselben Checkout-Payload", () => {
    const payload = { items: [{ produkt_id: "p1", menge: 1 }], picker: true };
    const first = checkoutAttemptForPayload(null, payload, () => "key-0001");
    const retry = checkoutAttemptForPayload(first, payload, () => "key-0002");
    expect(retry.key).toBe("key-0001");
  });

  it("wartet ohne serverseitig ausgestellten Key auf die Attempt-API", () => {
    const attempt = checkoutAttemptForPayload(
      null,
      { items: [{ produkt_id: "p1", menge: 1 }], picker: true },
    );
    expect(attempt.key).toBeNull();
  });

  it("erzeugt nach einer Warenkorbänderung einen neuen Key", () => {
    const first = checkoutAttemptForPayload(
      null,
      { items: [{ produkt_id: "p1", menge: 1 }], picker: true },
      () => "key-0001",
    );
    const changed = checkoutAttemptForPayload(
      first,
      { items: [{ produkt_id: "p1", menge: 2 }], picker: true },
      () => "key-0002",
    );
    expect(changed.key).toBe("key-0002");
  });
});
