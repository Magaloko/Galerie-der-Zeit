// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { mkdirSync, writeFileSync } from "node:fs";

const { aktionsItems, aktivitaetsFeed } = vi.hoisted(() => ({
  aktionsItems: vi.fn(),
  aktivitaetsFeed: vi.fn(),
}));

vi.mock("@/lib/db/dashboard-v2", () => ({
  aktionsItems,
  aktivitaetsFeed,
}));

import { TodayFeed } from "@/components/dashboard/today-feed";

describe("TodayFeed Telegram navigation", () => {
  afterEach(cleanup);
  beforeEach(() => {
    aktionsItems.mockResolvedValue([
      { schluessel: "orders", label: "Заказы", count: 2, urgency: "warn", href: "/admin/bestellungen?status=paid" },
      { schluessel: "b2b", label: "B2B", count: 1, urgency: "info", href: "/admin/b2b" },
      { schluessel: "kontakt", label: "Сообщения", count: 1, urgency: "info", href: "/admin/kontakt" },
      { schluessel: "leads", label: "Лиды", count: 1, urgency: "info", href: "/admin/leads" },
      { schluessel: "stock", label: "Товары", count: 3, urgency: "critical", href: "/admin/produkte" },
      { schluessel: "tasks", label: "Задачи", count: 2, urgency: "warn", href: "/admin/crm/tasks" },
    ]);
    aktivitaetsFeed.mockResolvedValue([
      { typ: "order_created", zeitstempel: new Date().toISOString(), titel: "Заказ", href: "/admin/bestellungen/order-1" },
      { typ: "customer_registered", zeitstempel: new Date().toISOString(), titel: "Клиент", href: "/admin/kunden/customer-1" },
      { typ: "product_added", zeitstempel: new Date().toISOString(), titel: "Товар", href: "/admin/produkte/product-1" },
    ]);
  });

  it("keeps every dashboard link inside the Telegram admin area", async () => {
    render(await TodayFeed({ navigationContext: "telegram" } as never));

    expect(screen.getByRole("link", { name: /Заказы/ }).getAttribute("href")).toBe("/tg/admin/orders?status=paid");
    expect(screen.queryByRole("link", { name: /B2B/ })).toBeNull();
    expect(screen.getByRole("link", { name: /Открыть задачи/ }).getAttribute("href")).toBe("/tg/admin/tasks");
    expect(screen.getByRole("link", { name: /Ответить на сообщения/ }).getAttribute("href")).toBe("/tg/admin/inbox");
    expect(screen.getByRole("link", { name: /Ответить на обращения/ }).getAttribute("href")).toBe("/tg/admin/inbox");
    expect(screen.getByRole("link", { name: /Товары/ }).getAttribute("href")).toBe("/tg/admin/produkte");
    expect(screen.getByRole("link", { name: /^Заказ / }).getAttribute("href")).toBe("/tg/admin/orders");
    expect(screen.getByRole("link", { name: /^Клиент / }).getAttribute("href")).toBe("/tg/admin/kunden/customer-1");
    expect(screen.getByRole("link", { name: /^Товар / }).getAttribute("href")).toBe("/tg/admin/produkte/product-1");
  });

  it("uses readable Telegram section headings and preserves complete activity titles", async () => {
    aktivitaetsFeed.mockResolvedValue([{ typ: "product_added", zeitstempel: new Date().toISOString(), titel: "Товар добавлен: Черновик · Ваза с длинным названием", href: "/admin/produkte/product-1", cents: 100 }]);
    const page = await TodayFeed({ navigationContext: "telegram" });
    if (process.env.GDT_UI_FIXTURE === "1") {
      mkdirSync(".vitest", { recursive: true });
      writeFileSync(".vitest/admin-today.html", renderToStaticMarkup(page));
    }
    render(page);
    expect(screen.getByRole("heading", { name: "Что сделать сегодня" }).tagName).toBe("H2");
    expect(screen.getByRole("heading", { name: "Активность" }).tagName).toBe("H2");
    expect(screen.getByText("Черновик · Ваза с длинным названием").classList.contains("truncate")).toBe(false);
  });

  it("turns the screenshot rows into actions without redundant single-unit inventory", async () => {
    aktionsItems.mockResolvedValue([
      {schluessel:"stock-critical",label:"44 товаров последний экземпляр",count:44,urgency:"critical",href:"/admin/produkte"},
      {schluessel:"orders-pending",label:"2 заказов ждут оплаты",count:2,urgency:"info",href:"/admin/bestellungen?status=pending"},
      {schluessel:"kontakt",label:"1 сообщение с сайта",count:1,urgency:"info",href:"/admin/kontakt"},
      {schluessel:"leads",label:"2 непрочитанных лидов",count:2,urgency:"info",href:"/admin/leads"},
    ]);
    aktivitaetsFeed.mockResolvedValue([{typ:"product_added",titel:"Товар добавлен: Черновик · 24 сент., 14:16",detail:"category-uuid",cents:100,zeitstempel:new Date().toISOString(),href:"/admin/produkte/draft-1"}]);
    const page = await TodayFeed({navigationContext:"telegram"});
    if (process.env.GDT_UI_FIXTURE === "1") {
      mkdirSync(".vitest", {recursive:true});
      writeFileSync(".vitest/admin-today.html",renderToStaticMarkup(page));
    }
    const {container}=render(page);
    expect(screen.getByRole("link",{name:/Проверить оплату/}).getAttribute("href")).toBe("/tg/admin/orders?status=pending");
    expect(screen.getByRole("link",{name:/Ответить на обращения/})).toBeTruthy();
    expect(screen.queryByText("По одному в наличии")).toBeNull();
    expect(screen.queryByLabelText("Информация о наличии")).toBeNull();
    expect(screen.queryByText(/непрочитанных лидов/)).toBeNull();
    expect(screen.queryByText(/₸/)).toBeNull();
    expect(screen.queryByText("category-uuid")).toBeNull();
    expect(screen.getByRole("link",{name:/Открыть карточку/})).toBeTruthy();
    expect(container.querySelector("ol > a")).toBeNull();
  });

  it.each(["stock-critical", "stock-low"])("shows compact status without verbose prompt for an inventory-only %s notice", async schluessel => {
    aktionsItems.mockResolvedValue([{schluessel,label:"Inventory notice",count:44,urgency:"warn",href:"/admin/produkte"}]);
    aktivitaetsFeed.mockResolvedValue([]);
    render(await TodayFeed({navigationContext:"telegram"}));
    expect(screen.getByText("Нет ожидающих действий")).toBeTruthy();
    expect(screen.queryByText(/Выберите действие/)).toBeNull();
    expect(screen.queryByText("Inventory notice")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("leaves the separate web dashboard unchanged", async () => {
    aktionsItems.mockResolvedValue([{schluessel:"stock-critical",label:"Web inventory notice",count:4,urgency:"critical",href:"/admin/produkte"}]);
    aktivitaetsFeed.mockResolvedValue([]);
    render(await TodayFeed());
    expect(screen.getByRole("link",{name:/Web inventory notice/}).getAttribute("href")).toBe("/admin/produkte");
  });
});
