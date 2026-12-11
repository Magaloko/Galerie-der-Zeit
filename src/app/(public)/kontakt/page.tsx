import { sourcingInquiry } from "@/lib/contact/sourcing-inquiry";
import { KontaktFormular } from "./kontakt-formular";
import type { Metadata } from "next";
import { getDictionary } from "@/i18n";
import { kontaktKanaeleLaden, whatsappUrl, telegramUrl } from "@/lib/db/kontakt-kanaele";
import { systemEinstellungenLaden } from "@/lib/db/system-einstellungen";
import { requireFeature } from "@/lib/db/feature-flags";
import { productInquiryMessage, telegramInquiryUrl, whatsappInquiryUrl } from "@/lib/contact/inquiry-links";
import { siteUrl } from "@/lib/site-url";
import { TelegramIcon, WhatsAppIcon } from "@/components/icons/social-icons";

export const metadata: Metadata = {
  title:       "Contact",
  description: "Contact Galerie der Zeit with questions about vintage pieces, reservations, bespoke European sourcing, and worldwide shipping.",
  alternates:  { canonical: "/kontakt" },
};

function formatPhoneDisplay(digits: string): string {
  const d = digits.replace(/\D/g, "");
  if (d.length !== 11 || !d.startsWith("7")) return d ? `+${d}` : "";
  return `+${d[0]} ${d.slice(1, 4)} ${d.slice(4, 7)} ${d.slice(7, 9)} ${d.slice(9, 11)}`;
}

function splitEmail(email: string): { name: string; domain: string } {
  const [name, ...domainParts] = email.split("@");
  return {
    name:   name || email,
    domain: domainParts.length > 0 ? `@${domainParts.join("@")}` : "",
  };
}

/* ──────────────────────────────────────────────────────────────────────────
 * Kontakt — Handoff G1.
 *
 * 2-col Grid (1.1fr 1fr), full-viewport-height:
 *  - Links (paper): eyebrow + display-lg 2-line H1 "Приходите нам." +
 *    italic Erklärung + 2×2 Contact-Card-Grid (Адрес, Часы, Звонок (coral),
 *    Почта).
 *  - Rechts (bone, border-left): eyebrow + display-xs H2 + Inline-Edit-Form +
 *    Coral-Submit + Map-Mock am Boden.
 * ────────────────────────────────────────────────────────────────────────── */
