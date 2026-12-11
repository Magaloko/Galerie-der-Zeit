import Link from "next/link";
import { getModuleBase } from "@/lib/module-base-server";
import {
  commerceFoundationReadiness,
  commerceFoundationSettingsListe,
  deliveryProfilesListe,
  medusaCommerceSummary,
  priceListsListe,
  promotionCampaignsListe,
  salesChannelsListe,
  shippingOptionsListe,
  taxRegionsListe,
  variantPriceListPricesListe,
  paymentProviderConfigsListe,
} from "@/lib/db/medusa-commerce";
import { productVariantsListe } from "@/lib/db/product-model";
import { formatPreis, type Currency } from "@/lib/utils/preis";
import { CommerceQuickForms } from "./commerce-quick-forms";
import { CommerceFoundationPanel } from "./commerce-foundation-panel";
import { stockLocations } from "@/lib/db/inventory";
import { RadioTower, Tags, Truck, ExternalLink, Megaphone } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Medusa Commerce" };
export const dynamic = "force-dynamic";

export default async function CommercePage() {
  const base = await getModuleBase();
  const [
    summary,
    channels,
    priceLists,
    campaigns,
    shipping,
    deliveryProfiles,
    variants,
    variantPrices,
    readiness,
    locations,
    taxRegions,
    paymentProviders,
    foundationSettings,
  ] = await Promise.all([
    medusaCommerceSummary(),
    salesChannelsListe(),
    priceListsListe(),
    promotionCampaignsListe(),
    shippingOptionsListe(),
    deliveryProfilesListe(),
    productVariantsListe(120),
    variantPriceListPricesListe(80),
    commerceFoundationReadiness(),
    stockLocations(),
    taxRegionsListe(),
    paymentProviderConfigsListe(),
    commerceFoundationSettingsListe(),
  ]);

  return (
    <div className="space-y-6 max-w-7xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <p className="eyebrow">✦ Medusa System</p>
          <h1 className="list-title">Commerce Layer</h1>
          <p className="list-sub">Sales Channels, Price Lists und Shipping Options als native GalerieDuTemps-Schicht.</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Link href={`${base}/bestellungen/entwuerfe`} className="btn-line">Draft Orders</Link>
          <Link href={`${base}/produkte/inventory`} className="btn-line">Inventory</Link>
          <Link href={`${base}/coupons`} className="btn-line">Promotions</Link>
          <Link href={`${base}/commerce/operations`} className="btn-line">Operations</Link>
          <Link href={`${base}/commerce/cases`} className="btn-line">Cases</Link>
          <Link href={`${base}/commerce/cases/workload`} className="btn-line">SLA / Workload</Link>
          <Link href={`${base}/commerce/cases/suggestions`} className="btn-line">Suggestions</Link>
          <Link href={`${base}/commerce/cases/resolutions`} className="btn-line">Resolutions</Link>
          <Link href={`${base}/commerce/cases/insights`} className="btn-line">Insights</Link>
          <Link href={`${base}/commerce/playbooks`} className="btn-line">Playbooks</Link>
          <Link href={`${base}/commerce/events`} className="btn-line">Events</Link>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <Mini label="Channels" value={`${summary.active_sales_channels}/${summary.sales_channels}`} icon={RadioTower} />
        <Mini label="Website Products" value={summary.website_products} icon={ExternalLink} />
        <Mini label="Price Lists" value={`${summary.active_price_lists}/${summary.price_lists}`} icon={Tags} />
        <Mini label="Campaigns" value={`${summary.active_promotion_campaigns}/${summary.promotion_campaigns}`} icon={Megaphone} />
        <Mini label="Profiles" value={`${summary.active_delivery_profiles}/${summary.delivery_profiles}`} icon={Truck} />
        <Mini label="Shipping" value={`${summary.active_shipping_options}/${summary.shipping_options}`} icon={Truck} />
      </div>

      <CommerceFoundationPanel
        readiness={readiness}
        stockLocations={locations}
        taxRegions={taxRegions}
        paymentProviders={paymentProviders}
        settings={foundationSettings}
      />

      <CommerceQuickForms channels={channels} priceLists={priceLists} variants={variants} deliveryProfiles={deliveryProfiles} />

      <section className="grid lg:grid-cols-5 gap-4">
        <Panel title="Sales Channels" icon={RadioTower}>
          {channels.map(c => (
            <div key={c.id} className="border-b border-vintage-sand/50 py-3 last:border-0">
              <div className="flex items-center justify-between gap-2">
                <p className="strong">{c.name}</p>
                <span className="mono text-xs">{c.handle}</span>
              </div>
              <p className="muted text-xs">{c.produkt_count ?? 0} Produkte{c.is_default ? " · default" : ""}{!c.aktiv ? " · inactive" : ""}</p>
              {c.beschreibung && <p className="text-xs text-vintage-dust mt-1">{c.beschreibung}</p>}
            </div>
          ))}
        </Panel>

        <Panel title="Price Lists" icon={Tags}>
          {priceLists.length === 0 ? <p className="muted text-sm">Noch keine Price Lists.</p> : priceLists.map(pl => (
            <div key={pl.id} className="border-b border-vintage-sand/50 py-3 last:border-0">
              <div className="flex items-center justify-between gap-2">
                <p className="strong">{pl.name}</p>
                <span className="mono text-xs">{pl.typ}</span>
              </div>
              <p className="muted text-xs">{pl.waehrung} · {pl.price_count ?? 0} Product Preise · {pl.variant_price_count ?? 0} Variant Preise{pl.channel_name ? ` · ${pl.channel_name}` : ""}</p>
              {pl.customer_group && <p className="text-xs text-vintage-dust mt-1">Gruppe: {pl.customer_group}</p>}
            </div>
          ))}
        </Panel>

        <Panel title="Campaigns" icon={Megaphone}>
          {campaigns.length === 0 ? <p className="muted text-sm">Noch keine Campaigns.</p> : campaigns.map(c => (
            <div key={c.id} className="border-b border-vintage-sand/50 py-3 last:border-0">
              <div className="flex items-center justify-between gap-2">
                <p className="strong">{c.name}</p>
                <span className="mono text-xs">{c.handle}</span>
              </div>
              <p className="muted text-xs">
                {c.coupon_count ?? 0} Coupons · {c.usage_count ?? 0} Nutzungen
                {c.budget_cents ? ` · Budget ${formatPreis(c.budget_cents / 100, orderCurrency(c.waehrung))}` : ""}
              </p>
            </div>
          ))}
        </Panel>

        <Panel title="Delivery Profiles" icon={Truck}>
          {deliveryProfiles.length === 0 ? <p className="muted text-sm">Noch keine Delivery Profiles.</p> : deliveryProfiles.map(dp => (
            <div key={dp.id} className="border-b border-vintage-sand/50 py-3 last:border-0">
              <div className="flex items-center justify-between gap-2">
                <p className="strong">{dp.name}</p>
                <span className="mono text-xs">{dp.handle}</span>
              </div>
              <p className="muted text-xs">{dp.typ} · {dp.provider} · {dp.shipping_option_count ?? 0} Shipping Options{dp.is_default ? " · default" : ""}</p>
            </div>
          ))}
        </Panel>

        <Panel title="Shipping Options" icon={Truck}>
          {shipping.map(s => (
            <div key={s.id} className="border-b border-vintage-sand/50 py-3 last:border-0">
              <div className="flex items-center justify-between gap-2">
                <p className="strong">{s.name}</p>
                <span className="mono text-xs">{s.handle}</span>
              </div>
              <p className="muted text-xs">
                {formatPreis(s.preis_cents / 100, orderCurrency(s.waehrung))} · {s.land ?? "global"} · {s.fulfillment_provider ?? s.provider}
                {s.service_level ? ` · ${s.service_level}` : ""}{s.requires_tracking ? " · Tracking" : ""}
              </p>
              {s.delivery_profile_name && <p className="text-xs text-vintage-dust mt-1">Profile: {s.delivery_profile_name}</p>}
              {s.channel_name && <p className="text-xs text-vintage-dust mt-1">Channel: {s.channel_name}</p>}
            </div>
          ))}
        </Panel>
      </section>

      <section className="bg-vintage-white border border-vintage-sand p-5" style={{ borderRadius: "var(--radius-card)" }}>
        <h2 className="font-serif text-xl text-vintage-espresso mb-4 flex items-center gap-2"><Tags className="w-4 h-4 text-vintage-gold" /> Variant Price Overrides</h2>
        {variantPrices.length === 0 ? <p className="muted text-sm">Noch keine Variant Price Overrides.</p> : (
          <div className="data-table-wrap">
            <div className="data-table-scroll">
              <table className="data-table">
                <thead>
                  <tr><th>Variant</th><th>Price List</th><th className="num">Preis</th><th className="num">Qty</th></tr>
                </thead>
                <tbody>
                  {variantPrices.map(vp => (
                    <tr key={vp.id}>
                      <td>
                        <p className="strong">{vp.produkt_name}</p>
                        <p className="mono">{vp.variant_title}{vp.sku ? ` · ${vp.sku}` : ""}</p>
                      </td>
                      <td>{vp.price_list_name}</td>
                      <td className="num strong">{formatPreis(vp.amount_cents / 100, orderCurrency(vp.price_list_currency))}</td>
                      <td className="num muted">{vp.min_quantity ?? "-"} / {vp.max_quantity ?? "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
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
