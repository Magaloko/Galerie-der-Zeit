import { loadVisitorAnalytics } from "@/lib/db/visitor-analytics";
import { query } from "@/lib/db";
import { adminBadgeCounts, umsatzTrend, type UmsatzTrend } from "@/lib/db/dashboard-v2";
import { getSiteUrl } from "@/lib/site-url";
import { formatPreis } from "@/lib/utils/preis";
import type { InlineKeyboardMarkup } from "@/lib/telegram/client";

export type AdminReportKind = "summary" | "sales" | "ops" | "inventory" | "leads" | "visits";

export interface TelegramAdminReport {
  html: string;
  keyboard: InlineKeyboardMarkup;
}

interface OpsStats {
  orders_open: number;
  orders_paid_unshipped: number;
  orders_pending_payment: number;
  reserved_active: number;
  drafts: number;
  products_active: number;
}

interface InventoryStats {
  active: number;
  drafts: number;
  sold_30d: number;
  low_stock: number;
  no_price: number;
  no_image: number;
}

interface LeadStats {
  leads_new: number;
  kontakt_new: number;
  b2b_pending: number;
  customers_7d: number;
  customers_total: number;
}

interface TopProduct {
  produkt_name: string;
  menge: number;
  umsatz_cents: number;
}

export function parseAdminReportKind(value: string | undefined): AdminReportKind {
  const v = (value ?? "").trim().toLowerCase();
  if (["sales", "sale", "umsatz", "продажи"].includes(v)) return "sales";
  if (["ops", "betrieb", "operation", "операции", "задачи"].includes(v)) return "ops";
  if (["inventory", "stock", "bestand", "lager", "товары", "склад"].includes(v)) return "inventory";
  if (["leads", "crm", "kunden", "clients", "клиенты", "лиды"].includes(v)) return "leads";
  if (["visits", "visitors", "посещения", "besuche"].includes(v)) return "visits";
  return "summary";
}

export async function loadTelegramAdminReport(kind: AdminReportKind): Promise<TelegramAdminReport> {
  const siteBase = getSiteUrl();
  if (kind === "visits") {
    const report = await loadVisitorAnalytics(30).catch(() => null);
    return { html: report
      ? `📊 <b>Посещения · 30 дней</b>\nДни по Алматы\n\nПросмотры: <b>${report.totals.views}</b>\nПосетители: ${report.totals.visitors}\nСессии: ${report.totals.sessions}\nЗапуски бота (отдельно): ${report.totals.bot_starts}\n\nСбор после публикации и согласия; исторических посещений нет.`
      : "Статистика посещений временно недоступна.", keyboard: reportKeyboard(siteBase, "/tg/admin/statistik") };
  }
  if (kind === "sales") {
    const [trend, top] = await Promise.all([umsatzTrend(), loadTopProducts()]);
    return { html: salesReportHtml(trend, top), keyboard: reportKeyboard(siteBase, "/tg/admin/statistik") };
  }
  if (kind === "ops") {
    const [badges, ops] = await Promise.all([adminBadgeCounts(), loadOpsStats()]);
    return { html: opsReportHtml(badges, ops), keyboard: reportKeyboard(siteBase, "/tg/admin") };
  }
  if (kind === "inventory") {
    const stats = await loadInventoryStats();
    return { html: inventoryReportHtml(stats), keyboard: reportKeyboard(siteBase, "/tg/admin/produkte") };
  }
  if (kind === "leads") {
    const stats = await loadLeadStats();
    return { html: leadReportHtml(stats), keyboard: reportKeyboard(siteBase, "/tg/admin/inbox") };
  }

  const [trend, badges, ops, inventory, leads] = await Promise.all([
    umsatzTrend(),
    adminBadgeCounts(),
    loadOpsStats(),
    loadInventoryStats(),
    loadLeadStats(),
  ]);
  return {
    html: summaryReportHtml(trend, badges, ops, inventory, leads),
    keyboard: reportKeyboard(siteBase, "/tg/admin"),
  };
}

export function adminReportHelpText(): string {
  return (
    `<b>Отчёты Galerie der Zeit</b>\n\n` +
    `<code>/report</code> — общий отчёт\n` +
    `<code>/report sales</code> — продажи\n` +
    `<code>/report ops</code> — задачи и операционная очередь\n` +
    `<code>/report inventory</code> — товары, черновики, остатки\n` +
    `<code>/report visits</code> — посещения сайта, Mini App и запуски бота\n` +
    `<code>/report leads</code> — лиды, контакты, B2B\n\n` +
    `Алиасы: <code>/stats</code>, <code>/bericht</code>, <code>/аналитика</code>.`
  );
}

