import { AdminActionForm } from "@/components/admin/action-form";
import Link from "next/link";
import { getModuleBase } from "@/lib/module-base-server";
import {
  supportCaseSuggestionSummary,
  supportCaseSuggestionsListe,
  type SupportCaseSuggestionRow,
} from "@/lib/db/customer-service-cases";
import { AlertTriangle, Bot, CheckCircle2, Lightbulb, MessageSquareText, ShieldCheck, UserRoundPlus } from "lucide-react";
import { caseSuggestionApplyAction, caseSuggestionDismissAction } from "../actions";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Case Safe Suggestions" };
export const dynamic = "force-dynamic";

const SEVERITY_OPTIONS = ["all", "critical", "warn", "info"];
const ACTION_OPTIONS = ["all", "set_priority", "assign_owner", "set_status", "use_template", "next_step"];
const CATEGORY_OPTIONS = ["all", "general", "order", "payment", "fulfillment", "return", "exchange", "claim", "webhook"];

export default async function CaseSuggestionsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const base = await getModuleBase();
  const sp = await searchParams;
  const filters = {
    severity: stringParam(sp.severity),
    actionType: stringParam(sp.action_type),
    category: stringParam(sp.category),
  };
  const [summary, suggestions] = await Promise.all([
    supportCaseSuggestionSummary(),
    supportCaseSuggestionsListe(filters),
  ]);

  return (
    <div className="space-y-6 max-w-7xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <p className="eyebrow">✦ Customer Service</p>
          <h1 className="list-title">Case Safe Suggestions</h1>
          <p className="list-sub">Regelbasierte interne Vorschläge. Keine automatische Aktion, kein Kundensend, kein Provider-Call.</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Link href={`${base}/commerce/cases`} className="btn-line">Case Inbox</Link>
          <Link href={`${base}/commerce/cases/workload`} className="btn-line">SLA / Workload</Link>
          <Link href={`${base}/commerce/cases/resolutions`} className="btn-line">Resolutions</Link>
          <Link href={`${base}/commerce/cases/insights`} className="btn-line">Insights</Link>
          <Link href={`${base}/commerce/playbooks`} className="btn-line">Playbooks</Link>
          <Link href={`${base}/commerce`} className="btn-line">Commerce Layer</Link>
        </div>
      </div>

      <section className="grid grid-cols-2 lg:grid-cols-7 gap-3">
        <Mini label="Open" value={summary.total_open} icon={Lightbulb} accent />
        <Mini label="Critical" value={summary.critical_count} icon={AlertTriangle} danger />
        <Mini label="Warn" value={summary.warn_count} icon={ShieldCheck} warn />
        <Mini label="Priority" value={summary.priority_count} icon={CheckCircle2} />
        <Mini label="Owner" value={summary.owner_count} icon={UserRoundPlus} />
        <Mini label="Templates" value={summary.template_count} icon={MessageSquareText} />
        <Mini label="Next Step" value={summary.next_step_count} icon={Bot} />
      </section>

      <section className="bg-vintage-white border border-vintage-sand p-5 space-y-4" style={{ borderRadius: "var(--radius-card)" }}>
        <form className="grid md:grid-cols-4 gap-3" action={`${base}/commerce/cases/suggestions`}>
          <select name="severity" defaultValue={filters.severity ?? "all"} className="field-input">
            {SEVERITY_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
          </select>
          <select name="action_type" defaultValue={filters.actionType ?? "all"} className="field-input">
            {ACTION_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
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
                <tr><th>Suggestion</th><th>Case</th><th>Empfehlung</th><th>Reason</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {suggestions.map(row => <SuggestionRow key={row.suggestion_id} row={row} base={base} />)}
                {suggestions.length === 0 && <tr><td colSpan={5} className="muted">Keine offenen Vorschläge für diesen Filter.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}

function SuggestionRow({ row, base }: { row: SupportCaseSuggestionRow; base: string }) {
  return (
    <tr>
      <td>
        <Badge value={row.severity} tone={row.severity === "critical" ? "danger" : row.severity === "warn" ? "warn" : "default"} />
        <p className="strong mt-2">{row.title}</p>
        <p className="mono text-xs">{row.rule_key}</p>
        <p className="muted text-xs">confidence {Number(row.confidence).toFixed(2)}</p>
      </td>
      <td>
        <Link href={`${base}/commerce/cases/${row.case_id}`} className="strong link">Case #{row.case_number}</Link>
        <p className="font-medium text-vintage-espresso">{row.case_title}</p>
        <p className="muted text-xs">{row.customer_name ?? row.customer_email ?? "Kein Kunde"}</p>
        {row.order_id && <Link href={`${base}/bestellungen/${row.order_id}`} className="link text-xs">GDT-{String(row.order_number ?? "").padStart(4, "0")}</Link>}
      </td>
      <td>
        <p className="mono">{row.action_type}</p>
        {row.suggested_priority && <p className="muted text-xs">Priority: {row.priority} → {row.suggested_priority}</p>}
        {row.suggested_assigned_to && <p className="muted text-xs">Owner: {row.suggested_assigned_name ?? row.suggested_assigned_email}</p>}
        {row.suggested_status && <p className="muted text-xs">Status: {row.suggested_status}</p>}
        {row.suggested_template_key && <p className="muted text-xs">Template: {row.suggested_template_key}</p>}
        {row.suggested_next_step && <p className="muted text-xs">Next: {row.suggested_next_step}</p>}
      </td>
      <td>
        <p className="muted text-xs max-w-md">{row.reason ?? "—"}</p>
        <div className="flex gap-2 flex-wrap mt-2">
          <Badge value={row.category} />
          <Badge value={row.sla_state} tone={row.sla_state === "overdue" ? "danger" : row.sla_state === "due_soon" ? "warn" : "default"} />
        </div>
      </td>
      <td>
        <div className="space-y-2 min-w-44">
          <AdminActionForm action={caseSuggestionApplyAction.bind(null, row.case_id, row.rule_key)}>
            <button className="btn-coral btn-coral-sm w-full">Manuell anwenden</button>
          </AdminActionForm>
          <AdminActionForm action={caseSuggestionDismissAction.bind(null, row.case_id, row.rule_key)}>
            <button className="btn-line w-full">Ausblenden</button>
          </AdminActionForm>
        </div>
      </td>
    </tr>
  );
}

function Mini({ label, value, icon: Icon, accent = false, warn = false, danger = false }: { label: string; value: number | string; icon: React.ElementType; accent?: boolean; warn?: boolean; danger?: boolean }) {
  const cls = danger ? "text-vintage-burgundy" : warn ? "text-vintage-gold" : "";
  return <div className={`kpi${accent ? " kpi-accent" : ""}`}><p className="kpi-label"><Icon className="w-3.5 h-3.5" /> {label}</p><p className={`kpi-value ${cls}`}>{value}</p></div>;
}

function Badge({ value, tone = "default" }: { value: string; tone?: "default" | "warn" | "danger" }) {
  const cls = tone === "danger" ? "text-vintage-burgundy bg-vintage-burgundy/10" : tone === "warn" ? "text-vintage-gold bg-vintage-gold/10" : "text-vintage-dust bg-vintage-parchment";
  return <span className={`px-2 py-0.5 text-[10px] uppercase tracking-widest ${cls}`} style={{ borderRadius: "var(--radius-vintage)" }}>{value}</span>;
}


function stringParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
