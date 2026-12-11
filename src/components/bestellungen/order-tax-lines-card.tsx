import { ReceiptText } from "lucide-react";
import { formatPreis, type Currency } from "@/lib/utils/preis";
import type { OrderTaxSummary } from "@/lib/db/order-tax";

function currency(value: string | null | undefined): Currency {
  return value === "EUR" || value === "USD" || value === "RUB" || value === "KZT" ? value : "KZT";
}

export function OrderTaxLinesCard({ summary }: { summary: OrderTaxSummary }) {
  const cur = currency(summary.lines[0]?.waehrung ?? summary.item_lines[0]?.waehrung);
  return (
    <section className="record-card space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="record-section-title"><ReceiptText className="w-3.5 h-3.5" /> Tax Lines</h3>
        <span className="field-label">{summary.lines.length} Rates · {summary.item_lines.length} Items</span>
      </div>

      {summary.lines.length === 0 ? (
        <p className="field-value" style={{ color: "var(--color-ink-mute)", fontStyle: "italic" }}>Noch keine Tax Lines.</p>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="field-row"><span className="field-label">Taxable</span><span className="field-value">{formatPreis(summary.total_taxable_cents / 100, cur)}</span></div>
            <div className="field-row"><span className="field-label">Tax</span><span className="field-value">{formatPreis(summary.total_tax_cents / 100, cur)}</span></div>
          </div>

          {summary.lines.map((line) => (
            <div key={line.id} className="border border-vintage-sand p-3" style={{ borderRadius: "var(--radius-vintage)" }}>
              <div className="flex items-center justify-between gap-2">
                <p className="strong">{line.title}</p>
                <p className="font-serif">{formatPreis(line.amount_cents / 100, currency(line.waehrung))}</p>
              </div>
              <p className="muted text-xs">
                {line.tax_region_name ?? "Default region"} · {line.rate}% · Taxable {formatPreis(line.taxable_cents / 100, currency(line.waehrung))}
              </p>
            </div>
          ))}

          <div className="space-y-1">
            {summary.item_lines.slice(0, 8).map((line) => (
              <div key={line.id} className="flex items-center justify-between gap-2 text-xs border-t border-vintage-sand/50 pt-2">
                <span className="truncate">{line.produkt_name} · {line.rate}%</span>
                <span className="font-serif">{formatPreis(line.amount_cents / 100, currency(line.waehrung))}</span>
              </div>
            ))}
            {summary.item_lines.length > 8 && <p className="muted text-xs">+ {summary.item_lines.length - 8} weitere Item Tax Lines</p>}
          </div>
        </div>
      )}
    </section>
  );
}