function summaryReportHtml(
  trend: UmsatzTrend,
  badges: Awaited<ReturnType<typeof adminBadgeCounts>>,
  ops: OpsStats,
  inventory: InventoryStats,
  leads: LeadStats,
): string {
  return (
    `📊 <b>Операционный отчёт</b>\n` +
    `<i>${dateLine()}</i>\n\n` +
    `💰 Сегодня: <b>${formatPreis(trend.heute_cents / 100)}</b> · ${trend.orders_heute} заказов\n` +
    `7 дней: <b>${formatPreis(trend.woche_cents / 100)}</b> (${deltaText(trend.woche_cents, trend.vorwoche_cents)})\n` +
    `30 дней: <b>${formatPreis(trend.monat_cents / 100)}</b> (${deltaText(trend.monat_cents, trend.vormonat_cents)})\n\n` +
    `📦 Очередь: ${ops.orders_open} заказов · ${ops.orders_paid_unshipped} к отправке\n` +
    `💬 Входящие: ${badges.leads_unread + badges.kontakt_neu} · B2B: ${badges.b2b_pending}\n` +
    `🕯 Товары: ${inventory.active} активных · ${inventory.drafts} черновиков\n` +
    `⚠️ Проверить: ${inventory.low_stock} низкий остаток · ${inventory.no_price} без цены · ${inventory.no_image} без фото\n` +
    `👥 Клиенты: +${leads.customers_7d} за 7 дней · всего ${leads.customers_total}`
  );
}

function salesReportHtml(trend: UmsatzTrend, top: TopProduct[]): string {
  const topLines = top.length
    ? top.map((p, i) => `${i + 1}. ${escapeHtml(p.produkt_name)} · ${p.menge} шт. · ${formatPreis(p.umsatz_cents / 100)}`).join("\n")
    : "Пока нет продаж за последние 30 дней.";
  return (
    `💰 <b>Отчёт по продажам</b>\n` +
    `<i>${dateLine()}</i>\n\n` +
    `Сегодня: <b>${formatPreis(trend.heute_cents / 100)}</b> · ${trend.orders_heute} заказов\n` +
    `Вчера: ${formatPreis(trend.gestern_cents / 100)} · ${trend.orders_gestern} заказов\n` +
    `7 дней: <b>${formatPreis(trend.woche_cents / 100)}</b> (${deltaText(trend.woche_cents, trend.vorwoche_cents)})\n` +
    `30 дней: <b>${formatPreis(trend.monat_cents / 100)}</b> (${deltaText(trend.monat_cents, trend.vormonat_cents)})\n\n` +
    `<b>Хиты 30 дней</b>\n${topLines}`
  );
}

function opsReportHtml(badges: Awaited<ReturnType<typeof adminBadgeCounts>>, ops: OpsStats): string {
  return (
    `🧭 <b>Операционная очередь</b>\n` +
    `<i>${dateLine()}</i>\n\n` +
    `Заказы в работе: <b>${ops.orders_open}</b>\n` +
    `Оплачены, не отправлены: <b>${ops.orders_paid_unshipped}</b>\n` +
    `Ждут оплаты: ${ops.orders_pending_payment}\n` +
    `Активные брони: ${ops.reserved_active}\n\n` +
    `Новые лиды: ${badges.leads_unread}\n` +
    `Сообщения сайта: ${badges.kontakt_neu}\n` +
    `B2B-заявки: ${badges.b2b_pending}\n` +
    `CRM-задачи сегодня: ${badges.crm_tasks_today}\n` +
    `Выплаты: ${badges.auszahlungen_pending}\n\n` +
    `Черновики товаров: ${ops.drafts} · активные товары: ${ops.products_active}`
  );
}

function inventoryReportHtml(stats: InventoryStats): string {
  return (
    `🕯 <b>Отчёт по товарам</b>\n` +
    `<i>${dateLine()}</i>\n\n` +
    `Активные товары: <b>${stats.active}</b>\n` +
    `Черновики: <b>${stats.drafts}</b>\n` +
    `Продано за 30 дней: ${stats.sold_30d}\n\n` +
    `⚠️ Низкий остаток: ${stats.low_stock}\n` +
    `Без цены: ${stats.no_price}\n` +
    `Без фото: ${stats.no_image}\n\n` +
    `Команда: <code>/draft</code> покажет последние черновики.`
  );
}

function leadReportHtml(stats: LeadStats): string {
  return (
    `💬 <b>Отчёт по клиентам и лидам</b>\n` +
    `<i>${dateLine()}</i>\n\n` +
    `Новые лиды: <b>${stats.leads_new}</b>\n` +
    `Сообщения сайта: <b>${stats.kontakt_new}</b>\n` +
    `B2B-заявки: <b>${stats.b2b_pending}</b>\n\n` +
    `Новые клиенты за 7 дней: ${stats.customers_7d}\n` +
    `Клиентов всего: ${stats.customers_total}`
  );
}

