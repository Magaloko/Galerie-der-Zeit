import { getModuleBase } from "@/lib/module-base-server";
import { auth } from "@/lib/auth/config";
import { getOperatorPreferences } from "@/lib/db/operator-preferences";
import Link from "next/link";
import { produkteListe } from "@/lib/db/produkte";
import { alleKategorien, alleKategorienAdmin } from "@/lib/db/kategorien";
import { reestrProdukteLaden } from "@/lib/db/reestr";
import { alleWechselkurse } from "@/lib/db/wechselkurse";
import { Package, ChevronLeft, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import { QuickToggleCard } from "@/components/produkte/quick-toggle-card";
import { ProdukteMobileControls } from "@/components/produkte/produkte-mobile-controls";
import { ReestrClient } from "./reestr/reestr-client";
import type { ProduktListItem } from "@/types/produkt";

export const metadata: Metadata = { title: "Products" };
export const dynamic = "force-dynamic";

const ZUSTAND_LABEL: Record<string, string> = {
  neu: "New", sehr_gut: "Excellent", gut: "Good", akzeptabel: "Fair", restauriert: "Restored",
};

export default async function ProdukteAdminPage({
  searchParams,
}: { searchParams: Promise<Record<string, string>> }) {
  const base = await getModuleBase();
  const sp = await searchParams;
  const suche      = sp.suche ?? "";
  const kategorie  = sp.kategorie ?? "";
  const zustand    = sp.zustand ?? "";
  const status     = sp.status ?? "";
  const sourcing   = sp.sourcing ?? "";
  const chip       = sp.chip ?? "";
  const seite      = parseInt(sp.seite ?? "1", 10);

  const session = await auth();
  const [daten, kategorien, reestrProdukte, kurse, katAdmin, prefs] = await Promise.all([
    produkteListe({
      suche,
      kategorie,
      zustand,
      status: ["aktiv", "entwurf", "verkauft", "reserviert"].includes(status)
        ? status as "aktiv" | "entwurf" | "verkauft" | "reserviert"
        : undefined,
      sourcing: ["complete", "missing", "source"].includes(sourcing)
        ? sourcing as "complete" | "missing" | "source"
        : undefined,
      seite,
      limit: 50,
    }),
    alleKategorien(),
    reestrProdukteLaden(1000),
    alleWechselkurse(),
    alleKategorienAdmin().catch(() => []),
    session?.user?.id ? getOperatorPreferences(session.user.id) : Promise.resolve(null),
  ]);

  const eurKurs = kurse.find((k) => k.waehrung === "EUR")?.rate_to_kzt ?? 502.74;

  const aktivCount = daten.items.filter(p => p.aktiv).length;
  const niedrig = daten.items.filter(p => p.lagerbestand > 0 && p.lagerbestand <= 5).length;
  const featuredCount = daten.items.filter(p => p.featured).length;
  const sourcingOffen = daten.items.filter(p => !p.sourcing_vollstaendig).length;
  const mitQuelle = daten.items.filter(p => !!p.sourcing_source_url).length;
  const entwuerfeCount = daten.items.filter(p => !p.aktiv && !p.verkauft).length;

  const visibleItems =
    chip === "niedrig"
      ? daten.items.filter(p => p.lagerbestand > 0 && p.lagerbestand <= 5)
      : chip === "featured"
        ? daten.items.filter(p => p.featured)
        : daten.items;

  const pageHref = (targetPage: number) => {
    const qs = new URLSearchParams();
    qs.set("seite", String(targetPage));
    if (suche) qs.set("suche", suche);
    if (kategorie) qs.set("kategorie", kategorie);
    if (zustand) qs.set("zustand", zustand);
    if (status) qs.set("status", status);
    if (sourcing) qs.set("sourcing", sourcing);
    if (chip) qs.set("chip", chip);
    return `${base}/produkte?${qs.toString()}`;
  };

  return (
    <div className="space-y-4">
      {/* ─── Desktop (md+): Excel-Реестр direkt auf /admin/produkte ─────── */}
      <div className="hidden md:block">
        <ReestrClient
          initialProdukte={reestrProdukte}
          kategorien={katAdmin.map((k) => ({ id: k.id, name: k.name }))}
          kurse={kurse}
          initialEurToKzt={eurKurs}
          base={base}
          defaultScope="alle"
          initialPageSize={prefs?.reestr_page_size}
          initialHiddenCols={prefs?.reestr_hidden_cols}
          embeddedInProdukte
        />
      </div>

      {/* ─── Mobile (<md): Kompakte Steuerung + 64px-Produktkarten ─────── */}
      <div className="md:hidden space-y-4">
        <ProdukteMobileControls
          base={base}
          suche={suche}
          kategorie={kategorie}
          zustand={zustand}
          status={status}
          sourcing={sourcing}
          chip={chip}
          kategorien={kategorien.map(k => ({ id: k.id, slug: k.slug, name: k.name }))}
          zustandLabels={ZUSTAND_LABEL}
          counts={{
            gesamt: daten.gesamt,
            aktiv: aktivCount,
            niedrig,
            sourcingOffen,
            featured: featuredCount,
            mitQuelle,
            entwuerfe: entwuerfeCount,
          }}
        />

        {visibleItems.length === 0 ? (
          <div className="empty-state">
            <Package className="w-10 h-10 opacity-40" />
            <p className="empty-state-title">No products found</p>
            <p className="text-sm mt-1">Adjust your filters or add a new product.</p>
          </div>
        ) : (
          <div className="space-y-2 pb-6">
            {visibleItems.map((p: ProduktListItem) => (
              <QuickToggleCard key={p.id} produkt={p} base={base} />
            ))}
          </div>
        )}

        {daten.seiten > 1 && (
          <div className="flex items-center justify-between pt-2 pb-6">
            <p className="list-sub">Page {daten.seite} of {daten.seiten}</p>
            <div className="flex gap-2">
              {daten.seite > 1 && (
                <Link href={pageHref(daten.seite - 1)} className="btn-line">
                  <ChevronLeft className="w-3.5 h-3.5" /> Previous
                </Link>
              )}
              {daten.seite < daten.seiten && (
                <Link href={pageHref(daten.seite + 1)} className="btn-line">
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
