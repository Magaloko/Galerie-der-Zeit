import Link from "next/link";
import { ChevronLeft, ArrowRight, Shield } from "lucide-react";

/* ──────────────────────────────────────────────────────────────────────────
 * Geteilte UI-Bausteine für die Admin-Mini-App-Seiten.
 * Server-Components — kein "use client". Alle nutzen die tg-theme-Variablen
 * mit Brand-Fallbacks.
 * ────────────────────────────────────────────────────────────────────────── */

export function AdminBack({ href = "/tg/admin", label = "Админ" }: { href?: string; label?: string }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center gap-1 mb-3 text-sm font-medium"
      style={{ color: "var(--tg-app-text)" }}
    >
      <ChevronLeft className="w-5 h-5" /> {label}
    </Link>
  );
}

export function AdminHeader({
  eyebrow, titel, sub,
}: { eyebrow: string; titel: string; sub?: string }) {
  return (
    <header className="mb-5">
      <p
        className="text-sm font-medium mb-1"
        style={{ color: "var(--tg-app-label)" }}
      >
        {eyebrow}
      </p>
      <h1
        style={{
          fontFamily: "var(--font-sans)",
          fontWeight: 600,
          fontSize:   24,
          color:      "var(--tg-app-text)",
          lineHeight: 1.1,
        }}
      >
        {titel}
      </h1>
      {sub && (
        <p
          className="mt-1 text-sm"
          style={{
            color: "var(--tg-app-label)",
          }}
        >
          {sub}
        </p>
      )}
    </header>
  );
}

/** Listenkarte mit Link (z.B. Produkt/Kunde in einer Liste). */
export function AdminListRow({
  href, title, sub, right, badge,
}: {
  href:   string;
  title:  string;
  sub?:   string;
  right?: React.ReactNode;
  badge?: { text: string; color: string } | null;
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-3 rounded-xl p-3"
      style={{
        background:  "var(--tg-app-surface)",
        border:      "1px solid var(--tg-app-border)",
        touchAction: "manipulation",
      }}
    >
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p
            className="text-base font-semibold truncate"
            style={{ color: "var(--tg-app-text)" }}
          >
            {title}
          </p>
          {badge && (
            <span
              className="text-sm font-medium px-1.5 py-0.5 shrink-0"
              style={{ borderRadius: 8, background: "var(--tg-app-control)", color: "var(--tg-app-text)" }}
            >
              {badge.text}
            </span>
          )}
        </div>
        {sub && (
          <p
            className="text-sm mt-0.5 truncate"
            style={{
              color: "var(--tg-app-label)",
            }}
          >
            {sub}
          </p>
        )}
      </div>
      {right ?? <ArrowRight aria-hidden="true" className="w-5 h-5 shrink-0" style={{ color: "var(--tg-app-label)" }} />}
    </Link>
  );
}

/** „Nur für Admins"-Fallback (wenn keine admin-webapp-session). */
export function AdminNotAllowed() {
  return (
    <main className="p-6 text-center min-h-[60dvh] flex flex-col items-center justify-center gap-3">
      <Shield className="w-10 h-10" style={{ color: "var(--tg-app-label)" }} />
      <h1 style={{ fontFamily: "var(--font-sans)", fontSize: 20, color: "var(--tg-app-text)" }}>
        Только для администраторов
      </h1>
      <Link href="/tg" className="text-sm font-medium"
            style={{ letterSpacing: "normal", color: "var(--tg-admin-accent-text)" }}>
        ← В каталог
      </Link>
    </main>
  );
}

/** Empty-State-Box. */
export function AdminEmpty({ text }: { text: string }) {
  return (
    <div
      className="tg-admin-card p-6 text-center"
      style={{ background: "var(--tg-app-surface)", border: "1px solid var(--tg-app-border)" }}
    >
      <p
        className="text-sm"
        style={{
          fontFamily: "var(--font-sans)",
          fontStyle: "normal",
          color:      "var(--tg-app-label)",
        }}
      >
        {text}
      </p>
    </div>
  );
}
