import { AdminActionForm } from "@/components/admin/action-form";
import Link from "next/link";
import { getModuleBase } from "@/lib/module-base-server";
import { benutzerListe } from "@/lib/db/benutzer";
import {
  supportCaseSlaRows,
  supportCaseSlaSummary,
  supportCaseWorkloadRows,
  type SupportCaseSlaRow,
  type SupportCaseWorkloadRow,
} from "@/lib/db/customer-service-cases";
import { AlertTriangle, Clock3, Inbox, MessageSquareWarning, ShieldCheck, UsersRound } from "lucide-react";
import { caseAssignAction } from "../actions";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Case SLA Workload" };
export const dynamic = "force-dynamic";

const STATE_OPTIONS = ["all", "overdue", "due_soon", "on_track", "waiting_customer", "closed"];
const PRIORITY_OPTIONS = ["all", "urgent", "high", "normal", "low"];
const CATEGORY_OPTIONS = ["all", "general", "order", "payment", "fulfillment", "return", "exchange", "claim", "webhook"];

export default async function CaseWorkloadPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const base = await getModuleBase();
  const sp = await searchParams;
  const filters = {
    state: stringParam(sp.state),
    assignedTo: stringParam(sp.assigned_to),
    priority: stringParam(sp.priority),
    category: stringParam(sp.category),
  };
  const [summary, rows, workload, agents] = await Promise.all([
    supportCaseSlaSummary(),
    supportCaseSlaRows(filters),
    supportCaseWorkloadRows(),
    benutzerListe(),
  ]);

  return (
    <div className="space-y-6 max-w-7xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <p className="eyebrow">✦ Customer Service</p>
          <h1 className="list-title">Case SLA / Workload</h1>
          <p className="list-sub">Interne SLA-Übersicht für overdue Cases, Due-Soon Queue und Agent-Auslastung.</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Link href={`${base}/commerce/cases`} className="btn-line">Case Inbox</Link>
          <Link href={`${base}/commerce/operations`} className="btn-line">Operations</Link>
          <Link href={`${base}/commerce/cases/suggestions`} className="btn-line">Suggestions</Link>
          <Link href={`${base}/commerce/cases/resolutions`} className="btn-line">Resolutions</Link>
          <Link href={`${base}/commerce/cases/insights`} className="btn-line">Insights</Link>
          <Link href={`${base}/commerce/playbooks`} className="btn-line">Playbooks</Link>
          <Link href={`${base}/commerce`} className="btn-line">Commerce Layer</Link>
        </div>
      </div>

      <section className="grid grid-cols-2 lg:grid-cols-8 gap-3">
        <Mini label="Open" value={summary.open_count} icon={Inbox} accent />
        <Mini label="Overdue" value={summary.overdue_count} icon={AlertTriangle} danger />
        <Mini label="Due Soon" value={summary.due_soon_count} icon={Clock3} warn />
        <Mini label="Waiting" value={summary.waiting_customer_count} icon={ShieldCheck} />
        <Mini label="Unassigned" value={summary.unassigned_count} icon={UsersRound} warn />
        <Mini label="Drafts" value={summary.draft_count} icon={MessageSquareWarning} />
        <Mini label="Failed Msg" value={summary.failed_message_count} icon={AlertTriangle} danger={summary.failed_message_count > 0} />
        <Mini label="Avg Age" value={summary.avg_age_hours == null ? "—" : `${summary.avg_age_hours}h`} icon={Clock3} />
      </section>

      <section className="grid lg:grid-cols-3 gap-4">
        {workload.map(row => <WorkloadCard key={row.assigned_to ?? "unassigned"} row={row} />)}
        {workload.length === 0 && <div className="kpi"><p className="muted">Keine offenen Workload-Daten.</p></div>}
      </section>

      <section className="bg-vintage-white border border-vintage-sand p-5 space-y-4" style={{ borderRadius: "var(--radius-card)" }}>
        <form className="grid md:grid-cols-5 gap-3" action={`${base}/commerce/cases/workload`}>
          <select name="state" defaultValue={filters.state ?? "all"} className="field-input">
            {STATE_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
          </select>
          <select name="assigned_to" defaultValue={filters.assignedTo ?? "all"} className="field-input">
            <option value="all">all agents</option>
            <option value="unassigned">unassigned</option>
            {agents.map(agent => <option key={agent.id} value={agent.id}>{agent.name ?? agent.email}</option>)}
          </select>
          <select name="priority" defaultValue={filters.priority ?? "all"} className="field-input">
            {PRIORITY_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
          </select>
          <select name="category" defaultValue={filters.category ?? "all"} className="field-input">
            {CATEGORY_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
          </select>
          <button className="btn-coral btn-coral-sm">Filtern</button>
        </form>

        <div className="data-table-wrap">
          <div className="data-table-scroll">
            <table className="data-table">
              <thead>
                <tr><th>SLA</th><th>Case</th><th>Owner</th><th>Signals</th><th>Assign</th></tr>
              </thead>
              <tbody>
                {rows.map(row => <SlaRow key={row.case_id} row={row} base={base} agents={agents} />)}
                {rows.length === 0 && <tr><td colSpan={5} className="muted">Keine Cases für diesen Filter.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}

function SlaRow({ row, base, agents }: { row: SupportCaseSlaRow; base: string; agents: Awaited<ReturnType<typeof benutzerListe>> }) {
  return (
    <tr>
      <td>
        <Badge value={row.sla_state} tone={row.sla_state === "overdue" ? "danger" : row.sla_state === "due_soon" ? "warn" : "default"} />
        <p className="muted text-xs mt-1">due: {row.sla_due_at ? new Date(row.sla_due_at).toLocaleString("ru-RU") : "—"}</p>
        <p className="muted text-xs">{formatMinutes(row.minutes_until_due)}</p>
      </td>
      <td>
        <Link href={`${base}/commerce/cases/${row.case_id}`} className="strong link">Case #{row.case_number}</Link>
        <p className="font-medium text-vintage-espresso">{row.title}</p>
        <p className="muted text-xs">{row.customer_name ?? row.customer_email ?? "Kein Kunde"}</p>
        {row.order_id && <Link href={`${base}/bestellungen/${row.order_id}`} className="link text-xs">GDT-{String(row.order_number ?? "").padStart(4, "0")}</Link>}
      </td>
      <td>
        <p className="strong">{row.assigned_name ?? row.assigned_email ?? "Unassigned"}</p>
        <p className="muted text-xs">age: {Number(row.age_hours).toFixed(1)}h</p>
      </td>
      <td>
        <div className="flex gap-2 flex-wrap">
          <Badge value={row.priority} tone={row.priority === "urgent" ? "danger" : row.priority === "high" ? "warn" : "default"} />
          <Badge value={row.category} />
        </div>
        <p className="muted text-xs mt-1">notes {row.note_count} · messages {row.message_count}</p>
        {(row.draft_count > 0 || row.failed_message_count > 0) && <p className="text-xs text-vintage-burgundy">drafts {row.draft_count} · failed {row.failed_message_count}</p>}
      </td>
      <td>
        <AdminActionForm action={caseAssignAction.bind(null, row.case_id)} className="space-y-2 min-w-48">
          <select name="assigned_to" defaultValue={row.assigned_to ?? "unassigned"} className="field-input">
            <option value="unassigned">Unassigned</option>
            {agents.map(agent => <option key={agent.id} value={agent.id}>{agent.name ?? agent.email}</option>)}
          </select>
          <button className="btn-line w-full">Assign</button>
        </AdminActionForm>
      </td>
    </tr>
  );
}

function WorkloadCard({ row }: { row: SupportCaseWorkloadRow }) {
  return (
    <div className="bg-vintage-white border border-vintage-sand p-5" style={{ borderRadius: "var(--radius-card)" }}>
      <p className="eyebrow">Agent</p>
      <h2 className="font-serif text-xl text-vintage-espresso">{row.assigned_name ?? "Unassigned"}</h2>
      {row.assigned_email && <p className="muted text-xs">{row.assigned_email}</p>}
      <div className="grid grid-cols-3 gap-2 mt-4 text-sm">
        <Metric label="Open" value={row.open_count} />
        <Metric label="Overdue" value={row.overdue_count} danger />
        <Metric label="Due" value={row.due_soon_count} warn />
        <Metric label="Urgent" value={row.urgent_count} danger />
        <Metric label="High" value={row.high_count} warn />
        <Metric label="Failed" value={row.failed_message_count} danger={row.failed_message_count > 0} />
      </div>
    </div>
  );
}

function Metric({ label, value, warn = false, danger = false }: { label: string; value: number; warn?: boolean; danger?: boolean }) {
  const cls = danger ? "text-vintage-burgundy" : warn ? "text-vintage-gold" : "text-vintage-espresso";
  return <div><p className="muted text-xs">{label}</p><p className={`strong ${cls}`}>{value}</p></div>;
}

function Mini({ label, value, icon: Icon, accent = false, warn = false, danger = false }: { label: string; value: number | string; icon: React.ElementType; accent?: boolean; warn?: boolean; danger?: boolean }) {
  const cls = danger ? "text-vintage-burgundy" : warn ? "text-vintage-gold" : "";
  return <div className={`kpi${accent ? " kpi-accent" : ""}`}><p className="kpi-label"><Icon className="w-3.5 h-3.5" /> {label}</p><p className={`kpi-value ${cls}`}>{value}</p></div>;
}

function Badge({ value, tone = "default" }: { value: string; tone?: "default" | "warn" | "danger" }) {
  const cls = tone === "danger" ? "text-vintage-burgundy bg-vintage-burgundy/10" : tone === "warn" ? "text-vintage-gold bg-vintage-gold/10" : "text-vintage-dust bg-vintage-parchment";
  return <span className={`px-2 py-0.5 text-[10px] uppercase tracking-widest ${cls}`} style={{ borderRadius: "var(--radius-vintage)" }}>{value}</span>;
}

function formatMinutes(value: number | null): string {
  if (value == null) return "no SLA";
  const abs = Math.abs(value);
  const label = abs >= 60 ? `${Math.round(abs / 60)}h` : `${abs}m`;
  return value < 0 ? `${label} overdue` : `${label} left`;
}


function stringParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
