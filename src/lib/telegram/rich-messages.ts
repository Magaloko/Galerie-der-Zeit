import { formatPreis, type Currency } from "@/lib/utils/preis";
import { escapeHtml } from "@/lib/utils/escape-html";
import {
  sendMessage,
  sendRichMessage,
  type InlineKeyboardMarkup,
  type InputRichMessage,
} from "@/lib/telegram/client";
import type { ProduktListItem } from "@/types/produkt";

export interface RichFallbackMessage {
  rich: InputRichMessage;
  html: string;
  reply_markup?: InlineKeyboardMarkup;
  disable_web_page_preview?: boolean;
}

/** Existing callbacks, shared by rich and plain customer responses. */
export function customerNavigation(): InlineKeyboardMarkup {
  return { inline_keyboard: [[
    { text: "☰ Main Menu", callback_data: "menu" },
    { text: "✉ Ask Curator", callback_data: "contact" },
  ]] };
}

export function orderDetailButton(siteBase: string, orderId: string, text = "📦 Order Details") {
  return { text, web_app: { url: `${siteBase}/tg/orders/${encodeURIComponent(orderId)}` } };
}

export async function sendRichMessageWithFallback(
  botToken: string,
  chatId: number,
  message: RichFallbackMessage,
  opts: { message_thread_id?: number } = {},
): Promise<void> {
  try {
    await sendRichMessage(botToken, {
      chat_id: chatId,
      message_thread_id: opts.message_thread_id,
      rich_message: message.rich,
      reply_markup: message.reply_markup,
    });
  } catch (err) {
    console.warn("[telegram rich fallback]", err);
    await sendMessage(botToken, chatId, message.html, {
      message_thread_id: opts.message_thread_id,
      parse_mode: "HTML",
      reply_markup: message.reply_markup,
      disable_web_page_preview: message.disable_web_page_preview,
    });
  }
}

export function salesRichMessage(input: {
  heute_cents: number;
  orders_heute: number;
  gestern_cents: number;
  woche_cents: number;
  vorwoche_cents: number;
  monat_cents: number;
  vormonat_cents: number;
  adminUrl: string;
}): RichFallbackMessage {
  const pct = (cur: number, prev: number) =>
    prev > 0 ? `${cur >= prev ? "↑" : "↓"} ${Math.abs(Math.round((cur - prev) / prev * 100))}%` : "—";
  const rows = [
    ["Today", `${formatPreis(input.heute_cents / 100)} (${input.orders_heute} ord.)`, `${pct(input.heute_cents, input.gestern_cents)} vs yesterday`],
    ["Week", formatPreis(input.woche_cents / 100), `${pct(input.woche_cents, input.vorwoche_cents)} vs prev.`],
    ["Month", formatPreis(input.monat_cents / 100), `${pct(input.monat_cents, input.vormonat_cents)} vs prev.`],
  ];
  const tableRows = rows
    .map(([label, value, trend]) => `<tr><td>${label}</td><td><b>${value}</b></td><td>${trend}</td></tr>`)
    .join("");
  const html =
    `<b>📊 Sales</b>\n\n` +
    rows.map(([label, value, trend]) => `${label}: <b>${value}</b> ${trend}`).join("\n");

  return {
    rich: {
      html:
        `<h2>Sales</h2>` +
        `<table bordered striped>` +
        `<tr><th>Period</th><th>Amount</th><th>Trend</th></tr>` +
        tableRows +
        `</table>`,
      skip_entity_detection: true,
    },
    html,
    reply_markup: {
      inline_keyboard: [[{ text: "🛡 Open Admin", web_app: { url: input.adminUrl } }]],
    },
  };
}

