import Link from "next/link";
import { getModuleBase } from "@/lib/module-base-server";
import { commerceEventsListe, commerceEventSummary } from "@/lib/db/commerce-events";
import { formatPreis, type Currency } from "@/lib/utils/preis";
import { Activity, AlertTriangle, Clock3, CreditCard, RadioTower } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Commerce Events" };
export const dynamic = "force-dynamic";

const KIND_OPTIONS = ["all", "webhook", "payment", "fulfillment", "return", "refund", "restock", "exchange", "claim", "promotion", "tax", "audit"];
const SEVERITY_OPTIONS = ["all", "info", "warn", "critical"];
const STATUS_OPTIONS = ["all", "processing", "processed", "recorded", "failed", "cancelled", "paid", "pending", "fulfilled"];

export default async function CommerceEventsPage({
  searchParams,
}: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const base = await getModuleBase();
  const sp = await searchParams;
  const filters = {
    kind: stringParam(sp.kind),
    severity: stringParam(sp.severity),
    status: stringParam(sp.status),
    q: stringParam(sp.q),
  };
  const [summary, events] = await Promise.all([
    commerceEventSummary(),
    commerceEventsListe(filters),
  ]);

  return (
    <div className="space-y-6 max-w-7xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <p className="eyebrow">✦ Commerce Observability</p>
          <h1 className="list-title">Commerce Events</h1>
          <p className="list-sub">Checkout-, Payment-, Fulfillment-, Promotion-, Tax-, Webhook- und Audit-Events zentral gefiltert.</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Link href={`${base}/commerce`} className="btn-line">Commerce Layer</Link>
          <Link href={`${base}/commerce/operations`} className="btn-line">Operations</Link>
          <Link href={`${base}/commerce/cases`} className="btn-line">Cases</Link>
          <Link href={`${base}/commerce/playbooks`} className="btn-line">Playbooks</Link>
          <Link href={`${base}/bestellungen`} className="btn-line">Bestellungen</Link>
        </div>
      </div>

      <section className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <Mini label="24h" value={summary.last_24h} icon={Clock3} />
        <Mini label="7 Tage" value={summary.last_7d} icon={Activity} />
        <Mini label="Warn" value={summary.warn_count} icon={AlertTriangle} />
        <Mini label="Critical" value={summary.critical_count} icon={AlertTriangle} />
        <Mini label="Open Webhooks" value={summary.open_webhooks} icon={RadioTower} />
        <Mini label="Failed Payments" value={summary.failed_payments} icon={CreditCard} />
      </section>

      <section className="bg-vintage-white border border-vintage-sand p-5 space-y-4" style={{ borderRadius: "var(--radius-card)" }}>
        <form className="grid md:grid-cols-5 gap-3" action={`${base}/commerce/events`}>
          <select name="kind" defaultValue={filters.kind ?? "all"} className="field-input">
            {KIND_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
          </select>
          <select name="severity" defaultValue={filters.severity ?? "all"} className="field-input">
            {SEVERITY_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
          </select>
          <select name="status" defaultValue={filters.status ?? "all"} className="field-input">
            {STATUS_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
          </select>
          <input name="q" defaultValue={filters.q ?? ""} placeholder="Order, Provider, Ref, Text" className="field-input" />
          <button className="btn-coral btn-coral-sm">Filtern</button>
        </form>

        <div className="data-table-wrap">
          <div className="data-table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Zeit</th>
                  <th>Kind</th>
                  <th>Event</th>
                  <th>Status</th>
                  <th>Order</th>
                  <th>Provider</th>
                  <th className="num">Betrag</th>
                </tr>
              </thead>
              <tbody>
                {events.map(event => (
                  <tr key={event.event_id}>
                    <td>
                      <p className="mono">{new Date(event.created_at).toLocaleString("ru-RU")}</p>
                      <Severity severity={event.severity} />
                    </td>
                    <td><span className="mono">{event.event_kind}</span></td>
                    <td>
                      <p className="strong">{event.title}</p>
                      <p className="muted text-xs">{event.detail ?? event.event_type}</p>
                      {event.ref_id && <p className="mono text-xs truncate max-w-xs">{event.ref_id}</p>}
                    </td>
                    <td>{event.status}</td>
                    <td>
                      {event.order_id ? (
                        <Link className="link" href={`${base}/bestellungen/${event.order_id}`}>GDT-{String(event.order_number ?? "").padStart(4, "0")}</Link>
                      ) : <span className="muted">-</span>}
                    </td>
                    <td>{event.provider ?? event.actor ?? "system"}</td>
                    <td className="num strong">{event.amount_cents == null ? "-" : formatPreis(event.amount_cents / 100, currency(event.waehrung))}</td>
                  </tr>
                ))}
                {events.length === 0 && <tr><td colSpan={7} className="muted">Keine Events für diesen Filter.</td></tr>}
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

function Mini({ label, value, icon: Icon }: { label: string; value: number | string; icon: React.ElementType }) {
  return <div className="kpi"><p className="kpi-label"><Icon className="w-3.5 h-3.5" /> {label}</p><p className="kpi-value">{value}</p></div>;
}

function Severity({ severity }: { severity: string }) {
  const cls = severity === "critical" ? "text-vintage-burgundy" : severity === "warn" ? "text-vintage-gold" : "text-vintage-sage";
  return <p className={`text-xs ${cls}`}>{severity}</p>;
}
