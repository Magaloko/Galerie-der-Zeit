import { getModuleBase } from "@/lib/module-base-server";
import { notFound } from "next/navigation";
import { produktById } from "@/lib/db/produkte";
import { alleKategorien } from "@/lib/db/kategorien";
import { attributeMapFuerKategorien } from "@/lib/db/kategorie-attribute";
import { brandsAktiv } from "@/lib/db/brands";
import { bilderFuerProdukt } from "@/lib/db/bilder";
import { dateienFuerProdukt } from "@/lib/db/produkt-medien";
import { ProduktFormular } from "@/components/produkte/produkt-formular";
import { QrWidget } from "@/components/produkte/qr-widget";
import { KundenPushButton } from "@/components/produkte/kunden-push-button";
import { ProduktMobileActions } from "@/components/produkte/produkt-mobile-actions";
import {
  produktAktualisierenAction,
  produktLoeschenAction,
  produktDuplizierenAction,
} from "../actions";
import Link from "next/link";
import { Image as ImageIcon, ExternalLink, Copy, CheckCircle2, XCircle, EyeOff } from "lucide-react";
import { BackLink } from "@/components/ui/back-link";
import type { Metadata } from "next";

interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id }  = await params;
  const produkt = await produktById(id);
  return { title: produkt ? `Edit: ${produkt.name}` : "Product not found" };
}

