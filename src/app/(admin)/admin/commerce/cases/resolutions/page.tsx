import Link from "next/link";
import { getModuleBase } from "@/lib/module-base-server";
import {
  supportCaseKnowledgeArticlesListe,
  supportCaseResolutionCodesListe,
  supportCaseResolutionStats,
  type SupportCaseKnowledgeArticle,
  type SupportCaseResolutionCode,
  type SupportCaseResolutionStat,
} from "@/lib/db/customer-service-cases";
import { BookOpenText, CheckCircle2, CircleAlert, LibraryBig, Repeat2 } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Case Resolution Library" };
export const dynamic = "force-dynamic";

const CATEGORY_OPTIONS = ["all", "general", "order", "payment", "fulfillment", "return", "exchange", "claim", "webhook"];

export default async function CaseResolutionsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const base = await getModuleBase();
  const sp = await searchParams;
  const category = stringParam(sp.category) ?? "all";
  const [stats, codes, articles] = await Promise.all([
    supportCaseResolutionStats(),
    supportCaseResolutionCodesListe(category),
    supportCaseKnowledgeArticlesListe(category),
  ]);
  const totalCases = stats.reduce((sum, row) => sum + row.total_cases, 0);
  const resolvedCases = stats.reduce((sum, row) => sum + row.resolved_cases, 0);
  const openCases = stats.reduce((sum, row) => sum + row.still_open_cases, 0);
  const articleCount = articles.length;

  return (
    <div className="space-y-6 max-w-7xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <p className="eyebrow">✦ Customer Service</p>
          <h1 className="list-title">Case Resolution Library</h1>
          <p className="list-sub">Resolution Codes, Knowledge Articles und wiederkehrende Ursachen für Support Cases.</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Link href={`${base}/commerce/cases`} className="btn-line">Case Inbox</Link>
          <Link href={`${base}/commerce/cases/workload`} className="btn-line">SLA / Workload</Link>
          <Link href={`${base}/commerce/cases/suggestions`} className="btn-line">Suggestions</Link>
          <Link href={`${base}/commerce/cases/insights`} className="btn-line">Insights</Link>
          <Link href={`${base}/commerce/playbooks`} className="btn-line">Playbooks</Link>
          <Link href={`${base}/commerce`} className="btn-line">Commerce Layer</Link>
        </div>
      </div>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Mini label="Codes" value={codes.length} icon={LibraryBig} accent />
        <Mini label="Articles" value={articleCount} icon={BookOpenText} />
        <Mini label="Resolved" value={resolvedCases} icon={CheckCircle2} />
        <Mini label="Still Open" value={openCases} icon={CircleAlert} warn={openCases > 0} />
      </section>

      <section className="bg-vintage-white border border-vintage-sand p-5 space-y-4" style={{ borderRadius: "var(--radius-card)" }}>
        <form className="grid md:grid-cols-3 gap-3" action={`${base}/commerce/cases/resolutions`}>
          <select name="category" defaultValue={category} className="field-input">
            {CATEGORY_OPTIONS.map(option => <option key={option} value={option}>{option}</option>)}
          </select>
          <button className="btn-coral btn-coral-sm">Filtern</button>
          <p className="muted text-sm self-center">{totalCases} Cases mit Resolution-Code erfasst.</p>
        </form>
      </section>

      <section className="grid lg:grid-cols-2 gap-5">
        <div className="bg-vintage-white border border-vintage-sand p-5 space-y-4" style={{ borderRadius: "var(--radius-card)" }}>
          <h2 className="font-serif text-xl text-vintage-espresso">Resolution Codes</h2>
          <div className="space-y-3">
            {codes.map(code => <ResolutionCodeCard key={code.id} code={code} stat={stats.find(s => s.resolution_code_id === code.id)} />)}
            {codes.length === 0 && <p className="muted text-sm">Keine Codes für diesen Filter.</p>}
          </div>
        </div>

        <div className="bg-vintage-white border border-vintage-sand p-5 space-y-4" style={{ borderRadius: "var(--radius-card)" }}>
          <h2 className="font-serif text-xl text-vintage-espresso">Knowledge Articles</h2>
          <div className="space-y-3">
            {articles.map(article => <ArticleCard key={article.id} article={article} />)}
            {articles.length === 0 && <p className="muted text-sm">Keine Artikel für diesen Filter.</p>}
          </div>
        </div>
      </section>

      <section className="bg-vintage-white border border-vintage-sand p-5 space-y-4" style={{ borderRadius: "var(--radius-card)" }}>
        <h2 className="font-serif text-xl text-vintage-espresso flex items-center gap-2"><Repeat2 className="w-4 h-4" /> Wiederholungsmuster</h2>
        <div className="data-table-wrap">
          <div className="data-table-scroll">
            <table className="data-table">
              <thead><tr><th>Code</th><th>Kategorie</th><th>Cases</th><th>Open</th><th>Last Used</th></tr></thead>
              <tbody>
                {stats.map(row => <StatsRow key={row.resolution_code_id} row={row} />)}
                {stats.length === 0 && <tr><td colSpan={5} className="muted">Noch keine Resolution Stats.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}

function ResolutionCodeCard({ code, stat }: { code: SupportCaseResolutionCode; stat?: SupportCaseResolutionStat }) {
  return (
    <div className="border border-vintage-sand/70 p-3 space-y-2" style={{ borderRadius: "var(--radius-vintage)" }}>
      <div className="flex items-start justify-between gap-2">
        <p className="strong">{code.title}</p>
        <Badge value={code.severity} tone={code.severity === "critical" ? "danger" : code.severity === "warn" ? "warn" : "default"} />
      </div>
      <p className="mono text-xs">{code.code_key}</p>
      {code.description && <p className="muted text-xs">{code.description}</p>}
      <p className="muted text-xs">Cases {stat?.total_cases ?? 0} · Articles {stat?.article_count ?? 0}</p>
    </div>
  );
}

function ArticleCard({ article }: { article: SupportCaseKnowledgeArticle }) {
  return (
    <div className="border border-vintage-sand/70 p-3 space-y-2" style={{ borderRadius: "var(--radius-vintage)" }}>
      <p className="strong">{article.title}</p>
      <p className="mono text-xs">{article.article_key}</p>
      {article.summary && <p className="muted text-xs">{article.summary}</p>}
      <pre className="whitespace-pre-wrap text-xs font-sans bg-vintage-parchment p-3" style={{ borderRadius: "var(--radius-vintage)" }}>{article.body}</pre>
      {article.resolution_title && <p className="muted text-xs">Resolution: {article.resolution_title}</p>}
    </div>
  );
}

function StatsRow({ row }: { row: SupportCaseResolutionStat }) {
  return (
    <tr>
      <td><p className="strong">{row.title}</p><p className="mono text-xs">{row.code_key}</p></td>
      <td><Badge value={row.category} /></td>
      <td>{row.total_cases}</td>
      <td>{row.still_open_cases}</td>
      <td>{row.last_used_at ? new Date(row.last_used_at).toLocaleString("ru-RU") : "—"}</td>
    </tr>
  );
}

function Mini({ label, value, icon: Icon, accent = false, warn = false }: { label: string; value: number | string; icon: React.ElementType; accent?: boolean; warn?: boolean }) {
  return <div className={`kpi${accent ? " kpi-accent" : ""}`}><p className="kpi-label"><Icon className="w-3.5 h-3.5" /> {label}</p><p className={`kpi-value ${warn ? "text-vintage-gold" : ""}`}>{value}</p></div>;
}

function Badge({ value, tone = "default" }: { value: string; tone?: "default" | "warn" | "danger" }) {
  const cls = tone === "danger" ? "text-vintage-burgundy bg-vintage-burgundy/10" : tone === "warn" ? "text-vintage-gold bg-vintage-gold/10" : "text-vintage-dust bg-vintage-parchment";
  return <span className={`px-2 py-0.5 text-[10px] uppercase tracking-widest ${cls}`} style={{ borderRadius: "var(--radius-vintage)" }}>{value}</span>;
}

function stringParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
