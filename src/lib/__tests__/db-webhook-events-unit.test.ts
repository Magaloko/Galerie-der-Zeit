import { beforeEach, describe, expect, it, vi } from "vitest";

const queryMock = vi.fn();
vi.mock("../db/index", () => ({
  query: (...args: unknown[]) => queryMock(...args),
}));

import { webhookEventAntwortStatus, webhookEventMarkProcessed, webhookEventRelease, webhookEventReserveOnce } from "../db/webhook-events";

beforeEach(() => queryMock.mockReset());

describe("webhookEventAntwortStatus", () => {
  it("quittiert nur processed dauerhaft und lässt processing retryen", () => {
    expect(webhookEventAntwortStatus(true)).toBe(200);
    expect(webhookEventAntwortStatus(false)).toBe(503);
  });
});

describe("webhookEventMarkProcessed", () => {
  it("wirft, wenn kein reserviertes Ledger-Event finalisiert wurde", async () => {
    queryMock.mockResolvedValue({ rowCount: 0, rows: [] });
    await expect(webhookEventMarkProcessed("stripe", "evt_missing")).rejects.toThrow("nicht finalisiert");
  });

  it("akzeptiert exakt eine finalisierte Ledger-Zeile", async () => {
    queryMock.mockResolvedValue({ rowCount: 1, rows: [{ event_id: "evt_ok" }] });
    await expect(webhookEventMarkProcessed("stripe", "evt_ok")).resolves.toBeUndefined();
  });
});

describe("webhookEventReserveOnce", () => {
  it("reserviert atomar ohne ein laufendes Event zu reclaimen", async () => {
    queryMock.mockResolvedValue({ rowCount: 1, rows: [{ provider: "telegram" }] });

    await expect(webhookEventReserveOnce("telegram", "update:1", "admin_photo", {})).resolves.toBe(true);
    const sql = String(queryMock.mock.calls[0][0]);
    expect(sql).toMatch(/on conflict[\s\S]*do nothing/i);
    expect(sql).not.toMatch(/do update/i);
  });

  it("überspringt einen bereits reservierten Retry", async () => {
    queryMock.mockResolvedValue({ rowCount: 0, rows: [] });
    await expect(webhookEventReserveOnce("telegram", "update:1", "admin_photo", {})).resolves.toBe(false);
  });

  it("gibt einen fehlgeschlagenen processing-Slot für den Retry frei", async () => {
    queryMock.mockResolvedValue({ rowCount: 1, rows: [] });
    await webhookEventRelease("telegram", "update:1");
    expect(String(queryMock.mock.calls[0][0])).toMatch(/delete[\s\S]*status = 'processing'/i);
  });
});
