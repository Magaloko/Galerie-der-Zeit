import { getModuleBase } from "@/lib/module-base-server";
import { notFound } from "next/navigation";
import { orderById } from "@/lib/db/orders";
import { getOrderShippingAdmin } from '@/lib/db/shipping';
import { formatPreis, type Currency } from "@/lib/utils/preis";
import { BestellungEditor } from "@/components/bestellungen/bestellung-editor";
import { OrderArchiveButton } from '../archive-button';
import { StatusChipSelect } from '../status-chip-select';
import type { OrderStatus } from '@/types/commerce';
import { ORDER_STATUS_LABELS } from '@/lib/order-admin';
import styles from './order-detail.module.css';
import { PaymentLifecycle } from "@/components/bestellungen/payment-lifecycle";
import { OrderTimeline } from "@/components/bestellungen/order-timeline";
import { OrderAdjustmentsCard } from "@/components/bestellungen/order-adjustments-card";
import { PaymentProviderRecordsCard } from "@/components/bestellungen/payment-provider-records-card";
import { OrderShippingContextCard } from "@/components/bestellungen/order-shipping-context-card";
import { OrderTaxLinesCard } from "@/components/bestellungen/order-tax-lines-card";
import { orderFulfillmentSummary } from "@/lib/db/fulfillment";
import { orderTimeline } from "@/lib/db/order-timeline";
import { orderAdjustmentsSummary } from "@/lib/db/order-adjustments";
import { paymentProviderSummary } from "@/lib/db/payment-provider-records";
import { orderShippingContext } from "@/lib/db/order-shipping";
import { orderTaxSummary } from "@/lib/db/order-tax";
import { Package, Mail, MapPin, CreditCard, Truck, RotateCcw, Repeat2, ShieldAlert, ChevronDown } from "lucide-react";
import { BackLink } from "@/components/ui/back-link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Детали заказа" };
export const dynamic = "force-dynamic";

const PAY_METHOD_LABEL: Record<string, string> = {
  stripe_card:        "Карта (Stripe)",
  stripe_sepa:        "SEPA (Stripe)",
  paypal:             "PayPal",
  crypto_nowpayments: "Криптовалюта",
  bank_transfer:      "Банковский перевод",
  vor_ort:            "Самовывоз — оплата на месте",
  vor_ort_anzahlung:  "Самовывоз — с предоплатой",
  telegram_payments:  "Telegram Payments",
  kaspi:              "Kaspi.kz",
};

const PAY_STATUS_LABEL: Record<string, string> = {
  unpaid:   "Не оплачен",
  pending:  "Ожидает оплаты",
  partial:  "Предоплата внесена",
  paid:     "Оплачен полностью",
  refunded: "Возврат",
  failed:   "Ошибка оплаты",
};

