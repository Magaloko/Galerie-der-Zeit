"use client";

import { useActionState } from "react";
import { CheckCircle2, CircleAlert, DatabaseZap } from "lucide-react";
import { commerceFoundationSeedAction, type CommerceActionState } from "./actions";
import type {
  CommerceFoundationReadiness,
  CommerceFoundationSetting,
  PaymentProviderConfig,
  TaxRegion,
} from "@/lib/db/medusa-commerce";
import type { StockLocation } from "@/lib/db/inventory";

const initial: CommerceActionState = {};

export function CommerceFoundationPanel({
  readiness,
  stockLocations,
  taxRegions,
  paymentProviders,
  settings,
}: {
  readiness: CommerceFoundationReadiness;
  stockLocations: StockLocation[];
  taxRegions: TaxRegion[];
  paymentProviders: PaymentProviderConfig[];
  settings: CommerceFoundationSetting[];
}) {
  const [state, action, pending] = useActionState(commerceFoundationSeedAction, initial);
  const checks = [
    ["Website Channel", readiness.website_channel],
    ["Admin Channel", readiness.admin_channel],
    ["Default Stock", readiness.default_stock_location],
    ["Delivery Profile", readiness.default_delivery_profile],
    ["Shipping Option", readiness.default_shipping_option],
    ["Tax Region", readiness.default_tax_region],
    ["Payment Providers", readiness.payment_provider_configs >= 3],
    ["Settings", readiness.settings >= 5],
  ] as const;
  const readyCount = checks.filter(([, ok]) => ok).length;

  return (
    <section className="bg-vintage-white border border-vintage-sand p-5 space-y-4" style={{ borderRadius: "var(--radius-card)" }}>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="font-serif text-xl text-vintage-espresso flex items-center gap-2"><DatabaseZap className="w-4 h-4 text-vintage-gold" /> Foundation Settings</h2>
          <p className="muted text-sm">Medusa-nahe Default-Basis für Channels, Stock, Tax, Shipping und Payment Provider.</p>
        </div>
        <form action={action} className="flex items-center gap-2">
          <button className="btn-coral btn-coral-sm" disabled={pending}>{pending ? "Seed läuft..." : "Foundation Seed ausführen"}</button>
        </form>
      </div>
      {state.ok && <p className="text-xs text-vintage-sage">{state.message ?? "Seed ausgeführt."}</p>}
      {state.fehler && <p className="text-xs text-vintage-burgundy">{state.fehler}</p>}

      <div className="grid md:grid-cols-4 gap-3">
        <div className="border border-vintage-sand p-3" style={{ borderRadius: "var(--radius-vintage)" }}>
          <p className="eyebrow">Readiness</p>
          <p className="font-serif text-2xl text-vintage-espresso">{readyCount}/{checks.length}</p>
          <div className="mt-2 space-y-1">
            {checks.map(([label, ok]) => (
              <p key={label} className="text-xs flex items-center gap-1">
                {ok ? <CheckCircle2 className="w-3 h-3 text-vintage-sage" /> : <CircleAlert className="w-3 h-3 text-vintage-burgundy" />}
                {label}
              </p>
            ))}
          </div>
        </div>

        <MiniList title="Stock Locations" rows={stockLocations.map(sl => `${sl.name} · ${sl.code}${sl.is_default ? " · default" : ""}`)} empty="Keine Stock Locations" />
        <MiniList title="Tax Regions" rows={taxRegions.map(tr => `${tr.name} · ${tr.country_code ?? "global"} · ${tr.default_rate}%${tr.is_default ? " · default" : ""}`)} empty="Keine Tax Regions" />
        <MiniList title="Payment Providers" rows={paymentProviders.map(pp => `${pp.display_name} · ${pp.typ} · ${pp.capture_mode}/${pp.refund_mode}`)} empty="Keine Provider Configs" />
      </div>

      <div className="data-table-wrap">
        <div className="data-table-scroll">
          <table className="data-table">
            <thead><tr><th>Scope</th><th>Key</th><th>Value</th><th>Beschreibung</th></tr></thead>
            <tbody>
              {settings.map(s => (
                <tr key={s.key}>
                  <td>{s.scope}</td>
                  <td className="mono">{s.key}</td>
                  <td className="strong">{s.value}</td>
                  <td className="muted">{s.beschreibung ?? "-"}</td>
                </tr>
              ))}
              {settings.length === 0 && <tr><td colSpan={4} className="muted">Noch keine Foundation Settings.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

function MiniList({ title, rows, empty }: { title: string; rows: string[]; empty: string }) {
  return (
    <div className="border border-vintage-sand p-3" style={{ borderRadius: "var(--radius-vintage)" }}>
      <p className="eyebrow">{title}</p>
      <div className="mt-2 space-y-1">
        {rows.length === 0 ? <p className="muted text-xs">{empty}</p> : rows.slice(0, 5).map(row => <p key={row} className="text-xs text-vintage-espresso">{row}</p>)}
        {rows.length > 5 && <p className="muted text-xs">+ {rows.length - 5} weitere</p>}
      </div>
    </div>
  );
}
