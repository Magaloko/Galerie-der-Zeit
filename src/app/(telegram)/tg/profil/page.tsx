import Link from "next/link";
import { customerById } from "@/lib/db/customers";
import { ordersFuerCustomer } from "@/lib/db/orders";
import { getWebAppSession } from "@/lib/telegram/webapp-session";
import { formatPreis } from "@/lib/utils/preis";
import { TelegramAuthGate } from "../auth-gate";
import { ClaimInitForm } from "./claim-init-form";
import { EmailAddForm } from "./email-add-form";
import { KontaktEdit } from "./kontakt-edit";
import {
  Mail, Briefcase, Package, Heart, ExternalLink, ArrowRight, MessageCircle,
} from "lucide-react";
import { InstagramIcon } from "@/components/produkte/instagram-icon";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Profile · Galerie der Zeit",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const TYPE_LABEL: Record<string, string> = {
  b2c:          "Private collector",
  b2b_pending:  "Trade · under review",
  b2b_verified: "Trade · verified",
  b2b_rejected: "Trade · declined",
};

const TYPE_COLOR: Record<string, string> = {
  b2c:          "var(--color-ink-mute)",
  b2b_pending:  "#C9A84C",
  b2b_verified: "#52663F",
  b2b_rejected: "var(--color-coral-deep, #A53E26)",
};

/* ──────────────────────────────────────────────────────────────────────────
 * /tg/profil — kompaktes Profil-View für Mini-App.
 *
 * Zeigt:
 *  - Avatar-Bubble + Name + Kunden-Nummer
 *  - Customer-Type-Badge (B2C/B2B-Status)
 *  - Quick-Links: Заказы / Избранное / Профиль auf Website
 *  - Voll-Settings nur via Web (Adresse, Passwort, Telegram-Unlink etc.) —
 *    sind tief verschachtelt und wären in 414×800 Mini-App-Viewport
 *    cramped. Lieber 1-Tap zur Web-Profil-Seite.
 * ────────────────────────────────────────────────────────────────────────── */
