"use client";

import { useState, useTransition } from "react";
import { ShippingAdminStatus } from './shipping-admin-status';
import type { ShippingAdminInfo } from '@/lib/shipping/types';
import { shippingTrackingUrlOverride } from '@/lib/shipping/presentation';
import { Input }    from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select }   from "@/components/ui/select";
import { Button }   from "@/components/ui/button";
import { Save, Truck, FileText, CheckCircle2, Repeat2, ShieldAlert } from "lucide-react";
import { StatusChipSelect } from '@/app/(admin)/admin/bestellungen/status-chip-select';
import type { OrderStatus } from '@/types/commerce';
import {
  claimRequestErzeugenAction,
  claimStatusAktualisierenAction,
  exchangeRequestErzeugenAction,
  exchangeStatusAktualisierenAction,
  notizenAktualisierenAction,
  trackingAktualisierenAction,
  shippingNotificationRetryAction,
  fulfillmentErzeugenAction,
  refundRecordErzeugenAction,
  returnEmpfangenAction,
  returnRequestErzeugenAction,
  returnStatusSetzenAction,
  type ActionResult,
} from "@/app/(admin)/admin/bestellungen/actions";

const EXCHANGE_STATUS_OPTIONS = [
  { value: "requested", label: "requested" },
  { value: "approved", label: "approved" },
  { value: "shipped", label: "shipped" },
  { value: "completed", label: "completed" },
  { value: "rejected", label: "rejected" },
  { value: "cancelled", label: "cancelled" },
];

const CLAIM_STATUS_OPTIONS = [
  { value: "open", label: "open" },
  { value: "reviewing", label: "reviewing" },
  { value: "accepted", label: "accepted" },
  { value: "rejected", label: "rejected" },
  { value: "closed", label: "closed" },
];

const CLAIM_TYPE_OPTIONS = [
  { value: "damaged", label: "damaged" },
  { value: "missing_item", label: "missing item" },
  { value: "wrong_item", label: "wrong item" },
  { value: "quality", label: "quality" },
  { value: "other", label: "other" },
];

interface Props {
  hideStatus?: boolean;
  orderId:         string;
  orderNumber?: number;
  initialStatus:   string;
  initialTracking: { nummer: string | null; url: string | null };
  shippingInfo?: ShippingAdminInfo;
  initialNotizen:  { interne: string | null; kunden: string | null };
  storniert:       boolean;
  orderItems:      Array<{ id: string; name: string; quantity: number }>;
  returns?:        Array<{
    id: string;
    status: string;
    reason: string | null;
    refund_cents: number;
    refunded_cents: number;
    received_at: string | null;
    refunded_at: string | null;
    restocked_at: string | null;
  }>;
  exchanges?:      Array<{
    id: string;
    status: string;
    reason: string | null;
    requested_replacement: string | null;
    tracking_nummer: string | null;
    tracking_url: string | null;
  }>;
  claims?:         Array<{
    id: string;
    status: string;
    claim_type: string;
    description: string | null;
    resolution: string | null;
    compensation_cents: number;
  }>;
}

function ResultBanner({ result }: { result: ActionResult | null }) {
  if (!result) return null;
  if (result.ok) {
    return (
      <p role="status" className="flex items-center gap-1.5 text-xs text-vintage-sage">
        <CheckCircle2 className="w-3.5 h-3.5" /> {result.message ?? "Готово"}
      </p>
    );
  }
  return <p role="alert" className="text-xs text-vintage-burgundy">{result.error}</p>;
}

