import { AdminActionForm } from "@/components/admin/action-form";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getModuleBase } from "@/lib/module-base-server";
import {
  supportCaseById,
  supportCaseMessagesListe,
  supportCaseNotesListe,
  supportCaseKnowledgeArticlesListe,
  supportCaseReplyTemplatesListe,
  supportCaseResolutionCodesListe,
  type SupportCaseKnowledgeArticle,
  type SupportCaseMessage,
  type SupportCasePriority,
  type SupportCaseStatus,
  type SupportCaseReplyTemplate,
} from "@/lib/db/customer-service-cases";
import { orderTimeline, type OrderTimelineEntry } from "@/lib/db/order-timeline";
import { formatPreis, type Currency } from "@/lib/utils/preis";
import { caseMessageCreateAction, caseMessageDispatchAction, caseNoteAddAction, caseResolutionSaveAction, caseUpdateAction } from "../actions";
import { ArrowLeft, Clock3, MessageSquareText, PackageSearch, ShieldCheck, Sparkles } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Case Detail" };
export const dynamic = "force-dynamic";

const UPDATE_STATUS: SupportCaseStatus[] = ["open", "pending", "waiting_customer", "resolved", "closed", "cancelled"];
const UPDATE_PRIORITY: SupportCasePriority[] = ["urgent", "high", "normal", "low"];