export default async function TgProfilPage() {
  const session  = await getWebAppSession();
  const customer = session?.customerId ? await customerById(session.customerId) : null;

  // Kunden-Statistik (nur eigene Orders — customer-scoped, kein Leak).
  const orders = customer ? await ordersFuerCustomer(customer.id).catch(() => []) : [];
  const bezahltStatus = new Set(["paid", "fulfilled", "completed"]);
  const ausgegebenCents = orders
    .filter(o => bezahltStatus.has(o.status))
    .reduce((sum, o) => sum + o.total_cents, 0);

  if (!customer) {
    return (
      <TelegramAuthGate optional>
        <main className="p-4 space-y-5">
          <header className="text-center pt-2">
            <p
              className="text-[10px] uppercase font-medium mb-2"
              style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}
            >
              ✦ Profile
            </p>
            <h1
              className="mb-2"
              style={{
                fontFamily: "var(--font-display)",
                fontSize:   24,
                color:      "var(--tg-theme-text-color, var(--color-ink))",
              }}
            >
              Your Profile
            </h1>
            <p
              className="text-sm max-w-sm mx-auto"
              style={{
                fontFamily: "var(--font-italic)",
                fontStyle:  "italic",
                color:      "var(--tg-theme-hint-color, var(--color-ink-soft))",
                lineHeight: 1.5,
              }}
            >
              You can browse the catalog and journal without an account. Sign in to access your order history and saved pieces.
            </p>
          </header>

          <section aria-labelledby="create-profile" className="space-y-3 border border-[var(--tg-app-border)] bg-[var(--tg-app-surface)] p-4">
            <h2 id="create-profile" className="text-lg text-current">Sign In or Register</h2>
            <p className="text-sm" style={{ color: "var(--tg-app-hint)" }}>
              Sign in with Google or create an account using your email address.
            </p>
            <div className="space-y-2">
              <Link
                href="/kunde/anmelden"
                className="w-full flex items-center justify-center gap-2 py-3 text-xs uppercase font-medium"
                style={{ letterSpacing: "0.18em", background: "var(--color-coral)", color: "#fff" }}
              >
                Sign in with Google or email
              </Link>
              <Link
                href="/kunde/registrieren"
                className="w-full flex items-center justify-center gap-2 py-3 text-xs uppercase font-medium"
                style={{
                  letterSpacing: "0.18em",
                  background: "var(--tg-app-bg)",
                  border: "1px solid var(--tg-app-border)",
                  color: "var(--tg-app-text)",
                }}
              >
                Create account with email
              </Link>
            </div>
          </section>

          <section aria-labelledby="connect-profile" className="space-y-2">
            <h2 id="connect-profile" className="text-lg text-current">Link an Existing Account</h2>
            <p className="text-sm">Enter the email address you used to register on the website.</p>
            <ClaimInitForm />
          </section>

          {/* Contact link for guests */}
          <Link
            href="/tg/kontakt"
            className="flex items-center gap-3 p-4"
            style={{
              background:  "var(--tg-theme-section-bg-color, #fff)",
              border:      "1px solid var(--color-line)",
              touchAction: "manipulation",
            }}
          >
            <MessageCircle className="w-4 h-4 shrink-0" style={{ color: "var(--color-coral)" }} />
            <span
              className="text-sm flex-1"
              style={{
                fontFamily: "var(--font-display)",
                color:      "var(--tg-theme-text-color, var(--color-ink))",
              }}
            >
              Contact Our Curator
            </span>
            <ArrowRight className="w-3.5 h-3.5 opacity-40 shrink-0" style={{ color: "var(--tg-theme-text-color, var(--color-ink))" }} />
          </Link>

        </main>
      </TelegramAuthGate>
    );
  }

  return (
    <TelegramAuthGate>
      <main className="p-4 space-y-5">
        {/* ─ Avatar + Name ───────────────────────────────────── */}
        <header className="flex items-center gap-3 pb-4"
                style={{ borderBottom: "1px solid var(--color-line)" }}>
          <div
            className="shrink-0 flex items-center justify-center"
            style={{
              width:        56,
              height:       56,
              background:   "var(--color-coral)",
              color:        "#fff",
              fontFamily:   "var(--font-display)",
              fontSize:     22,
              borderRadius: "50%",
            }}
          >
            {(customer.vorname ?? customer.email ?? "C").charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p
              className="text-[10px] uppercase font-medium"
              style={{ letterSpacing: "0.22em", color: "var(--color-coral)" }}
            >
              ✦ Profile
            </p>
            <h1
              className="truncate"
              style={{
                fontFamily: "var(--font-display)",
                fontSize:   20,
                color:      "var(--tg-theme-text-color, var(--color-ink))",
                lineHeight: 1.15,
              }}
            >
              {[customer.vorname, customer.nachname].filter(Boolean).join(" ") || "Collector"}
            </h1>
            <p
              className="text-[11px] truncate"
              style={{
                fontFamily: "var(--font-italic)",
                fontStyle:  "italic",
                color:      "var(--tg-theme-hint-color, var(--color-ink-mute))",
              }}
            >
              KD-{customer.customer_number.toString().padStart(4, "0")}
            </p>
          </div>
        </header>

        {/* ─ Statistik ───────────────────────────────────────── */}
        <section className="grid grid-cols-2 gap-2">
          <Link
            href="/tg/orders"
            className="p-3 text-center"
            style={{
              background:  "var(--tg-theme-section-bg-color, #fff)",
              border:      "1px solid var(--color-line)",
              touchAction: "manipulation",
            }}
          >
            <p
              className="tabular-nums"
              style={{ fontFamily: "var(--font-display)", fontSize: 24, color: "var(--tg-theme-text-color, var(--color-ink))" }}
            >
              {orders.length}
            </p>
            <p
              className="text-[10px] uppercase font-medium mt-0.5"
              style={{ letterSpacing: "0.18em", color: "var(--tg-theme-hint-color, var(--color-ink-mute))" }}
            >
              Orders
            </p>
          </Link>
          <div
            className="p-3 text-center"
            style={{ background: "var(--tg-theme-section-bg-color, #fff)", border: "1px solid var(--color-line)" }}
          >
            <p
              className="tabular-nums truncate"
              style={{ fontFamily: "var(--font-display)", fontSize: 20, color: "var(--tg-theme-text-color, var(--color-ink))" }}
            >
              {formatPreis(ausgegebenCents / 100, (orders[0]?.waehrung as "KZT"|"EUR"|"USD"|"RUB"|undefined) ?? "USD")}
            </p>
            <p
              className="text-[10px] uppercase font-medium mt-0.5"
              style={{ letterSpacing: "0.18em", color: "var(--tg-theme-hint-color, var(--color-ink-mute))" }}
            >
              Total Spent
            </p>
          </div>
        </section>

        {/* ─ Meta ────────────────────────────────────────────── */}
        <section className="space-y-2">
          {customer.email ? (
            <MetaRow icon={Mail} label="Email" value={customer.email} />
          ) : (
            <div className="p-3" style={{ background: "var(--tg-theme-section-bg-color, #fff)", border: "1px solid var(--color-line)" }}>
              <EmailAddForm />
            </div>
          )}
          <MetaRow
            icon={Briefcase}
            label="Status"
            value={TYPE_LABEL[customer.customer_type] ?? customer.customer_type}
            color={TYPE_COLOR[customer.customer_type]}
          />
        </section>

        {/* ─ Kontaktdaten editieren ──────────────────────────── */}
        <KontaktEdit
          initial={{
            telefon:           customer.telefon ?? null,
            whatsapp:          customer.whatsapp ?? null,
            telegram_username: customer.telegram_username ?? null,
            kontakt_kanal:     customer.kontakt_kanal ?? null,
          }}
        />

        {/* ─ Quick-Links ─────────────────────────────────────── */}
        <section className="space-y-2 pt-2">
          <NavRow href="/tg/orders"        icon={Package}         label="My Orders" />
          <NavRow href="/tg/wunschliste"   icon={Heart}           label="Saved Pieces"   />
          <NavRow href="/tg/instagram"     icon={InstagramIcon}   label="Instagram Feed" />
          <NavRow href="/tg/kontakt"       icon={MessageCircle}   label="Contact Curator" />
          <NavRow href="/tg/settings"      icon={MessageCircle}   label="Notifications" />
        </section>

        {/* ─ External links to web profile ────────────────────── */}
        <section
          className="pt-4"
          style={{ borderTop: "1px solid var(--color-line)" }}
        >
          <p
            className="text-[10px] uppercase font-medium mb-2"
            style={{ letterSpacing: "0.22em", color: "var(--tg-theme-hint-color, var(--color-ink-mute))" }}
          >
            Open on Website
          </p>
          <div className="space-y-2">
            <ExternalRow href="/kunde/profil"    label="Edit Profile" />
            <ExternalRow href="/kunde/passwort"  label="Change Password" />
          </div>
        </section>
      </main>
    </TelegramAuthGate>
  );
}

