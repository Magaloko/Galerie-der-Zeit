import Link from "next/link";
import { getModuleBase } from "@/lib/module-base-server";
import {
  supportCaseAgentInsights,
  supportCaseCategoryInsights,
  supportCaseInsightsSummary,
  supportCaseResolutionInsights,
  supportCaseWeeklyInsights,
  type SupportCaseAgentInsight,
  type SupportCaseCategoryInsight,
  type SupportCaseResolutionInsight,
  type SupportCaseWeeklyInsight,
} from "@/lib/db/customer-service-cases";
import { AlertTriangle, BarChart3, Clock3, Inbox, Lightbulb, MessageSquareWarning, Tags, UsersRound } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Case Insights" };
export const dynamic = "force-dynamic";

export default async function CaseInsightsPage() {
  const base = await getModuleBase();
  const [summary, categories, weekly, agents, resolutions] = await Promise.all([
    supportCaseInsightsSummary(),
    supportCaseCategoryInsights(),
    supportCaseWeeklyInsights(),
    supportCaseAgentInsights(),
    supportCaseResolutionInsights(),
  ]);

  return (
    <div className="space-y-6 max-w-7xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <p className="eyebrow">✦ Customer Service</p>
          <h1 className="list-title">Case Insights</h1>
          <p className="list-sub">Read-only Reporting für SLA-Risiken, Ursachen, Agent Workload und Wochenverlauf.</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Link href={`${base}/commerce/cases`} className="btn-line">Case Inbox</Link>
          <Link href={`${base}/commerce/cases/workload`} className="btn-line">SLA / Workload</Link>
          <Link href={`${base}/commerce/cases/suggestions`} className="btn-line">Suggestions</Link>
          <Link href={`${base}/commerce/cases/resolutions`} className="btn-line">Resolutions</Link>
          <Link href={`${base}/commerce/cases/insights`} className="btn-line">Insights</Link>
          <Link href={`${base}/commerce/playbooks`} className="btn-line">Playbooks</Link>
          <Link href={`${base}/commerce`} className="btn-line">Commerce Layer</Link>
        </div>
      </div>

      <section className="grid grid-cols-2 lg:grid-cols-8 gap-3">
        <Mini label="Open" value={summary.open_cases} icon={Inbox} accent />
        <Mini label="Overdue" value={summary.overdue_cases} icon={AlertTriangle} danger={summary.overdue_cases > 0} />
        <Mini label="Due Soon" value={summary.due_soon_cases} icon={Clock3} warn={summary.due_soon_cases > 0} />
        <Mini label="Urgent" value={summary.urgent_cases} icon={AlertTriangle} danger={summary.urgent_cases > 0} />
        <Mini label="Unassigned" value={summary.unassigned_open_cases} icon={UsersRound} warn={summary.unassigned_open_cases > 0} />
        <Mini label="Suggestions" value={summary.open_suggestions} icon={Lightbulb} />
        <Mini label="Failed Msg" value={summary.failed_messages} icon={MessageSquareWarning} danger={summary.failed_messages > 0} />
        <Mini label="Avg Open Age" value={summary.avg_open_age_hours == null ? "—" : `${summary.avg_open_age_hours}h`} icon={Clock3} />
      </section>

      <section className="grid lg:grid-cols-2 gap-5">
        <Panel title="Kategorie-Risiken" icon={Tags}>
          <div className="data-table-wrap"><div className="data-table-scroll"><table className="data-table">
            <thead><tr><th>Kategorie</th><th>Total</th><th>Open</th><th>SLA</th><th>Uncoded</th></tr></thead>
            <tbody>
              {categories.map(row => <CategoryRow key={row.category} row={row} />)}
              {categories.length === 0 && <tr><td colSpan={5} className="muted">Keine Kategorie-Daten.</td></tr>}
            </tbody>
          </table></div></div>
        </Panel>

        <Panel title="Agent Insights" icon={UsersRound}>
          <div className="data-table-wrap"><div className="data-table-scroll"><table className="data-table">
            <thead><tr><th>Agent</th><th>Open</th><th>SLA</th><th>Resolved</th><th>Age</th></tr></thead>
            <tbody>
              {agents.map(row => <AgentRow key={row.assigned_to ?? "unassigned"} row={row} />)}
              {agents.length === 0 && <tr><td colSpan={5} className="muted">Keine Agent-Daten.</td></tr>}
            </tbody>
          </table></div></div>
        </Panel>
      </section>

      <section className="grid lg:grid-cols-2 gap-5">
        <Panel title="Resolution / Root Cause Muster" icon={BarChart3}>
          <div className="space-y-3">
            {resolutions.map(row => <ResolutionInsightCard key={`${row.code_key}-${row.root_cause}`} row={row} />)}
            {resolutions.length === 0 && <p className="muted text-sm">Noch keine Resolution-Muster.</p>}
          </div>
        </Panel>

        <Panel title="Wochenverlauf" icon={Clock3}>
          <div className="data-table-wrap"><div className="data-table-scroll"><table className="data-table">
            <thead><tr><th>Woche</th><th>Created</th><th>Resolved</th><th>High</th><th>Avg</th></tr></thead>
            <tbody>
              {weekly.map(row => <WeeklyRow key={row.week_start} row={row} />)}
              {weekly.length === 0 && <tr><td colSpan={5} className="muted">Keine Wochen-Daten.</td></tr>}
            </tbody>
          </table></div></div>
        </Panel>
      </section>

      <section className="bg-vintage-white border border-vintage-sand p-5" style={{ borderRadius: "var(--radius-card)" }}>
        <h2 className="font-serif text-xl text-vintage-espresso">Reporting Notes</h2>
        <p className="muted text-sm mt-2">Diese Seite ist read-only. Sie aggregiert vorhandene Case-, SLA-, Suggestion- und Resolution-Daten und löst keine Automationen aus.</p>
        <div className="grid md:grid-cols-4 gap-3 mt-4 text-sm">
          <Metric label="Total Cases" value={summary.total_cases} />
          <Metric label="Resolved" value={summary.resolved_cases} />
          <Metric label="Resolved without Code" value={summary.resolved_without_code} warn />
          <Metric label="Avg Resolution" value={summary.avg_resolution_hours == null ? "—" : `${summary.avg_resolution_hours}h`} />
        </div>
      </section>
    </div>
  );
}