export default async function SupportCaseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const base = await getModuleBase();
  const supportCase = await supportCaseById(id);
  if (!supportCase) notFound();

  const [notes, messages, templates, resolutionCodes, knowledgeArticles, timeline] = await Promise.all([
    supportCaseNotesListe(id),
    supportCaseMessagesListe(id),
    supportCaseReplyTemplatesListe(supportCase.category),
    supportCaseResolutionCodesListe(supportCase.category),
    supportCaseKnowledgeArticlesListe(supportCase.category),
    supportCase.order_id ? orderTimeline(supportCase.order_id).catch(() => [] as OrderTimelineEntry[]) : Promise.resolve([] as OrderTimelineEntry[]),
  ]);

  return (
    <div className="space-y-6 max-w-7xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <Link href={`${base}/commerce/cases`} className="link text-xs inline-flex items-center gap-1"><ArrowLeft className="w-3 h-3" /> Zur Case Inbox</Link>
          <p className="eyebrow mt-3">✦ Customer Service</p>
          <h1 className="list-title">Case #{supportCase.case_number}</h1>
          <p className="list-sub">{supportCase.title}</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {supportCase.order_id && <Link href={`${base}/bestellungen/${supportCase.order_id}`} className="btn-line">Order</Link>}
          <Link href={`${base}/commerce/operations`} className="btn-line">Operations</Link>
          <Link href={`${base}/commerce/cases/workload`} className="btn-line">SLA / Workload</Link>
          <Link href={`${base}/commerce/cases/suggestions`} className="btn-line">Suggestions</Link>
          <Link href={`${base}/commerce/cases/resolutions`} className="btn-line">Resolutions</Link>
          <Link href={`${base}/commerce/cases/insights`} className="btn-line">Insights</Link>
          <Link href={`${base}/commerce/playbooks`} className="btn-line">Playbooks</Link>
          <Link href={`${base}/commerce/events`} className="btn-line">Events</Link>
        </div>
      </div>

      <section className="grid lg:grid-cols-4 gap-4">
        <InfoCard label="Status" value={supportCase.status} icon={ShieldCheck} tone={supportCase.status === "open" ? "warn" : "default"} />
        <InfoCard label="Priority" value={supportCase.priority} icon={Sparkles} tone={supportCase.priority === "urgent" ? "danger" : supportCase.priority === "high" ? "warn" : "default"} />
        <InfoCard label="Category" value={supportCase.category} icon={PackageSearch} />
        <InfoCard label="Updated" value={new Date(supportCase.aktualisiert_am).toLocaleString("ru-RU")} icon={Clock3} />
      </section>

      <section className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-5">
          <div className="bg-vintage-white border border-vintage-sand p-5 space-y-4" style={{ borderRadius: "var(--radius-card)" }}>
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <h2 className="font-serif text-xl text-vintage-espresso">Case Kontext</h2>
                <p className="muted text-sm">{supportCase.description ?? "Kein Beschreibungstext gespeichert."}</p>
              </div>
              <div className="text-right text-xs muted">
                <p>{supportCase.customer_name ?? supportCase.customer_email ?? "Kein Kunde"}</p>
                {supportCase.customer_email && <p>{supportCase.customer_email}</p>}
                {supportCase.order_id && <Link className="link" href={`${base}/bestellungen/${supportCase.order_id}`}>GDT-{String(supportCase.order_number ?? "").padStart(4, "0")}</Link>}
              </div>
            </div>
            <div className="grid md:grid-cols-2 gap-3 text-sm">
              <Meta label="Quelle" value={supportCase.source_type ?? "manual"} />
              <Meta label="Source ID" value={supportCase.source_id ?? "—"} mono />
              <Meta label="Erstellt" value={new Date(supportCase.erstellt_am).toLocaleString("ru-RU")} />
              <Meta label="Last message" value={supportCase.last_message_at ? new Date(supportCase.last_message_at).toLocaleString("ru-RU") : "—"} />
            </div>
          </div>

          <div className="bg-vintage-white border border-vintage-sand p-5 space-y-4" style={{ borderRadius: "var(--radius-card)" }}>
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <h2 className="font-serif text-xl text-vintage-espresso">Communication Timeline</h2>
              <span className="muted text-xs">Case Notes + Order Events</span>
            </div>
            <div className="space-y-3">
              {notes.map(note => (
                <TimelineItem
                  key={note.id}
                  kind={`case · ${note.note_type}`}
                  title={note.body}
                  detail="Interne Case-Notiz"
                  ts={note.erstellt_am}
                  severity="info"
                />
              ))}
              {messages.map(message => (
                <TimelineItem
                  key={message.id}
                  kind={`message · ${message.channel} · ${message.status}`}
                  title={message.subject ?? message.body.slice(0, 80)}
                  detail={message.error_message ?? message.body}
                  ts={message.sent_at ?? message.aktualisiert_am ?? message.erstellt_am}
                  severity={message.status === "failed" ? "warn" : "info"}
                />
              ))}
              {timeline.map(event => (
                <TimelineItem
                  key={event.id}
                  kind={event.kind}
                  title={event.title}
                  detail={event.detail}
                  ts={event.ts}
                  severity={event.severity}
                  amount={event.amount_cents}
                  currency={event.currency}
                />
              ))}
              {notes.length === 0 && messages.length === 0 && timeline.length === 0 && <p className="muted text-sm">Noch keine Timeline-Einträge.</p>}
            </div>
          </div>
        </div>

        <aside className="space-y-5">
          <div className="bg-vintage-white border border-vintage-sand p-5 space-y-4" style={{ borderRadius: "var(--radius-card)" }}>
            <h2 className="font-serif text-xl text-vintage-espresso">Case bearbeiten</h2>
            <AdminActionForm action={caseUpdateAction.bind(null, supportCase.id)} className="space-y-3">
              <select name="status" defaultValue={supportCase.status} className="field-input">
                {UPDATE_STATUS.map(option => <option key={option} value={option}>{option}</option>)}
              </select>
              <select name="priority" defaultValue={supportCase.priority} className="field-input">
                {UPDATE_PRIORITY.map(option => <option key={option} value={option}>{option}</option>)}
              </select>
              <button className="btn-line w-full">Status / Priority speichern</button>
            </AdminActionForm>
            <AdminActionForm action={caseNoteAddAction.bind(null, supportCase.id)} className="space-y-3">
              <textarea name="body" className="field-input min-h-28" placeholder="Interne Notiz zum Case" />
              <button className="btn-coral btn-coral-sm w-full">Notiz speichern</button>
            </AdminActionForm>
          </div>

          <div className="bg-vintage-white border border-vintage-sand p-5 space-y-4" style={{ borderRadius: "var(--radius-card)" }}>
            <h2 className="font-serif text-xl text-vintage-espresso">Resolution Library</h2>
            {supportCase.resolution_title && (
              <div className="bg-vintage-parchment p-3 text-xs" style={{ borderRadius: "var(--radius-vintage)" }}>
                <p className="strong">Aktuell: {supportCase.resolution_title}</p>
                {supportCase.root_cause && <p className="muted">Root Cause: {supportCase.root_cause}</p>}
                {supportCase.resolution_summary && <p className="muted whitespace-pre-wrap">{supportCase.resolution_summary}</p>}
              </div>
            )}
            <AdminActionForm action={caseResolutionSaveAction.bind(null, supportCase.id)} className="space-y-3">
              <select name="resolution_code_id" defaultValue={supportCase.resolution_code_id ?? "none"} className="field-input">
                <option value="none">Kein Resolution Code</option>
                {resolutionCodes.map(code => <option key={code.id} value={code.id}>{code.category} · {code.title}</option>)}
              </select>
              <input name="root_cause" className="field-input" placeholder="Root Cause" defaultValue={supportCase.root_cause ?? ""} />
              <textarea name="resolution_summary" className="field-input min-h-24" placeholder="Resolution Summary" defaultValue={supportCase.resolution_summary ?? ""} />
              <label className="flex items-center gap-2 text-xs muted"><input type="checkbox" name="mark_resolved" /> Case auf resolved setzen</label>
              <button className="btn-coral btn-coral-sm w-full">Resolution speichern</button>
            </AdminActionForm>
            <div className="space-y-2">
              {knowledgeArticles.slice(0, 3).map(article => <KnowledgeArticleCard key={article.id} article={article} />)}
            </div>
          </div>

          <div className="bg-vintage-white border border-vintage-sand p-5 space-y-4" style={{ borderRadius: "var(--radius-card)" }}>
            <h2 className="font-serif text-xl text-vintage-espresso">Kommunikation</h2>
            <AdminActionForm action={caseMessageCreateAction.bind(null, supportCase.id)} className="space-y-3">
              <select name="channel" defaultValue={supportCase.customer_email ? "email" : "telegram"} className="field-input">
                <option value="email">E-Mail Draft</option>
                <option value="telegram">Telegram</option>
                <option value="whatsapp">WhatsApp manuell</option>
                <option value="phone">Telefon manuell</option>
                <option value="internal">Intern</option>
              </select>
              <input name="subject" className="field-input" placeholder="Betreff optional" />
              <textarea name="body" className="field-input min-h-32" placeholder="Nachrichtentext" />
              <p className="muted text-xs">Freigabe separat: Telegram sendet direkt, E-Mail landet als manuelle Queue.</p>
              <button className="btn-line w-full">Draft speichern</button>
            </AdminActionForm>
            <div className="space-y-2">
              {messages.map(message => <MessageCard key={message.id} message={message} />)}
              {messages.length === 0 && <p className="muted text-sm">Noch keine Case-Nachrichten.</p>}
            </div>
          </div>

          <div className="bg-vintage-white border border-vintage-sand p-5 space-y-4" style={{ borderRadius: "var(--radius-card)" }}>
            <h2 className="font-serif text-xl text-vintage-espresso flex items-center gap-2"><MessageSquareText className="w-4 h-4" /> Antwortbausteine</h2>
            <div className="space-y-3">
              {templates.map(template => <TemplateCard key={template.id} template={template} supportCase={supportCase} />)}
              {templates.length === 0 && <p className="muted text-sm">Keine Vorlagen für diese Kategorie.</p>}
            </div>
          </div>
        </aside>
      </section>
    </div>
  );
}

