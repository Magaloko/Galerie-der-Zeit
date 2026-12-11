"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useRef, useEffect } from "react";
import { Search, Heart, Menu, X, ChevronDown } from "lucide-react";
import { useWunschliste } from "@/hooks/use-wunschliste";
import { CartBadge } from "./cart-badge";
import { MobileDrawer } from "./mobile-drawer";
import type { Dictionary } from "@/i18n";
import type { Locale } from "@/i18n/types";
import type { Kategorie } from "@/types/produkt";

type HeaderProps = {
  t:               Dictionary;
  locale:          Locale;
  kategorien?:     Kategorie[];
  promo?:          { links: string; rechts: string };
  /** Wohin der User-Icon-Link führt. Server-seitig aus Session abgeleitet. */
  userHref?:       string;
  /** True wenn eine Session existiert — bestimmt Tooltip/Icon-Tönung. */
  userEingeloggt?: boolean;
  /** Schaufenster-Modus: false → kein Warenkorb-Icon im Header. Default true. */
  kaufenAktiv?:    boolean;
};

/* ──────────────────────────────────────────────────────────────────────────
 * Header — Modern-Luxe (hell, einheitlich).
 *
 * D1 (Top): schlanke helle Paper-Leiste — dezente Promo-Bar (Bone) + EINE
 *     Hauptleiste (Nav mit Каталог-Dropdown | zentrierte Wortmarke | Aktionen +
 *     Coral-CTA). Ink auf Paper, scharfe Line-Border.
 * D2 (gescrollt >600px): kompakte Paper-Leiste (eine Bar) — unverändert.
 *
 * Mobile: Single 56px Paper-Bar — Hamburger links, Wordmark Mitte, Such-Icon
 *     rechts. Bottom-Tab-Bar separat (mobile-tab-bar.tsx).
 *
 * Hinweis: früher war D1 ein dunkler Cobalt-3-Bar — im Zuge der site-weiten
 * Modern-Luxe-Vereinheitlichung auf hell umgestellt.
 * ────────────────────────────────────────────────────────────────────────── */
