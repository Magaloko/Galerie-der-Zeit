import { beforeEach, describe, expect, it, vi } from "vitest";

const queryMock = vi.fn();
const transactionMock = vi.fn();
vi.mock("../db/index", () => ({
  query: (...args: unknown[]) => queryMock(...args),
  withTransaction: (callback: unknown) => transactionMock(callback),
}));

import { listVisibleVipPreviews, setVipMembership } from "../db/vip";

beforeEach(() => { queryMock.mockReset(); transactionMock.mockReset(); });

describe("VIP public feed", () => {
  it("returns only public fields, ordered image IDs and customer interest", async () => {
    queryMock.mockResolvedValue({ rows: [{ id: "p1", title: "Title", description: "Text", vip_price_amount: "100.00", vip_price_currency: "KZT", image_ids: ["i1"], interested: true, source_url: "secret", interne_notiz: "secret" }] });
    const result = await listVisibleVipPreviews("customer-1");
    expect(result).toEqual([{ id: "p1", title: "Title", description: "Text", vipPriceAmount: "100.00", vipPriceCurrency: "KZT", imageIds: ["i1"], interested: true }]);
    expect(JSON.stringify(result)).not.toMatch(/source_url|source_platform|asking_price|interne_notiz|secret/);
    const sql = String(queryMock.mock.calls[0][0]);
    expect(sql).not.toMatch(/select\s+\*/i);
    expect(sql).toMatch(/status\s*=\s*'visible'/i);
    expect(sql).toMatch(/rejected.*purchased.*received/i);
    expect(queryMock.mock.calls[0][1]).toEqual(["customer-1"]);
  });

  it("fails closed when the database is unavailable", async () => {
    queryMock.mockRejectedValue(new Error("db down"));
    expect(await listVisibleVipPreviews("customer-1")).toEqual([]);
  });
});

describe("VIP membership writes", () => {
  it("refuses a customer without a Telegram binding before any membership write", async () => {
    const client = { query: vi.fn().mockResolvedValue({ rows: [] }) };
    transactionMock.mockImplementation((callback) => callback(client));
    await expect(setVipMembership("admin-1", "customer-1", true)).rejects.toThrow();
    expect(client.query).toHaveBeenCalledTimes(1);
  });

  it("upserts active membership after checking the target binding", async () => {
    const client = { query: vi.fn().mockResolvedValueOnce({ rows: [{ id: "customer-1" }] }).mockResolvedValue({ rows: [] }) };
    transactionMock.mockImplementation((callback) => callback(client));
    await setVipMembership("admin-1", "customer-1", true);
    expect(client.query).toHaveBeenCalledTimes(2);
    expect(String(client.query.mock.calls[1][0])).toMatch(/on conflict\s*\(customer_id\)/i);
    expect(client.query.mock.calls[1][1]).toEqual(["customer-1", "admin-1"]);
  });

  it("revokes without creating a membership", async () => {
    const client = { query: vi.fn().mockResolvedValueOnce({ rows: [{ id: "customer-1" }] }).mockResolvedValue({ rows: [] }) };
    transactionMock.mockImplementation((callback) => callback(client));
    await setVipMembership("admin-1", "customer-1", false);
    expect(String(client.query.mock.calls[1][0])).toMatch(/update\s+sebo\.vip_memberships/i);
    expect(String(client.query.mock.calls[1][0])).toMatch(/revoked_at\s*=\s*now\(\)/i);
  });
});
