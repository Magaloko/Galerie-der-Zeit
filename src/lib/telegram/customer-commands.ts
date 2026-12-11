import { linkedHelpText } from "@/lib/telegram/bot-menu";
import { query } from "@/lib/db";
import { sendMessage } from "@/lib/telegram/client";
import { customerNavigation, orderDetailButton, ordersRichMessage, sendRichMessageWithFallback } from "@/lib/telegram/rich-messages";
import { formatPreis, type Currency } from "@/lib/utils/preis";
import { getSiteUrl } from "@/lib/site-url";
import { escapeHtml } from "@/lib/utils/escape-html";
import type { Customer } from "@/types/commerce";

/* ──────────────────────────────────────────────────────────────────────────
 * Customer-Bot-Commands (Phase B3)
 *
 * Wird vom Webhook gerufen wenn eingehende Message von verknüpftem Customer
 * mit "/" beginnt. Returned true wenn Command erkannt + verarbeitet wurde,
 * sonst false (Caller darf dann Lead oder Ack senden).
 *
 * Commands:
 *   /orders         — letzte 5 Bestellungen mit Status + Total
 *   /status <num>   — Detail einer Bestellung (GDT-0042 oder 0042)
 *   /wishlist       — Favoriten in der Telegram Mini App öffnen
 *   /help           — Übersicht aller Commands
 * ────────────────────────────────────────────────────────────────────────── */

// BASE_URL muss lazy resolved werden — getSiteUrl liest ENV-Variablen, und
// wenn dieses Modul beim Import gerendert wird (Tree-Shake), ist der Wert
// gecacht. In Server-Routes wird's pro Request frisch geholt.
function baseUrl(): string {
  return getSiteUrl();
}

interface CommandCtx {
  botToken: string;
  chatId:   number;
  messageThreadId?: number;
  customer: Customer;
}

const STATUS_LABEL: Record<string, string> = {
  pending:   "⏳ Awaiting payment",
  paid:      "✓ Paid",
  fulfilled: "📦 Shipped",
  completed: "✓ Completed",
  cancelled: "✗ Cancelled",
  refunded:  "↩ Refunded",
};

function fmtBestellnummer(n: number): string {
  return `GDT-${String(n).padStart(4, "0")}`;
}

function fmtSumme(cents: number, waehrung: string | null | undefined): string {
  return formatPreis(cents / 100, orderCurrency(waehrung));
}

/** Hauptdispatcher — gibt true zurück wenn die Message ein Command war. */
export async function handleCustomerCommand(
  text: string,
  ctx: CommandCtx,
): Promise<boolean> {
  const trimmed = text.trim();
  if (!trimmed.startsWith("/")) return false;

  // Erstes Wort = Command, Rest = Args (für /status <nummer>)
  const [cmd, ...argParts] = trimmed.split(/\s+/);
  const arg = argParts.join(" ").trim();

  switch (cmd.toLowerCase()) {
    case "/orders":
    case "/bestellungen":
      await cmdOrders(ctx);
      return true;

    case "/status":
    case "/order":
      await cmdStatus(ctx, arg);
      return true;

    case "/wishlist":
    case "/favoriten":
    case "/избранное":
      await cmdWishlist(ctx);
      return true;

    case "/help":
    case "/start":   // hier shouldn't reach because start ist im webhook gefiltert
      await cmdHelp(ctx);
      return true;

    default:
      // Unknown command → behandelt als nicht-erkannt, Caller entscheidet
      return false;
  }
}

/** /orders — letzte 5 Bestellungen. */
async function cmdOrders(ctx: CommandCtx): Promise<void> {
  const r = await query<{
    id:           string;
    order_number: number;
    status:       string;
    total_cents:  number;
    waehrung:     string | null;
    erstellt_am:  string;
  }>(
    `SELECT id, order_number, status, total_cents, waehrung, erstellt_am
     FROM sebo.orders
     WHERE customer_id = $1
     ORDER BY erstellt_am DESC
     LIMIT 5`,
    [ctx.customer.id],
  );

  if (r.rows.length === 0) {
    await sendMessage(
      ctx.botToken, ctx.chatId,
      `You have no orders yet. New arrivals: /neu`,
      responseOpts(ctx),
    ).catch(err => console.warn("[cmd-orders]", err));
    return;
  }

  await sendRichMessageWithFallback(ctx.botToken, ctx.chatId, ordersRichMessage({
    orders: r.rows,
    statusLabel: STATUS_LABEL,
    siteBase: baseUrl(),
  }), responseOpts(ctx))
    .catch(err => console.warn("[cmd-orders send]", err));
}

