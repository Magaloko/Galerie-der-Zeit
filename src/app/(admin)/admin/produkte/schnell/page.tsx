import Link from "next/link";
import { getModuleBase } from "@/lib/module-base-server";
import { alleKategorien } from "@/lib/db/kategorien";
import { attributeMapFuerKategorien } from "@/lib/db/kategorie-attribute";
import { instagramPostsAlle } from "@/lib/db/instagram-archive";
import { alleWechselkurse } from "@/lib/db/wechselkurse";
import { SchnellFormular } from "@/components/produkte/schnell-formular";
import { UploadVolumeBanner } from "@/components/produkte/upload-volume-banner";
import { Sparkles } from "lucide-react";
import { BackLink } from "@/components/ui/back-link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Quick Add (AI)" };
export const dynamic = "force-dynamic";

export default async function SchnellHinzufuegenPage() {
  const base = await getModuleBase();
  const [kategorien, attributDefsByKat, igPostsRaw, kurse] = await Promise.all([
    alleKategorien(),
    attributeMapFuerKategorien().catch(() => ({})),
    instagramPostsAlle().catch(() => []),
    alleWechselkurse().catch(() => []),
  ]);

  const eurToKzt = kurse.find((k) => k.waehrung === "EUR")?.rate_to_kzt ?? 502.74;

  // Unverknüpfte Reels/Posts zuerst anzeigen, damit neue Zuordnungen oben stehen.
  const instagramPosts = [...igPostsRaw]
    .sort((a, b) => Number(Boolean(a.produkt_id)) - Number(Boolean(b.produkt_id)))
    .slice(0, 120)
    .map((p) => ({
      id: p.id,
      permalink: p.permalink,
      shortcode: p.shortcode,
      typ: p.typ,
      titel: p.titel,
      kategorie_name: p.kategorie_name ?? null,
      produkt_id: p.produkt_id,
    }));

  return (
    <div className="max-w-4xl space-y-4 md:space-y-6">
      {/* Kompakte Top-Leiste nur auf Desktop (auf Mobile zeigt der 3-Step-Wizard seine eigene Progress-Bar) */}
      <div className="hidden md:flex items-center justify-between gap-2">
        <BackLink href={`${base}/produkte`}>Products</BackLink>

        <div
          className="inline-flex items-center p-0.5 text-xs"
          style={{
            background: "var(--color-paper-warm)",
            border: "1px solid var(--color-line)",
            borderRadius: 999,
          }}
        >
          <span
            className="px-3 py-1 font-semibold"
            style={{
              background: "var(--color-app-surface)",
              color: "var(--color-ink)",
              borderRadius: 999,
            }}
          >
            Quick
          </span>
          <Link
            href={`${base}/produkte/neu`}
            className="px-3 py-1 font-medium transition-opacity hover:opacity-80"
            style={{ color: "var(--color-ink-mute)" }}
          >
            Full Form
          </Link>
        </div>
      </div>

      {/* Large title desktop only */}
      <div className="hidden md:block">
        <p className="text-xs tracking-widest" style={{ color: "var(--color-coral)" }}>✦</p>
        <h1 className="font-serif text-2xl flex items-center gap-2" style={{ color: "var(--color-ink)" }}>
          <Sparkles className="w-5 h-5" style={{ color: "var(--color-coral)" }} />
          Quick Add with AI
        </h1>
        <p className="text-xs font-sans mt-1" style={{ color: "var(--color-ink-mute)" }}>
          Upload photos and jot down notes — AI generates the title, description, tags, SEO, and Instagram caption.
        </p>
      </div>

      <UploadVolumeBanner />

      <SchnellFormular
        kategorien={kategorien}
        attributDefsByKat={attributDefsByKat}
        instagramPosts={instagramPosts}
        eurToKzt={eurToKzt}
      />
    </div>
  );
}
