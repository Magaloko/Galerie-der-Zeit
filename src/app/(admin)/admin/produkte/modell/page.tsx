import Link from "next/link";
import { getModuleBase } from "@/lib/module-base-server";
import {
  productCollectionsListe,
  productModelSummary,
  productSuchTreffer,
  productVariantsListe,
} from "@/lib/db/product-model";
import { formatPreis, type Currency } from "@/lib/utils/preis";
import { ProductModelForms } from "./product-model-forms";
import { productVariantAktualisierenAction } from "./actions";
import { Boxes, Layers3, PackagePlus, SplitSquareHorizontal } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Product Model" };
export const dynamic = "force-dynamic";

export default async function ProductModelPage() {
  const base = await getModuleBase();
  const [summary, collections, variants, produkte] = await Promise.all([
    productModelSummary(),
    productCollectionsListe(),
    productVariantsListe(80),
    productSuchTreffer(80),
  ]);

  return (
    <div className="space-y-6 max-w-7xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <p className="eyebrow">✦ Medusa Product Model</p>
          <h1 className="list-title">Options, Variants & Collections</h1>
          <p className="list-sub">Additive Varianten-Schicht für Uhrenmodelle, Materialien, Größen, Sets und kuratierte Collections.</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Link href={`${base}/produkte`} className="btn-line">Produkte</Link>
          <Link href={`${base}/produkte/inventory`} className="btn-line">Inventory</Link>
          <Link href={`${base}/commerce`} className="btn-line">Commerce</Link>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Mini label="Collections" value={`${summary.active_collections}/${summary.collections}`} icon={Layers3} />
        <Mini label="Products in Collections" value={summary.products_in_collections} icon={Boxes} />
        <Mini label="Products w/ Options" value={summary.products_with_options} icon={PackagePlus} />
        <Mini label="Variants" value={`${summary.active_variants}/${summary.variants}`} icon={SplitSquareHorizontal} />
      </div>

      <ProductModelForms produkte={produkte} />

      <section className="grid lg:grid-cols-2 gap-4">
        <Panel title="Collections" icon={Layers3}>
          {collections.length === 0 ? <p className="muted text-sm">Noch keine Collections.</p> : collections.map(c => (
            <div key={c.id} className="border-b border-vintage-sand/50 py-3 last:border-0">
              <div className="flex items-center justify-between gap-2">
                <p className="strong">{c.title}</p>
                <span className="mono text-xs">{c.handle}</span>
              </div>
              <p className="muted text-xs">{c.produkt_count ?? 0} Produkte{!c.aktiv ? " · inactive" : ""}</p>
              {c.beschreibung && <p className="text-xs text-vintage-dust mt-1">{c.beschreibung}</p>}
            </div>
          ))}
        </Panel>

        <Panel title="Variants" icon={SplitSquareHorizontal}>
          {variants.length === 0 ? <p className="muted text-sm">Noch keine Varianten.</p> : variants.map(v => (
            <form key={v.id} action={productVariantAktualisierenAction} className="border-b border-vintage-sand/50 py-3 last:border-0 space-y-2">
              <input type="hidden" name="id" value={v.id} />
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="strong truncate">{v.title}</p>
                  <p className="muted text-xs truncate">{v.produkt_name} · {v.sku ?? "no SKU"}</p>
                </div>
                <span className="num text-sm">
                  {v.preis_cents != null ? formatPreis(v.preis_cents / 100, orderCurrency(v.waehrung)) : "Basis"}
                </span>
              </div>
              <p className="mono text-xs">Qty {v.inventory_quantity} · {Object.entries(v.option_values ?? {}).map(([k, val]) => `${k}: ${val}`).join(" · ") || "no options"}</p>
              <div className="grid grid-cols-3 gap-2">
                <input name="preis" type="number" min="0" step="0.01" defaultValue={v.preis_cents != null ? String(v.preis_cents / 100) : ""} placeholder="Basispreis" className="field-input" />
                <select name="waehrung" defaultValue={v.waehrung ?? ""} className="field-input">
                  <option value="">Basis</option><option value="KZT">KZT</option><option value="EUR">EUR</option><option value="USD">USD</option><option value="RUB">RUB</option>
                </select>
                <input name="inventory_quantity" type="number" min="0" defaultValue={v.inventory_quantity} className="field-input" />
              </div>
              <div className="flex items-center gap-4 text-xs text-vintage-dust flex-wrap">
                <label className="inline-flex items-center gap-1"><input type="checkbox" name="aktiv" defaultChecked={v.aktiv} /> aktiv</label>
                <label className="inline-flex items-center gap-1"><input type="checkbox" name="manage_inventory" defaultChecked={v.manage_inventory} /> track stock</label>
                <label className="inline-flex items-center gap-1"><input type="checkbox" name="allow_backorder" defaultChecked={v.allow_backorder} /> backorder</label>
                <button className="btn-line btn-line-sm ml-auto">Speichern</button>
              </div>
            </form>
          ))}
        </Panel>
      </section>
    </div>
  );
}

function Mini({ label, value, icon: Icon }: { label: string; value: number | string; icon: React.ElementType }) {
  return <div className="kpi"><p className="kpi-label"><Icon className="w-3.5 h-3.5" /> {label}</p><p className="kpi-value">{value}</p></div>;
}

function Panel({ title, icon: Icon, children }: { title: string; icon: React.ElementType; children: React.ReactNode }) {
  return (
    <section className="bg-vintage-white border border-vintage-sand p-5" style={{ borderRadius: "var(--radius-card)" }}>
      <h2 className="font-serif text-xl text-vintage-espresso mb-3 flex items-center gap-2"><Icon className="w-4 h-4 text-vintage-gold" /> {title}</h2>
      <div>{children}</div>
    </section>
  );
}

function orderCurrency(value: string | null | undefined): Currency {
  return value === "EUR" || value === "USD" || value === "RUB" || value === "KZT" ? value : "KZT";
}
