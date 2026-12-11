import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  History,
  PackageCheck,
  RefreshCcw,
  Repeat2,
  RotateCcw,
  ShieldAlert,
  ShoppingBag,
} from "lucide-react";
import { formatPreis, type Currency } from "@/lib/utils/preis";
import type { OrderTimelineEntry, OrderTimelineKind } from "@/lib/db/order-timeline";

const KIND_META: Record<OrderTimelineKind, { label: string; icon: React.ElementType; color: string }> = {
  order: { label: "Order", icon: ShoppingBag, color: "var(--color-cobalt, #1A2342)" },
  payment: { label: "Payment", icon: CreditCard, color: "#7F8C5A" },
  fulfillment: { label: "Fulfillment", icon: PackageCheck, color: "#52663F" },
  return: { label: "Return", icon: RotateCcw, color: "var(--color-coral)" },
  restock: { label: "Restock", icon: RefreshCcw, color: "#7F8C5A" },
  refund: { label: "Refund", icon: CreditCard, color: "var(--color-vintage-burgundy, #7A2E2E)" },
  exchange: { label: "Exchange", icon: Repeat2, color: "#C9A84C" },
  claim: { label: "Claim", icon: ShieldAlert, color: "var(--color-vintage-burgundy, #7A2E2E)" },
  audit: { label: "Audit", icon: Activity, color: "var(--color-ink-mute)" },
};

function formatTs(iso: string): string {
  return new Date(iso).toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function currency(value: string | null): Currency {
  return value === "EUR" || value === "USD" || value === "RUB" || value === "KZT" ? value : "KZT";
}

function severityIcon(severity: OrderTimelineEntry["severity"]) {
  if (severity === "critical") return <AlertTriangle className="w-3 h-3 text-vintage-burgundy" />;
  if (severity === "warn") return <AlertTriangle className="w-3 h-3 text-vintage-gold" />;
  return <CheckCircle2 className="w-3 h-3 text-vintage-sage" />;
}

export function OrderTimeline({ entries }: { entries: OrderTimelineEntry[] }) {
  return (
    <section className="record-card space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="record-section-title">
          <History className="w-4 h-4" /> Customer Service Timeline
        </h2>
        <span className="field-label">{entries.length} Events</span>
      </div>

      {entries.length === 0 ? (
        <p className="field-value" style={{ color: "var(--color-ink-mute)", fontStyle: "italic" }}>Noch keine Timeline Events.</p>
      ) : (
        <div className="timeline">
          {entries.map((entry) => {
            const meta = KIND_META[entry.kind];
            const Icon = meta.icon;
            return (
              <div key={entry.id} className="timeline-item">
                <span className="timeline-dot" />
                <div className="flex items-start gap-3">
                  <div
                    className="shrink-0 w-8 h-8 flex items-center justify-center mt-0.5"
                    style={{ background: `${meta.color}12`, border: `1px solid ${meta.color}33`, borderRadius: "999px" }}
                  >
                    <Icon className="w-3.5 h-3.5" style={{ color: meta.color }} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5">
                          <span className="field-label">{meta.label}</span>
                          {severityIcon(entry.severity)}
                        </p>
                        <p className="timeline-text mt-0.5" style={{ color: "var(--color-ink)", fontWeight: 500 }}>{entry.title}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="timeline-time whitespace-nowrap">{formatTs(entry.ts)}</p>
                        {entry.amount_cents != null && entry.amount_cents > 0 && (
                          <p className="text-xs font-serif" style={{ color: "var(--color-ink)" }}>
                            {formatPreis(entry.amount_cents / 100, currency(entry.currency))}
                          </p>
                        )}
                      </div>
                    </div>
                    {(entry.detail || entry.actor) && (
                      <p className="timeline-text mt-1" style={{ fontSize: "0.75rem" }}>
                        {entry.detail}
                        {entry.detail && entry.actor ? " · " : ""}
                        {entry.actor ? <span className="mono">{entry.actor}</span> : null}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
