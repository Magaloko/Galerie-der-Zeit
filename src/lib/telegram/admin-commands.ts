import { query } from "@/lib/db";
import { sendMessage } from "@/lib/telegram/client";
import { salesRichMessage, sendRichMessageWithFallback } from "@/lib/telegram/rich-messages";
import { umsatzTrend } from "@/lib/db/dashboard-v2";
import { adminReportHelpText, loadTelegramAdminReport, parseAdminReportKind } from "@/lib/telegram/admin-reports";
import { formatPreis, type Currency } from "@/lib/utils/preis";
import { getSiteUrl } from "@/lib/site-url";

/* ──────────────────────────────────────────────────────────────────────────
 * Admin-Bot-Commands (Sprint B · 4.5 + 4.6)
 *
 * Nur für verknüpfte Admins. Returned true wenn ein Command erkannt + behandelt
 * wurde, sonst false (Caller macht dann normales Routing).
 *
 *   /task <текст>              — Aufgabe anlegen (mit !приоритет und @срок)
 *   /tasks                      — offene Aufgaben mit ✓ / ▶ Buttons
 *   /sales [today|week|month]   — Umsatz-Report
 *   /report [sales|ops|inventory|leads] — Geschäftsberichte
 *   /edit <code> price=N stock=N [publish|hide]  — Schnell-Bearbeitung
 *   /draft                       — offene Entwürfe (aktiv=false) auflisten
 * ────────────────────────────────────────────────────────────────────────── */

interface Ctx { botToken: string; chatId: number; messageThreadId?: number; benutzerId?: string; }

export async function handleAdminCommand(text: string, ctx: Ctx): Promise<boolean> {
  const t = text.trim();
  const [cmd, ...rest] = t.split(/\s+/);

  switch (cmd.toLowerCase()) {
    case "/task":
    case "/aufgabe":
    case "/задача":
      // "/задача" ohne Text ist die Liste, mit Text eine neue Aufgabe.
      if (rest.length === 0 && cmd.toLowerCase() === "/задача") {
        await cmdTasks(ctx);
      } else {
        await cmdTaskCreate(ctx, t.replace(/^\/\S+\s*/, ""));
      }
      return true;
    case "/tasks":
    case "/aufgaben":
    case "/задачи":
      await cmdTasks(ctx);
      return true;
    case "/sales":
    case "/продажи":
      await cmdSales(ctx, rest[0]);
      return true;
    case "/report":
    case "/reports":
    case "/stats":
    case "/stat":
    case "/bericht":
    case "/berichte":
    case "/аналитика":
    case "/отчет":
    case "/отчёт":
      await cmdReport(ctx, rest);
      return true;
    case "/edit":
    case "/ред":
      await cmdEdit(ctx, rest);
      return true;
    case "/draft":
    case "/drafts":
    case "/черновики":
      await cmdDrafts(ctx);
      return true;
    default:
      return false;
  }
}

/* ── /task <текст> — Aufgabe anlegen · /tasks — offene Aufgaben ─────────── */
async function cmdTaskCreate(ctx: Ctx, input: string): Promise<void> {
  if (!ctx.benutzerId) {
    await sendMessage(ctx.botToken, ctx.chatId,
      "Tasks are only available to linked administrators.",
      threadOpts(ctx)).catch(() => {});
    return;
  }
  const { createTaskFromText } = await import("@/lib/telegram/task-commands");
  await createTaskFromText({
    botToken: ctx.botToken,
    chatId: ctx.chatId,
    messageThreadId: ctx.messageThreadId,
    benutzerId: ctx.benutzerId,
  }, input);
}

async function cmdTasks(ctx: Ctx): Promise<void> {
  const { sendTaskList } = await import("@/lib/telegram/task-commands");
  await sendTaskList({ botToken: ctx.botToken, chatId: ctx.chatId, messageThreadId: ctx.messageThreadId });
}