export default async function KontaktPage({
  searchParams,
}: {
  searchParams: Promise<{ produkt?: string; name?: string; intent?: string; url?: string }>;
}) {
  await requireFeature("kontaktformular");
  const [{ t }, kontakt, settings, sp] = await Promise.all([
    getDictionary(),
    kontaktKanaeleLaden(),
    systemEinstellungenLaden(),
    searchParams,
  ]);

  // Vorbelegung bei Produkt-/Reservierungs-Anfrage (Deep-Link von Produktseite).
  const prodName = sp.name?.trim();
  const prefill =
    sp.intent === "sourcing" ? sourcingInquiry : sp.intent === "find_similar"
      ? {
          betreff:   prodName ? `Find a similar piece: ${prodName}` : "Find a similar piece",
          nachricht: `Hello! I noticed that${prodName ? ` "${prodName}"` : " this piece"}${sp.produkt ? ` (#${sp.produkt})` : ""} is already sold. Could you help source the same or a similar piece for me?`,
        }
      : sp.intent === "reserve"
        ? {
            betreff:   prodName ? `Reservation inquiry: ${prodName}` : "Reservation inquiry",
            nachricht: `Hello! I would like to reserve${prodName ? `: ${prodName}` : " this piece"}${sp.produkt ? ` (#${sp.produkt})` : ""}. Please let me know about availability and shipping terms.`,
          }
        : sp.produkt
          ? {
              betreff:   prodName ? `Question about: ${prodName}` : "Question about a piece",
              nachricht: `Hello! I am interested in${prodName ? `: ${prodName}` : " this piece"}${sp.produkt ? ` (#${sp.produkt})` : ""}. `,
            }
          : undefined;

  const wa = whatsappUrl(kontakt.whatsapp_nummer);
  const tg = telegramUrl(kontakt.telegram_channel);
  const productPath = sp.url?.trim().startsWith("/") ? sp.url.trim() : null;
  const productUrl = productPath ? siteUrl(productPath) : siteUrl("/kontakt");
  const quickInquiryText = sp.produkt
    ? productInquiryMessage({
        name: prodName || "selected piece",
        url:  productUrl,
        intent: sp.intent === "reserve" ? "reserve" : sp.intent === "find_similar" ? "find_similar" : "question",
      })
    : "Hello! I have a question for Galerie der Zeit.";
  const quickWa = whatsappInquiryUrl(wa, quickInquiryText);
  const quickTg = sp.produkt
    ? telegramInquiryUrl(productUrl, quickInquiryText)
    : tg;
  const phoneText = formatPhoneDisplay(kontakt.whatsapp_nummer);
  const email = settings.firma_email.trim() || "bonjour@galeriederzeit.com";
  const emailParts = splitEmail(email);

  return (
    <div style={{ background: "var(--color-paper)", color: "var(--color-ink)" }}>
      <div className="max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-[1.1fr_1fr] min-h-screen">

        {/* ─── Links (paper) ──────────────────────────────────────────── */}
        <div className="px-6 md:px-14 py-14 md:py-20">
          <p
            className="text-[11px] uppercase font-medium mb-6"
            style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}
          >
            {t.kontakt_seite.titel}
          </p>
          <h1
            style={{
              fontFamily: "var(--font-display)",
              fontSize:   "clamp(2.75rem, 7vw, 5rem)",
              lineHeight: 0.98,
              color:      "var(--color-ink)",
            }}
          >
            Write<br />
            <em className="font-italic" style={{ color: "var(--color-coral)", fontStyle: "italic" }}>
              to us.
            </em>
          </h1>
          <p
            className="mt-6 max-w-md"
            style={{
              fontFamily: "var(--font-italic)",
              fontStyle:  "italic",
              fontSize:   17,
              lineHeight: 1.6,
              color:      "var(--color-ink-soft)",
            }}
          >
            {t.kontakt_seite.untertitel}
          </p>

          {(quickWa || quickTg) && (
            <MessengerButtons
              className="mt-8 max-w-xl"
              whatsappUrl={quickWa}
              telegramUrl={quickTg}
            />
          )}

          {/* 2×2 Contact-Card-Grid */}
          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl">
            <ContactCard eyebrow="Shipping" h1="Worldwide" h2="from Vienna" sub="Ready-to-ship pieces and curated finds from Vienna. Insured delivery worldwide." cta="Shipping & Payment →" href="/dostavka" />
            <ContactCard eyebrow="How to Order" h1="Choose" h2="your piece" sub="Open any piece page, ask for details, and confirm your order with us." cta="Explore Catalog →" href="/katalog" />
            {(quickWa || wa) && <ContactCard
              variant="coral"
              eyebrow="WhatsApp"
              h1={phoneText || "Direct"}
              h2="online"
              sub="Questions about pieces, orders, and shipping"
              cta="Message us →"
              href={quickWa ?? wa ?? undefined}
            />}
            <ContactCard
              eyebrow="Email"
              h1={emailParts.name}
              h2={emailParts.domain}
              sub="Send us a note about any piece or request"
              cta="Send Email →"
              href={`mailto:${email}`}
            />
          </div>

          {quickTg && (
            <p className="mt-5 text-xs" style={{ color: "var(--color-ink-mute)" }}>
              Telegram:{" "}
              <a
                href={quickTg}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium hover:opacity-80 transition-opacity"
                style={{ color: "var(--color-coral)" }}
              >
                {t.kontakt_kanal.telegram}
              </a>
            </p>
          )}
        </div>

        {/* ─── Rechts (bone) ──────────────────────────────────────────── */}
        <div
          className="px-6 md:px-14 py-14 md:py-20 lg:border-l"
          style={{
            background:   "var(--color-bone)",
            borderColor:  "var(--color-line)",
          }}
        >
          <p
            className="text-[11px] uppercase font-medium mb-4"
            style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}
          >
            Contact Form
          </p>
          <h2
            className="mb-10"
            style={{
              fontFamily: "var(--font-display)",
              fontSize:   "clamp(1.5rem, 3vw, 1.75rem)",
              color:      "var(--color-ink)",
            }}
          >
            Write to us.
          </h2>

          {(quickWa || quickTg) && (
            <DirectInquiryPanel
              productName={prodName}
              isReserve={sp.intent === "reserve"}
              whatsappUrl={quickWa}
              telegramUrl={quickTg}
            />
          )}

          {sp.intent === "sourcing" && <section className="mb-5 space-y-2" aria-label="Bespoke sourcing">
            <h3 className="text-xl">Bespoke Sourcing in Europe</h3>
            <p className="text-sm leading-relaxed">Describe the piece you are looking for, your budget, and destination city. We will confirm feasibility and terms with you. Inquiries do not create an order or reservation.</p>
          </section>}
          <KontaktFormular key={`${sp.intent ?? ""}:${sp.produkt ?? ""}`}
            requiresEditing={sp.intent === "sourcing"}
            labels={{
              name:                  t.allg.name,
              name_placeholder:      t.allg.name,
              email:                 t.allg.email,
              email_placeholder:     "anna@example.com",
              betreff:               t.kontakt_seite.betreff,
              betreff_placeholder:   t.kontakt_seite.betreff_placeholder,
              nachricht:             t.allg.nachricht,
              nachricht_placeholder: t.kontakt_seite.nachricht_placeholder,
              senden:                t.allg.nachricht_send,
              gesendet:              t.kontakt_seite.nachricht_gesendet,
              danke:                 t.kontakt_seite.danke_text,
            }}
            prefill={prefill}
          />

          <div className="mt-10 text-sm leading-relaxed" style={{ color: "var(--color-ink-soft)" }}>
            <p>Galerie der Zeit is an online European vintage gallery. Browse our catalog and reach out anytime before ordering.</p>
            <a className="mt-3 inline-block underline" href="/dostavka">How to order, pay, and receive your piece →</a>
          </div>
        </div>
      </div>
    </div>
  );
}

function DirectInquiryPanel({
  productName,
  isReserve,
  whatsappUrl,
  telegramUrl,
}: {
  productName?:  string;
  isReserve:    boolean;
  whatsappUrl:  string | null;
  telegramUrl:  string | null;
}) {
  const title = productName
    ? isReserve ? "Quick Reservation" : "Quick Question About This Piece"
    : "Direct Message";

  return (
    <div
      className="mb-5 p-4"
      style={{ background: "#fff", border: "1px solid var(--color-line)" }}
    >
      <p
        className="text-[10px] uppercase font-medium mb-1"
        style={{ letterSpacing: "0.22em", color: "var(--color-coral)" }}
      >
        {title}
      </p>
      <p className="text-sm mb-3" style={{ color: "var(--color-ink-soft)", lineHeight: 1.55 }}>
        {productName
          ? `Send an inquiry about "${productName}" directly via messenger.`
          : "Message us directly on WhatsApp or Telegram."}
      </p>
      <MessengerButtons whatsappUrl={whatsappUrl} telegramUrl={telegramUrl} compact />
    </div>
  );
}

function MessengerButtons({
  whatsappUrl,
  telegramUrl,
  compact = false,
  className = "",
}: {
  whatsappUrl: string | null;
  telegramUrl: string | null;
  compact?:    boolean;
  className?:  string;
}) {
  if (!whatsappUrl && !telegramUrl) return null;

  return (
    <div className={`grid grid-cols-1 sm:grid-cols-2 gap-2 ${className}`}>
      {whatsappUrl && (
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-2 font-body text-sm font-medium transition-opacity hover:opacity-90"
          style={{
            minHeight:   compact ? 44 : 50,
            background:  "#25D366",
            color:       "#fff",
          }}
        >
          <WhatsAppIcon className={compact ? "w-[15px] h-[15px]" : "w-4 h-4"} />
          Message on WhatsApp
        </a>
      )}
      {telegramUrl && (
        <a
          href={telegramUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-2 font-body text-sm font-medium transition-opacity hover:opacity-90"
          style={{
            minHeight:   compact ? 44 : 50,
            background:  "#26A3EE",
            color:       "#fff",
          }}
        >
          <TelegramIcon className={compact ? "w-[15px] h-[15px]" : "w-4 h-4"} />
          Message on Telegram
        </a>
      )}
    </div>
  );
}

/* ── ContactCard ───────────────────────────────────────────────────────── */

function ContactCard({
  variant = "default",
  eyebrow, h1, h2, sub, cta, href,
}: {
  variant?: "default" | "coral";
  eyebrow:  string;
  h1:       string;
  h2:       string;
  sub:      string;
  cta:      string;
  href?:    string;
}) {
  const isCoral = variant === "coral";
  const Wrap   = href ? "a" : "div";
  return (
    <Wrap
      {...(href ? { href, target: href.startsWith("http") ? "_blank" : undefined, rel: "noopener noreferrer" } : {})}
      className="block px-5 py-5 transition-opacity hover:opacity-90"
      style={{
        background: isCoral ? "var(--color-coral)" : "#fff",
        border:     isCoral ? "1px solid var(--color-coral)" : "1px solid var(--color-line)",
        color:      isCoral ? "var(--color-cobalt)" : "var(--color-ink)",
      }}
    >
      <p
        className="text-[10px] uppercase font-medium mb-2"
        style={{
          letterSpacing: "0.28em",
          color: isCoral ? "rgba(15,20,48,0.7)" : "var(--color-coral)",
        }}
      >
        {eyebrow}
      </p>
      <p
        style={{
          fontFamily:  "var(--font-display)",
          fontSize:    isCoral ? 28 : 26,
          lineHeight:  1.05,
          color:       isCoral ? "var(--color-cobalt)" : "var(--color-ink)",
          overflowWrap: "anywhere",
        }}
      >
        {h1}
      </p>
      <p
        style={{
          fontFamily:  "var(--font-italic)",
          fontStyle:   "italic",
          fontSize:    20,
          lineHeight:  1.05,
          color:       isCoral ? "var(--color-cobalt)" : "var(--color-coral)",
          marginTop:   2,
          overflowWrap: "anywhere",
        }}
      >
        {h2}
      </p>
      <p
        className="mt-3 text-[12px]"
        style={{
          color:        isCoral ? "rgba(15,20,48,0.65)" : "var(--color-ink-mute)",
          overflowWrap: "anywhere",
        }}
      >
        {sub}
      </p>
      <p
        className="mt-4 pt-3 text-[10px] uppercase font-medium"
        style={{
          letterSpacing: "0.22em",
          color:         isCoral ? "var(--color-cobalt)" : "var(--color-coral)",
          borderTop:     `1px solid ${isCoral ? "rgba(15,20,48,0.2)" : "var(--color-line)"}`,
        }}
      >
        {cta}
      </p>
    </Wrap>
  );
}
