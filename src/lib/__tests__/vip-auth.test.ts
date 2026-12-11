import { beforeEach, describe, expect, it, vi } from "vitest";

const sessionMock = vi.fn();
const queryMock = vi.fn();
vi.mock("../telegram/webapp-session", () => ({ getWebAppSession: () => sessionMock() }));
vi.mock("../db/index", () => ({ query: (...args: unknown[]) => queryMock(...args) }));

import { requireVipAdmin, requireVipCustomer } from "../vip/auth";

beforeEach(() => { sessionMock.mockReset(); queryMock.mockReset(); });

describe("VIP identity gates", () => {
  it("rejects admin without a current active Telegram binding", async () => {
    sessionMock.mockResolvedValue({ role: "admin", subjectId: "admin-1", tgId: 42 });
    queryMock.mockResolvedValue({ rows: [] });
    expect(await requireVipAdmin()).toBeNull();
    expect(queryMock.mock.calls[0][1]).toEqual(["admin-1", 42]);
    expect(String(queryMock.mock.calls[0][0])).toMatch(/aktiv\s*=\s*true/i);
    expect(String(queryMock.mock.calls[0][0])).toMatch(/telegram_chat_id\s*=\s*\$2/i);
  });

  it("rejects customer sessions without tgId before querying", async () => {
    sessionMock.mockResolvedValue({ role: "customer", subjectId: "customer-1" });
    expect(await requireVipCustomer()).toBeNull();
    expect(queryMock).not.toHaveBeenCalled();
  });

  it("rejects foreign Telegram bindings and revoked membership", async () => {
    sessionMock.mockResolvedValue({ role: "customer", subjectId: "customer-1", tgId: 42 });
    queryMock.mockResolvedValue({ rows: [] });
    expect(await requireVipCustomer()).toBeNull();
    expect(queryMock.mock.calls[0][1]).toEqual(["customer-1", 42]);
    const sql = String(queryMock.mock.calls[0][0]);
    expect(sql).toMatch(/telegram_chat_id\s*=\s*\$2/i);
    expect(sql).toMatch(/revoked_at\s+is\s+null/i);
  });

  it("fails closed on database errors", async () => {
    sessionMock.mockResolvedValue({ role: "customer", subjectId: "customer-1", tgId: 42 });
    queryMock.mockRejectedValue(new Error("db down"));
    expect(await requireVipCustomer()).toBeNull();
    sessionMock.mockResolvedValue({ role: "admin", subjectId: "admin-1", tgId: 42 });
    expect(await requireVipAdmin()).toBeNull();
  });

  it("returns only the current authorized identity", async () => {
    sessionMock.mockResolvedValue({ role: "customer", subjectId: "customer-1", tgId: 42 });
    queryMock.mockResolvedValue({ rows: [{ id: "customer-1" }] });
    expect(await requireVipCustomer()).toEqual({ id: "customer-1", tgId: 42 });
  });
});
