import Link from "next/link";
import { getModuleBase } from "@/lib/module-base-server";
import { alleKategorien } from "@/lib/db/kategorien";
import { brandsAktiv } from "@/lib/db/brands";
import { attributeMapFuerKategorien } from "@/lib/db/kategorie-attribute";
import { ProduktFormular } from "@/components/produkte/produkt-formular";
import { UploadVolumeBanner } from "@/components/produkte/upload-volume-banner";
import { BackLink } from "@/components/ui/back-link";
import { produktErstellenAction } from "../actions";
import { Sparkles } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "New Product" };
export const dynamic = "force-dynamic";

/* ──────────────────────────────────────────────────────────────────────────
 * /admin/produkte/neu & /app/produkte/neu — Полная форма БЕЗ раннего черновика.
 *
 * WICHTIG: Es wird KEIN Datenbank-Entwurf vorab angelegt — damit geht keine
 * laufende Artikelnummer (GDT000...) verloren, wenn der Nutzer abbricht.
 * Erst beim Klick auf «Создать товар» vergibt Postgres die nächste GDT-Nummer
 * und leitet direkt in den Editor (?created=1) für Fotos & PDF-Upload weiter.
 * ────────────────────────────────────────────────────────────────────────── */
export default async function NeuesProduktPage() {
  const base = await getModuleBase();
  const [kategorien, brands, attributDefsByKat] = await Promise.all([
    alleKategorien(),
    brandsAktiv().catch(() => []),
    attributeMapFuerKategorien().catch(() => ({})),
  ]);

  return (
    <div className="w-full max-w-6xl min-w-0 space-y-4 lg:space-y-6">
      {/* Kompakte Top-Leiste */}
      <div className="flex items-center justify-between gap-2">
        <BackLink href={`${base}/produkte`}>Products</BackLink>
        <Link
          href={`${base}/produkte/schnell`}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border transition-colors hover:opacity-85"
          style={{
            borderRadius: 999,
            background: "color-mix(in srgb, var(--color-coral) 10%, var(--color-paper-warm))",
            borderColor: "color-mix(in srgb, var(--color-coral) 40%, var(--color-line))",
            color: "var(--color-coral)",
          }}
        >
          <Sparkles className="w-3.5 h-3.5" />
          Quick Add with AI
        </Link>
      </div>

      <div>
        <p className="hidden lg:block text-xs tracking-widest" style={{ color: "var(--color-coral)" }}>✦</p>
        <h1 className="font-serif text-xl lg:text-2xl" style={{ color: "var(--color-ink)" }}>
          New Product
        </h1>
        <p className="text-xs font-sans mt-1" style={{ color: "var(--color-ink-mute)" }}>
          Draft and GDZ article code are created only when you click &ldquo;Create Product&rdquo;.
        </p>
      </div>

      <UploadVolumeBanner />

      <ProduktFormular
        kategorien={kategorien}
        brands={brands}
        attributDefsByKat={attributDefsByKat}
        action={produktErstellenAction}
      />
    </div>
  );
}
