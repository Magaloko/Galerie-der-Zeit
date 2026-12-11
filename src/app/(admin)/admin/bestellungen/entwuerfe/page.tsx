import Link from "next/link";
import { getModuleBase } from "@/lib/module-base-server";
import { draftOrdersListe, type DraftOrderStatus } from "@/lib/db/draft-orders";
import { formatPreis, type Currency } from "@/lib/utils/preis";
import { FileText, Plus, ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Draft Orders" };
export const dynamic = "force-dynamic";

const FILTER: Array<{ value: DraftOrderStatus | ""; label: string }> = [
  { value: "", label: "Все" },
  { value: "open", label: "Открытые" },
  { value: "sent", label: "Отправлены" },
  { value: "converted", label: "Конвертированы" },
  { value: "cancelled", label: "Отменены" },
];

const formatDraft = (n: number) => `DRAFT-${String(n).padStart(4, "0")}`;

export default async function DraftOrdersPage({
  searchParams,
}: { searchParams: Promise<Record<string, string>> }) {
  const base = await getModuleBase();
  const sp = await searchParams;
  const status = (sp.status as DraftOrderStatus | undefined) ?? "";
  const seite = parseInt(sp.seite ?? "1", 10);
  const suche = sp.suche ?? "";
  const daten = await draftOrdersListe({ status, seite, suche });

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <p className="eyebrow">✦ Medusa</p>
          <h1 className="list-title">Draft Orders</h1>
          <p className="list-sub">Черновики заказов как в Medusa: подготовить, отправить, затем конвертировать в заказ.</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Link href={`${base}/bestellungen`} className="btn-line">Заказы</Link>
          <Link href={`${base}/bestellungen/neu`} className="btn-coral btn-coral-sm">
            <Plus className="w-3.5 h-3.5" /> Новый Draft
          </Link>
        </div>
      </div>

      <div className="filter-bar">
        {FILTER.map(f => (
          <Link
            key={f.value}
            href={f.value ? `${base}/bestellungen/entwuerfe?status=${f.value}` : `${base}/bestellungen/entwuerfe`}
            className={`filter-tab${status === f.value ? " filter-tab-active" : ""}`}
          >
            {f.label}
          </Link>
        ))}
      </div>

      {daten.items.length === 0 ? (
        <div className="empty-state">
          <FileText className="w-10 h-10 opacity-40" />
          <p className="empty-state-title">Draft Orders нет</p>
          <p className="text-sm mt-1">Создайте ручной заказ и отметьте Medusa Draft Order.</p>
        </div>
      ) : (
        <div className="data-table-wrap">
          <div className="data-table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>№</th>
                  <th>Дата</th>
                  <th>Клиент</th>
                  <th>Status</th>
                  <th>Channel</th>
                  <th className="num">Сумма</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {daten.items.map(d => (
                  <tr key={d.id}>
                    <td className="mono">{formatDraft(d.draft_number)}</td>
                    <td className="muted">{new Date(d.erstellt_am).toLocaleDateString("ru-RU")}</td>
                    <td>
                      <p className="strong truncate max-w-48">{d.customer_name ?? "Гость"}</p>
                      <p className="muted truncate max-w-48">{d.customer_email}</p>
                    </td>
                    <td><span className="mono">{d.status}</span></td>
                    <td className="muted mono">{d.sales_channel_handle ?? "—"}</td>
                    <td className="num strong">{formatPreis(d.total_cents / 100, orderCurrency(d.waehrung))}</td>
                    <td className="num">
                      <Link href={`${base}/bestellungen/entwuerfe/${d.id}`} className="row-action" title="Открыть">
                        <ExternalLink className="w-4 h-4" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {daten.seiten > 1 && (
        <div className="flex items-center justify-between pt-4">
          <p className="list-sub">Страница {daten.seite} из {daten.seiten}</p>
          <div className="flex gap-2">
            {daten.seite > 1 && (
              <Link href={`${base}/bestellungen/entwuerfe?seite=${daten.seite - 1}${status ? `&status=${status}` : ""}`} className="btn-line">
                <ChevronLeft className="w-3.5 h-3.5" /> Назад
              </Link>
            )}
            {daten.seite < daten.seiten && (
              <Link href={`${base}/bestellungen/entwuerfe?seite=${daten.seite + 1}${status ? `&status=${status}` : ""}`} className="btn-line">
                Далее <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function orderCurrency(value: string | null | undefined): Currency {
  return value === "EUR" || value === "USD" || value === "RUB" || value === "KZT" ? value : "KZT";
}
