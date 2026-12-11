import { beforeEach, describe, expect, it, vi } from "vitest";

const queryMock = vi.fn();
vi.mock("../db/index", () => ({
  query: (...args: unknown[]) => queryMock(...args),
}));

import {
  sourcingCandidateAnlegen,
  sourcingCandidatesListe,
  sourcingStatusSetzen,
} from "../db/sourcing";

beforeEach(() => queryMock.mockReset());

describe("sourcingCandidatesListe", () => {
  it("lädt mit einem Query neueste Candidates zuerst", async () => {
    queryMock.mockResolvedValue({ rows: [] });
    expect(await sourcingCandidatesListe()).toEqual([]);
    expect(queryMock).toHaveBeenCalledTimes(1);
    expect(String(queryMock.mock.calls[0][0])).toMatch(/order by\s+sc\.erstellt_am\s+desc/i);
  });
});
describe("sourcingCandidateAnlegen", () => {
  it("schreibt alle Werte parametrisiert inklusive Kurs-Snapshots", async () => {
    queryMock.mockResolvedValue({ rows: [{ id: "candidate-1" }] });
    await sourcingCandidateAnlegen({
      source_platform: "vinted",
      source_url: "https://www.vinted.at/items/123",
      titel: "Service",
      kategorie_id: null,
      asking_price: 100,
      asking_currency: "EUR",
      asking_rate_to_kzt: 540,
      shipping_cost: 10,
      shipping_currency: "EUR",
      shipping_rate_to_kzt: 540,
      estimated_sale_price: 100_000,
      sale_currency: "KZT",
      sale_rate_to_kzt: 1,
      status: "candidate",
      notizen: null,
      erstellt_von: "user-1",
    });
    expect(queryMock).toHaveBeenCalledTimes(1);
    expect(String(queryMock.mock.calls[0][0])).toContain("$1");
    expect(queryMock.mock.calls[0][1]).toContain("https://www.vinted.at/items/123");
    expect(queryMock.mock.calls[0][1]).toContain(540);
  });
});

describe("sourcingStatusSetzen", () => {
  it("aktualisiert Status und ID parametrisiert", async () => {
    queryMock.mockResolvedValue({ rows: [], rowCount: 1 });
    await sourcingStatusSetzen("candidate-1", "buy_now");
    expect(queryMock.mock.calls[0][1]).toEqual(["candidate-1", "buy_now"]);
  });
});
