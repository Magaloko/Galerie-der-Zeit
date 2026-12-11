import { CreditCard, RotateCcw } from "lucide-react";
import { formatPreis, type Currency } from "@/lib/utils/preis";
import type { PaymentProviderSummary } from "@/lib/db/payment-provider-records";

function currency(value: string | null | undefined): Currency {
  return value === "EUR" || value === "USD" || value === "RUB" || value === "KZT" ? value : "KZT";
}

export function PaymentProviderRecordsCard({ summary }: { summary: PaymentProviderSummary }) {
  return (
    <section className="record-card space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="record-section-title">
          <CreditCard className="w-3.5 h-3.5" /> Payment Provider Records
        </h3>
        <span className="field-label">{summary.records.length} Events</span>
      </div>

      {summary.records.length === 0 ? (
        <p className="field-value" style={{ color: "var(--color-ink-mute)", fontStyle: "italic" }}>Noch keine Provider Records.</p>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="field-row"><span className="field-label">Charged</span><span className="field-value">{formatPreis(summary.charged_cents / 100, currency(summary.records[0]?.waehrung))}</span></div>
            <div className="field-row"><span className="field-label">Refunded</span><span className="field-value">{formatPreis(summary.refunded_cents / 100, currency(summary.records[0]?.waehrung))}</span></div>
          </div>
          {summary.records.map((record) => (
            <div key={record.id} className="border border-vintage-sand p-3" style={{ borderRadius: "var(--radius-vintage)" }}>
              <div className="flex items-center justify-between gap-2">
                <p className="strong flex items-center gap-1.5">
                  {record.direction === "refund" ? <RotateCcw className="w-3 h-3" /> : <CreditCard className="w-3 h-3" />}
                  {record.provider} · {record.status}
                </p>
                <p className="font-serif" style={{ color: record.direction === "refund" ? "var(--color-vintage-burgundy)" : "var(--color-vintage-sage)" }}>
                  {record.direction === "refund" ? "− " : ""}{formatPreis(record.amount_cents / 100, currency(record.waehrung))}
                </p>
              </div>
              <p className="muted text-xs">{record.event_type} · {record.payment_method ?? "manual"}</p>
              {record.provider_reference && <p className="mono text-xs mt-1 truncate">{record.provider_reference}</p>}
              <p className="mono text-xs mt-1">{record.idempotency_key}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