/* ── /report [sales|ops|inventory|leads] ───────────────────────────────── */
async function cmdReport(ctx: Ctx, args: string[]): Promise<void> {
  if (args[0]?.toLowerCase() === "help") {
    await sendMessage(ctx.botToken, ctx.chatId, adminReportHelpText(), { parse_mode: "HTML", ...threadOpts(ctx) }).catch(() => {});
    return;
  }
  try {
    const report = await loadTelegramAdminReport(parseAdminReportKind(args[0]));
    await sendMessage(ctx.botToken, ctx.chatId, report.html, {
      parse_mode: "HTML",
      ...threadOpts(ctx),
      reply_markup: report.keyboard,
      disable_web_page_preview: true,
    }).catch(() => {});
  } catch (err) {
    console.error("[cmd-report]", err);
    await sendMessage(ctx.botToken, ctx.chatId, "Could not load report.", threadOpts(ctx)).catch(() => {});
  }
}

/* ── /sales ─────────────────────────────────────────────────────────────── */
async function cmdSales(ctx: Ctx, _period?: string): Promise<void> {
  const t = await umsatzTrend().catch(() => null);
  if (!t) {
    await sendMessage(ctx.botToken, ctx.chatId, "Could not load sales statistics.", threadOpts(ctx)).catch(() => {});
    return;
  }

  await sendRichMessageWithFallback(ctx.botToken, ctx.chatId, salesRichMessage({
    ...t,
    adminUrl: `${getSiteUrl()}/tg/admin`,
  }), threadOpts(ctx)).catch(err => console.error("[cmd-sales]", err));
}

/* ── /edit <code> price=N stock=N publish|hide ─────────────────────────────── */
async function cmdEdit(ctx: Ctx, args: string[]): Promise<void> {
  if (args.length < 2) {
    await sendMessage(ctx.botToken, ctx.chatId,
      `Format: <code>/edit V-0001 price=180 currency=USD stock=1 publish</code>\n\n` +
      `Fields: price, currency, stock, publish, hide`,
      { parse_mode: "HTML", ...threadOpts(ctx) },
    ).catch(() => {});
    return;
  }

  const code = args[0].toUpperCase();
  const sets: string[] = [];
  const vals: unknown[] = [];
  let idx = 1;
  let publishHint = "";
  let reviewPublication = false;

  for (const tok of args.slice(1)) {
    const low = tok.toLowerCase();
    if (low === "publish") {
      reviewPublication = true;
      continue;
    }
    if (low === "hide") {
      sets.push(`aktiv = false`, `b2c_mode = 'hidden'`);
      publishHint = "hidden";
      continue;
    }
    const m = tok.match(/^(price|stock|preis|lager)=(\d+)$/i);
    if (m) {
      const key = m[1].toLowerCase();
      const num = parseInt(m[2], 10);
      if (key === "price" || key === "preis") { sets.push(`preis = $${idx++}`); vals.push(num); }
      if (key === "stock" || key === "lager") { sets.push(`lagerbestand = $${idx++}`); vals.push(num); }
      continue;
    }
    const currency = tok.match(/^(currency|waehrung|währung|валюта)=(KZT|EUR|USD|RUB)$/i);
    if (currency) {
      sets.push(`waehrung = $${idx++}`);
      vals.push(currency[2].toUpperCase());
    }
  }

  if (sets.length === 0 && !reviewPublication) {
    await sendMessage(ctx.botToken, ctx.chatId, "Nothing to change. Fields: price=, currency=, stock=, publish, hide", threadOpts(ctx)).catch(() => {});
    return;
  }

  vals.push(code);
  try {
    const r = await query<{ id: string; name: string; preis: number; waehrung: string | null; lagerbestand: number; aktiv: boolean; slug: string }>(
      `UPDATE sebo.produkte SET ${sets.length ? sets.join(", ") + ", " : ""}aktualisiert_am = now()
       WHERE artikel_code = $${idx}
       RETURNING id, name, preis, waehrung, lagerbestand, aktiv, slug`,
      vals,
    );
    const p = r.rows[0];
    if (!p) {
      await sendMessage(ctx.botToken, ctx.chatId, `Piece ${code} not found.`, threadOpts(ctx)).catch(() => {});
      return;
    }
    const link = `${getSiteUrl()}/tg/admin/produkte/${p.id}`;
    await sendMessage(ctx.botToken, ctx.chatId,
      `✓ <b>${escapeHtml(p.name)}</b> updated${publishHint ? ` · ${publishHint}` : ""}\n\n` +
      `Price: <b>${formatPreis(p.preis, normalizeCurrency(p.waehrung))}</b>\n` +
      `Stock: ${p.lagerbestand}\n` +
      `Status: ${p.aktiv ? "🟢 active" : "⚪ hidden"}` +
      (reviewPublication ? "\nReview the piece in the editor and confirm publication." : ""),
      {
        parse_mode: "HTML",
        ...threadOpts(ctx),
        reply_markup: { inline_keyboard: [[{ text: "✏️ Open Editor", web_app: { url: link } }]] },
      },
    ).catch(() => {});
  } catch (err) {
    console.error("[cmd-edit]", err);
    await sendMessage(ctx.botToken, ctx.chatId, "Failed to update piece.", threadOpts(ctx)).catch(() => {});
  }
}