export default async function BestellungDetailPage({
  params,
}: { params: Promise<{ id: string }> }) {
  const base = await getModuleBase();
  const { id } = await params;
  const order = await orderById(id);
  if (!order) notFound();
  const shippingInfo = await getOrderShippingAdmin(id);
  const [fulfillment, timeline, adjustments, paymentProviders, shippingContext, taxSummary] = await Promise.all([
    orderFulfillmentSummary(id),
    orderTimeline(id),
    orderAdjustmentsSummary(id),
    paymentProviderSummary(id),
    orderShippingContext(id),
    orderTaxSummary(id),
  ]);
  const fmt = (v: number) => formatPreis(v, orderCurrency(order.waehrung));
  const fulfillmentCount = fulfillment.fulfillments.length + fulfillment.returns.length + fulfillment.exchanges.length + fulfillment.claims.length;

  return (
    <div className={styles.page}>
      <nav className="record-breadcrumb">
        <BackLink href={`${base}/bestellungen`}>Заказы</BackLink>
        <span>/</span>
        <span className="crumb-id">GDT-{String(order.order_number).padStart(4, "0")}</span>
      </nav>

      <header className={styles.heading}>
        <div><h1>Заказ GDT-{String(order.order_number).padStart(4, '0')}</h1><p>{new Date(order.erstellt_am).toLocaleString('ru-RU', {timeZone:'Asia/Almaty', dateStyle:'short', timeStyle:'short'})} · Алматы</p></div>
        <div className={styles.actions}>
          {Object.hasOwn(ORDER_STATUS_LABELS, order.status) && <StatusChipSelect key={`${order.id}:${order.status}`} orderId={order.id} initial={order.status as OrderStatus} orderNumber={order.order_number}/>}
          <OrderArchiveButton id={order.id} archived={Boolean(order.admin_archived_at)} orderNumber={order.order_number}/>
        </div>
      </header>

      <div className={styles.overview}>
        {/* Hauptspalte: Товары + Summen */}
        <div className="record-main">
          <section className="record-card space-y-4">
            <h2 className="record-section-title">
              <Package className="w-4 h-4" /> Товары
            </h2>
            <div style={{ borderTop: "1px solid var(--color-line)" }}>
              {(order.items ?? []).map(item => (
                <div key={item.id} className="flex items-center gap-3 py-3" style={{ borderBottom: "1px solid var(--color-line)" }}>
                  <div className="w-14 h-14 overflow-hidden flex-shrink-0" style={{ background: "var(--color-paper-warm)", borderRadius: "var(--radius-vintage)" }}>
                    {item.produkt_bild_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={item.produkt_bild_url} alt={item.produkt_name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center" style={{ color: "var(--color-ink-mute)" }}>✦</div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-serif truncate" style={{ color: "var(--color-ink)" }}>{item.produkt_name}</p>
                    <p className="text-xs font-sans" style={{ color: "var(--color-ink-mute)" }}>
                      {item.menge}× · {fmt(item.einzelpreis_cents / 100)} · НДС {item.tax_rate}%
                    </p>
                  </div>
                  <p className="font-serif" style={{ color: "var(--color-ink)", fontVariantNumeric: "tabular-nums" }}>{fmt(item.zeile_total_cents / 100)}</p>
                </div>
              ))}
            </div>

            {/* Summen */}
            <div className="space-y-1.5 pt-1">
              <div className="amount-row">
                <span>Промежуточная сумма</span><span>{fmt(order.subtotal_cents / 100)}</span>
              </div>
              {order.rabatt_cents > 0 && (
                <div className="amount-row" style={{ color: "var(--color-vintage-forest)" }}>
                  <span>Скидка ({order.coupon_code_snapshot})</span><span>− {fmt(order.rabatt_cents / 100)}</span>
                </div>
              )}
              <div className="amount-row" style={{ fontSize: "0.75rem" }}>
                <span>вкл. НДС</span><span>{fmt(order.tax_total_cents / 100)}</span>
              </div>
              <div className="amount-row amount-row-total">
                <span>Итого</span><span>{fmt(order.total_cents / 100)}</span>
              </div>
            </div>
          </section>
        </div>

        {/* Aside: Stammdaten (Клиент / Адрес / Оплата) */}
        <div className={styles.metadata}>
          <section className="record-card">
            <h3 className="record-section-title mb-3">
              <Mail className="w-3.5 h-3.5" /> Клиент
            </h3>
            <div className="field-group">
              <div className="field-row">
                <span className="field-label">Имя</span>
                <span className="field-value">{order.customer_name ?? "Гость"}</span>
              </div>
              <div className="field-row">
                <span className="field-label">E-mail</span>
                <span className="field-value">{order.customer_email}</span>
              </div>
              <div className="field-row">
                <span className="field-label">Тип</span>
                <span className="field-value">{order.customer_type_snapshot}</span>
              </div>
            </div>
          </section>

          <section className="record-card">
            <h3 className="record-section-title mb-3">
              <MapPin className="w-3.5 h-3.5" /> Адрес доставки
            </h3>
            {order.shipping_address.vorname || order.shipping_address.nachname ? (
              <div className="field-value" style={{ lineHeight: 1.6 }}>
                {order.shipping_address.vorname} {order.shipping_address.nachname}<br />
                {order.shipping_address.strasse}<br />
                {order.shipping_address.plz} {order.shipping_address.ort}<br />
                {order.shipping_address.land}
              </div>
            ) : (
              <p className="field-value" style={{ color: "var(--color-ink-mute)" }}>Адрес не указан</p>
            )}
          </section>

          <section className="record-card">
            <h3 className="record-section-title mb-3">
              <CreditCard className="w-3.5 h-3.5" /> Оплата
            </h3>
            <div className="field-group">
              {order.payment_method && (
                <div className="field-row">
                  <span className="field-label">Способ</span>
                  <span className="field-value">{PAY_METHOD_LABEL[order.payment_method] ?? order.payment_method}</span>
                </div>
              )}
              <div className="field-row">
                <span className="field-label">Оплата</span>
                <span className="field-value">{PAY_STATUS_LABEL[order.payment_status ?? ""] ?? (order.payment_status || "—")}</span>
              </div>
              <div className="field-row">
                <span className="field-label">Статус заказа</span>
                <span className="field-value">{ORDER_STATUS_LABELS[order.status as OrderStatus] ?? order.status}</span>
              </div>
              {(order.anzahlung_cents ?? 0) > 0 && (
                <>
                  <div className="field-row">
                    <span className="field-label">Предоплата</span>
                    <span className="field-value">{fmt((order.anzahlung_cents ?? 0) / 100)}{order.anzahlung_bezahlt_am ? " ✓" : " (ожидается)"}</span>
                  </div>
                  <div className="field-row">
                    <span className="field-label">Остаток</span>
                    <span className="field-value">{fmt((order.total_cents - (order.anzahlung_cents ?? 0)) / 100)}</span>
                  </div>
                </>
              )}
              {order.payment_reference && (
                <div className="field-row">
                  <span className="field-label">Реф</span>
                  <span className="field-value field-value-mono">{order.payment_reference}</span>
                </div>
              )}
              {order.bezahlt_am && (
                <div className="field-row">
                  <span className="field-label">Оплачен</span>
                  <span className="field-value">{new Date(order.bezahlt_am).toLocaleString("ru-RU")}</span>
                </div>
              )}
              {order.stripe_payment_intent && (
                <div className="field-row">
                  <span className="field-label">Payment Intent</span>
                  <span className="field-value field-value-mono truncate">{order.stripe_payment_intent}</span>
                </div>
              )}
            </div>

            {/* Anzahlung/Zahlungs-Lebenszyklus (nur solange nicht storniert/refundiert) */}
            {order.status !== "cancelled" && order.status !== "refunded" && (
              <div className="mt-3">
                <PaymentLifecycle
                  orderId={order.id}
                  paymentMethod={order.payment_method ?? null}
                  paymentStatus={order.payment_status ?? null}
                  anzahlungCents={order.anzahlung_cents ?? null}
                  restCents={order.total_cents - (order.anzahlung_cents ?? 0)}
                  waehrung={order.waehrung}
                />
              </div>
            )}
          </section>
        </div>
      </div>

      <DetailSection title="Управление заказом" countLabel="Доставка, возвраты, заметки" open={Boolean(order.interne_notiz || order.kunden_notiz)}>
        <BestellungEditor
          key={order.id}
          hideStatus
          orderId={order.id}
          orderNumber={order.order_number}
          initialStatus={order.status}
          initialTracking={{ nummer: order.tracking_nummer, url: order.tracking_url }}
          shippingInfo={shippingInfo}
          initialNotizen={{ interne: order.interne_notiz, kunden: order.kunden_notiz }}
          storniert={order.status === 'cancelled'}
          orderItems={(order.items ?? []).map(item => ({id:item.id, name:item.produkt_name, quantity:item.menge}))}
          returns={fulfillment.returns}
          exchanges={fulfillment.exchanges}
          claims={fulfillment.claims}
        />
      </DetailSection>

      {shippingContext && <DetailSection title="Параметры доставки"><OrderShippingContextCard context={shippingContext}/></DetailSection>}

      <DetailSection title="Отправки, возвраты и обращения" countLabel={String(fulfillmentCount)} open={fulfillmentCount > 0}>
      <section className={styles.fulfillment}>
        <div className="record-card space-y-3">
          <h3 className="record-section-title"><Truck className="w-3.5 h-3.5" /> Fulfillment</h3>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="field-row"><span className="field-label">Aktive Reservations</span><span className="field-value">{fulfillment.active_reservations}</span></div>
            <div className="field-row"><span className="field-label">Reserved Qty</span><span className="field-value">{fulfillment.active_reserved_quantity}</span></div>
          </div>
          {fulfillment.fulfillments.length === 0 ? (
            <p className="field-value" style={{ color: "var(--color-ink-mute)", fontStyle: "italic" }}>Noch kein Fulfillment.</p>
          ) : fulfillment.fulfillments.map(f => (
            <div key={f.id} className="border border-vintage-sand p-3" style={{ borderRadius: "var(--radius-vintage)" }}>
              <div className="flex items-center justify-between gap-2">
                <p className="strong">{f.provider} · {f.status}</p>
                <p className="mono text-xs">Qty {f.total_quantity}</p>
              </div>
              <p className="muted text-xs">{f.item_count} Positionen · {new Date(f.fulfilled_at).toLocaleString("ru-RU")}</p>
              {(f.shipping_option_name || f.delivery_profile_name || f.service_level) && (
                <p className="text-xs text-vintage-sage mt-1">
                  {f.shipping_option_name ?? "Shipping"}{f.delivery_profile_name ? ` · ${f.delivery_profile_name}` : ""}{f.service_level ? ` · ${f.service_level}` : ""}
                </p>
              )}
              {f.tracking_nummer && <p className="mono text-xs mt-1">{f.tracking_nummer}</p>}
            </div>
          ))}
        </div>

        <div className="record-card space-y-3">
          <h3 className="record-section-title"><RotateCcw className="w-3.5 h-3.5" /> Returns</h3>
          {fulfillment.returns.length === 0 ? (
            <p className="field-value" style={{ color: "var(--color-ink-mute)", fontStyle: "italic" }}>Noch kein Return Request.</p>
          ) : fulfillment.returns.map(r => (
            <div key={r.id} className="border border-vintage-sand p-3" style={{ borderRadius: "var(--radius-vintage)" }}>
              <div className="flex items-center justify-between gap-2">
                <p className="strong">{r.status}</p>
                <p className="mono text-xs">Qty {r.total_quantity}</p>
              </div>
              <p className="muted text-xs">{r.item_count} Positionen · Refund geplant: {fmt(r.refund_cents / 100)}</p>
              <p className="mono text-xs mt-1">
                {r.received_at ? `received ${new Date(r.received_at).toLocaleDateString("ru-RU")}` : "not received"}
                {r.restocked_at ? ` · restocked ${r.restocked_quantity}` : ""}
                {r.refunded_at ? ` · refunded ${fmt(r.refunded_cents / 100)}` : ""}
              </p>
              {r.reason && <p className="text-xs mt-1" style={{ color: "var(--color-ink)" }}>{r.reason}</p>}
              {r.restock && <p className="text-xs text-vintage-sage mt-1">Restock vorgesehen</p>}
            </div>
          ))}
        </div>

        <div className="record-card space-y-3">
          <h3 className="record-section-title"><Repeat2 className="w-3.5 h-3.5" /> Exchanges</h3>
          {fulfillment.exchanges.length === 0 ? (
            <p className="field-value" style={{ color: "var(--color-ink-mute)", fontStyle: "italic" }}>Noch kein Exchange Request.</p>
          ) : fulfillment.exchanges.map(ex => (
            <div key={ex.id} className="border border-vintage-sand p-3" style={{ borderRadius: "var(--radius-vintage)" }}>
              <div className="flex items-center justify-between gap-2">
                <p className="strong">{ex.status}</p>
                <p className="mono text-xs">{ex.id.slice(0, 8)}</p>
              </div>
              {ex.requested_replacement && <p className="text-xs text-vintage-sage mt-1">Ersatz: {ex.requested_replacement}</p>}
              {ex.tracking_nummer && <p className="mono text-xs mt-1">{ex.tracking_nummer}</p>}
              {ex.reason && <p className="text-xs mt-1" style={{ color: "var(--color-ink)" }}>{ex.reason}</p>}
            </div>
          ))}
        </div>

        <div className="record-card space-y-3">
          <h3 className="record-section-title"><ShieldAlert className="w-3.5 h-3.5" /> Claims</h3>
          {fulfillment.claims.length === 0 ? (
            <p className="field-value" style={{ color: "var(--color-ink-mute)", fontStyle: "italic" }}>Noch kein Claim Request.</p>
          ) : fulfillment.claims.map(claim => (
            <div key={claim.id} className="border border-vintage-sand p-3" style={{ borderRadius: "var(--radius-vintage)" }}>
              <div className="flex items-center justify-between gap-2">
                <p className="strong">{claim.claim_type} · {claim.status}</p>
                <p className="mono text-xs">{claim.id.slice(0, 8)}</p>
              </div>
              <p className="muted text-xs">Kompensation: {fmt(claim.compensation_cents / 100)}</p>
              {claim.description && <p className="text-xs mt-1" style={{ color: "var(--color-ink)" }}>{claim.description}</p>}
              {claim.resolution && <p className="text-xs text-vintage-sage mt-1">{claim.resolution}</p>}
            </div>
          ))}
        </div>
      </section>
      </DetailSection>

      <DetailSection title="Платёжные операции" countLabel={String(paymentProviders.records.length)} open={paymentProviders.records.length > 0}>
        <PaymentProviderRecordsCard summary={paymentProviders}/>
      </DetailSection>

      <DetailSection title="Скидки и корректировки" countLabel={String(adjustments.adjustments.length + adjustments.item_adjustments.length)} open={adjustments.adjustments.length + adjustments.item_adjustments.length > 0}>
        <OrderAdjustmentsCard summary={adjustments}/>
      </DetailSection>

      <DetailSection title="Налоговые строки" countLabel={String(taxSummary.lines.length)}>
        <OrderTaxLinesCard summary={taxSummary}/>
      </DetailSection>

      <DetailSection title="История заказа" countLabel={String(timeline.length)} open={timeline.some(entry => entry.severity === 'critical' || entry.severity === 'warn')}>
        <OrderTimeline entries={timeline}/>
      </DetailSection>
    </div>
  );
}

function DetailSection({title, countLabel, open = false, children}:{title:string;countLabel?:string;open?:boolean;children:React.ReactNode}) {
  return <details className={styles.disclosure} open={open}>
    <summary><span>{title}</span>{countLabel && <span className={styles.count}>{countLabel}</span>}<ChevronDown size={18} aria-hidden="true"/></summary>
    <div className={styles.content}>{children}</div>
  </details>;
}

function orderCurrency(value: string | null | undefined): Currency {
  return value === "EUR" || value === "USD" || value === "RUB" || value === "KZT" ? value : "KZT";
}