export function Header({
  t, locale, kategorien = [], promo,
  userHref = "/kunde/anmelden",
  userEingeloggt = false,
  kaufenAktiv = true,
}: HeaderProps) {
  const pathname = usePathname();
  const router   = useRouter();
  const { ids }  = useWunschliste();

  const [scrolled,   setScrolled]   = useState(false);
  const [menuOffen,  setMenuOffen]  = useState(false);
  const [sucheOffen, setSucheOffen] = useState(false);
  const [suchText,   setSuchText]   = useState("");
  const sucheRef = useRef<HTMLInputElement>(null);

  // Scroll-Morph: D1 → D2.
  //
  // Hysterese (zeigen ab 600px, verstecken erst unter 100px) verhindert das
  // Flackern wenn die scroll-position genau am Threshold pendelt — z.B. wenn
  // ein iOS-Rubberband oder das ein/ausblendende sticky-D2 selbst minimal
  // den scrollY-Wert verschiebt.
  //
  // requestAnimationFrame-Throttling stellt sicher dass wir pro Frame nur
  // einmal setState rufen — sonst rendert React beim schnellen Scrollen zig
  // mal pro Sekunde und der Header wirkt zappelig.
  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = window.scrollY;
        setScrolled(prev => {
          if (!prev && y > 600) return true;
          if (prev  && y < 100) return false;
          return prev;
        });
        ticking = false;
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => { setMenuOffen(false); setSucheOffen(false); }, [pathname]);
  useEffect(() => { if (sucheOffen) sucheRef.current?.focus(); }, [sucheOffen]);

  const handleSuche = (e: React.FormEvent) => {
    e.preventDefault();
    if (suchText.trim().length >= 2) {
      const query = new URLSearchParams({ suche: suchText.trim() });
      if (pathname === "/katalog" && new URLSearchParams(window.location.search).get("available") === "1") {
        query.set("available", "1");
      }
      router.push(`/katalog?${query}`);
      setSucheOffen(false);
      setSuchText("");
    }
  };

  const navLinks = [
    { href: "/katalog",   label: t.nav.katalog },
    { href: "/instagram", label: "Instagram"   },
    { href: "/journal",   label: t.nav.journal },
    { href: "/about",     label: t.nav.about   },
    { href: "/kontakt",   label: t.nav.kontakt },
  ];

  // ── D2 (gescrollt, Paper-Bar) ───────────────────────────────────────────
  //
  // Wichtig: D2 ist `fixed`, NICHT `sticky`. Sticky würde Platz im normalen
  // Flow beanspruchen sobald die Komponente mounted und sofort einen
  // Layout-Shift verursachen — Content darunter würde plötzlich nach unten
  // springen. Fixed overlay-t den content ohne Flow-Eintrag.
  //
  // Slide-In via CSS-Animation animate-gdt-header-down (in globals.css) damit
  // der Mount nicht „aus dem Nichts" erscheint sondern sanft von oben kommt.
  if (scrolled) {
    return (
      <>
        <header
          lang={locale}
          className="fixed top-0 left-0 right-0 z-50 backdrop-blur-md border-b animate-gdt-header-down"
          style={{
            background:   "rgba(245, 241, 234, 0.92)",   /* paper/92 */
            borderColor:  "var(--color-line)",
          }}
        >
          <div className="max-w-[1440px] mx-auto px-5 md:px-8 lg:px-14">

            {/* Mobile-Layout: hamburger | wordmark | search.
                Heart/Cart/Account leben in der Bottom-Tab-Bar — nicht hier doppeln.
                Gilt bis lg (1024px) — darüber horizontale Desktop-Nav. */}
            <div className="flex lg:hidden items-center justify-between h-14">
              <button
                onClick={() => setMenuOffen(true)}
                className="p-2 -ml-2 transition-colors hover:text-coral"
                style={{ color: "var(--color-ink)" }}
                aria-label={t.nav.menu}
                aria-expanded={menuOffen}
              >
                <Menu className="w-5 h-5" />
              </button>
              <Link href="/" className="flex items-baseline gap-2 min-w-0">
                <span className="wordmark" style={{ fontSize: 16, color: "var(--color-ink)" }}>
                  GALERIE
                </span>
                <span className="wordmark-italic" style={{ fontSize: 11, color: "var(--color-ink-soft)" }}>
                  der Zeit
                </span>
              </Link>
              <button
                onClick={() => setSucheOffen(v => !v)}
                className="p-2 -mr-2 transition-colors hover:text-coral"
                style={{ color: "var(--color-ink)" }}
                aria-label={t.nav.suche}
              >
                {sucheOffen ? <X className="w-5 h-5" /> : <Search className="w-5 h-5" />}
              </button>
            </div>

            {/* Desktop-Layout: nav | wordmark (grid center) | actions — ab lg */}
            <div className="hidden lg:grid grid-cols-[1fr_auto_1fr] items-center gap-6 h-14">
              <nav className="flex items-center gap-5 min-w-0">
                {navLinks.map(({ href, label }) => {
                  const active = pathname.startsWith(href);
                  return (
                    <Link
                      key={href}
                      href={href}
                      className="text-[11px] uppercase font-medium transition-colors whitespace-nowrap"
                      style={{
                        letterSpacing: "var(--tracking-nav)",
                        color:         active ? "var(--color-coral)" : "var(--color-ink)",
                        borderBottom:  active ? "1px solid var(--color-coral)" : "1px solid transparent",
                        paddingBottom: "6px",
                      }}
                    >
                      {label}
                    </Link>
                  );
                })}
              </nav>

              <Link href="/" className="justify-self-center flex items-baseline gap-2">
                <span className="wordmark" style={{ fontSize: 18, color: "var(--color-ink)" }}>
                  GALERIE
                </span>
                <span className="wordmark-italic" style={{ fontSize: 12, color: "var(--color-ink-soft)" }}>
                  der Zeit
                </span>
              </Link>

              <div className="flex items-center gap-1 justify-end">
                <button
                  onClick={() => setSucheOffen(v => !v)}
                  className="p-2 transition-colors hover:text-coral"
                  style={{ color: "var(--color-ink)" }}
                  aria-label={t.nav.suche}
                >
                  {sucheOffen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
                </button>
                <Link
                  href="/wunschliste"
                  className="relative p-2 transition-colors hover:text-coral"
                  style={{ color: "var(--color-ink)" }}
                  aria-label={`${t.nav.wunschliste} (${ids.length})`}
                >
                  <Heart className="w-4 h-4" />
                  {ids.length > 0 && (
                    <span
                      className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 text-[10px] font-medium flex items-center justify-center"
                      style={{
                        background:   "var(--color-coral)",
                        color:        "#fff",
                        borderRadius: "999px",
                      }}
                    >
                      {ids.length > 9 ? "9+" : ids.length}
                    </span>
                  )}
                </Link>
                {kaufenAktiv && <CartBadge />}
                <Link
                  href={userHref}
                  className="ml-2 btn-coral btn-coral-sm"
                  aria-label={userEingeloggt ? t.kunde?.mein_konto ?? "Account" : t.nav.anmelden}
                >
                  {userEingeloggt ? (t.kunde?.mein_konto ?? "Account") : t.nav.anmelden}
                </Link>
              </div>
            </div>

            {sucheOffen && <SearchBar inputRef={sucheRef} value={suchText} onChange={setSuchText} onSubmit={handleSuche} placeholder={t.nav.suche_placeholder} tone="paper" />}
          </div>
        </header>
        <MobileDrawer
          open={menuOffen}
          onClose={() => setMenuOffen(false)}
          t={t}
          navLinks={[{ href: "/dostupnye", label: "Available Now" }, ...navLinks]}
          kategorien={kategorien}
          wunschCount={ids.length}
          userHref={userHref}
          userEingeloggt={userEingeloggt}
        />
      </>
    );
  }

  // ── D1 (Top, helle schlanke Leiste: dezente Promo-Bar + eine Hauptleiste) ─
  return (
    <>
      <header
        lang={locale}
        className="relative z-50 border-b"
        style={{ background: "var(--color-paper)", borderColor: "var(--color-line)" }}
      >

        {/* ─ Bar 1: Promo (hell, dezent) — nur Desktop (ab lg) ───────────── */}
        {(() => {
          const promoLinks = promo?.links?.trim() || "";
          const promoRechts = promo?.rechts?.trim() || "New arrivals every Wednesday";
          if (!promoLinks && !promoRechts) return null;
          return (
            <div
              className="hidden lg:block"
              style={{ background: "var(--color-bone)", borderBottom: "1px solid var(--color-line)" }}
            >
              <div className="max-w-[1440px] mx-auto px-14 py-1.5 flex items-center justify-center gap-5 text-[10px] uppercase font-medium"
                   style={{ letterSpacing: "var(--tracking-eyebrow)", color: "var(--color-ink-mute)" }}>
                {promoLinks && <span>{promoLinks}</span>}
                {promoLinks && promoRechts && <span aria-hidden style={{ color: "var(--color-line)" }}>·</span>}
                {promoRechts && (
                  <span style={{ color: "var(--color-coral)" }}>
                    {promoRechts}
                  </span>
                )}
              </div>
            </div>
          );
        })()}

        {/* ─ Bar 2: Main (hell) ──────────────────────────────────────────── */}
        <div className="max-w-[1440px] mx-auto px-5 md:px-8 lg:px-14">

          {/* Mobile/Tablet: hamburger | wordmark | search — bis lg (1024px) */}
          <div className="flex lg:hidden items-center justify-between h-14">
            <button
              onClick={() => setMenuOffen(true)}
              className="p-2 -ml-2 transition-colors hover:text-coral"
              style={{ color: "var(--color-ink)" }}
              aria-label={t.nav.menu}
              aria-expanded={menuOffen}
            >
              <Menu className="w-5 h-5" />
            </button>
            <Link href="/" className="flex items-baseline gap-2">
              <span className="wordmark" style={{ fontSize: 18, color: "var(--color-ink)" }}>GALERIE</span>
              <span className="wordmark-italic" style={{ fontSize: 12, color: "var(--color-ink-soft)" }}>der Zeit</span>
            </Link>
            <button
              onClick={() => setSucheOffen(v => !v)}
              className="p-2 -mr-2 transition-colors hover:text-coral"
              style={{ color: "var(--color-ink)" }}
              aria-label={t.nav.suche}
            >
              {sucheOffen ? <X className="w-5 h-5" /> : <Search className="w-5 h-5" />}
            </button>
          </div>

          {/* Desktop: nav (mit Каталог-Dropdown) | wordmark | actions — ab lg (1024px) */}
          <div className="hidden lg:grid grid-cols-[1fr_auto_1fr] items-center gap-6 h-16">
            <nav className="flex items-center gap-5 min-w-0">
              <KatalogMenu
                kategorien={kategorien}
                label={t.nav.katalog}
                active={pathname.startsWith("/katalog") || pathname.startsWith("/kategorien")}
              />
              {navLinks.filter(l => l.href !== "/katalog").map(({ href, label }) => {
                const active = pathname.startsWith(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    className="text-[11px] uppercase font-medium transition-colors whitespace-nowrap"
                    style={{
                      letterSpacing: "var(--tracking-nav)",
                      color:         active ? "var(--color-coral)" : "var(--color-ink)",
                      borderBottom:  active ? "1px solid var(--color-coral)" : "1px solid transparent",
                      paddingBottom: "6px",
                    }}
                  >
                    {label}
                  </Link>
                );
              })}
            </nav>

            {/* Wortmarke zentriert — Logo-Stil, „der Zeit" baseline-italic. */}
            <Link
              href="/"
              className="justify-self-center flex items-baseline gap-2.5 whitespace-nowrap"
              aria-label="Galerie der Zeit — Home"
            >
              <span className="wordmark" style={{ fontSize: "clamp(26px, 2.5vw, 36px)", letterSpacing: "0.16em", color: "var(--color-ink)" }}>
                GALERIE
              </span>
              <span className="wordmark-italic" style={{ fontSize: "clamp(15px, 1.4vw, 20px)", color: "var(--color-ink-soft)" }}>
                der Zeit
              </span>
            </Link>

            {/* Actions right */}
            <div className="flex items-center gap-1 justify-end">
              <button
                onClick={() => setSucheOffen(v => !v)}
                className="p-2 transition-colors hover:text-coral"
                style={{ color: "var(--color-ink)" }}
                aria-label={t.nav.suche}
              >
                {sucheOffen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
              </button>
              <Link
                href="/wunschliste"
                className="relative p-2 transition-colors hover:text-coral"
                style={{ color: "var(--color-ink)" }}
                aria-label={`${t.nav.wunschliste} (${ids.length})`}
              >
                <Heart className="w-4 h-4" />
                {ids.length > 0 && (
                  <span
                    className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 text-[10px] font-medium flex items-center justify-center"
                    style={{ background: "var(--color-coral)", color: "#fff", borderRadius: "999px" }}
                  >
                    {ids.length > 9 ? "9+" : ids.length}
                  </span>
                )}
              </Link>
              {kaufenAktiv && <CartBadge />}
              <Link
                href={userHref}
                className="ml-2 btn-coral btn-coral-sm"
                aria-label={userEingeloggt ? t.kunde?.mein_konto ?? "Account" : t.nav.anmelden}
              >
                {userEingeloggt ? (t.kunde?.mein_konto ?? "Account") : t.nav.anmelden}
              </Link>
            </div>
          </div>

          {sucheOffen && <SearchBar inputRef={sucheRef} value={suchText} onChange={setSuchText} onSubmit={handleSuche} placeholder={t.nav.suche_placeholder} tone="paper" />}
        </div>
      </header>

      <MobileDrawer
        open={menuOffen}
        onClose={() => setMenuOffen(false)}
        t={t}
        navLinks={[{ href: "/dostupnye", label: "Available Now" }, ...navLinks]}
        kategorien={kategorien}
        wunschCount={ids.length}
        userHref={userHref}
        userEingeloggt={userEingeloggt}
      />
    </>
  );
}

/* ── Sub-components ────────────────────────────────────────────────────── */

/** „КАТАЛОГ"-Nav-Eintrag mit Kategorien-Dropdown (Desktop, hell). */
function KatalogMenu({
  kategorien, label, active,
}: { kategorien: Kategorie[]; label: string; active: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div
      className="relative"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <Link
        href="/katalog"
        onClick={() => setOpen(false)}
        aria-haspopup="true"
        aria-expanded={open}
        className="flex items-center gap-1 text-[11px] uppercase font-medium transition-colors whitespace-nowrap"
        style={{
          letterSpacing: "var(--tracking-nav)",
          color:         active ? "var(--color-coral)" : "var(--color-ink)",
          borderBottom:  active ? "1px solid var(--color-coral)" : "1px solid transparent",
          paddingBottom: "6px",
        }}
      >
        {label}
        <ChevronDown
          className="w-3 h-3"
          style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform .2s" }}
        />
      </Link>

      {open && kategorien.length > 0 && (
        // pt-3 = unsichtbare Hover-Brücke zum Panel (Cursor verliert den Hover nicht)
        <div className="absolute left-0 top-full pt-3 z-50 w-[360px] max-w-[calc(100vw-2rem)]">
          <div
            className="w-full p-5 shadow-xl"
            style={{
              background:   "var(--color-paper)",
              border:       "1px solid var(--color-line)",
              borderRadius: "var(--radius-card)",
            }}
          >
            <p className="text-[10px] uppercase font-medium mb-3"
               style={{ letterSpacing: "var(--tracking-eyebrow)", color: "var(--color-ink-mute)" }}>
              Categories
            </p>
            <div className="grid grid-cols-2 gap-x-6 gap-y-2.5">
              {kategorien.slice(0, 10).map(k => (
                <Link
                  key={k.id}
                  href={`/kategorien/${k.slug}`}
                  className="text-[12px] transition-colors hover:text-coral whitespace-nowrap"
                  style={{ color: "var(--color-ink-soft)" }}
                >
                  {k.name}
                  {k.anzahl !== undefined && k.anzahl > 0 && (
                    <span style={{ color: "var(--color-ink-mute)", marginLeft: 5, fontSize: 10 }}>
                      ({k.anzahl})
                    </span>
                  )}
                </Link>
              ))}
            </div>
            <div className="flex items-center justify-between mt-4 pt-3"
                 style={{ borderTop: "1px solid var(--color-line)" }}>
              <Link href="/dostupnye" className="block min-h-11 px-4 py-3 text-sm hover:text-coral">Available Now</Link>
              <Link href="/katalog"
                className="text-[11px] uppercase font-medium hover:text-coral transition-colors"
                style={{ letterSpacing: "var(--tracking-nav)", color: "var(--color-ink)" }}>
                All Pieces →
              </Link>
              <Link href="/katalog?sort=neue"
                className="text-[11px] uppercase font-medium hover:opacity-80 transition-opacity"
                style={{ letterSpacing: "var(--tracking-nav)", color: "var(--color-coral)" }}>
                ★ New Arrivals
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SearchBar({
  inputRef, value, onChange, onSubmit, placeholder, tone,
}: {
  inputRef:    React.RefObject<HTMLInputElement | null>;
  value:       string;
  onChange:    (v: string) => void;
  onSubmit:    (e: React.FormEvent) => void;
  placeholder: string;
  tone:        "cobalt" | "paper";
}) {
  const isCobalt = tone === "cobalt";
  return (
    <form onSubmit={onSubmit} className="relative max-w-xl mx-auto pt-2 pb-3">
      <Search
        className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none"
        style={{ color: "var(--color-coral)" }}
      />
      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full pl-11 pr-4 py-3 text-sm focus:outline-none transition-colors"
        style={{
          background:  isCobalt ? "rgba(255,255,255,0.06)" : "#fff",
          border:      `1px solid ${isCobalt ? "rgba(255,255,255,0.18)" : "var(--color-line)"}`,
          color:       isCobalt ? "var(--color-vintage-white)" : "var(--color-ink)",
          fontFamily:  "var(--font-italic)",
          fontStyle:   "italic",
        }}
      />
    </form>
  );
}