/* ── Sub-Components ────────────────────────────────────────────────── */

function MetaRow({
  icon: Icon, label, value, color,
}: {
  icon:  React.ElementType;
  label: string;
  value: string;
  color?: string;
}) {
  return (
    <div
      className="flex items-center gap-3 p-3"
      style={{
        background: "var(--tg-theme-section-bg-color, #fff)",
        border:     "1px solid var(--color-line)",
      }}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--color-coral)" }} />
      <div className="min-w-0 flex-1">
        <p
          className="text-[10px] uppercase font-medium"
          style={{ letterSpacing: "0.22em", color: "var(--tg-theme-hint-color, var(--color-ink-mute))" }}
        >
          {label}
        </p>
        <p
          className="text-sm truncate"
          style={{
            color: color ?? "var(--tg-theme-text-color, var(--color-ink))",
          }}
        >
          {value}
        </p>
      </div>
    </div>
  );
}

function NavRow({
  href, icon: Icon, label,
}: { href: string; icon: React.ElementType; label: string }) {
  return (
    <Link
      href={href}
      className="flex items-center gap-3 p-3"
      style={{
        background:  "var(--tg-theme-section-bg-color, #fff)",
        border:      "1px solid var(--color-line)",
        touchAction: "manipulation",
      }}
    >
      <Icon className="w-4 h-4 shrink-0" style={{ color: "var(--color-coral)" }} />
      <span
        className="text-sm flex-1"
        style={{
          fontFamily: "var(--font-display)",
          color:      "var(--tg-theme-text-color, var(--color-ink))",
        }}
      >
        {label}
      </span>
      <ArrowRight className="w-3.5 h-3.5 opacity-40 shrink-0" style={{ color: "var(--tg-theme-text-color, var(--color-ink))" }} />
    </Link>
  );
}

function ExternalRow({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-3 p-3"
      style={{
        background:  "var(--tg-theme-section-bg-color, #fff)",
        border:      "1px solid var(--color-line)",
        touchAction: "manipulation",
      }}
    >
      <span
        className="text-sm flex-1"
        style={{
          fontFamily: "var(--font-display)",
          color:      "var(--tg-theme-text-color, var(--color-ink))",
        }}
      >
        {label}
      </span>
      <ExternalLink className="w-3.5 h-3.5 opacity-50 shrink-0" style={{ color: "var(--tg-theme-text-color, var(--color-ink))" }} />
    </a>
  );
}
