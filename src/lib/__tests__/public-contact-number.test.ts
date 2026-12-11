import { beforeEach, expect, it, vi } from "vitest";

const query = vi.fn();
vi.mock("@/lib/db", () => ({ query }));

beforeEach(() => {
  vi.resetModules();
  query.mockReset();
});

it("uses the approved WhatsApp number while loading other channels", async () => {
  query.mockResolvedValue({ rows: [{ schluessel: "telegram_channel", wert: "gallery" }] });
  const { kontaktKanaeleLaden } = await import("@/lib/db/kontakt-kanaele");
  expect(await kontaktKanaeleLaden()).toMatchObject({ whatsapp_nummer: "436781228875", telegram_channel: "gallery" });
  expect(query.mock.calls[0][0]).not.toContain("'whatsapp_nummer'");
});

it("keeps the approved number when the database is unavailable", async () => {
  query.mockRejectedValue(new Error("unavailable"));
  const { kontaktKanaeleLaden } = await import("@/lib/db/kontakt-kanaele");
  expect((await kontaktKanaeleLaden()).whatsapp_nummer).toBe("436781228875");
});
