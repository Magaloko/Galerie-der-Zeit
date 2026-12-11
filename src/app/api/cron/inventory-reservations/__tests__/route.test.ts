import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { expiryMock } = vi.hoisted(() => ({
  expiryMock: vi.fn(),
}));

vi.mock("@/lib/db/orders", () => ({
  inventoryReservationsAblaufen: expiryMock,
}));

import { GET } from "../route";

describe("GET /api/cron/inventory-reservations", () => {
  beforeEach(() => {
    process.env.CRON_SECRET = "test-cron-secret";
    expiryMock.mockReset();
  });

  afterEach(() => {
    delete process.env.CRON_SECRET;
  });

  it("verarbeitet autorisiert die begrenzte Expiry-Batchgröße", async () => {
    expiryMock.mockResolvedValue({
      candidates: 2,
      expired: 1,
      skipped: 1,
      failed: [],
    });
    const req = new NextRequest("http://localhost/api/cron/inventory-reservations?limit=999", {
      headers: { "x-cron-secret": "test-cron-secret" },
    });

    const response = await GET(req);

    expect(expiryMock).toHaveBeenCalledWith(200);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      candidates: 2,
      expired: 1,
      skipped: 1,
      failed: [],
    });
  });

  it("weist fehlende oder falsche Cron-Secrets ab, ohne den Service aufzurufen", async () => {
    for (const secret of [undefined, "falsch"]) {
      const req = new NextRequest("http://localhost/api/cron/inventory-reservations", {
        headers: secret ? { "x-cron-secret": secret } : {},
      });
      const response = await GET(req);
      expect(response.status).toBe(401);
    }
    expect(expiryMock).not.toHaveBeenCalled();
  });

  it("liefert bei gemeldeten Kandidatenfehlern HTTP 503", async () => {
    expiryMock.mockResolvedValue({
      candidates: 1,
      expired: 0,
      skipped: 0,
      failed: [{ orderId: "order-1", error: "DB-Fehler" }],
    });
    const req = new NextRequest("http://localhost/api/cron/inventory-reservations?limit=NaN", {
      headers: { "x-cron-secret": "test-cron-secret" },
    });

    const response = await GET(req);

    expect(expiryMock).toHaveBeenCalledWith(50);
    expect(response.status).toBe(503);
  });

  it("wandelt einen ungefangenen Servicefehler in HTTP 503 um", async () => {
    expiryMock.mockRejectedValue(new Error("connection lost"));
    const req = new NextRequest("http://localhost/api/cron/inventory-reservations", {
      headers: { "x-cron-secret": "test-cron-secret" },
    });

    const response = await GET(req);

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({ ok: false, error: "Expiry-Service fehlgeschlagen" });
  });
});
