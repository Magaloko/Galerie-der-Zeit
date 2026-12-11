import { AdminActionForm } from "@/components/admin/action-form";
import Link from "next/link";
import { getModuleBase } from "@/lib/module-base-server";
import { failurePlaybooksListe, failurePlaybookSummary, type FailurePlaybookRow } from "@/lib/db/provider-failure-playbooks";
import { formatPreis, type Currency } from "@/lib/utils/preis";
import { Activity, AlertTriangle, CreditCard, RadioTower, Repeat2, ShieldCheck } from "lucide-react";
import { failurePaymentResolveAction, failureWebhookResolveAction, failureWebhookRetryAction } from "./actions";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Failure Playbooks" };
export const dynamic = "force-dynamic";

const KIND_OPTIONS = ["all", "webhook", "payment"];
const SEVERITY_OPTIONS = ["all", "critical", "warn", "info"];
const STATUS_OPTIONS = ["all", "processing", "failed", "cancelled"];
const PROVIDER_OPTIONS = ["all", "stripe", "kaspi", "telegram", "telegram_payments", "manual", "bank_transfer"];

export default async function CommerceFailurePlaybooksPage({
  searchParams,
}: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const base = await getModuleBase();
  const sp = await searchParams;
  const filters = {
    kind: stringParam(sp.kind),
    provider: stringParam(sp.provider),
    status: stringParam(sp.status),
    severity: stringParam(sp.severity),
    q: stringParam(sp.q),
  };
  const [summary, failures] = await Promise.all([
    failurePlaybookSummary(),
    failurePlaybooksListe(filters),
  ]);

  return (
    <div className="space-y-6 max-w-7xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <p className="eyebrow">✦ Commerce Reliability</p>
          <h1 className="list-title">Provider Failure Playbooks</h1>
          <p className="list-sub">Runbooks für offene Webhook- und Payment-Provider-Failures. Keine externen Provider-Aktionen werden automatisch ausgeführt.</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Link href={`${base}/commerce/operations`} className="btn-line">Operations</Link>
          <Link href={`${base}/commerce/cases`} className="btn-line">Cases</Link>
          <Link href={`${base}/commerce/events`} className="btn-line">Events</Link>
          <Link href={`${base}/commerce`} className="btn-line">Commerce Layer</Link>
        </div>
      </div>

      <section className="grid grid-cols-2 lg:grid-cols-7 gap-3">
        <Mini label="Open" value={summary.total_open} icon={Activity} accent />
        <Mini label="Critical" value={summary.critical_count} icon={AlertTriangle} />
        <Mini label="Warn" value={summary.warn_count} icon={AlertTriangle} />
        <Mini label="Webhooks" value={summary.webhook_count} icon={RadioTower} />
        <Mini label="Payments" value={summary.payment_count} icon={CreditCard} />
        <Mini label="Retry Requested" value={summary.retry_requested_count} icon={Repeat2} />
        <Mini label="Oldest Due" value={summary.oldest_due_at ? new Date(summary.oldest_due_at).toLocaleDateString("ru-RU") : "—"} icon={ShieldCheck} />
      </section>

      <section className="bg-vintage-white border border-vintage-sand p-5 space-y-4" style={{ borderRadius: "var(--radius-card)" }}>
        <form className="grid md:grid-cols-6 gap-3" action={`${base}/commerce/playbooks`}>
          <select name="kind" defaultValue={filters.kind ?? "all"} className="field-input">
            {KIND_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
          </select>
          <select name="provider" defaultValue={filters.provider ?? "all"} className="field-input">
            {PROVIDER_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
          </select>
          <select name="status" defaultValue={filters.status ?? "all"} className="field-input">
            {STATUS_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
          </select>
          <select name="severity" defaultValue={filters.severity ?? "all"} className="field-input">
            {SEVERITY_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
          </select>
          <input name="q" defaultValue={filters.q ?? ""} placeholder="Order, Provider, Event, Playbook" className="field-input" />
          <button className="btn-coral btn-coral-sm">Filtern</button>
        </form>

        <div className="data-table-wrap">
          <div className="data-table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Failure</th>
                  <th>Playbook</th>
                  <th>Order</th>
                  <th>Status</th>
                  <th>Steps</th>
                  <th>Resolve</th>
                </tr>
              </thead>
              <tbody>
                {failures.map(failure => <FailureRow key={failure.failure_id} failure={failure} base={base} />)}
                {failures.length === 0 && <tr><td colSpan={6} className="muted">Keine offenen Failure Playbooks für diesen Filter.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}

function FailureRow({ failure, base }: { failure: FailurePlaybookRow; base: string }) {
  const id = parseFailureId(failure.failure_id);
  return (
    <tr>
      <td>
        <p className="strong">{failure.provider ?? "provider"} · {failure.event_kind}</p>
        <p className="mono text-xs">{failure.event_type}</p>
        <p className="muted text-xs truncate max-w-xs">{failure.ref_id ?? failure.failure_id}</p>
        <Severity severity={failure.severity} />
      </td>
      <td>
        <p className="strong">{failure.playbook_title}</p>
        <p className="muted text-xs max-w-md">{failure.playbook_summary}</p>
        <p className="text-xs text-vintage-gold mt-1">{failure.recommended_action}</p>
      </td>
      <td>
        {failure.order_id ? (
          <Link className="link" href={`${base}/bestellungen/${failure.order_id}`}>GDT-{String(failure.order_number ?? "").padStart(4, "0")}</Link>
        ) : <span className="muted">—</span>}
        {failure.amount_cents != null && <p className="num strong text-xs">{formatPreis(failure.amount_cents / 100, currency(failure.waehrung))}</p>}
      </td>
      <td>
        <p className="mono">{failure.status}</p>
        <p className="muted text-xs">resolution: {failure.resolution_status}</p>
        {failure.retry_count > 0 && <p className="muted text-xs">retry requests: {failure.retry_count}</p>}
        <p className="muted text-xs">due: {failure.due_at ? new Date(failure.due_at).toLocaleString("ru-RU") : "—"}</p>
      </td>
      <td>
        <ol className="list-decimal pl-4 space-y-1 text-xs text-vintage-dust max-w-md">
          {failure.playbook_steps.map((step, idx) => <li key={`${failure.failure_id}-${idx}`}>{step}</li>)}
        </ol>
      </td>
      <td>
        {failure.event_kind === "webhook" && id.provider && id.eventId ? (
          <div className="space-y-2 min-w-56">
            <AdminActionForm action={failureWebhookRetryAction.bind(null, id.provider, id.eventId, failure.order_id)} className="space-y-2">
              <input name="note" className="field-input" placeholder="Retry note optional" />
              <button className="btn-line">Retry intern anfordern</button>
            </AdminActionForm>
            <AdminActionForm action={failureWebhookResolveAction.bind(null, id.provider, id.eventId, failure.order_id)} className="space-y-2">
              <input name="note" className="field-input" placeholder="Resolution note" />
              <button className="btn-coral btn-coral-sm">Resolved</button>
            </AdminActionForm>
          </div>
        ) : failure.event_kind === "payment" && id.recordId ? (
          <AdminActionForm action={failurePaymentResolveAction.bind(null, id.recordId, failure.order_id)} className="space-y-2 min-w-56">
            <input name="note" className="field-input" placeholder="Resolution note" />
            <label className="flex items-center gap-2 text-xs muted"><input type="checkbox" name="ignore" /> ignore statt resolved</label>
            <button className="btn-coral btn-coral-sm">Payment resolved</button>
          </AdminActionForm>
        ) : <span className="muted text-xs">Detail prüfen</span>}
      </td>
    </tr>
  );
}

function parseFailureId(failureId: string): { provider?: string; eventId?: string; recordId?: string } {
  if (failureId.startsWith("webhook:")) {
    const rest = failureId.slice("webhook:".length);
    const idx = rest.indexOf(":");
    if (idx === -1) return { eventId: rest };
    return { provider: rest.slice(0, idx), eventId: rest.slice(idx + 1) };
  }
  if (failureId.startsWith("payment:")) return { recordId: failureId.slice("payment:".length) };
  return {};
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
