import { Truck } from "lucide-react";
import { formatPreis, type Currency } from "@/lib/utils/preis";
import type { OrderShippingContext } from "@/lib/db/order-shipping";

function currency(value: string | null | undefined): Currency {
  return value === "EUR" || value === "USD" || value === "RUB" || value === "KZT" ? value : "KZT";
}

export function OrderShippingContextCard({ context }: { context: OrderShippingContext | null }) {
  if (!context) return null;
  return (
    <section className="record-card space-y-3">
      <h3 className="record-section-title"><Truck className="w-3.5 h-3.5" /> Shipping / Delivery Context</h3>
      <div className="grid md:grid-cols-2 gap-2 text-xs">
        <div className="field-row"><span className="field-label">Versand</span><span className="field-value">{formatPreis(context.versand_cents / 100, currency(context.waehrung))}</span></div>
        <div className="field-row"><span className="field-label">Versandart</span><span className="field-value">{context.versandart ?? "—"}</span></div>
        <div className="field-row"><span className="field-label">Shipping Option</span><span className="field-value">{context.shipping_option_name ?? "Legacy / none"}</span></div>
        <div className="field-row"><span className="field-label">Delivery Profile</span><span className="field-value">{context.delivery_profile_name ?? "—"}</span></div>
        <div className="field-row"><span className="field-label">Rate Provider</span><span className="field-value">{context.provider ?? "manual"}</span></div>
        <div className="field-row"><span className="field-label">Fulfillment Provider</span><span className="field-value">{context.fulfillment_provider ?? context.provider ?? "manual"}</span></div>
        <div className="field-row"><span className="field-label">Service Level</span><span className="field-value">{context.service_level ?? context.shipping_option_handle ?? "—"}</span></div>
        <div className="field-row"><span className="field-label">Tracking</span><span className="field-value">{context.requires_tracking ? "erforderlich" : "optional"}</span></div>
      </div>
    </section>
  );
}
