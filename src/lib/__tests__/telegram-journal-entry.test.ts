import { describe, expect, it, vi, beforeEach } from "vitest";
import { parseJournalStart } from "@/lib/telegram/navigation";

const queryMock = vi.fn();
vi.mock("@/lib/db", () => ({
  query: (...args: unknown[]) => queryMock(...args),
}));

import { productStartDestination } from "@/lib/telegram/product-entry";

describe("parseJournalStart", () => {
  it("parses root journal aliases", () => {
    expect(parseJournalStart("journal")).toEqual({});
    expect(parseJournalStart("zhurnal")).toEqual({});
    expect(parseJournalStart("  JOURNAL  ")).toEqual({});
  });

  it("parses short and long slug deep links", () => {
    expect(parseJournalStart("j_test-serebra-i-kamney")).toEqual({
      slug: "test-serebra-i-kamney",
    });
    expect(parseJournalStart("journal_rynki-evropy")).toEqual({
      slug: "rynki-evropy",
    });
  });

  it("parses uuid deep links", () => {
    const uuid = "eacc8658-4685-4efa-a0b6-decece958a53";
    expect(parseJournalStart(`j_${uuid}`)).toEqual({ id: uuid });
    expect(parseJournalStart(`journal_${uuid}`)).toEqual({ id: uuid });
  });

  it("rejects unrelated or unsafe parameters", () => {
    expect(parseJournalStart("")).toBeNull();
    expect(parseJournalStart("item_123")).toBeNull();
    expect(parseJournalStart("j_../etc/passwd")).toBeNull();
  });
});

describe("productStartDestination for journal", () => {
  beforeEach(() => {
    queryMock.mockReset();
  });

  it("routes root journal param without DB lookup", async () => {
    await expect(productStartDestination("journal")).resolves.toBe("/tg/journal");
    expect(queryMock).not.toHaveBeenCalled();
  });

  it("routes published article by slug", async () => {
    queryMock.mockResolvedValueOnce({ rows: [{ slug: "test-serebra-i-kamney" }] });
    await expect(productStartDestination("j_test-serebra-i-kamney")).resolves.toBe(
      "/tg/journal/test-serebra-i-kamney",
    );
  });

  it("falls back to /tg/journal when slug is unpublished or missing", async () => {
    queryMock.mockResolvedValueOnce({ rows: [] });
    await expect(productStartDestination("j_missing-post")).resolves.toBe("/tg/journal");
  });
});