function MessageCard({ message }: { message: SupportCaseMessage }) {
  return (
    <div className="border border-vintage-sand/70 p-3 space-y-2" style={{ borderRadius: "var(--radius-vintage)" }}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="strong">{message.channel} · {message.status}</p>
          {message.subject && <p className="muted text-xs">{message.subject}</p>}
        </div>
        <span className="text-[10px] uppercase tracking-widest text-vintage-gold">{message.direction}</span>
      </div>
      <p className="text-xs text-vintage-dust whitespace-pre-wrap">{message.body}</p>
      {message.error_message && <p className="text-xs text-vintage-burgundy">{message.error_message}</p>}
      {message.status === "draft" && (
        <AdminActionForm action={caseMessageDispatchAction.bind(null, message.id)}>
          <button className="btn-coral btn-coral-sm w-full">Freigeben</button>
        </AdminActionForm>
      )}
      {message.status === "queued" && <p className="muted text-xs">Manuelle Aktion erforderlich.</p>}
      {message.status === "sent" && <p className="muted text-xs">Gesendet: {message.sent_at ? new Date(message.sent_at).toLocaleString("ru-RU") : "—"}</p>}
    </div>
  );
}

function KnowledgeArticleCard({ article }: { article: SupportCaseKnowledgeArticle }) {
  return (
    <div className="border border-vintage-sand/70 p-3 text-xs space-y-1" style={{ borderRadius: "var(--radius-vintage)" }}>
      <p className="strong">{article.title}</p>
      {article.summary && <p className="muted">{article.summary}</p>}
      <pre className="whitespace-pre-wrap font-sans bg-vintage-parchment p-2" style={{ borderRadius: "var(--radius-vintage)" }}>{article.body}</pre>
      {article.resolution_title && <p className="muted">Code: {article.resolution_title}</p>}
    </div>
  );
}

