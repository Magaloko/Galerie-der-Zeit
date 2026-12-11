import { getModuleBase } from "@/lib/module-base-server";
import Link from "next/link";
import { ordersListe } from "@/lib/db/orders";
import { query } from "@/lib/db";
import { formatPreis, type Currency } from "@/lib/utils/preis";
import { Package, ChevronLeft, ChevronRight, SquarePen, Clock, CreditCard, Truck, Plus, FileText } from "lucide-react";
import { redirect } from 'next/navigation';
import type { Metadata } from "next";
import type { OrderStatus } from "@/types/commerce";
import { StatusChipSelect } from "./status-chip-select";
import { PeekButton } from "./peek-button";
import { OrderArchiveButton } from './archive-button';

interface StatusCounts {
  pending:   number;
  paid:      number;
  fulfilled: number;
  completed: number;
  cancelled: number;
  refunded:  number;
  gesamt:    number;
  heute_verschickt: number;
}

async function statusCounts(archived: boolean): Promise<StatusCounts> {
  const archiveFilter = archived ? 'admin_archived_at IS NOT NULL' : 'admin_archived_at IS NULL';
  const res = await query<{ status: OrderStatus; anzahl: number }>(
    `SELECT status, COUNT(*)::int AS anzahl
     FROM sebo.orders
     WHERE ${archiveFilter}
     GROUP BY status`
  );
  const heute = await query<{ anzahl: number }>(
    `SELECT COUNT(*)::int AS anzahl FROM sebo.orders
     WHERE versendet_am::date = CURRENT_DATE AND ${archiveFilter}`
  );

  const counts: StatusCounts = {
    pending: 0, paid: 0, fulfilled: 0, completed: 0, cancelled: 0, refunded: 0,
    gesamt: 0, heute_verschickt: heute.rows[0]?.anzahl ?? 0,
  };
  for (const r of res.rows) {
    counts[r.status] = r.anzahl;
    counts.gesamt   += r.anzahl;
  }
  return counts;
}

const formatBestellnummer = (n: number) => `GDZ-${String(n).padStart(4, "0")}`;

export const metadata: Metadata = { title: "Orders" };
export const dynamic = "force-dynamic";

const FILTER: Array<{ value: OrderStatus | ""; label: string }> = [
  { value: "",          label: "All"       },
  { value: "pending",   label: "Pending"   },
  { value: "paid",      label: "Paid"      },
  { value: "fulfilled", label: "Shipped"   },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
  { value: "refunded",  label: "Refunded"  },
];

