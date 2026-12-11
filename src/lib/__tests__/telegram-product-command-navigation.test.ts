import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ query: vi.fn(), send: vi.fn() }));
vi.mock("@/lib/db", () => ({ query: m.query }));
vi.mock("@/lib/telegram/client", () => ({ sendMessage: m.send }));
vi.mock("@/lib/db/dashboard-v2", () => ({ umsatzTrend: vi.fn() }));
vi.mock("@/lib/telegram/admin-reports", () => ({}));
vi.mock("@/lib/telegram/rich-messages", () => ({}));
vi.mock("@/lib/site-url", () => ({ getSiteUrl: () => "https://example.test" }));
import { handleAdminCommand } from "@/lib/telegram/admin-commands";
const product = { id: "p1", name: "Ваза", artikel_code: "V-0001", preis: 120, waehrung: "EUR", lagerbestand: 1, aktiv: false };
beforeEach(() => { vi.resetAllMocks(); m.query.mockResolvedValue({ rows: [product] }); m.send.mockResolvedValue({}); });
it("offers native edit buttons for each draft and all drafts", async () => {
  await handleAdminCommand("/draft", { botToken: "test", chatId: 1 });
  expect(m.send.mock.calls[0][3].reply_markup.inline_keyboard).toEqual([
    [{ text: "✏️ Ваза", web_app: { url: "https://example.test/tg/admin/produkte/p1" } }],
    [{ text: "Все черновики", web_app: { url: "https://example.test/tg/admin/produkte?status=entwurf" } }],
  ]);
});
it("preserves edits while directing publication to review without publishing via SQL", async () => {
  await handleAdminCommand("/edit V-0001 price=120 currency=EUR publish", { botToken: "test", chatId: 1 });
  expect(m.query.mock.calls[0][0]).not.toContain("aktiv = true");
  expect(m.query.mock.calls[0][1]).toEqual([120, "EUR", "V-0001"]);
  expect(m.send.mock.calls[0][3].reply_markup.inline_keyboard[0][0].web_app.url).toBe("https://example.test/tg/admin/produkte/p1");
});
