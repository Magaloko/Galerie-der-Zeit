import { describe, it, expect, beforeEach, vi } from "vitest";

const queryMock = vi.fn();
vi.mock("../db/index", () => ({
  query: (...args: unknown[]) => queryMock(...args),
}));

import { ownedItemsFuerCustomer, ownedItemsAnzahl } from "../db/owned-items";

beforeEach(() => queryMock.mockReset());

describe("ownedItemsFuerCustomer", () => {
  it("filtert auf paid/fulfilled/completed und übergibt die customerId", async () => {
    queryMock.mockResolvedValue({ rows: [] });
    await ownedItemsFuerCustomer("cust-1");
    const sql = String(queryMock.mock.calls[0][0]);
    expect(sql).toMatch(/status\s+in\s*\(\s*'paid'\s*,\s*'fulfilled'\s*,\s*'completed'\s*\)/i);
    expect(queryMock.mock.calls[0][1]).toEqual(["cust-1"]);
  });

  it("mappt Rows auf OwnedItem", async () => {
    queryMock.mockResolvedValue({ rows: [{
      order_item_id: "oi1", produkt_id: "p1", produkt_name: "Ваза",
      produkt_slug: "vaza", produkt_bild_url: "/x.jpg", einzelpreis_cents: 1000,
      menge: 1, order_id: "o1", order_status: "paid", gekauft_am: "2026-01-01T00:00:00Z",
    }] });
    const r = await ownedItemsFuerCustomer("c");
    expect(r).toHaveLength(1);
    expect(r[0].produkt_name).toBe("Ваза");
    expect(r[0].produkt_slug).toBe("vaza");
  });

  it("leeres Ergebnis → []", async () => {
    queryMock.mockResolvedValue({ rows: [] });
    expect(await ownedItemsFuerCustomer("c")).toEqual([]);
  });
});

describe("ownedItemsAnzahl", () => {
  it("liefert die Anzahl", async () => {
    queryMock.mockResolvedValue({ rows: [{ anzahl: 3 }] });
    expect(await ownedItemsAnzahl("c")).toBe(3);
  });

  it("kein Row → 0", async () => {
    queryMock.mockResolvedValue({ rows: [] });
    expect(await ownedItemsAnzahl("c")).toBe(0);
  });
});
