import { ExternalLink, Search, ShoppingCart } from "lucide-react";
import { formatPreis } from "@/lib/utils/preis";
import type { SourcingCandidate } from "@/lib/db/sourcing";
import type { SourcingStatus } from "@/lib/sourcing";
import { SourcingForm } from "./sourcing-form";
import { sourcingStatusSetzenAction } from "./actions";

interface CategoryOption { id: number; name: string }

const STATUS_LABELS: Record<SourcingStatus, string> = {
  candidate: "Кандидат",
  researching: "Исследуем",
  waiting_for_seller: "Ждём продавца",
  buy_now: "Покупать",
  rejected: "Отказ",
  purchased: "Куплено",
  received: "Получено",
};

const PLATFORM_LABELS: Record<SourcingCandidate["source_platform"], string> = {
  vinted: "Vinted",
  willhaben: "Willhaben",
  instagram: "Instagram",
  flohmarkt: "Блошиный рынок",
  haendler: "Дилер",
  privat: "Частное лицо",
  sonst: "Другое",
};

export function SourcingBoard({
  candidates,
  categories,
}: {
  candidates: SourcingCandidate[];
  categories: CategoryOption[];
}) {
  return (
    <section className="space-y-4">
      <div className="surface p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <p className="eyebrow mb-1" style={{ color: "var(--color-coral)" }}>✦ Sourcing</p>
            <h2 className="text-xl" style={{ fontFamily: "var(--font-display)", color: "var(--color-ink)" }}>
              Находки и решение о покупке
            </h2>
            <p className="text-sm mt-1" style={{ color: "var(--color-ink-soft)" }}>
              Ссылка → расходы → целевая цена → решение. Курсы фиксируются при сохранении.
            </p>
          </div>
          <ShoppingCart className="w-5 h-5 shrink-0" style={{ color: "var(--color-coral)" }} />
        </div>
        <SourcingForm categories={categories} />
      </div>

      {candidates.length === 0 ? (
        <div className="empty-state surface py-10">
          <Search className="empty-state-icon" />
          <p className="empty-state-title">Находок пока нет</p>
          <p className="empty-state-desc">Добавьте первую ссылку с Vinted, Willhaben или другого источника.</p>
        </div>
      ) : (
        <div className="grid gap-3 xl:grid-cols-2">
          {candidates.map(candidate => (
            <article key={candidate.id} className="surface p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="chip">{PLATFORM_LABELS[candidate.source_platform]}</span>
                    {candidate.kategorie_name && <span className="chip">{candidate.kategorie_name}</span>}
                  </div>
                  <h3 className="font-medium truncate" style={{ color: "var(--color-ink)" }}>{candidate.titel}</h3>
                </div>
                <a
                  href={candidate.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="row-action shrink-0"
                  aria-label="Открыть источник"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>

              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
                <Metric label="Покупка" value={formatPreis(candidate.asking_kzt, "KZT")} />
                <Metric label="Доставка" value={formatPreis(candidate.shipping_kzt, "KZT")} />
                <Metric label="Продажа" value={formatPreis(candidate.sale_kzt, "KZT")} />
                <Metric
                  label="Прибыль"
                  value={`${formatPreis(candidate.profit_kzt, "KZT")} · ${candidate.margin_percent.toLocaleString("ru-RU", { maximumFractionDigits: 1 })}%`}
                  negative={candidate.profit_kzt < 0}
                />
              </dl>

              {candidate.notizen && (
                <p className="text-xs mt-3 line-clamp-2" style={{ color: "var(--color-ink-soft)" }}>{candidate.notizen}</p>
              )}

              <form action={sourcingStatusSetzenAction.bind(null, candidate.id)} className="flex gap-2 mt-4">
                <label className="sr-only" htmlFor={`status-${candidate.id}`}>Статус</label>
                <select
                  id={`status-${candidate.id}`}
                  name="status"
                  defaultValue={candidate.status}
                  className="field-input min-h-11 flex-1 text-sm"
                >
                  {Object.entries(STATUS_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
                <button type="submit" className="btn-line min-h-11 px-4">Сохранить</button>
              </form>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function Metric({ label, value, negative = false }: { label: string; value: string; negative?: boolean }) {
  return (
    <div className="kpi p-2.5">
      <dt className="text-[10px] uppercase tracking-wider" style={{ color: "var(--color-ink-mute)" }}>{label}</dt>
      <dd className="text-sm mt-1 tabular-nums" style={{ color: negative ? "#A53E26" : "var(--color-ink)" }}>{value}</dd>
    </div>
  );
}
