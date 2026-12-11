import { requireVipAdmin } from "@/lib/vip/auth";
import { query } from "@/lib/db";
import { excelCsv } from "@/lib/utils/csv";

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!await requireVipAdmin()) return new Response('Нет доступа', { status: 403, headers: { 'Cache-Control': 'private, no-store' } });
  try {
    const result = await query<{
      id: string; order_number: number; bezahlt_am: Date; status: string; payment_status: string;
      waehrung: string; total_cents: number; items: string;
    }>(`SELECT o.id, o.order_number, o.bezahlt_am, o.status, o.payment_status, o.waehrung, o.total_cents,
      COALESCE((SELECT string_agg(i.produkt_name || ' × ' || i.menge, '; ' ORDER BY i.id)
        FROM sebo.order_items i WHERE i.order_id = o.id), '') AS items
      FROM sebo.orders o WHERE o.bezahlt_am IS NOT NULL ORDER BY o.bezahlt_am DESC, o.id`);
    const csv = excelCsv([
      ['Order ID', 'Заказ', 'Оплачено (UTC)', 'Статус заказа', 'Статус оплаты', 'Валюта', 'Сумма заказа', 'Товары'],
      ...result.rows.map(row => [row.id, row.order_number, row.bezahlt_am.toISOString(), row.status,
        row.payment_status, row.waehrung, (Number(row.total_cents) / 100).toFixed(2), row.items]),
    ]);
    return new Response(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="galerie-paid-orders.csv"', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
  } catch { return new Response('Не удалось сформировать отчёт. Повторите попытку.', { status: 503, headers: { 'Cache-Control': 'private, no-store' } }); }
}
