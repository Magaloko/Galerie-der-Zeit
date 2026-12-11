import Link from "next/link";
import { requireVipAdmin } from '@/lib/vip/auth';
import { TelegramAuthGate } from "../../auth-gate";
import { query } from "@/lib/db";
import { OrderRow } from "./order-row";
import { Package, ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import type { OrderStatus } from "@/types/commerce";
import { orderStatusMeta } from "@/lib/utils/order-status";
import { getOrderShippingAdmin } from '@/lib/db/shipping';

export const metadata: Metadata = {
  title:  "Заказы · Mini-App",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

type AdminOrder = {
  id: string;
  order_number: number;
  status: OrderStatus;
  total_cents: number;
  erstellt_am: string;
  customer_email: string | null;
  customer_name: string | null;
  payment_method: string | null;
  payment_status: string | null;
  anzahlung_cents: number | null;
  waehrung: string | null;
  tracking_nummer: string | null;
  tracking_url: string | null;
};

/* ──────────────────────────────────────────────────────────────────────────
 * /tg/admin/orders — Pending-Orders-Queue für Admin.
 *
 * Zeigt die letzten 30 unversendeten Bestellungen (status='pending' oder
 * 'paid' UND versendet_am IS NULL). Klick öffnet Web-Detail in neuem Tab
 * für Tracking-Nummer-Eingabe etc.
 *
 * Phase 2: Quick-Actions inline (Status auf „fulfilled" setzen,
 * Tracking-Nr direkt in Mini-App eingeben).
 * ────────────────────────────────────────────────────────────────────────── */
export default async function TgAdminOrdersPage({ searchParams }: {
  searchParams?: Promise<{ order?: string | string[] }>;
}) {
  const admin = await requireVipAdmin();
  if (!admin) {
    return (
      <TelegramAuthGate>
        <main className="p-6 text-center min-h-[60dvh] flex flex-col items-center justify-center gap-3">
          <Package className="w-10 h-10" style={{ color: "var(--tg-app-label)" }} />
          <p
            style={{
              fontFamily: "var(--font-sans)",
              fontSize:   18,
              color:      "var(--tg-app-text)",
            }}
          >
            Только для администраторов
          </p>
          <Link
            href="/tg"
            className="text-sm font-medium"
            style={{ letterSpacing: "normal", color: "var(--tg-admin-accent-text)" }}
          >
            ← В каталог
          </Link>
        </main>
      </TelegramAuthGate>
    );
  }

  const selectedId = (await searchParams)?.order;
  const validSelectedId = typeof selectedId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(selectedId);
  const r = await query<AdminOrder>(
    `SELECT id, order_number, status, total_cents, erstellt_am,
            customer_email, customer_name,
            payment_method, payment_status, anzahlung_cents, waehrung, tracking_nummer, tracking_url
     FROM (
       SELECT *, row_number() OVER (
         PARTITION BY (status IN ('pending','paid')) ORDER BY erstellt_am DESC
       ) AS shipping_row
       FROM sebo.orders WHERE status IN ('pending','paid','fulfilled','completed')
     ) AS recent_orders
     WHERE shipping_row <= 30
     ORDER BY (status IN ('pending','paid')) DESC, erstellt_am DESC`,
  );
  const selected = validSelectedId ? (await query<AdminOrder>(
    `SELECT id, order_number, status, total_cents, erstellt_am,
            customer_email, customer_name, payment_method, payment_status,
            anzahlung_cents, waehrung, tracking_nummer, tracking_url
     FROM sebo.orders WHERE id = $1 LIMIT 1`,
    [selectedId],
  )).rows[0] : undefined;
  const terminalSelection = selected?.status === 'cancelled' || selected?.status === 'refunded' ? selected : undefined;
  // Terminal orders are informative only; never coerce them into pending actions.
  const orders = r.rows.filter(order => order.status !== 'cancelled' && order.status !== 'refunded' && order.id !== selected?.id);
  if (selected && !terminalSelection) orders.unshift(selected);
  const shipping = new Map(await Promise.all(orders.map(async order => [order.id, await getOrderShippingAdmin(order.id)] as const)));

  return (
    <TelegramAuthGate>
      <main className="p-4">
        <Link
          href="/tg/admin"
          className="inline-flex min-h-11 items-center gap-1 mb-4 text-sm font-medium"
          style={{
            letterSpacing: "normal",
            color:         "var(--tg-admin-accent-text)",
          }}
        >
          <ChevronLeft className="w-3 h-3" /> Назад
        </Link>

        <header className="mb-5">
          <p
            className="flex items-center gap-2 text-sm font-medium mb-1"
            style={{ letterSpacing: "normal", color: "var(--tg-admin-accent-text)" }}
          >
            <Package className="w-3 h-3" /> Очередь
          </p>
          <h1
            style={{
              fontFamily: "var(--font-sans)",
              fontSize:   24,
              color:      "var(--tg-app-text)",
              lineHeight: 1.1,
            }}
          >
            Заказы и отправления
          </h1>
          <p
            className="mt-1 text-sm"
            style={{
              fontFamily: "var(--font-sans)",
              fontStyle: "normal",
              color:      "var(--tg-app-label)",
            }}
          >
            {orders.length} {orders.length === 1 ? "заказ" : orders.length < 5 ? "заказа" : "заказов"}
          </p>
        </header>

        {selectedId && !selected && <p role="status" className="tg-editor-card mb-4 p-4">Заказ не найден. Проверьте ссылку.</p>}
        {terminalSelection && <section aria-label="Выбранный заказ" className="tg-editor-card mb-4 space-y-2 p-4">
          <h2 className="text-base font-semibold" style={{ color: 'var(--tg-app-text)' }}>GDT-{terminalSelection.order_number}</h2>
          <p>{orderStatusMeta(terminalSelection.status).label}</p>
          <p>{terminalSelection.customer_name ?? terminalSelection.customer_email ?? '—'}</p>
          <p>{(terminalSelection.total_cents / 100).toLocaleString('ru-RU')} {terminalSelection.waehrung ?? 'EUR'}</p>
          <p className="text-sm">Заказ закрыт. Доступен только просмотр.</p>
        </section>}

        {orders.length === 0 ? (
          <div
            className="p-6 text-center"
            style={{
              background: "var(--tg-app-surface)",
              border:     "1px solid var(--tg-app-border)",
            }}
          >
            <Package className="w-8 h-8 mx-auto mb-2" style={{ color: "var(--tg-app-label)" }} />
            <p
              className="text-sm"
              style={{
                fontFamily: "var(--font-sans)",
                fontStyle: "normal",
                color:      "var(--tg-app-label)",
              }}
            >
              Очередь пуста. Все заказы обработаны.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {orders.map(o => {
              const meta = orderStatusMeta(o.status);
              return (
                <OrderRow
                  key={o.id}
                  id={o.id}
                  orderNumber={o.order_number}
                  status={o.status === 'fulfilled' || o.status === 'completed' || o.status === 'paid' ? o.status : 'pending'}
                  trackingNumber={o.tracking_nummer}
                  trackingUrl={o.tracking_url}
                  shippingInfo={shipping.get(o.id)}
                  totalCents={o.total_cents}
                  kunde={o.customer_name ?? o.customer_email ?? "—"}
                  statusLabel={meta.label}
                  statusColor={meta.color}
                  paymentMethod={o.payment_method}
                  paymentStatus={o.payment_status}
                  anzahlungCents={o.anzahlung_cents}
                  waehrung={o.waehrung}
                />
              );
            })}
          </div>
        )}
      </main>
    </TelegramAuthGate>
  );
}
