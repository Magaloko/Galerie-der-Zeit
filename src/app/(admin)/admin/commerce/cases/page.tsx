import { AdminActionForm } from "@/components/admin/action-form";
import Link from "next/link";
import { getModuleBase } from "@/lib/module-base-server";
import { customerServiceCasesListe, customerServiceCaseSummary, type CustomerServiceCaseRow, type SupportCasePriority, type SupportCaseStatus } from "@/lib/db/customer-service-cases";
import { Activity, AlertTriangle, ClipboardList, CreditCard, Inbox, MessageSquareText, RotateCcw, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { caseCreateFromSourceAction, caseNoteAddAction, caseUpdateAction } from "./actions";

export const metadata: Metadata = { title: "Customer Service Cases" };
export const dynamic = "force-dynamic";

const CATEGORY_OPTIONS = ["all", "general", "order", "payment", "fulfillment", "return", "exchange", "claim", "webhook"];
const STATUS_OPTIONS = ["all", "open", "pending", "waiting_customer", "resolved", "closed", "cancelled"];
const PRIORITY_OPTIONS = ["all", "urgent", "high", "normal", "low"];
const UPDATE_STATUS: SupportCaseStatus[] = ["open", "pending", "waiting_customer", "resolved", "closed", "cancelled"];
const UPDATE_PRIORITY: SupportCasePriority[] = ["urgent", "high", "normal", "low"];

export default async function CustomerServiceCasesPage({
  searchParams,
}: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const base = await getModuleBase();
  const sp = await searchParams;
  const filters = {
    category: stringParam(sp.category),
    status: stringParam(sp.status),
    priority: stringParam(sp.priority),
    q: stringParam(sp.q),
  };
  const [summary, cases] = await Promise.all([
    customerServiceCaseSummary(),
    customerServiceCasesListe(filters),
  ]);

  return (
    <div className="space-y-6 max-w-7xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <p className="eyebrow">✦ Customer Service</p>
          <h1 className="list-title">Case Inbox</h1>
          <p className="list-sub">Zentrale Service-Inbox für Orders, Returns, Claims, Exchanges, Payments und Webhook-Failures.</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Link href={`${base}/commerce/operations`} className="btn-line">Operations</Link>
          <Link href={`${base}/commerce/cases/workload`} className="btn-line">SLA / Workload</Link>
          <Link href={`${base}/commerce/cases/suggestions`} className="btn-line">Suggestions</Link>
          <Link href={`${base}/commerce/cases/resolutions`} className="btn-line">Resolutions</Link>
          <Link href={`${base}/commerce/cases/insights`} className="btn-line">Insights</Link>
          <Link href={`${base}/commerce/playbooks`} className="btn-line">Playbooks</Link>
          <Link href={`${base}/commerce/events`} className="btn-line">Events</Link>
          <Link href={`${base}/commerce`} className="btn-line">Commerce Layer</Link>
        </div>
      </div>

      <section className="grid grid-cols-2 lg:grid-cols-8 gap-3">
        <Mini label="Open" value={summary.total_open} icon={Inbox} accent />
        <Mini label="Cases" value={summary.persisted_open} icon={ClipboardList} />
        <Mini label="Candidates" value={summary.candidate_count} icon={Activity} />
        <Mini label="Urgent" value={summary.urgent_count} icon={AlertTriangle} />
        <Mini label="High" value={summary.high_count} icon={ShieldCheck} />
        <Mini label="Payments" value={summary.payment_count} icon={CreditCard} />
        <Mini label="Returns" value={summary.return_count} icon={RotateCcw} />
        <Mini label="Oldest" value={summary.oldest_created_at ? new Date(summary.oldest_created_at).toLocaleDateString("ru-RU") : "—"} icon={MessageSquareText} />
      </section>

      <section className="bg-vintage-white border border-vintage-sand p-5 space-y-4" style={{ borderRadius: "var(--radius-card)" }}>
        <form className="grid md:grid-cols-5 gap-3" action={`${base}/commerce/cases`}>
          <select name="category" defaultValue={filters.category ?? "all"} className="field-input">
            {CATEGORY_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
          </select>
          <select name="status" defaultValue={filters.status ?? "all"} className="field-input">
            {STATUS_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
          </select>
          <select name="priority" defaultValue={filters.priority ?? "all"} className="field-input">
            {PRIORITY_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
          </select>
          <input name="q" defaultValue={filters.q ?? ""} placeholder="Order, Kunde, Quelle, Case" className="field-input" />
          <button className="btn-coral btn-coral-sm">Filtern</button>
        </form>

        <div className="data-table-wrap">
          <div className="data-table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Case</th>
                  <th>Kunde / Order</th>
                  <th>Quelle</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {cases.map(row => <CaseRow key={row.inbox_id} row={row} base={base} />)}
                {cases.length === 0 && <tr><td colSpan={5} className="muted">Keine Cases oder Kandidaten für diesen Filter.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}

function CaseRow({ row, base }: { row: CustomerServiceCaseRow; base: string }) {
  return (
    <tr>
      <td>
        {row.persisted && row.case_id ? (
          <Link className="strong link" href={`${base}/commerce/cases/${row.case_id}`}>Case #{row.case_number}</Link>
        ) : (
          <p className="strong">Candidate</p>
        )}
        <p className="font-medium text-vintage-espresso">{row.title}</p>
        {row.detail && <p className="muted text-xs max-w-md">{row.detail}</p>}
        <div className="flex gap-2 flex-wrap mt-2">
          <Badge value={row.category} />
          <Badge value={row.priority} tone={row.priority === "urgent" ? "danger" : row.priority === "high" ? "warn" : "default"} />
        </div>
      </td>
      <td>
        <p className="strong">{row.customer_name ?? row.customer_email ?? "—"}</p>
        {row.customer_email && <p className="muted text-xs">{row.customer_email}</p>}
        {row.order_id ? (
          <Link href={`${base}/bestellungen/${row.order_id}`} className="link text-xs">GDT-{String(row.order_number ?? "").padStart(4, "0")}</Link>
        ) : <p className="muted text-xs">Keine Order verknüpft</p>}
      </td>
      <td>
        <p className="mono text-xs">{row.source_type ?? "manual"}</p>
        {row.source_id && <p className="muted text-xs truncate max-w-xs">{row.source_id}</p>}
        <p className="muted text-xs">notes: {row.note_count}</p>
        <p className="muted text-xs">updated: {new Date(row.updated_at).toLocaleString("ru-RU")}</p>
      </td>
      <td>
        <p className="mono">{row.status}</p>
        <p className="muted text-xs">created: {new Date(row.created_at).toLocaleString("ru-RU")}</p>
      </td>
      <td>
        {row.persisted && row.case_id ? (
          <div className="space-y-3 min-w-64">
            <AdminActionForm action={caseUpdateAction.bind(null, row.case_id)} className="grid grid-cols-2 gap-2">
              <select name="status" defaultValue={row.status} className="field-input">
                {UPDATE_STATUS.map(option => <option key={option} value={option}>{option}</option>)}
              </select>
              <select name="priority" defaultValue={row.priority} className="field-input">
                {UPDATE_PRIORITY.map(option => <option key={option} value={option}>{option}</option>)}
              </select>
              <button className="btn-line col-span-2">Case aktualisieren</button>
            </AdminActionForm>
            <AdminActionForm action={caseNoteAddAction.bind(null, row.case_id)} className="space-y-2">
              <textarea name="body" className="field-input min-h-20" placeholder="Interne Notiz" />
              <button className="btn-coral btn-coral-sm">Notiz speichern</button>
            </AdminActionForm>
          </div>
        ) : row.source_type && row.source_id ? (
          <AdminActionForm action={caseCreateFromSourceAction.bind(null, row.source_type, row.source_id)}>
            <button className="btn-coral btn-coral-sm">Case erstellen</button>
          </AdminActionForm>
        ) : <span className="muted text-xs">Keine Action</span>}
      </td>
    </tr>
  );
}


function stringParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function Mini({ label, value, icon: Icon, accent = false }: { label: string; value: number | string; icon: React.ElementType; accent?: boolean }) {
  return <div className={`kpi${accent ? " kpi-accent" : ""}`}><p className="kpi-label"><Icon className="w-3.5 h-3.5" /> {label}</p><p className="kpi-value">{value}</p></div>;
}

function Badge({ value, tone = "default" }: { value: string; tone?: "default" | "warn" | "danger" }) {
  const cls = tone === "danger" ? "text-vintage-burgundy bg-vintage-burgundy/10" : tone === "warn" ? "text-vintage-gold bg-vintage-gold/10" : "text-vintage-dust bg-vintage-parchment";
  return <span className={`px-2 py-0.5 text-[10px] uppercase tracking-widest ${cls}`} style={{ borderRadius: "var(--radius-vintage)" }}>{value}</span>;
}
