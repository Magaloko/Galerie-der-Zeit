import { BadgePercent, ReceiptText } from "lucide-react";
import { formatPreis, type Currency } from "@/lib/utils/preis";
import type { OrderAdjustmentsSummary } from "@/lib/db/order-adjustments";

function currency(value: string | null | undefined): Currency {
  return value === "EUR" || value === "USD" || value === "RUB" || value === "KZT" ? value : "KZT";
}

export function OrderAdjustmentsCard({ summary }: { summary: OrderAdjustmentsSummary }) {
  const hasAdjustments = summary.adjustments.length > 0 || summary.item_adjustments.length > 0;
  return (
    <section className="record-card space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="record-section-title">
          <BadgePercent className="w-3.5 h-3.5" /> Promotions / Adjustments
        </h3>
        {hasAdjustments && (
          <span className="field-label">
            {summary.adjustments.length} order · {summary.item_adjustments.length} item
          </span>
        )}
      </div>

      {!hasAdjustments ? (
        <p className="field-value" style={{ color: "var(--color-ink-mute)", fontStyle: "italic" }}>Keine Adjustment Lines.</p>
      ) : (
        <div className="space-y-3">
          {summary.adjustments.map((adj) => (
            <div key={adj.id} className="border border-vintage-sand p-3" style={{ borderRadius: "var(--radius-vintage)" }}>
              <div className="flex items-center justify-between gap-2">
                <p className="strong">{adj.code ?? adj.type}</p>
                <p className="font-serif text-vintage-sage">− {formatPreis(adj.amount_cents / 100, currency(adj.waehrung))}</p>
              </div>
              <p className="muted text-xs">
                {adj.description ?? "Promotion adjustment"}
                {adj.campaign_name ? ` · ${adj.campaign_name}` : ""}
              </p>
              <p className="mono text-xs mt-1">{adj.source} · {adj.item_count} item lines · {adj.source_key}</p>
            </div>
          ))}

          {summary.item_adjustments.length > 0 && (
            <div className="pt-2 border-t border-vintage-sand space-y-2">
              <p className="field-label flex items-center gap-1.5"><ReceiptText className="w-3 h-3" /> Item Adjustment Lines</p>
              {summary.item_adjustments.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 text-xs">
                  <span className="truncate">{item.produkt_name ?? item.description ?? item.type}</span>
                  <span className="font-serif text-vintage-sage shrink-0">− {formatPreis(item.amount_cents / 100, currency(item.waehrung))}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
