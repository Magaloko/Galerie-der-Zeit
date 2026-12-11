import Link from "next/link";
import { requireVipAdmin } from '@/lib/vip/auth';
import { TelegramAuthGate } from "../../../auth-gate";
import { leadById, leadMessages, leadTelegramChatId, leadOriginalNachricht } from "@/lib/db/leads";
import { query } from "@/lib/db";
import { formatPreis } from "@/lib/utils/preis";
import { LeadReplyClient } from "./reply-client";
import { LeadWorkflow } from './workflow-client';
import { DeleteConversation } from '../delete-conversation';
import { ChevronLeft, ChevronRight, Inbox, Package } from "lucide-react";
import { SOURCE_LABELS, STATUS_LABELS, contactName, initials, isServiceText } from '../presentation';
import type { Metadata } from "next";
import { LeadPhotoAttachments } from "@/components/leads/lead-photo-attachments";
import type { LeadMessage } from "@/lib/db/leads";

/** Kompakte Produkt-Info für den Lead-Kontext (Bild + Status + Link). */
interface LeadProdukt {
  slug:          string;
  name:          string;
  preis:         number;
  waehrung:      string | null;
  hauptbild_url: string | null;
  verkauft:      boolean;
  reserviert:    boolean;
}
async function leadProduktInfo(produktId: string): Promise<LeadProdukt | null> {
  const r = await query<LeadProdukt>(
    `SELECT p.slug, p.name, p.preis, p.waehrung, p.verkauft,
            (p.reserviert_bis IS NOT NULL AND p.reserviert_bis > now() AND p.verkauft = false) AS reserviert,
            COALESCE(p.hauptbild_url,
              (SELECT COALESCE(pb.url_medium, pb.url) FROM sebo.produktbilder pb
                WHERE pb.produkt_id = p.id ORDER BY pb.ist_hauptbild DESC, pb.sortierung LIMIT 1)
            ) AS hauptbild_url
       FROM sebo.produkte p WHERE p.id = $1`,
    [produktId],
  );
  return r.rows[0] ?? null;
}