/* ── /draft — offene Entwürfe ──────────────────────────────────────────────── */
async function cmdDrafts(ctx: Ctx): Promise<void> {
  try {
    const r = await query<{ artikel_code: string | null; name: string; id: string; preis: number; waehrung: string | null }>(
      `SELECT artikel_code, name, id, preis, waehrung FROM sebo.produkte
       WHERE aktiv = false
       ORDER BY erstellt_am DESC LIMIT 10`,
    );
    if (r.rows.length === 0) {
      await sendMessage(ctx.botToken, ctx.chatId, "No open drafts. ✓", { ...threadOpts(ctx), reply_markup: { inline_keyboard: [[{ text: "All Drafts", web_app: { url: `${getSiteUrl()}/tg/admin/produkte?status=entwurf` } }]] } }).catch(() => {});
      return;
    }
    const lines = r.rows.map(p =>
      `• <code>${p.artikel_code ?? "—"}</code> ${escapeHtml(p.name.slice(0, 40))}${Number(p.preis) <= 1 ? " · <i>no price</i>" : ` · ${formatPreis(p.preis, normalizeCurrency(p.waehrung))}`}`
    );
    await sendMessage(ctx.botToken, ctx.chatId,
      `📝 <b>Drafts</b> (${r.rows.length})\n\n` + lines.join("\n") +
      `\n\nOpen a piece to review fields and confirm publication.`,
      { parse_mode: "HTML", ...threadOpts(ctx), reply_markup: { inline_keyboard: [
        ...r.rows.map(p => [{ text: `✏️ ${p.name.slice(0, 40)}`, web_app: { url: `${getSiteUrl()}/tg/admin/produkte/${p.id}` } }]),
        [{ text: "All Drafts", web_app: { url: `${getSiteUrl()}/tg/admin/produkte?status=entwurf` } }],
      ] } },
    ).catch(() => {});
  } catch (err) {
    console.error("[cmd-drafts]", err);
    await sendMessage(ctx.botToken, ctx.chatId, "Failed to load drafts.", threadOpts(ctx)).catch(() => {});
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>]/g, c => (c === "&" ? "&amp;" : c === "<" ? "&lt;" : "&gt;"));
}

function normalizeCurrency(value: string | null | undefined): Currency {
  return value === "EUR" || value === "USD" || value === "RUB" || value === "KZT" ? value : "USD";
}

function threadOpts(ctx: Pick<Ctx, "messageThreadId">): { message_thread_id?: number } {
  return ctx.messageThreadId ? { message_thread_id: ctx.messageThreadId } : {};
}