export function ordersRichMessage(input: {
  orders: Array<{
    id: string;
    order_number: number;
    status: string;
    total_cents: number;
    waehrung: string | null;
    erstellt_am: string;
  }>;
  statusLabel: Record<string, string>;
  siteBase: string;
}): RichFallbackMessage {
  if (input.orders.length === 0) {
    return {
      rich: { html: `<h2>My Orders</h2><p>You have no orders yet.</p>`, skip_entity_detection: true },
      html: `You have no orders yet.\n\nNew arrivals: /neu`,
      reply_markup: customerNavigation(),
    };
  }

  const rows = input.orders.map(o => {
    const datum = new Date(o.erstellt_am).toLocaleDateString("en-US", { day: "numeric", month: "short" });
    const nummer = fmtBestellnummer(o.order_number);
    const label = input.statusLabel[o.status] ?? o.status;
    const total = formatPreis(o.total_cents / 100, orderCurrency(o.waehrung));
    return { nummer, datum, label, total };
  });
  const htmlRows = rows.map(o =>
    `<tr><td><b>${escapeHtml(o.nummer)}</b><br/>${escapeHtml(o.datum)}</td><td>${escapeHtml(o.label)}</td><td>${escapeHtml(o.total)}</td></tr>`
  ).join("");
  const html =
    `📋 <b>Your Recent Orders</b>\n\n` +
    rows.map(o => `<b>${escapeHtml(o.nummer)}</b> · ${escapeHtml(o.datum)}\n${escapeHtml(o.label)} · ${escapeHtml(o.total)}`).join("\n\n") +
    `\n\nDetails for any order: <code>/status &lt;number&gt;</code>\nExample: <code>/status ${escapeHtml(rows[0].nummer)}</code>`;

  return {
    rich: {
      html:
        `<h2>My Orders</h2>` +
        `<table bordered striped><tr><th>Order</th><th>Status</th><th>Total</th></tr>${htmlRows}</table>`,
      skip_entity_detection: true,
    },
    html,
    reply_markup: {
      inline_keyboard: [
        ...input.orders.map(o => [orderDetailButton(input.siteBase, o.id, `📦 ${fmtBestellnummer(o.order_number)} · Details`)]),
        [{ text: "👤 My Profile", web_app: { url: `${input.siteBase}/tg/profil` } }],
        ...customerNavigation().inline_keyboard,
      ],
    },
  };
}

export function neuheitenRichMessage(
  items: ProduktListItem[],
  siteBase: string,
  kaufenAktiv = true,
): RichFallbackMessage {
  if (items.length === 0) {
    return {
      rich: { html: `<h2>New Arrivals</h2><p>No new arrivals yet — please check back soon.</p>`, skip_entity_detection: true },
      html: "✦ <b>New Arrivals</b>\n\n<i>No new arrivals yet — please check back soon.</i>",
      reply_markup: { inline_keyboard: [
        [{ text: kaufenAktiv ? "🛍 Open Catalog" : "🛍 Open Showcase", web_app: { url: `${siteBase}/tg` } }],
        ...customerNavigation().inline_keyboard,
      ] },
    };
  }

  const rows = items.slice(0, 6).map(p => {
    const preis = formatPreis(p.preis, orderCurrency(p.waehrung));
    const tag = p.reserviert ? " · ⏳ reserved" : "";
    return { name: p.name, preis, tag, slug: p.slug };
  });
  const list = rows.map(p => `<li><b>${escapeHtml(p.name)}</b><br/>${escapeHtml(p.preis)}${escapeHtml(p.tag)}</li>`).join("");
  const nextStep = "Select a piece below to view photos and details.";
  const html = `✦ <b>New Arrivals</b>\n\n${rows.map(p => `• <b>${escapeHtml(p.name)}</b> — ${escapeHtml(p.preis)}${escapeHtml(p.tag)}`).join("\n")}\n\n${nextStep}`;

  return {
    rich: {
      html: `<h2>New Arrivals</h2><ul>${list}</ul><p>${nextStep}</p>`,
      skip_entity_detection: true,
    },
    html,
    reply_markup: {
      inline_keyboard: [
        ...items.slice(0, 6).map(p => [{
          text: `${p.name.slice(0, 40)} →`,
          web_app: { url: `${siteBase}/tg/produkt/${p.slug}` },
        }]),
        [{ text: kaufenAktiv ? "🛍 All New Arrivals" : "🛍 Full Showcase", web_app: { url: `${siteBase}/tg` } }],
        ...customerNavigation().inline_keyboard,
      ],
    },
    disable_web_page_preview: true,
  };
}

function fmtBestellnummer(n: number): string {
  return `GDT-${String(n).padStart(4, "0")}`;
}

function orderCurrency(value: string | null | undefined): Currency {
  return value === "EUR" || value === "USD" || value === "RUB" || value === "KZT" ? value : "USD";
}
