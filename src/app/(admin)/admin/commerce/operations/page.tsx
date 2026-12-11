import Link from "next/link";
import { getModuleBase } from "@/lib/module-base-server";
import { orderOperationsListe, orderOperationsSummary } from "@/lib/db/order-operations";
import { formatPreis, type Currency } from "@/lib/utils/preis";
import { OperationQuickActions } from "./operation-quick-actions";
import { AlertTriangle, Activity, Clock3, CreditCard, PackageCheck, RadioTower, RotateCcw, Wrench } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Order Operations" };
export const dynamic = "force-dynamic";

const QUEUE_OPTIONS = ["all", "payment", "fulfillment", "tracking", "webhook", "return", "refund", "restock", "exchange", "claim"];
const SEVERITY_OPTIONS = ["all", "critical", "warn", "info"];
const STATUS_OPTIONS = ["all", "pending", "unpaid", "partial", "failed", "cancelled", "not_fulfilled", "requested", "approved", "received", "reviewing", "open"];

export default async function OrderOperationsPage({
  searchParams,
}: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const base = await getModuleBase();
  const sp = await searchParams;
  const filters = {
    queue: stringParam(sp.queue),
    severity: stringParam(sp.severity),
    status: stringParam(sp.status),
    q: stringParam(sp.q),
  };

  const [summary, operations] = await Promise.all([
    orderOperationsSummary(),
    orderOperationsListe(filters),
  ]);

  return (
    <div className="space-y-6 max-w-7xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <p className="eyebrow">✦ Commerce Operations</p>
          <h1 className="list-title">Order Operations Cockpit</h1>
          <p className="list-sub">Priorisierte Arbeitsliste für Payments, Fulfillment, Tracking, Webhooks, Returns, Refunds, Exchanges und Claims.</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Link href={`${base}/commerce`} className="btn-line">Commerce Layer</Link>
          <Link href={`${base}/commerce/events`} className="btn-line">Events</Link>
          <Link href={`${base}/commerce/cases`} className="btn-line">Cases</Link>
          <Link href={`${base}/commerce/playbooks`} className="btn-line">Playbooks</Link>
          <Link href={`${base}/bestellungen`} className="btn-line">Bestellungen</Link>
        </div>
      </div>

      <section className="grid grid-cols-2 lg:grid-cols-7 gap-3">
        <Mini label="Open" value={summary.total_open} icon={Activity} accent />
        <Mini label="Critical" value={summary.critical_count} icon={AlertTriangle} />
        <Mini label="Warn" value={summary.warn_count} icon={AlertTriangle} />
        <Mini label="Payment" value={summary.payment_count} icon={CreditCard} />
        <Mini label="Fulfillment" value={summary.fulfillment_count} icon={PackageCheck} />
        <Mini label="Post-Order" value={summary.post_order_count} icon={RotateCcw} />
        <Mini label="Webhooks" value={summary.webhook_count} icon={RadioTower} />
      </section>

      <section className="bg-vintage-white border border-vintage-sand p-5 space-y-4" style={{ borderRadius: "var(--radius-card)" }}>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h2 className="font-serif text-xl text-vintage-espresso flex items-center gap-2"><Wrench className="w-4 h-4 text-vintage-gold" /> Arbeitsliste</h2>
            <p className="muted text-sm">Sortiert nach Priorität, Fälligkeit und Alter. Älteste Fälligkeit: {summary.oldest_due_at ? new Date(summary.oldest_due_at).toLocaleString("ru-RU") : "—"}</p>
          </div>
          <Link href={`${base}/commerce/operations`} className="btn-line">Filter zurücksetzen</Link>
        </div>

        <form className="grid md:grid-cols-5 gap-3" action={`${base}/commerce/operations`}>
          <select name="queue" defaultValue={filters.queue ?? "all"} className="field-input">
            {QUEUE_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
          </select>
          <select name="severity" defaultValue={filters.severity ?? "all"} className="field-input">
            {SEVERITY_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
          </select>
          <select name="status" defaultValue={filters.status ?? "all"} className="field-input">
            {STATUS_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
          </select>
          <input name="q" defaultValue={filters.q ?? ""} placeholder="Order, Kunde, Queue, Provider" className="field-input" />
          <button className="btn-coral btn-coral-sm">Filtern</button>
        </form>

        <div className="data-table-wrap">
          <div className="data-table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Priorität</th>
                  <th>Queue</th>
                  <th>Aufgabe</th>
                  <th>Order</th>
                  <th>Kunde</th>
                  <th>Status</th>
                  <th>Fällig</th>
                  <th className="num">Betrag</th>
                  <th>Quick Action</th>
                </tr>
              </thead>
              <tbody>
                {operations.map(op => (
                  <tr key={op.operation_id}>
                    <td>
                      <p className="strong">{op.priority}</p>
                      <Severity severity={op.severity} />
                    </td>
                    <td>
                      <p className="mono">{op.queue}</p>
                      {op.provider && <p className="muted text-xs">{op.provider}</p>}
                    </td>
                    <td>
                      <p className="strong">{op.title}</p>
                      <p className="muted text-xs max-w-md">{op.detail ?? op.operation_type}</p>
                      <p className="text-xs text-vintage-gold mt-1">{op.primary_action}</p>
                    </td>
                    <td>
                      {op.order_id ? (
                        <Link className="link" href={`${base}/bestellungen/${op.order_id}`}>GDT-{String(op.order_number ?? "").padStart(4, "0")}</Link>
                      ) : <span className="muted">—</span>}
                      {op.sales_channel_name && <p className="muted text-xs">{op.sales_channel_name}</p>}
                      {op.shipping_option_name && <p className="muted text-xs">{op.shipping_option_name}</p>}
                    </td>
                    <td>
                      <p className="strong truncate max-w-44">{op.customer_name ?? "Gast"}</p>
                      <p className="muted text-xs truncate max-w-44">{op.customer_email ?? "—"}</p>
                    </td>
                    <td><span className="mono">{op.status}</span></td>
                    <td>
                      <p className="mono text-xs">{op.due_at ? new Date(op.due_at).toLocaleString("ru-RU") : "—"}</p>
                      <p className="muted text-xs"><Clock3 className="inline w-3 h-3" /> {new Date(op.created_at).toLocaleDateString("ru-RU")}</p>
                    </td>
                    <td className="num strong">{op.amount_cents == null ? "—" : formatPreis(op.amount_cents / 100, currency(op.waehrung))}</td>
                    <td><OperationQuickActions operation={op} /></td>
                  </tr>
                ))}
                {operations.length === 0 && <tr><td colSpan={9} className="muted">Keine offenen Operations für diesen Filter.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}

function stringParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function currency(value: string | null | undefined): Currency {
  return value === "EUR" || value === "USD" || value === "RUB" || value === "KZT" ? value : "KZT";
}

function Mini({ label, value, icon: Icon, accent = false }: { label: string; value: number | string; icon: React.ElementType; accent?: boolean }) {
  return <div className={`kpi${accent ? " kpi-accent" : ""}`}><p className="kpi-label"><Icon className="w-3.5 h-3.5" /> {label}</p><p className="kpi-value">{value}</p></div>;
}

function Severity({ severity }: { severity: string }) {
  const cls = severity === "critical" ? "text-vintage-burgundy" : severity === "warn" ? "text-vintage-gold" : "text-vintage-sage";
  return <p className={`text-xs ${cls}`}>{severity}</p>;
}
