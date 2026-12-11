import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/cache/public-catalog", () => ({
  revalidatePublicCatalogCache: vi.fn(() => {
    throw new Error("cache unavailable");
  }),
}));

import { orderErstellungNachCommit } from "../db/orders";

describe("orderErstellungNachCommit", () => {
  it("lässt Cache-Fehler nach erfolgreichem DB-Commit nicht in den Checkout zurückwerfen", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(() => orderErstellungNachCommit({ id: "order-1", customer_id: null })).not.toThrow();
    expect(warn).toHaveBeenCalledWith("[order-cache-revalidate]", expect.any(Error));
    warn.mockRestore();
  });
});