/** /status <nummer> — Detail einer Bestellung. */
async function cmdStatus(ctx: CommandCtx, arg: string): Promise<void> {
  if (!arg) {
    await sendMessage(
      ctx.botToken, ctx.chatId,
      `Please specify an order number: <code>/status GDT-0042</code>.\nOr view your order list: /orders`,
      { parse_mode: "HTML", ...responseOpts(ctx) },
    ).catch(err => console.warn("[cmd-status help]", err));
    return;
  }

  // Akzeptiere "GDT-0042", "0042", "42", "#42"
  const nMatch = arg.match(/(\d+)/);
  if (!nMatch) {
    await sendMessage(
      ctx.botToken, ctx.chatId,
      `Could not recognize the order number. Try <code>/status GDT-0042</code> or open /orders.`,
      { parse_mode: "HTML", ...responseOpts(ctx) },
    ).catch(err => console.warn("[cmd-status badnum]", err));
    return;
  }
  const orderNumber = parseInt(nMatch[1], 10);

  const r = await query<{
    id:              string;
    order_number:    number;
    status:          string;
    total_cents:     number;
    waehrung:        string | null;
    erstellt_am:     string;
    bezahlt_am:      string | null;
    versendet_am:    string | null;
    tracking_nummer: string | null;
    tracking_url:    string | null;
  }>(
    `SELECT id, order_number, status, total_cents, waehrung,
            erstellt_am, bezahlt_am, versendet_am, tracking_nummer, tracking_url
     FROM sebo.orders
     WHERE customer_id = $1 AND order_number = $2
     LIMIT 1`,
    [ctx.customer.id, orderNumber],
  );
  const o = r.rows[0];
  if (!o) {
    await sendMessage(
      ctx.botToken, ctx.chatId,
      `Order ${fmtBestellnummer(orderNumber)} was not found in your profile. Check the number or open /orders.`,
      responseOpts(ctx),
    ).catch(err => console.warn("[cmd-status notfound]", err));
    return;
  }

  const label = STATUS_LABEL[o.status] ?? o.status;
  let text =
    `<b>${fmtBestellnummer(o.order_number)}</b>\n` +
    `${label}\n` +
    `Total: <b>${fmtSumme(o.total_cents, o.waehrung)}</b>\n\n` +
    `Created: ${new Date(o.erstellt_am).toLocaleString("en-US")}`;
  if (o.bezahlt_am)   text += `\nPaid: ${new Date(o.bezahlt_am).toLocaleString("en-US")}`;
  if (o.versendet_am) text += `\nShipped: ${new Date(o.versendet_am).toLocaleString("en-US")}`;
  if (o.tracking_nummer) text += `\n\nTracking number: <code>${escapeHtml(o.tracking_nummer)}</code>`;
  if (o.tracking_url && /^https?:\/\//i.test(o.tracking_url)) text += `\n${escapeHtml(o.tracking_url)}`;
  await sendMessage(ctx.botToken, ctx.chatId, text, {
    parse_mode: "HTML", ...responseOpts(ctx),
    reply_markup: { inline_keyboard: [
      [orderDetailButton(baseUrl(), o.id)],
      ...customerNavigation().inline_keyboard,
    ] },
  })
    .catch(err => console.warn("[cmd-status send]", err));
}

function orderCurrency(value: string | null | undefined): Currency {
  return value === "EUR" || value === "USD" || value === "RUB" || value === "KZT" ? value : "USD";
}

/** /wishlist — open the existing Mini App favorites. */
async function cmdWishlist(ctx: CommandCtx): Promise<void> {
  await sendMessage(ctx.botToken, ctx.chatId, "Your saved pieces in Telegram", {
    ...responseOpts(ctx),
    reply_markup: { inline_keyboard: [[{ text: "❤ Saved", web_app: { url: `${baseUrl()}/tg/wunschliste` } }], ...customerNavigation().inline_keyboard] },
  }).catch(err => console.warn("[cmd-wishlist]", err));
}

/** /help — Liste aller Commands. */
async function cmdHelp(ctx: CommandCtx): Promise<void> {
  const text = linkedHelpText(baseUrl());
  await sendMessage(ctx.botToken, ctx.chatId, text, { parse_mode: "HTML", ...responseOpts(ctx) })
    .catch(err => console.warn("[cmd-help]", err));
}

function responseOpts(ctx: Pick<CommandCtx, "messageThreadId">) {
  return {
    ...(ctx.messageThreadId ? { message_thread_id: ctx.messageThreadId } : {}),
    reply_markup: customerNavigation(),
  };
}