function CategoryRow({ row }: { row: SupportCaseCategoryInsight }) {
  return <tr><td><Badge value={row.category} /></td><td>{row.total_cases}</td><td>{row.open_cases}</td><td>{row.overdue_cases} overdue · {row.due_soon_cases} due</td><td>{row.resolved_without_code}</td></tr>;
}

function AgentRow({ row }: { row: SupportCaseAgentInsight }) {
  return <tr><td><p className="strong">{row.assigned_name}</p>{row.assigned_email && <p className="muted text-xs">{row.assigned_email}</p>}</td><td>{row.open_cases}</td><td>{row.overdue_cases} overdue · {row.due_soon_cases} due</td><td>{row.resolved_cases}</td><td>{row.avg_open_age_hours == null ? "—" : `${row.avg_open_age_hours}h`}</td></tr>;
}

function WeeklyRow({ row }: { row: SupportCaseWeeklyInsight }) {
  return <tr><td>{new Date(row.week_start).toLocaleDateString("ru-RU")}</td><td>{row.created_cases}</td><td>{row.resolved_cases}</td><td>{row.high_priority_cases}</td><td>{row.avg_resolution_hours == null ? "—" : `${row.avg_resolution_hours}h`}</td></tr>;
}

function ResolutionInsightCard({ row }: { row: SupportCaseResolutionInsight }) {
  return (
    <div className="border border-vintage-sand/70 p-3" style={{ borderRadius: "var(--radius-vintage)" }}>
      <div className="flex items-start justify-between gap-2">
        <div><p className="strong">{row.title}</p><p className="mono text-xs">{row.root_cause}</p></div>
        <Badge value={row.category} />
      </div>
      <p className="muted text-xs mt-2">Cases {row.total_cases} · open {row.still_open_cases} · resolved {row.resolved_cases} · avg {row.avg_resolution_hours == null ? "—" : `${row.avg_resolution_hours}h`}</p>
    </div>
  );
}

function Panel({ title, icon: Icon, children }: { title: string; icon: React.ElementType; children: React.ReactNode }) {
  return <section className="bg-vintage-white border border-vintage-sand p-5 space-y-4" style={{ borderRadius: "var(--radius-card)" }}><h2 className="font-serif text-xl text-vintage-espresso flex items-center gap-2"><Icon className="w-4 h-4" /> {title}</h2>{children}</section>;
}

function Mini({ label, value, icon: Icon, accent = false, warn = false, danger = false }: { label: string; value: number | string; icon: React.ElementType; accent?: boolean; warn?: boolean; danger?: boolean }) {
  const cls = danger ? "text-vintage-burgundy" : warn ? "text-vintage-gold" : "";
  return <div className={`kpi${accent ? " kpi-accent" : ""}`}><p className="kpi-label"><Icon className="w-3.5 h-3.5" /> {label}</p><p className={`kpi-value ${cls}`}>{value}</p></div>;
}

function Metric({ label, value, warn = false }: { label: string; value: number | string; warn?: boolean }) {
  return <div><p className="muted text-xs uppercase tracking-widest">{label}</p><p className={`strong ${warn ? "text-vintage-gold" : ""}`}>{value}</p></div>;
}

function Badge({ value }: { value: string }) {
  return <span className="px-2 py-0.5 text-[10px] uppercase tracking-widest text-vintage-dust bg-vintage-parchment" style={{ borderRadius: "var(--radius-vintage)" }}>{value}</span>;
}