export function BestellungEditor({
  hideStatus = false,
  orderId,
  orderNumber,
  initialStatus,
  initialTracking,
  shippingInfo,
  initialNotizen,
  storniert,
  orderItems,
  returns = [],
  exchanges = [],
  claims = [],
}: Props) {
  const [trackingResult, setTrackingResult] = useState<ActionResult | null>(null);
  const [notizResult,    setNotizResult]    = useState<ActionResult | null>(null);
  const [fulfillmentResult, setFulfillmentResult] = useState<ActionResult | null>(null);
  const [returnResult, setReturnResult] = useState<ActionResult | null>(null);
  const [returnLifecycleResult, setReturnLifecycleResult] = useState<ActionResult | null>(null);
  const [exchangeResult, setExchangeResult] = useState<ActionResult | null>(null);
  const [exchangeLifecycleResult, setExchangeLifecycleResult] = useState<ActionResult | null>(null);
  const [claimResult, setClaimResult] = useState<ActionResult | null>(null);
  const [claimLifecycleResult, setClaimLifecycleResult] = useState<ActionResult | null>(null);
  const [isPending, startTransition] = useTransition();

  return (
    <div className="space-y-4">

      {/* Status */}
      {!hideStatus && <section className="bg-vintage-white border border-vintage-sand p-5 space-y-3" style={{ borderRadius: "var(--radius-card)" }}>
        <h3 className="font-serif text-vintage-espresso flex items-center gap-2">
          <Save className="w-3.5 h-3.5 text-vintage-gold" /> Статус
        </h3>
        <StatusChipSelect key={`${orderId}:${initialStatus}`} orderId={orderId} initial={initialStatus as OrderStatus} orderNumber={orderNumber}/>
      </section>}

      {/* Tracking */}
      <section className="bg-vintage-white border border-vintage-sand p-5 space-y-3" style={{ borderRadius: "var(--radius-card)" }}>
        <h3 className="font-serif text-vintage-espresso flex items-center gap-2">
          <Truck className="w-3.5 h-3.5 text-vintage-gold" /> Доставка
        </h3>
        <form
          action={(fd) => startTransition(async () => setTrackingResult(await trackingAktualisierenAction(orderId, fd)))}
          className="space-y-3"
        >
          <Select label="Перевозчик" name="tracking_carrier" defaultValue={shippingInfo?.carrier ?? 'austrian_post'} options={[{value:'austrian_post',label:'Österreichische Post'}, {value:'other',label:'Другой перевозчик'}]} />
          <Input
            label="Трек-номер"
            name="tracking_nummer"
            defaultValue={initialTracking.nummer ?? ""}
            placeholder="Номер с почтовой квитанции"
            required
            maxLength={100}
          />
          <Input
            label="URL отслеживания"
            name="tracking_url"
            type="url"
            defaultValue={shippingTrackingUrlOverride(initialTracking.nummer, initialTracking.url, shippingInfo?.carrier)}
            placeholder="https://…"
            hint="Для Österreichische Post ссылка создаётся автоматически. Для другого перевозчика укажите HTTPS-ссылку."
          />
          <div className="flex items-center justify-between">
            <Button type="submit" size="sm" loading={isPending} icon={<Save className="w-3 h-3" />}>
              Сохранить отправку и уведомить клиента
            </Button>
            <ResultBanner result={trackingResult} />
          </div>
        </form>
        {shippingInfo && <ShippingAdminStatus info={shippingInfo} retry={eventId => shippingNotificationRetryAction(orderId, eventId)} />}
      </section>

      {/* Fulfillment */}
      {!storniert && (
        <section className="bg-vintage-white border border-vintage-sand p-5 space-y-3" style={{ borderRadius: "var(--radius-card)" }}>
          <h3 className="font-serif text-vintage-espresso flex items-center gap-2">
            <Truck className="w-3.5 h-3.5 text-vintage-gold" /> Fulfillment
          </h3>
          <p className="text-xs font-sans text-vintage-dust">
            Erstellt ein Medusa-style Fulfillment und bucht aktive Reservations endgültig aus.
          </p>
          <form
            action={(fd) => startTransition(async () => setFulfillmentResult(await fulfillmentErzeugenAction(orderId, fd)))}
            className="space-y-3"
          >
            <Input label="Provider" name="fulfillment_provider" defaultValue="manual" placeholder="manual / kazpost / dhl" />
            <Select label="Перевозчик (при наличии трекинга)" name="tracking_carrier" defaultValue="austrian_post" options={[{value:'austrian_post',label:'Österreichische Post'}, {value:'other',label:'Другой перевозчик'}]} />
            <Input label="Tracking Nummer" name="fulfillment_tracking_nummer" defaultValue={initialTracking.nummer ?? ""} placeholder="optional" />
            <Input label="Tracking URL" name="fulfillment_tracking_url" type="url" defaultValue={shippingTrackingUrlOverride(initialTracking.nummer, initialTracking.url, shippingInfo?.carrier)} placeholder="https://…" />
            <div className="flex items-center justify-between">
              <Button type="submit" size="sm" loading={isPending} icon={<Truck className="w-3 h-3" />}>
                Fulfillment erstellen
              </Button>
              <ResultBanner result={fulfillmentResult} />
            </div>
          </form>
        </section>
      )}

      {/* Return Request */}
      {!storniert && (
        <section className="bg-vintage-white border border-vintage-sand p-5 space-y-3" style={{ borderRadius: "var(--radius-card)" }}>
          <h3 className="font-serif text-vintage-espresso flex items-center gap-2">
            <FileText className="w-3.5 h-3.5 text-vintage-gold" /> Return Request
          </h3>
          <form
            action={(fd) => startTransition(async () => setReturnResult(await returnRequestErzeugenAction(orderId, fd)))}
            className="space-y-3"
          >
            <div className="space-y-2">
              <p className="text-xs font-medium text-vintage-espresso">Return-Mengen</p>
              {orderItems.map((item) => (
                <label key={item.id} className="grid grid-cols-[1fr_6rem] items-center gap-3 text-xs text-vintage-dust">
                  <span>{item.name} · gekauft {item.quantity}</span>
                  <input
                    className="field-input"
                    type="number"
                    name={`return_qty:${item.id}`}
                    min="0"
                    max={item.quantity}
                    step="1"
                    defaultValue="0"
                  />
                </label>
              ))}
            </div>
            <Textarea label="Grund" name="return_reason" rows={2} placeholder="Warum wird retourniert?" />
            <Input label="Geplanter Refund" name="return_refund" type="number" min="0" step="0.01" placeholder="0.00" />
            <label className="inline-flex items-center gap-2 text-xs text-vintage-dust">
              <input type="checkbox" name="return_restock" /> Restock später vorgesehen
            </label>
            <div className="flex items-center justify-between">
              <Button type="submit" size="sm" loading={isPending} icon={<FileText className="w-3 h-3" />}>
                Return erfassen
              </Button>
              <ResultBanner result={returnResult} />
            </div>
          </form>
        </section>
      )}

      {/* Return Lifecycle */}
      {!storniert && returns.length > 0 && (
        <section className="bg-vintage-white border border-vintage-sand p-5 space-y-4" style={{ borderRadius: "var(--radius-card)" }}>
          <h3 className="font-serif text-vintage-espresso flex items-center gap-2">
            <FileText className="w-3.5 h-3.5 text-vintage-gold" /> Return Lifecycle
          </h3>
          {returns.map((ret) => (
            <div key={ret.id} className="border border-vintage-sand p-3 space-y-3" style={{ borderRadius: "var(--radius-vintage)" }}>
              <div className="flex items-center justify-between gap-2">
                <p className="strong">{ret.status}</p>
                <p className="mono text-xs">{ret.id.slice(0, 8)}</p>
              </div>
              {ret.reason && <p className="text-xs text-vintage-dust">{ret.reason}</p>}
              {(ret.status === "requested" || ret.status === "approved") && (
                <form action={(fd) => startTransition(async () => setReturnLifecycleResult(await returnStatusSetzenAction(ret.id, fd)))} className="flex gap-2">
                  <button className="btn-line" name="return_status" value="rejected" type="submit">Reject</button>
                  <button className="btn-line" name="return_status" value="cancelled" type="submit">Cancel</button>
                </form>
              )}
              <form action={(fd) => startTransition(async () => setReturnLifecycleResult(await returnEmpfangenAction(ret.id, fd)))} className="flex items-center gap-3 flex-wrap">
                <label className="inline-flex items-center gap-2 text-xs text-vintage-dust">
                  <input type="checkbox" name="restock_now" defaultChecked={!ret.restocked_at} /> Restock jetzt buchen
                </label>
                <Button type="submit" size="sm" loading={isPending} disabled={!!ret.received_at && !!ret.restocked_at}>
                  Received / Restock
                </Button>
              </form>
              <form action={(fd) => startTransition(async () => setReturnLifecycleResult(await refundRecordErzeugenAction(ret.id, fd)))} className="grid md:grid-cols-4 gap-2">
                <input type="hidden" name="refund_idempotency_key" value={`admin:${ret.id}:${ret.refunded_cents}`} />
                <Input label="Refund" name="refund_amount" type="number" min="0" step="0.01" defaultValue={ret.refund_cents > 0 ? String(ret.refund_cents / 100) : ""} />
                <Input label="Provider" name="refund_provider" defaultValue="manual" />
                <Input label="Referenz" name="refund_reference" placeholder="optional" />
                <Input label="Grund" name="refund_reason" placeholder="optional" />
                <div className="md:col-span-4 flex justify-end">
                  <Button type="submit" size="sm" loading={isPending} disabled={!!ret.refunded_at}>Refund Record speichern</Button>
                </div>
              </form>
            </div>
          ))}
          <ResultBanner result={returnLifecycleResult} />
        </section>
      )}


      {/* Exchange Requests */}
      {!storniert && (
        <section className="bg-vintage-white border border-vintage-sand p-5 space-y-3" style={{ borderRadius: "var(--radius-card)" }}>
          <h3 className="font-serif text-vintage-espresso flex items-center gap-2">
            <Repeat2 className="w-3.5 h-3.5 text-vintage-gold" /> Exchange Request
          </h3>
          <form
            action={(fd) => startTransition(async () => setExchangeResult(await exchangeRequestErzeugenAction(orderId, fd)))}
            className="space-y-3"
          >
            <Textarea label="Grund" name="exchange_reason" rows={2} placeholder="Warum wird getauscht?" />
            <Textarea label="Gewünschter Ersatz" name="exchange_replacement" rows={2} placeholder="Ersatzprodukt, Größe, Variante, Notiz …" />
            <div className="flex items-center justify-between">
              <Button type="submit" size="sm" loading={isPending} icon={<Repeat2 className="w-3 h-3" />}>
                Exchange erfassen
              </Button>
              <ResultBanner result={exchangeResult} />
            </div>
          </form>

          {exchanges.length > 0 && (
            <div className="space-y-3 pt-2">
              {exchanges.map((ex) => (
                <div key={ex.id} className="border border-vintage-sand p-3 space-y-3" style={{ borderRadius: "var(--radius-vintage)" }}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="strong">{ex.status}</p>
                    <p className="mono text-xs">{ex.id.slice(0, 8)}</p>
                  </div>
                  {ex.reason && <p className="text-xs text-vintage-dust">{ex.reason}</p>}
                  {ex.requested_replacement && <p className="text-xs text-vintage-sage">Ersatz: {ex.requested_replacement}</p>}
                  <form action={(fd) => startTransition(async () => setExchangeLifecycleResult(await exchangeStatusAktualisierenAction(ex.id, fd)))} className="grid md:grid-cols-4 gap-2">
                    <Select name="exchange_status" defaultValue={ex.status} options={EXCHANGE_STATUS_OPTIONS} />
                    <Input label="Tracking" name="exchange_tracking_nummer" defaultValue={ex.tracking_nummer ?? ""} placeholder="optional" />
                    <Input label="Tracking URL" name="exchange_tracking_url" type="url" defaultValue={ex.tracking_url ?? ""} placeholder="https://…" />
                    <div className="flex items-end justify-end">
                      <Button type="submit" size="sm" loading={isPending}>Exchange speichern</Button>
                    </div>
                  </form>
                </div>
              ))}
              <ResultBanner result={exchangeLifecycleResult} />
            </div>
          )}
        </section>
      )}

      {/* Claim Requests */}
      {!storniert && (
        <section className="bg-vintage-white border border-vintage-sand p-5 space-y-3" style={{ borderRadius: "var(--radius-card)" }}>
          <h3 className="font-serif text-vintage-espresso flex items-center gap-2">
            <ShieldAlert className="w-3.5 h-3.5 text-vintage-gold" /> Claim Request
          </h3>
          <form
            action={(fd) => startTransition(async () => setClaimResult(await claimRequestErzeugenAction(orderId, fd)))}
            className="space-y-3"
          >
            <Select name="claim_type" defaultValue="other" options={CLAIM_TYPE_OPTIONS} />
            <Textarea label="Beschreibung" name="claim_description" rows={2} placeholder="Schaden, fehlender Artikel, falscher Artikel …" />
            <Input label="Geplante Kompensation" name="claim_compensation" type="number" min="0" step="0.01" placeholder="0.00" />
            <div className="flex items-center justify-between">
              <Button type="submit" size="sm" loading={isPending} icon={<ShieldAlert className="w-3 h-3" />}>
                Claim erfassen
              </Button>
              <ResultBanner result={claimResult} />
            </div>
          </form>

          {claims.length > 0 && (
            <div className="space-y-3 pt-2">
              {claims.map((claim) => (
                <div key={claim.id} className="border border-vintage-sand p-3 space-y-3" style={{ borderRadius: "var(--radius-vintage)" }}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="strong">{claim.claim_type} · {claim.status}</p>
                    <p className="mono text-xs">{claim.id.slice(0, 8)}</p>
                  </div>
                  {claim.description && <p className="text-xs text-vintage-dust">{claim.description}</p>}
                  {claim.resolution && <p className="text-xs text-vintage-sage">Resolution: {claim.resolution}</p>}
                  <form action={(fd) => startTransition(async () => setClaimLifecycleResult(await claimStatusAktualisierenAction(claim.id, fd)))} className="grid md:grid-cols-4 gap-2">
                    <Select name="claim_status" defaultValue={claim.status} options={CLAIM_STATUS_OPTIONS} />
                    <Input label="Kompensation" name="claim_resolution_compensation" type="number" min="0" step="0.01" defaultValue={claim.compensation_cents > 0 ? String(claim.compensation_cents / 100) : ""} />
                    <Input label="Resolution" name="claim_resolution" defaultValue={claim.resolution ?? ""} placeholder="optional" />
                    <div className="flex items-end justify-end">
                      <Button type="submit" size="sm" loading={isPending}>Claim speichern</Button>
                    </div>
                  </form>
                </div>
              ))}
              <ResultBanner result={claimLifecycleResult} />
            </div>
          )}
        </section>
      )}

      {/* Notizen */}
      <section className="bg-vintage-white border border-vintage-sand p-5 space-y-3" style={{ borderRadius: "var(--radius-card)" }}>
        <h3 className="font-serif text-vintage-espresso flex items-center gap-2">
          <FileText className="w-3.5 h-3.5 text-vintage-gold" /> Заметки
        </h3>
        <form
          action={(fd) => startTransition(async () => setNotizResult(await notizenAktualisierenAction(orderId, fd)))}
          className="space-y-3"
        >
          <Textarea
            label="Внутренняя заметка (не видна клиенту)"
            name="interne_notiz"
            defaultValue={initialNotizen.interne ?? ""}
            rows={3}
          />
          <Textarea
            label="Заметка для клиента (показывается в деталях заказа)"
            name="kunden_notiz"
            defaultValue={initialNotizen.kunden ?? ""}
            rows={3}
          />
          <div className="flex items-center justify-between">
            <Button type="submit" size="sm" loading={isPending} icon={<Save className="w-3 h-3" />}>
              Сохранить заметки
            </Button>
            <ResultBanner result={notizResult} />
          </div>
        </form>
      </section>

    </div>
  );
}