async function loadOpsStats(): Promise<OpsStats> {
  const r = await query<OpsStats>(`
    SELECT
      (SELECT COUNT(*)::int FROM sebo.orders WHERE status IN ('pending','paid') AND versendet_am IS NULL) AS orders_open,
      (SELECT COUNT(*)::int FROM sebo.orders WHERE status = 'paid' AND versendet_am IS NULL) AS orders_paid_unshipped,
      (SELECT COUNT(*)::int FROM sebo.orders WHERE status = 'pending') AS orders_pending_payment,
      (SELECT COUNT(*)::int FROM sebo.produkte WHERE verkauft = false AND reserviert_bis IS NOT NULL AND reserviert_bis > now()) AS reserved_active,
      (SELECT COUNT(*)::int FROM sebo.produkte WHERE aktiv = false) AS drafts,
      (SELECT COUNT(*)::int FROM sebo.produkte WHERE aktiv = true) AS products_active
  `);
  return r.rows[0] ?? { orders_open: 0, orders_paid_unshipped: 0, orders_pending_payment: 0, reserved_active: 0, drafts: 0, products_active: 0 };
}

async function loadInventoryStats(): Promise<InventoryStats> {
  const r = await query<InventoryStats>(`
    SELECT
      (SELECT COUNT(*)::int FROM sebo.produkte WHERE aktiv = true) AS active,
      (SELECT COUNT(*)::int FROM sebo.produkte WHERE aktiv = false) AS drafts,
      (SELECT COUNT(*)::int FROM sebo.produkte WHERE verkauft = true AND aktualisiert_am > now() - interval '30 days') AS sold_30d,
      (SELECT COUNT(*)::int FROM sebo.produkte WHERE verkauft = false AND lagerbestand BETWEEN 1 AND 5) AS low_stock,
      (SELECT COUNT(*)::int FROM sebo.produkte WHERE verkauft = false AND (preis IS NULL OR preis <= 1)) AS no_price,
      (SELECT COUNT(*)::int FROM sebo.produkte p
         WHERE p.verkauft = false
           AND p.hauptbild_url IS NULL
           AND NOT EXISTS (SELECT 1 FROM sebo.produktbilder b WHERE b.produkt_id = p.id)) AS no_image
  `);
  return r.rows[0] ?? { active: 0, drafts: 0, sold_30d: 0, low_stock: 0, no_price: 0, no_image: 0 };
}

async function loadLeadStats(): Promise<LeadStats> {
  const r = await query<LeadStats>(`
    SELECT
      (SELECT COUNT(*)::int FROM sebo.leads WHERE status = 'neu') AS leads_new,
      (SELECT COUNT(*)::int FROM sebo.kontaktanfragen WHERE status = 'neu') AS kontakt_new,
      (SELECT COUNT(*)::int FROM sebo.customers WHERE customer_type = 'b2b_pending') AS b2b_pending,
      (SELECT COUNT(*)::int FROM sebo.customers WHERE erstellt_am > now() - interval '7 days') AS customers_7d,
      (SELECT COUNT(*)::int FROM sebo.customers) AS customers_total
  `);
  return r.rows[0] ?? { leads_new: 0, kontakt_new: 0, b2b_pending: 0, customers_7d: 0, customers_total: 0 };
}

async function loadTopProducts(): Promise<TopProduct[]> {
  const r = await query<TopProduct>(`
    SELECT oi.produkt_name,
           SUM(oi.menge)::int AS menge,
           SUM(oi.zeile_total_cents)::int AS umsatz_cents
      FROM sebo.order_items oi
      JOIN sebo.orders o ON o.id = oi.order_id
     WHERE o.bezahlt_am > now() - interval '30 days'
       AND o.status NOT IN ('cancelled','refunded')
     GROUP BY oi.produkt_name
     ORDER BY umsatz_cents DESC
     LIMIT 5
  `);
  return r.rows;
}

function reportKeyboard(siteBase: string, path: string): InlineKeyboardMarkup {
  return {
    inline_keyboard: [[
      { text: "📊 Открыть статистику", web_app: { url: `${siteBase}${path}` } },
      { text: "🛡 Admin", web_app: { url: `${siteBase}/tg/admin` } },
    ]],
  };
}

function deltaText(current: number, previous: number): string {
  if (previous <= 0) return current > 0 ? "новый рост" : "—";
  const pct = Math.round(((current - previous) / previous) * 100);
  if (pct === 0) return "без изменений";
  return `${pct > 0 ? "+" : ""}${pct}%`;
}

function dateLine(): string {
  return new Date().toLocaleDateString("ru-RU", {
    timeZone: "Asia/Almaty",
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>]/g, c => (c === "&" ? "&amp;" : c === "<" ? "&lt;" : "&gt;"));
}
