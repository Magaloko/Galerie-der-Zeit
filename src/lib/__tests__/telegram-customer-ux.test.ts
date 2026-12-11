import { describe, expect, it, vi } from "vitest";
import { TELEGRAM_BOT_COMMANDS, publicHelpText, linkedHelpText } from "@/lib/telegram/bot-menu";
import { buildAdminMainMenu } from "@/lib/telegram/admin-bot-menu";
import { neuheitenRichMessage, ordersRichMessage } from "@/lib/telegram/rich-messages";
import type { ProduktListItem } from "@/types/produkt";

vi.mock("@/lib/telegram/client", () => ({ sendMessage: vi.fn(), sendRichMessage: vi.fn() }));

const site = "https://galerie.example";

describe("customer help", () => {
  it("keeps the global command list customer-facing", () => {
    expect(TELEGRAM_BOT_COMMANDS.map(c => c.command)).not.toEqual(expect.arrayContaining(["report"]));
    expect(TELEGRAM_BOT_COMMANDS.some(c => /админ/i.test(c.description))).toBe(false);
    expect(TELEGRAM_BOT_COMMANDS.map(c => c.command)).toEqual(expect.arrayContaining(["menu", "neu", "kontakt"]));
    expect(TELEGRAM_BOT_COMMANDS.map(c => c.command)).not.toContain("orders");
  });
  it.each([publicHelpText, linkedHelpText])("explains discovery, catalogue search, human advice and home without jargon", help => {
    const text = help(site);
    expect(text).toContain("/neu");
    expect(text).toContain("/shop");
    expect(text).toContain("/menu");
    expect(text).toContain("поиск");
    expect(text).toContain("куратору");
    expect(text).not.toMatch(/Mini-App|\bAI\b|(?<![А-Яа-я])ИИ(?![А-Яа-я])|каждую среду/i);
  });
});

describe("customer result navigation", () => {
  const items = Array.from({ length: 8 }, (_, n) => ({ name: `Ваза <${n}>`, slug: `vase-${n}`, preis: 15000, waehrung: "KZT", reserviert: n === 0 })) as ProduktListItem[];
  it.each([{ arrivals: [] as ProduktListItem[] }, { arrivals: items }])("offers home and curator after arrivals", ({ arrivals }) => {
    const message = neuheitenRichMessage(arrivals, site);
    expect(message.reply_markup?.inline_keyboard.flat()).toEqual(expect.arrayContaining([
      expect.objectContaining({ callback_data: "menu" }),
      expect.objectContaining({ callback_data: "contact" }),
    ]));
  });
  it("aligns compact arrival text with the six actionable products", () => {
    const message = neuheitenRichMessage(items, site);
    expect(message.html).toContain("Ваза &lt;0&gt;");
    expect(message.html).not.toContain("Ваза &lt;6&gt;");
    expect(message.rich.html).not.toContain("Ваза &lt;6&gt;");
    expect(message.html).toContain("бронь");
    expect(message.html).toContain("фото");
    expect(message.reply_markup?.inline_keyboard.flat().filter(b => "web_app" in b && b.web_app.url.includes("/produkt/"))).toHaveLength(6);
  });
  it("keeps showcase labels when buying is disabled", () => {
    for (const arrivals of [[], items]) {
      const message = neuheitenRichMessage(arrivals, site, false);
      expect(JSON.stringify(message.reply_markup)).toContain("витрин");
      expect(JSON.stringify(message.reply_markup)).not.toContain("магазин");
    }
  });
  it("makes order details clickable instead of requiring command syntax", () => {
    const message = ordersRichMessage({ orders: [{ id: "order-id", order_number: 42, status: "paid", total_cents: 1500000, waehrung: "KZT", erstellt_am: "2026-01-01" }], statusLabel: { paid: "Оплачено" }, siteBase: site });
    expect(message.reply_markup?.inline_keyboard.flat()).toEqual(expect.arrayContaining([
      expect.objectContaining({ web_app: { url: `${site}/tg/orders/order-id` } }),
      expect.objectContaining({ web_app: { url: `${site}/tg/profil` } }),
      expect.objectContaining({ callback_data: "menu" }),
      expect.objectContaining({ callback_data: "contact" }),
    ]));
    expect(message.html).not.toContain("Твои");
  });
});

it("uses Russian labels while retaining the established VIP name", () => {
  const menu = buildAdminMainMenu(site);
  expect(menu.inline_keyboard.flat().map(b => b.text).join(" ").replace(/\bVIP\b/g, "")).not.toMatch(/[A-Za-zÄÖÜäöü]/);
  expect(menu.inline_keyboard.flat()).toEqual(expect.arrayContaining([expect.objectContaining({ callback_data: "drafts" })]));
});