export const metadata: Metadata = {
  title:  "Лид · Mini-App",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

/* ──────────────────────────────────────────────────────────────────────────
 * /tg/admin/inbox/[id] — Lead-Detail mit Inline-Reply.
 *
 * Server lädt Lead + Messages + ermittelt Reply-Kanal. Reply-Form (Client)
 * sendet via /api/telegram/admin/reply → Bot-DM oder E-Mail an den Kontakt.
 *
 * Das ist der „close the loop"-Moment: Admin sieht Lead, tippt Antwort,
 * Kunde kriegt sie direkt in Telegram — ohne Desktop.
 * ────────────────────────────────────────────────────────────────────────── */
export default async function TgAdminLeadDetailPage({
  params,
}: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const admin = await requireVipAdmin();

  if (!admin) {
    return (
      <TelegramAuthGate>
        <main className="p-6 text-center min-h-[60dvh] flex flex-col items-center justify-center gap-3">
          <Inbox className="w-10 h-10" style={{ color: "var(--tg-app-label)" }} />
          <p style={{ fontFamily: "var(--font-sans)", fontSize: 18, color: "var(--color-ink)" }}>
            Только для администраторов
          </p>
          <Link href="/tg" className="text-sm font-medium"
                style={{ letterSpacing: "normal", color: "var(--tg-admin-accent-text)" }}>
            ← В каталог
          </Link>
        </main>
      </TelegramAuthGate>
    );
  }

  let lead, messages;
  try { [lead, messages] = await Promise.all([leadById(id), leadMessages(id)]); }
  catch { return <TelegramAuthGate><main className="p-4 space-y-4"><Link href="/tg/admin/inbox">← К списку</Link><p role="alert">Не удалось загрузить сообщение. Обновите страницу.</p></main></TelegramAuthGate>; }

  if (!lead) {
    return (
      <TelegramAuthGate>
        <main className="p-6 text-center min-h-[50dvh] flex flex-col items-center justify-center gap-3">
          <p style={{ fontFamily: "var(--font-sans)", fontSize: 18, color: "var(--color-ink)" }}>
            Лид не найден
          </p>
          <Link href="/tg/admin/inbox" className="text-sm font-medium"
                style={{ letterSpacing: "normal", color: "var(--tg-admin-accent-text)" }}>
            ← К списку
          </Link>
        </main>
      </TelegramAuthGate>
    );
  }

  // Reply-Kanal bestimmen + Original-Text + ggf. Produkt-Kontext laden
  let chatId, originalText, produkt;
  try { [chatId, originalText, produkt] = await Promise.all([
    leadTelegramChatId(id),
    lead.quelle === "kontaktanfrage" ? leadOriginalNachricht(id) : Promise.resolve(null),
    lead.produkt_id ? leadProduktInfo(lead.produkt_id) : Promise.resolve(null),
  ]); }
  catch { return <TelegramAuthGate><main className="p-4 space-y-4"><Link href="/tg/admin/inbox">← К списку</Link><p role="alert">Не удалось загрузить контекст сообщения. Обновите страницу.</p></main></TelegramAuthGate>; }
  const replyChannel: "telegram" | "email" | null =
    chatId ? "telegram"
    : (lead.kontakt_email || lead.customer_email) ? "email"
    : null;

  return (
    <TelegramAuthGate>
      <main className="p-4 pb-24">
        {/* Back */}
        <Link
          href="/tg/admin/inbox"
          className="inline-flex min-h-11 items-center gap-1 mb-4 text-sm font-medium"
          style={{ letterSpacing: "normal", color: "var(--tg-admin-accent-text)" }}
        >
          <ChevronLeft aria-hidden="true" className="w-4 h-4" /> Сообщения
        </Link>

        <header className="tg-inbox-detail-header">
          <span className="tg-inbox-avatar" aria-hidden="true">{initials(contactName(lead))}</span>
          <div><h1>{contactName(lead)}</h1><p>{SOURCE_LABELS[lead.quelle] ?? 'Сообщение'} · {STATUS_LABELS[lead.status] ?? 'Открыто'}</p></div>
          {(lead.prioritaet === 'hoch' || lead.prioritaet === 'dringend') && <span className="tg-inbox-flags"><span data-priority="true">{lead.prioritaet === 'dringend' ? 'Срочно' : 'Важно'}</span></span>}
          <DeleteConversation id={lead.id} name={contactName(lead)} returnToList />
        </header>
        <details className="tg-inbox-context">
          <summary>Контакт и назначение<ChevronRight aria-hidden="true" /></summary>
          <div className="space-y-3 pb-4">
            <p className="tg-admin-meta">Ответственный: {lead.zugewiesen_an_name || (lead.zugewiesen_an ? 'Сотрудник' : 'Не назначен')}</p>
            {lead.kontakt_handle && <p className="tg-admin-meta">{lead.kontakt_handle}</p>}
            {(lead.kontakt_email || lead.customer_email) && <p className="tg-admin-meta">{lead.kontakt_email ?? lead.customer_email}</p>}
            <KontaktBlock telefon={lead.customer_telefon} whatsapp={lead.customer_whatsapp} telegram={lead.customer_telegram_username} kanal={lead.customer_kontakt_kanal} />
            <LeadWorkflow id={lead.id} status={lead.status} canClaim={!lead.zugewiesen_an || lead.zugewiesen_an === admin.id} />
          </div>
        </details>

        {/* Produkt-Kontext (wenn Lead zu einem Stück gehört) */}
        {produkt && (
          <Link
            href={`/tg/produkt/${produkt.slug}`}
            className="flex items-center gap-3 p-2.5 mb-4"
            style={{
              background:  "var(--tg-app-surface)",
              border:      "1px solid var(--tg-app-border)",
              borderLeft:  "3px solid var(--color-coral)",
              touchAction: "manipulation",
            }}
          >
            <div className="w-12 h-12 shrink-0 overflow-hidden" style={{ background: "var(--tg-app-control)" }}>
              {produkt.hauptbild_url && /* eslint-disable-next-line @next/next/no-img-element */
                <img src={produkt.hauptbild_url} alt="" className="w-full h-full object-cover" />}
            </div>
            <div className="flex-1 min-w-0">
              <p className="flex items-center gap-1 text-sm font-medium"
                 style={{ letterSpacing: "normal", color: "var(--tg-admin-accent-text)" }}>
                <Package className="w-3 h-3" /> О товаре
              </p>
              <p className="text-sm truncate" style={{ fontFamily: "var(--font-sans)", color: "var(--tg-app-text)" }}>
                {produkt.name}
              </p>
              <p className="text-sm mt-0.5" style={{ color: "var(--tg-app-label)" }}>
                {formatPreis(Number(produkt.preis), (produkt.waehrung as "KZT"|"EUR"|"USD"|"RUB"|undefined) ?? "KZT")}
                {produkt.verkauft ? " · продан" : produkt.reserviert ? " · бронь" : ""}
              </p>
            </div>
          </Link>
        )}

        {/* Original + Conversation */}
        <div className="tg-inbox-conversation space-y-3" aria-label="Переписка">
          <h2>Переписка</h2>
          {lead.betreff && <p className="text-base font-medium">{isServiceText(lead.betreff) ? "Служебное сообщение" : lead.betreff}</p>}
          {originalText && (
            <MessageBubble richtung="inbound" text={originalText} />
          )}
          {messages.map(m => (
            <MessageBubble key={m.id} richtung={m.richtung} text={m.text ?? ""} autor={m.autor_name} zeit={m.gesendet_am} attachments={m.attachments} />
          ))}
          {messages.length === 0 && !originalText && lead.vorschau && (
            <MessageBubble richtung="inbound" text={lead.vorschau} />
          )}
        </div>

        {/* Reply-Form ODER Hinweis */}
        {replyChannel ? (
          <LeadReplyClient
            leadId={lead.id}
            channel={replyChannel}
            kontaktName={lead.kontakt_name ?? lead.kontakt_handle ?? "клиент"}
          />
        ) : (
          <div
            className="p-3 text-sm"
            style={{
              background: "var(--tg-app-control)",
              border:     "1px solid var(--tg-app-border)",
              color:      "var(--tg-app-label)",
            }}
          >
            Нет доступного канала для ответа.
          </div>
        )}
      </main>
    </TelegramAuthGate>
  );
}

const KANAL_LABEL: Record<string, string> = {
  telegram: "Telegram", telefon: "Телефон", whatsapp: "WhatsApp", email: "E-mail",
};

/** Kontaktdaten-Block: anklickbare Telefon/WhatsApp/Telegram-Links + bevorzugter Kanal. */
function KontaktBlock({
  telefon, whatsapp, telegram, kanal,
}: {
  telefon: string | null | undefined;
  whatsapp: string | null | undefined;
  telegram: string | null | undefined;
  kanal: string | null | undefined;
}) {
  if (!telefon && !whatsapp && !telegram) return null;
  const waDigits = whatsapp ? whatsapp.replace(/\D/g, "") : "";
  const tgHandle = telegram ? telegram.replace(/^@+/, "") : "";

  const pill = (label: string, href: string, bevorzugt: boolean) => (
    <a
      href={href}
      target={href.startsWith("http") ? "_blank" : undefined}
      rel="noopener noreferrer"
      className="inline-flex min-h-11 items-center gap-1 px-2 py-1 text-sm"
      style={{
        background: bevorzugt ? "rgba(232,112,58,0.10)" : "var(--tg-app-control)",
        border:     `1px solid ${bevorzugt ? "rgba(232,112,58,0.40)" : "var(--tg-app-border)"}`,
        color:      bevorzugt ? "var(--tg-admin-accent-text)" : "var(--tg-app-text)",
        touchAction: "manipulation",
      }}
    >
      {label}
    </a>
  );

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      {telefon  && pill(`☎ ${telefon}`,  `tel:${telefon.replace(/\s/g, "")}`, kanal === "telefon")}
      {waDigits && pill(`WhatsApp`,       `https://wa.me/${waDigits}`,          kanal === "whatsapp")}
      {tgHandle && pill(`@${tgHandle}`,   `https://t.me/${tgHandle}`,           kanal === "telegram")}
      {kanal && KANAL_LABEL[kanal] && (
        <span className="text-sm uppercase" style={{ letterSpacing: "normal", color: "var(--tg-app-label)" }}>
          предпочитает: {KANAL_LABEL[kanal]}
        </span>
      )}
    </div>
  );
}

