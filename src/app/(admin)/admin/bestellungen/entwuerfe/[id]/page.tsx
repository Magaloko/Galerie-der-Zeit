import Link from "next/link";
import { notFound } from "next/navigation";
import { getModuleBase } from "@/lib/module-base-server";
import { draftOrderById } from "@/lib/db/draft-orders";
import { formatPreis, type Currency } from "@/lib/utils/preis";
import { BackLink } from "@/components/ui/back-link";
import { FileText, ShoppingBag, XCircle } from "lucide-react";
import { draftOrderKonvertierenAction, draftOrderStornierenAction } from "../../actions";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Draft Order" };
export const dynamic = "force-dynamic";

const formatDraft = (n: number) => `DRAFT-${String(n).padStart(4, "0")}`;

export default async function DraftOrderDetailPage({
  params,
}: { params: Promise<{ id: string }> }) {
  const base = await getModuleBase();
  const { id } = await params;
  const draft = await draftOrderById(id);
  if (!draft) notFound();
  const waehrung = orderCurrency(draft.waehrung);

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex items-center gap-2 text-xs font-sans text-vintage-dust">
        <BackLink href={`${base}/bestellungen/entwuerfe`}>Draft Orders</BackLink>
        <span>/</span>
        <span className="text-vintage-ink">{formatDraft(draft.draft_number)}</span>
      </div>

      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <p className="eyebrow">✦ Medusa Draft Order</p>
          <h1 className="list-title flex items-center gap-2">
            <FileText className="w-5 h-5" /> {formatDraft(draft.draft_number)}
          </h1>
          <p className="list-sub">{draft.customer_name ?? "Гость"} · {draft.customer_email}</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {draft.status === "open" || draft.status === "sent" ? (
            <form action={async () => { "use server"; await draftOrderKonvertierenAction(draft.id); }}>
              <button className="btn-coral btn-coral-sm" type="submit">
                <ShoppingBag className="w-3.5 h-3.5" /> Convert to Order
              </button>
            </form>
          ) : draft.converted_order_id ? (
            <Link href={`${base}/bestellungen/${draft.converted_order_id}`} className="btn-coral btn-coral-sm">
              Order öffnen
            </Link>
          ) : null}
          {draft.status !== "converted" && draft.status !== "cancelled" && (
            <form action={async () => { "use server"; await draftOrderStornierenAction(draft.id); }}>
              <button className="btn-line" type="submit">
                <XCircle className="w-3.5 h-3.5" /> Отменить
              </button>
            </form>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="kpi"><p className="kpi-label">Status</p><p className="kpi-value text-base">{draft.status}</p></div>
        <div className="kpi"><p className="kpi-label">Items</p><p className="kpi-value">{draft.items?.length ?? 0}</p></div>
        <div className="kpi"><p className="kpi-label">Tax</p><p className="kpi-value">{formatPreis(draft.tax_total_cents / 100, waehrung)}</p></div>
        <div className="kpi"><p className="kpi-label">Total</p><p className="kpi-value">{formatPreis(draft.total_cents / 100, waehrung)}</p></div>
      </div>

      <section className="bg-vintage-white border border-vintage-sand p-5" style={{ borderRadius: "var(--radius-card)" }}>
        <h2 className="font-serif text-xl text-vintage-espresso mb-4">Commerce Context</h2>
        <div className="grid md:grid-cols-3 gap-3 text-sm">
          <div><p className="muted text-xs">Sales Channel</p><p className="strong">{draft.sales_channel_handle ?? draft.sales_channel_id ?? "—"}</p></div>
          <div><p className="muted text-xs">Shipping Option</p><p className="strong">{draft.shipping_option_name ?? draft.shipping_option_id ?? draft.versandart ?? "—"}</p></div>
          <div><p className="muted text-xs">Price List</p><p className="strong">{draft.price_list_name ?? draft.price_list_id ?? "—"}</p></div>
        </div>
      </section>

      <section className="bg-vintage-white border border-vintage-sand p-5" style={{ borderRadius: "var(--radius-card)" }}>
        <h2 className="font-serif text-xl text-vintage-espresso mb-4">Позиции</h2>
        <div className="divide-y divide-vintage-sand/50">
          {(draft.items ?? []).map(item => (
            <div key={item.id} className="py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="strong truncate">{item.produkt_name}</p>
                <p className="muted text-xs">{item.menge}× · Tax {Number(item.tax_rate)}%</p>
              </div>
              <p className="num strong">{formatPreis(item.zeile_total_cents / 100, waehrung)}</p>
            </div>
          ))}
        </div>
      </section>

      {(draft.interne_notiz || draft.kunden_notiz) && (
        <section className="bg-vintage-white border border-vintage-sand p-5 space-y-3" style={{ borderRadius: "var(--radius-card)" }}>
          {draft.interne_notiz && <p className="text-sm text-vintage-dust"><strong>Intern:</strong> {draft.interne_notiz}</p>}
          {draft.kunden_notiz && <p className="text-sm text-vintage-dust"><strong>Kunde:</strong> {draft.kunden_notiz}</p>}
        </section>
      )}
    </div>
  );
}

function orderCurrency(value: string | null | undefined): Currency {
  return value === "EUR" || value === "USD" || value === "RUB" || value === "KZT" ? value : "KZT";
}
