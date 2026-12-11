// @vitest-environment jsdom
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { mkdirSync, writeFileSync } from "node:fs";
import { render, screen, cleanup, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
vi.mock("@/lib/telegram/webapp-session", () => ({ getWebAppSession: async () => ({ role: "admin", subjectId: "admin" }) }));
vi.mock("@/app/(telegram)/tg/auth-gate", () => ({ TelegramAuthGate: ({children}: {children: React.ReactNode}) => <>{children}</> }));
vi.mock("@/lib/db/dashboard-v2", () => ({ adminBadgeCounts: async () => ({ orders_pending: 2, leads_unread: 2, kontakt_neu: 1, crm_tasks_today: 3, b2b_pending: 0, auszahlungen_pending: 0 }) }));
vi.mock("@/lib/db/telegram-operations", () => ({
  telegramDailyRevenue: async () => [],
  telegramAdminTileCounts: async () => ({
    active_products: 10,
    draft_products: 5,
    ig_total: 9,
    ig_uncategorized: 0,
    vip_open: 0,
  }),
  EMPTY_TELEGRAM_TILE_COUNTS: {
    active_products: 0,
    draft_products: 0,
    ig_total: 0,
    ig_uncategorized: 0,
    vip_open: 0,
  },
}));
vi.mock("@/lib/db/operator-preferences", () => ({ getOperatorPreferences: async () => null }));
vi.mock("@/lib/db/operator-modules", () => ({ aktiveModulKeys: async () => [] }));
vi.mock("@/lib/db/operator-menu", () => ({ getOperatorMenuConfig: async () => null }));
vi.mock("@/components/dashboard/today-feed", () => ({ TodayFeed: () => <div id="today-fixture" /> }));
import Home from "@/app/(telegram)/tg/admin/page";
afterEach(cleanup);
it("offers product and reel creation side by side with live tile counts", async () => {
  const page=await Home();
  render(page);
  expect(screen.getByRole("link", {name: /Добавить товар/}).getAttribute("href")).toBe("/tg/admin/produkte/neu");
  expect(screen.getByRole("link", {name: /Добавить рилс/}).getAttribute("href")).toBe("/tg/admin/instagram?new=1");
  const daily = screen.getByRole("navigation", { name: "Ежедневная работа" });
  expect(daily.querySelectorAll("svg").length).toBe(8);
  const inboxBadge = within(within(daily).getByRole("link", { name: /Входящие/ })).getByText("3");
  expect(inboxBadge.getAttribute("data-urgent")).toBe("true");
  const draftsBadge = within(within(daily).getByRole("link", { name: /На проверку/ })).getByText("5");
  expect(draftsBadge.getAttribute("data-urgent")).toBe("true");
  const productsBadge = within(within(daily).getByRole("link", { name: /Товары/ })).getByText("10");
  expect(productsBadge.getAttribute("data-urgent")).toBe("false");
  const lentaBadge = within(within(daily).getByRole("link", { name: /Лента/ })).getByText("9");
  expect(lentaBadge.getAttribute("data-urgent")).toBe("false");
  if(process.env.GDT_UI_FIXTURE === "1") {
    mkdirSync(".vitest", {recursive:true});
    writeFileSync(".vitest/admin-home.html", renderToStaticMarkup(<div className="tg-admin">{page}</div>));
  }
});
it("keeps the compact overview before the rest of the admin navigation", async () => {
  const { container } = render(await Home());
  const main = screen.getByRole("main");
  expect(main.classList.contains("tg-admin-home")).toBe(true);
  expect(main.classList.contains("space-y-5")).toBe(false);
  expect(screen.queryByRole("navigation", { name: "От фото до публикации" })).toBeNull();
  const daily = screen.getByRole("navigation", { name: "Ежедневная работа" });
  expect(within(daily).getAllByRole("link").slice(0, 3).map(link => link.getAttribute("href"))).toEqual([
    "/tg/admin/inbox", "/tg/admin/orders", "/tg/admin/produkte",
  ]);
  screen.getByText("Показатели").click();
  expect(container.querySelectorAll('.tg-visual-kpi .tg-kpi-value').length).toBe(2);
  const chart = screen.getByRole("figure", { name: "Открытые дела" });
  expect(chart.classList.contains("tg-admin-card")).toBe(false);
  expect(within(chart).getAllByRole("link").length).toBe(4);
  expect(daily.compareDocumentPosition(chart) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});