function MessageBubble({
  richtung, text, autor, zeit, attachments,
}: {
  richtung: "inbound" | "outbound" | "interne_notiz";
  text:     string;
  autor?:   string | null;
  zeit?: string;
  attachments?: LeadMessage["attachments"];
}) {
  if (isServiceText(text)) return <details className="tg-inbox-service"><summary>Служебное сообщение · показать оригинал</summary><pre>{text}</pre></details>;
  const isOut  = richtung === "outbound";
  const isNote = richtung === "interne_notiz";
  return (
    <div
      className="tg-inbox-bubble"
      style={{
        background: isNote ? "rgba(201,168,76,0.08)"
                  : isOut  ? "rgba(232,112,58,0.08)"
                  :          "var(--tg-app-surface)",
        border:     `1px solid ${isOut ? "rgba(232,112,58,0.30)" : "var(--tg-app-border)"}`,
        borderLeft: isOut ? "3px solid var(--color-coral)" : undefined,
        marginLeft: isOut ? 24 : 0,
        marginRight: isOut ? 0 : 24,
        color:      "var(--tg-app-text)",
        whiteSpace: "pre-wrap",
      }}
    >
      {isNote && (
        <p className="text-sm font-medium mb-1" style={{ letterSpacing: "normal", color: "var(--tg-app-label)" }}>
          Заметка
        </p>
      )}
      {isOut && autor && (
        <p className="text-sm font-medium mb-1" style={{ letterSpacing: "normal", color: "var(--tg-admin-accent-text)" }}>
          {autor}
        </p>
      )}
      {text}
      <LeadPhotoAttachments attachments={attachments} />
      {zeit && !Number.isNaN(new Date(zeit).getTime()) && <time dateTime={zeit}>{new Date(zeit).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Almaty' })}</time>}
    </div>
  );
}
