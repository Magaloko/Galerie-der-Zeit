import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const m = vi.hoisted(() => ({ yesterday: vi.fn(), report: vi.fn(), notify: vi.fn() }));
vi.mock("@/lib/db/visitor-analytics", () => ({ loadYesterdayVisitorStats: m.yesterday, loadVisitorAnalytics: m.report }));
vi.mock("@/lib/db/dashboard-v2", () => ({ adminBadgeCounts: async () => ({}), umsatzTrend: async () => null }));
vi.mock("@/lib/notifications/admin-telegram", () => ({ notifyAdminsTelegram: m.notify }));
vi.mock("@/lib/auth/cron-guard", () => ({ cronGuard: () => null }));
vi.mock("@/lib/site-url", () => ({ getSiteUrl: () => "https://example.test" }));
import { GET } from "@/app/api/cron/morning-digest/route";
import { loadTelegramAdminReport } from "@/lib/telegram/admin-reports";

describe("visitor notifications", () => {
  beforeEach(() => { vi.clearAllMocks(); m.notify.mockResolvedValue({ sent: 1 }); });
  it("adds yesterday's visitors and separate bot starts to the morning digest", async () => {
    m.yesterday.mockResolvedValue({ views: 12, visitors: 5, sessions: 7, bot_starts: 3 });
    const response = await GET(new NextRequest("https://example.test/api/cron/morning-digest"));
    expect(response.status).toBe(200);
    expect(m.notify.mock.calls[0][0]).toContain("Вчера (Алматы): 12 просмотров · 5 посетителей · 3 запусков бота (отдельно)");
    expect(m.notify.mock.calls[0][1].category).toBe("digest");
  });
  it("reports unavailable metrics without inventing zero visits", async () => {
    m.yesterday.mockRejectedValue(new Error("offline"));
    await GET(new NextRequest("https://example.test/api/cron/morning-digest"));
    expect(m.notify.mock.calls[0][0]).toContain("Статистика посещений временно недоступна");
    expect(m.notify.mock.calls[0][0]).not.toContain("0 просмотров");
    m.report.mockRejectedValue(new Error("offline"));
    expect((await loadTelegramAdminReport("visits")).html).toContain("временно недоступна");
  });
  it("returns visits totals and a statistics Mini App link", async () => {
    m.report.mockResolvedValue({ totals: { views: 12, visitors: 5, sessions: 7, bot_starts: 3 } });
    const report = await loadTelegramAdminReport("visits");
    expect(report.html).toContain("Просмотры: <b>12</b>");
    expect(report.html).toContain("Запуски бота (отдельно): 3");
    expect(report.keyboard.inline_keyboard[0][0]).toMatchObject({ web_app: { url: "https://example.test/tg/admin/statistik" } });
  });
});
