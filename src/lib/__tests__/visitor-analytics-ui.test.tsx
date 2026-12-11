import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
const { load } = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock("@/lib/db/visitor-analytics", () => ({ loadVisitorAnalytics: load }));
import { VisitorAnalytics } from "@/components/admin/visitor-analytics";

describe("visitor analytics presentation", () => {
  it("shows unavailable rather than zero when the database fails", async () => {
    load.mockRejectedValueOnce(new Error("database offline"));
    const html = renderToStaticMarkup(await VisitorAnalytics({ days: 7, telegram: true }));
    expect(html).toContain("временно недоступна");
    expect(html).not.toContain("Запуски бота</p>");
    expect(html).toContain("/tg/admin/statistik?days=90");
  });
  it("escapes contacts and paths while keeping bot starts separate", async () => {
    load.mockResolvedValueOnce({ totals: { views: 1, visitors: 1, sessions: 1, bot_starts: 2 }, daily: [], channels: [], sources: [], pages: [], recent: [{ id: "1", at: "2026-11-20T00:00:00Z", action: "page_viewed", path: "/<script>", channel: "telegram", name: "<Анна>", phone: null, username: "anna" }] });
    const html = renderToStaticMarkup(await VisitorAnalytics({}));
    expect(html).toContain("&lt;Анна&gt;");
    expect(html).toContain("/&lt;script&gt;");
    expect(html).toContain("Запуски бота");
    expect(html).toContain("отдельные события");
    expect(html).toContain("@anna");
  });
});