export default async function BestellungenAdminPage({
  searchParams,
}: { searchParams: Promise<Record<string, string>> }) {
  const base = await getModuleBase();
  const sp = await searchParams;
  const status = FILTER.some(f=>f.value===sp.status) ? sp.status as OrderStatus : '';
  const requested = Number(sp.seite ?? '1');
  const seite = Number.isSafeInteger(requested)&&requested>0 ? Math.min(requested,100000) : 1;
  const suche = typeof sp.suche==='string' ? sp.suche.trim().slice(0,200) : '';
  const archived = sp.view === 'archive';
  const href = (nextStatus: string=status,nextPage=1,nextArchive=archived) => {
    const query=new URLSearchParams();
    if(nextArchive)query.set('view','archive');
    if(nextStatus)query.set('status',nextStatus);
    if(suche)query.set('suche',suche);
    if(nextPage>1)query.set('seite',String(nextPage));
    return `${base}/bestellungen${query.size?'?'+query.toString():''}`;
  };

  const [daten, counts] = await Promise.all([
    ordersListe({ status, seite, suche, admin_archived: archived }),
    statusCounts(archived),
  ]);
  if(seite>Math.max(1,daten.seiten))redirect(href(status,Math.max(1,daten.seiten)));

  return (
    <div className="order-admin-list space-y-6 max-w-6xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <p className="eyebrow">✦ Orders</p>
          <h1 className="list-title">Orders</h1>
          <p className="list-sub">Total orders: {counts.gesamt}</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Link href={`${base}/bestellungen/entwuerfe`} className="btn-line">
            <FileText className="w-3.5 h-3.5" /> Draft Orders
          </Link>
          <Link href={`${base}/bestellungen/neu`} className="btn-coral btn-coral-sm">
            <Plus className="w-3.5 h-3.5" /> Manual Order
          </Link>
        </div>
      </div>

      {/* KPI-Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="kpi">
          <p className="kpi-label"><Package className="w-3.5 h-3.5" /> All</p>
          <p className="kpi-value">{counts.gesamt}</p>
        </div>
        <div className="kpi kpi-accent">
          <p className="kpi-label"><Clock className="w-3.5 h-3.5" /> Awaiting Payment</p>
          <p className="kpi-value">{counts.pending}</p>
        </div>
        <div className="kpi">
          <p className="kpi-label"><CreditCard className="w-3.5 h-3.5" /> Processing</p>
          <p className="kpi-value">{counts.paid + counts.fulfilled}</p>
        </div>
        <div className="kpi">
          <p className="kpi-label"><Truck className="w-3.5 h-3.5" /> Shipped Today</p>
          <p className="kpi-value">{counts.heute_verschickt}</p>
        </div>
      </div>

      <nav aria-label="Order lists" className="filter-bar">
        <Link href={href('',1,false)} className={`filter-tab${!archived?' filter-tab-active':''}`} aria-current={!archived?'page':undefined}>Active</Link>
        <Link href={href('',1,true)} className={`filter-tab${archived?' filter-tab-active':''}`} aria-current={archived?'page':undefined}>Archive</Link>
        <Link href={`${base}/bestellungen/entwuerfe`} className="filter-tab">Draft Orders</Link>
      </nav>
      <form className="order-list-search" method="get" action={`${base}/bestellungen`}>
        {archived&&<input type="hidden" name="view" value="archive"/>}
        {status&&<input type="hidden" name="status" value={status}/>}
        <input type="search" name="suche" aria-label="Search orders" placeholder="Order #, name, or email" defaultValue={suche} maxLength={200}/><button type="submit">Search</button>
      </form>
      <div className="filter-bar" role="navigation" aria-label="Order statuses">
        {FILTER.map(f => {
          const count = f.value === ""
            ? counts.gesamt
            : counts[f.value as keyof StatusCounts] as number;
          return (
            <Link
              key={f.value}
              href={href(f.value)}
              className={`filter-tab${status === f.value ? " filter-tab-active" : ""}`}
            >
              {f.label} <span className="filter-tab-count">{count}</span>
            </Link>
          );
        })}
      </div>

      {daten.items.length === 0 ? (
        <div className="empty-state">
          <Package className="w-10 h-10 opacity-40" />
          <p className="empty-state-title">No orders found</p>
        </div>
      ) : (
        <>
          {/* Mobile: Karten (statt horizontal scrollender Tabelle) */}
          <div className="md:hidden space-y-3">
            {daten.items.map(o => (
              <div key={o.id} className="list-card p-3"
                   style={{ background: "var(--color-app-surface)", border: "1px solid var(--color-line)", borderRadius: "var(--radius-app)" }}>
                <div className="flex items-center justify-between gap-3">
                  <span className="mono">{formatBestellnummer(o.order_number)}</span>
                  <span className="num strong">{formatPreis(o.total_cents / 100, orderCurrency(o.waehrung))}</span>
                </div>
                <div className="flex items-start justify-between gap-3 mt-1.5">
                  <div className="min-w-0">
                    <p className="strong truncate">{o.customer_name ?? "Guest"}</p>
                    <p className="muted truncate">{o.customer_email}</p>
                  </div>
                  <span className="muted shrink-0 text-xs">{new Date(o.erstellt_am).toLocaleDateString("en-US")}</span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-3" style={{ borderTop: "1px solid var(--color-line)" }}>
                  <StatusChipSelect key={`${o.id}:${o.status}`} orderId={o.id} initial={o.status} orderNumber={o.order_number} />
                  <div className="order-row-actions">
                    <PeekButton orderId={o.id} />
                    <Link href={`${base}/bestellungen/${o.id}`}><SquarePen size={16} aria-hidden="true"/>Edit</Link>
                    <OrderArchiveButton id={o.id} archived={archived} orderNumber={o.order_number}/>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop: Tabelle */}
          <div className="data-table-wrap hidden md:block">
          <div className="data-table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Date</th>
                  <th>Customer</th>
                  <th className="num">Total</th>
                  <th className="center">Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {daten.items.map(o => {
                  return (
                    <tr key={o.id}>
                      <td className="mono">{formatBestellnummer(o.order_number)}</td>
                      <td className="muted">{new Date(o.erstellt_am).toLocaleDateString("en-US")}</td>
                      <td>
                        <p className="strong truncate max-w-48">{o.customer_name ?? "Guest"}</p>
                        <p className="muted truncate max-w-48">{o.customer_email}</p>
                      </td>
                      <td className="num strong">{formatPreis(o.total_cents / 100, orderCurrency(o.waehrung))}</td>
                      <td className="center">
                        <StatusChipSelect key={`${o.id}:${o.status}`} orderId={o.id} initial={o.status} orderNumber={o.order_number} />
                      </td>
                      <td className="num">
                        <div className="order-row-actions justify-end">
                          <PeekButton orderId={o.id} />
                          <Link href={`${base}/bestellungen/${o.id}`}><SquarePen size={16} aria-hidden="true"/>Edit</Link>
                          <OrderArchiveButton id={o.id} archived={archived} orderNumber={o.order_number}/>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </div>
        </>
      )}

      {daten.seiten > 1 && (
        <div className="flex items-center justify-between pt-4">
          <p className="list-sub">Page {daten.seite} of {daten.seiten}</p>
          <div className="flex gap-2">
            {daten.seite > 1 && (
              <Link href={href(status,daten.seite-1)} className="btn-line">
                <ChevronLeft className="w-3.5 h-3.5" /> Previous
              </Link>
            )}
            {daten.seite < daten.seiten && (
              <Link href={href(status,daten.seite+1)} className="btn-line">
                Next <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function orderCurrency(value: string | null | undefined): Currency {
  return value === "EUR" || value === "USD" || value === "RUB" || value === "KZT" ? value : "USD";
}