function TemplateCard({ template, supportCase }: { template: SupportCaseReplyTemplate; supportCase: { customer_name: string | null; customer_email: string | null; order_number: number | null } }) {
  const body = hydrateTemplate(template.body, supportCase);
  return (
    <div className="border border-vintage-sand/70 p-3 space-y-2" style={{ borderRadius: "var(--radius-vintage)" }}>
      <div className="flex items-start justify-between gap-2">
        <p className="strong">{template.title}</p>
        <span className="text-[10px] uppercase tracking-widest text-vintage-gold">{template.category}</span>
      </div>
      {template.subject && <p className="text-xs text-vintage-espresso">Betreff: {hydrateTemplate(template.subject, supportCase)}</p>}
      <pre className="whitespace-pre-wrap text-xs text-vintage-dust font-sans bg-vintage-parchment p-3" style={{ borderRadius: "var(--radius-vintage)" }}>{body}</pre>
      {template.tags.length > 0 && <p className="muted text-xs">{template.tags.join(" · ")}</p>}
    </div>
  );
}

function hydrateTemplate(text: string, supportCase: { customer_name: string | null; customer_email: string | null; order_number: number | null }): string {
  return text
    .replaceAll("{{customer_name}}", supportCase.customer_name ?? supportCase.customer_email ?? "")
    .replaceAll("{{order_number}}", supportCase.order_number ? `GDT-${String(supportCase.order_number).padStart(4, "0")}` : "der Bestellung");
}

function TimelineItem({ kind, title, detail, ts, severity, amount, currency }: { kind: string; title: string; detail: string | null; ts: string; severity: string; amount?: number | null; currency?: string | null }) {
  const cls = severity === "critical" ? "border-vintage-burgundy" : severity === "warn" ? "border-vintage-gold" : "border-vintage-sand";
  return (
    <div className={`border-l-4 ${cls} pl-4 py-2 bg-vintage-parchment/40`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-widest text-vintage-gold">{kind}</p>
          <p className="strong">{title}</p>
          {detail && <p className="muted text-xs max-w-2xl">{detail}</p>}
        </div>
        <div className="text-right text-xs muted shrink-0">
          <p>{new Date(ts).toLocaleString("ru-RU")}</p>
          {amount != null && <p className="num strong">{formatPreis(amount / 100, currencyValue(currency))}</p>}
        </div>
      </div>
    </div>
  );
}

function InfoCard({ label, value, icon: Icon, tone = "default" }: { label: string; value: string; icon: React.ElementType; tone?: "default" | "warn" | "danger" }) {
  const cls = tone === "danger" ? "text-vintage-burgundy" : tone === "warn" ? "text-vintage-gold" : "text-vintage-espresso";
  return <div className="kpi"><p className="kpi-label"><Icon className="w-3.5 h-3.5" /> {label}</p><p className={`kpi-value ${cls}`}>{value}</p></div>;
}

function Meta({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return <div><p className="muted text-xs uppercase tracking-widest">{label}</p><p className={mono ? "mono text-xs" : "strong"}>{value}</p></div>;
}


function currencyValue(value: string | null | undefined): Currency {
  return value === "EUR" || value === "USD" || value === "RUB" || value === "KZT" ? value : "KZT";
}