export default async function ProduktBearbeitenPage({ params }: Props) {
  const base = await getModuleBase();
  const { id } = await params;
  const [produkt, kategorien, bilder, brands, attributDefsByKat, dateien] = await Promise.all([
    produktById(id),
    alleKategorien(),
    bilderFuerProdukt(id),
    brandsAktiv().catch(() => []),
    attributeMapFuerKategorien().catch(() => ({})),
    dateienFuerProdukt(id).catch(() => []),
  ]);

  if (!produkt) notFound();

  const updateAction    = produktAktualisierenAction.bind(null, id);
  const deleteAction    = produktLoeschenAction.bind(null, id);
  const duplicateAction = produktDuplizierenAction.bind(null, id);

  // Status-Badge-Logik (helle App-Tokens: ruhige Chips auf Paper)
  const statusBadge = (() => {
    const muted   = { bg: "rgba(122,125,146,0.12)", fg: "var(--color-ink-mute)" };
    const danger  = { bg: "rgba(194,71,71,0.12)",   fg: "var(--color-vintage-burgundy)" };
    const coral   = { bg: "rgba(232,112,58,0.12)",  fg: "var(--color-coral-deep)" };
    const success = { bg: "rgba(74,138,110,0.15)",  fg: "var(--color-vintage-forest)" };
    const isReserved = !!(produkt.reserviert_bis && new Date(produkt.reserviert_bis) > new Date());
    if (produkt.verkauft)                    return { label: "Sold",         icon: XCircle,      tone: danger };
    if (isReserved)                          return { label: "Reserved",     icon: EyeOff,       tone: coral };
    if (!produkt.aktiv)                      return { label: "Inactive",     icon: XCircle,      tone: muted };
    if (produkt.lagerbestand === 0)          return { label: "Out of stock", icon: XCircle,      tone: coral };
    return                                            { label: "Available",    icon: CheckCircle2, tone: success };
  })();

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-5 lg:gap-6 w-full max-w-6xl min-w-0">
      {/* ─── Haupt-Spalte ─────────────────────────────────────────── */}
      {/* min-w-0: ohne dies bläht der Inhalt (Grid-Item mit default min-width:auto)
          die Spalte auf Mobile über den Viewport — verifiziert in /app 430px. */}
      <div className="space-y-4 lg:space-y-6 w-full min-w-0">
        {/* Header — 1 kompakte Zeile auf Mobile (<lg), volle Aktionen auf Desktop (lg+) */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0 text-xs font-sans text-[var(--color-ink-mute)]">
            <BackLink href={`${base}/produkte`}>Products</BackLink>
            <span className="hidden lg:inline">/</span>
            <span className="hidden lg:inline text-[var(--color-ink)] truncate max-w-48">{produkt.name}</span>
          </div>

          {/* Mobile: Status-Badge + ••• Menü */}
          <div className="flex lg:hidden items-center gap-2 shrink-0">
            <span
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-sans font-medium"
              style={{ borderRadius: 999, background: statusBadge.tone.bg, color: statusBadge.tone.fg }}
            >
              <statusBadge.icon className="w-3 h-3" /> {statusBadge.label}
            </span>
            <ProduktMobileActions
              produktName={produkt.name}
              storeHref={`/katalog/${produkt.slug}`}
              bilderHref={`${base}/produkte/${id}/bilder`}
              duplicateAction={duplicateAction}
              deleteAction={deleteAction}
            />
          </div>

          {/* Desktop: volle Button-Leiste */}
          <div className="hidden lg:flex flex-wrap items-center gap-2">
            <a
              href={`/katalog/${produkt.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 px-4 py-2 border text-xs font-sans uppercase tracking-widest transition-colors border-[var(--color-line)] text-[var(--color-ink-soft)] hover:bg-[var(--color-paper-warm)] hover:text-[var(--color-ink)]"
              style={{ borderRadius: "var(--radius-app)" }}
            >
              <ExternalLink className="w-3.5 h-3.5" /> View in Shop
            </a>
            <form action={duplicateAction}>
              <button
                type="submit"
                className="flex items-center gap-2 px-4 py-2 border text-xs font-sans uppercase tracking-widest transition-colors border-[var(--color-line)] text-[var(--color-ink-soft)] hover:bg-[var(--color-paper-warm)] hover:text-[var(--color-ink)]"
                style={{ borderRadius: "var(--radius-app)" }}
              >
                <Copy className="w-3.5 h-3.5" /> Duplicate
              </button>
            </form>
            <Link
              href={`${base}/produkte/${id}/bilder`}
              className="flex items-center gap-2 px-4 py-2 border text-xs font-sans uppercase tracking-widest transition-colors border-[var(--color-line)] text-[var(--color-ink-soft)] hover:bg-[var(--color-paper-warm)] hover:text-[var(--color-ink)]"
              style={{ borderRadius: "var(--radius-app)" }}
            >
              <ImageIcon className="w-3.5 h-3.5" /> Photos
            </Link>
            {produkt.aktiv && !produkt.verkauft && <KundenPushButton id={produkt.id} />}
          </div>
        </div>

        {/* Titel: kompakt auf Mobile, voll auf Desktop */}
        <div className="flex items-baseline gap-2.5 flex-wrap">
          <p className="hidden lg:block text-xs tracking-widest" style={{ color: "var(--color-coral)" }}>✦</p>
          <h1 className="font-serif text-xl lg:text-2xl truncate max-w-full" style={{ color: "var(--color-ink)" }}>{produkt.name}</h1>
          <span
            className="hidden lg:inline-flex items-center gap-1 px-3 py-1 text-xs font-sans"
            style={{ borderRadius: "var(--radius-app)", background: statusBadge.tone.bg, color: statusBadge.tone.fg }}
          >
            <statusBadge.icon className="w-3 h-3" /> {statusBadge.label}
          </span>
          {produkt.artikel_code && (
            <span className="lg:hidden text-[11px] font-mono px-2 py-0.5 rounded" style={{ background: "var(--color-paper-warm)", color: "var(--color-ink-mute)" }}>
              {produkt.artikel_code}
            </span>
          )}
        </div>
        <p className="hidden lg:block text-xs font-sans -mt-3" style={{ color: "var(--color-ink-mute)" }}>
          ID: {produkt.id} · Slug: {produkt.slug}
          {produkt.artikel_code && ` · Code: ${produkt.artikel_code}`}
        </p>

        <ProduktFormular
          produkt={produkt}
          kategorien={kategorien}
          brands={brands}
          initialBilder={bilder}
          initialDateien={dateien}
          attributDefsByKat={attributDefsByKat}
          action={updateAction}
          loeschenAction={deleteAction}
        />
      </div>

      {/* ─── Sidebar (Desktop sticky, Mobile unter dem Formular) ───── */}
      <aside className="space-y-4 w-full min-w-0 lg:sticky lg:top-20 self-start">
        <QrWidget slug={produkt.slug} />
      </aside>
    </div>
  );
}
