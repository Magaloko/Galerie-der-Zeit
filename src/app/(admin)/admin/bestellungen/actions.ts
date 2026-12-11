"use server";

import { revalidatePath } from "next/cache";
import { z } from 'zod';
import { orderAdminError } from '@/lib/order-admin';
import { requireAdminSession } from "@/lib/auth/config";
import { auditLog } from "@/lib/db/audit-log";
import { getModuleBase } from "@/lib/module-base-server";
import {
  orderStatusUpdate,
  orderNotizenAktualisieren,
  orderCanceln,
} from "@/lib/db/orders";
import { orderSetPaymentStatus } from "@/lib/db/order-payment";
import { orderPaidFinalisierungAnstossen } from "@/lib/payment/paid-effects";
import {
  claimRequestErzeugen,
  claimStatusAktualisieren,
  exchangeRequestErzeugen,
  exchangeStatusAktualisieren,
  fulfillmentErzeugen,
  refundRecordErzeugen,
  returnRequestEmpfangen,
  returnRequestErzeugen,
  returnRequestStatusSetzen,
} from "@/lib/db/fulfillment";
import type { OrderStatus } from "@/types/commerce";
import { saveOrderShipment, retryOrderShippingNotification } from '@/lib/shipping/service';
import { getOrderShippingAdmin } from '@/lib/db/shipping';
import { shippingSavedMessage, shippingCanRetry, shippingNotificationLabel } from '@/lib/shipping/presentation';
import { revalidateShippingViews } from '@/lib/shipping/revalidate';

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

const STATI: OrderStatus[] = ["pending", "paid", "fulfilled", "completed", "cancelled", "refunded"];

function logOrderAction(
  user: { id?: string | null; email?: string | null },
  action: string,
  orderId: string,
  metadata?: Record<string, unknown>,
  severity: import("@/lib/db/audit-log").AuditSeverity = "info"
) {
  void auditLog({
    actorType: "admin",
    actorId: user.id ?? undefined,
    actorEmail: user.email ?? undefined,
    action,
    resourceType: "order",
    resourceId: orderId,
    metadata,
    severity,
  });
}

export async function statusAktualisierenAction(
  orderId: string,
  formData: FormData
): Promise<ActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };

  const status = formData.get("status") as OrderStatus;
  if (!STATI.includes(status) || status === "refunded") {
    return { ok: false, error: "Возврат оформляется в карточке заказа, не через смену статуса." };
  }

  if (!z.string().uuid().safeParse(orderId).success) return {ok:false,error:'Некорректный заказ.'};
  try {
  if (status === "cancelled") {
    await orderCanceln(orderId, "Admin-Statuswechsel");
  } else {
    await orderStatusUpdate(orderId, status, {
      bezahlt: status === "paid",
    });
    if (status === "paid") await orderPaidFinalisierungAnstossen(orderId);
  }
  logOrderAction(session.user, "order.status.update", orderId, { status });
  revalidatePath(`/admin/bestellungen/${orderId}`);
  revalidatePath("/admin/bestellungen");
  return { ok: true, message: "Статус обновлён." };
  } catch (error) { return {ok:false,error:orderAdminError(error)}; }
}

/**
 * Inline-Status-Wechsel aus der Listen-Zeile (Chip-Dropdown). Schlanke
 * Variante von statusAktualisierenAction ohne FormData — direkt (id, status).
 */
export async function statusInlineAction(
  orderId: string,
  status: OrderStatus,
  reason = 'Отмена администратором',
): Promise<ActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  if (!STATI.includes(status) || status === "refunded") {
    return { ok: false, error: "Возврат оформляется в карточке заказа, не через смену статуса." };
  }

  if (!z.string().uuid().safeParse(orderId).success || typeof reason !== 'string' || reason.length>500) return {ok:false,error:'Проверьте заказ и причину отмены.'};
  try {
  if (status === "cancelled") {
    await orderCanceln(orderId, reason.trim() || 'Отмена администратором');
  } else {
    await orderStatusUpdate(orderId, status, { bezahlt: status === "paid" });
    if (status === "paid") await orderPaidFinalisierungAnstossen(orderId);
  }
  logOrderAction(session.user, "order.status.inline", orderId, { status });
  revalidatePath("/admin/bestellungen");
  revalidatePath(`/admin/bestellungen/${orderId}`);
  revalidatePath('/app/bestellungen');
  revalidatePath(`/app/bestellungen/${orderId}`);
  return { ok: true, message: "Статус обновлён." };
  } catch(error) { return {ok:false,error:orderAdminError(error)}; }
}

/* ── Anzahlung-Lebenszyklus (vor_ort_anzahlung) ────────────────────────────── */

/** Anzahlung als erhalten bestätigen → payment_status='partial' (+ anzahlung_bezahlt_am). */
export async function anzahlungErhaltenAction(orderId: string): Promise<ActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };

  await orderSetPaymentStatus(orderId, "partial");
  logOrderAction(session.user, "order.payment.partial", orderId);
  revalidatePath(`/admin/bestellungen/${orderId}`);
  revalidatePath("/admin/bestellungen");
  return { ok: true, message: "Предоплата подтверждена." };
}

/** Voll bezahlt (z.B. Rest bei Abholung) → status='paid' + payment_status='paid'. */
export async function vollBezahltAction(orderId: string): Promise<ActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };

  await orderStatusUpdate(orderId, "paid", { bezahlt: true });
  await orderSetPaymentStatus(orderId, "paid").catch(() => {});
  await orderPaidFinalisierungAnstossen(orderId);
  logOrderAction(session.user, "order.payment.paid", orderId);
  revalidatePath(`/admin/bestellungen/${orderId}`);
  revalidatePath("/admin/bestellungen");
  return { ok: true, message: "Заказ полностью оплачен." };
}

export async function notizenAktualisierenAction(
  orderId: string,
  formData: FormData
): Promise<ActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };

  const parsed = z.strictObject({id:z.string().uuid(),interne:z.string().trim().max(2000),kunden:z.string().trim().max(2000)})
    .safeParse({id:orderId,interne:formData.get('interne_notiz')??'',kunden:formData.get('kunden_notiz')??''});
  if(!parsed.success)return {ok:false,error:'Проверьте заметки (не более 2000 символов).'};
  const interne=parsed.data.interne||null;
  const kunden=parsed.data.kunden||null;
  try {
  await orderNotizenAktualisieren(orderId, interne, kunden);
  logOrderAction(session.user, "order.notes.update", orderId, { has_internal: !!interne, has_customer: !!kunden });
  revalidatePath(`/admin/bestellungen/${orderId}`);
  return { ok: true, message: "Заметки сохранены." };
  } catch(error) { return {ok:false,error:orderAdminError(error)}; }
}

export async function trackingAktualisierenAction(
  orderId: string,
  formData: FormData
): Promise<ActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };

  try {
    const carrier = formData.get('tracking_carrier') ?? 'austrian_post';
    if (carrier !== 'austrian_post' && carrier !== 'other') return { ok: false, error: 'Некорректный перевозчик' };
    const result = await saveOrderShipment({
      orderId, trackingNumber: String(formData.get('tracking_nummer') ?? ''),
      trackingUrl: String(formData.get('tracking_url') ?? ''), carrier,
      actorId: session.user.id, actorEmail: session.user.email,
    });
    revalidateShippingViews(orderId);
    return { ok: true, message: shippingSavedMessage(result.notificationStatus) };
  } catch (err) { return { ok: false, error: err instanceof Error ? err.message : 'Не удалось сохранить отправку' }; }
}

export async function shippingNotificationRetryAction(orderId: string, eventId: string): Promise<ActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: 'Не авторизовано' };
  const current = (await getOrderShippingAdmin(orderId)).latestNotification;
  if (!current || current.eventId !== eventId || !shippingCanRetry(current.status)) return { ok: false, error: 'Повторная отправка недоступна. Проверьте результат вручную.' };
  try {
    const status = await retryOrderShippingNotification(orderId, eventId);
    revalidateShippingViews(orderId);
    return { ok: true, message: shippingNotificationLabel(status) };
  } catch (err) { return { ok: false, error: err instanceof Error ? err.message : 'Не удалось повторить уведомление' }; }
}

export async function fulfillmentErzeugenAction(
  orderId: string,
  formData: FormData
): Promise<ActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };

  const provider = (formData.get("fulfillment_provider") as string) || "manual";
  const trackingNummer = (formData.get("fulfillment_tracking_nummer") as string) || null;
  const trackingUrl = (formData.get("fulfillment_tracking_url") as string) || null;

  try {
    const fulfillmentId = await fulfillmentErzeugen({
      orderId,
      provider,
      trackingNummer,
      trackingUrl,
      actorId: session.user.id ?? null,
      carrier: formData.get('tracking_carrier') === 'other' ? 'other' : 'austrian_post',
      actorEmail: session.user.email ?? null,
    });
    logOrderAction(session.user, "order.fulfillment.create", orderId, { fulfillment_id: fulfillmentId, provider });
    revalidatePath(`/admin/bestellungen/${orderId}`);
    revalidatePath("/admin/bestellungen");
    revalidateShippingViews(orderId);
    const notification = await getOrderShippingAdmin(orderId).catch(() => null);
    return { ok: true, message: notification?.latestNotification ? shippingSavedMessage(notification.latestNotification.status) : 'Fulfillment erstellt. Статус уведомления проверьте в истории отправки.' };
  } catch (err) {
    console.error("[fulfillment-create]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Fulfillment konnte nicht erstellt werden" };
  }
}

export async function returnRequestErzeugenAction(
  orderId: string,
  formData: FormData
): Promise<ActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };

  const reason = (formData.get("return_reason") as string) || null;
  const refundRaw = formData.get("return_refund") as string | null;
  const refundCents = refundRaw ? Math.round(Number(refundRaw) * 100) : 0;
  const restock = formData.has("return_restock");
  if (!Number.isFinite(refundCents) || refundCents < 0) return { ok: false, error: "Некорректная сумма возврата" };
  const items: Array<{ orderItemId: string; quantity: number }> = [];
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("return_qty:")) continue;
    const quantity = Number(value);
    if (!Number.isInteger(quantity) || quantity < 0) return { ok: false, error: "Некорректное количество возврата" };
    if (quantity > 0) items.push({ orderItemId: key.slice("return_qty:".length), quantity });
  }
  if (items.length === 0) return { ok: false, error: "Выберите минимум одну позицию возврата" };

  try {
    const returnId = await returnRequestErzeugen({
      orderId,
      items,
      reason,
      refundCents,
      restock,
      actorId: session.user.id ?? null,
    });
    logOrderAction(session.user, "order.return.request", orderId, { return_id: returnId, restock, refund_cents: refundCents });
    revalidatePath(`/admin/bestellungen/${orderId}`);
    revalidatePath("/admin/bestellungen");
    return { ok: true, message: "Return Request erstellt." };
  } catch (err) {
    console.error("[return-request-create]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Return Request konnte nicht erstellt werden" };
  }
}

export async function returnStatusSetzenAction(returnId: string, formData: FormData): Promise<ActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  const status = formData.get("return_status");
  if (status !== "rejected" && status !== "cancelled") {
    return { ok: false, error: "Некорректный Return-Status" };
  }
  try {
    const result = await returnRequestStatusSetzen({ returnId, status });
    logOrderAction(session.user, "order.return.status", result.orderId, { return_id: returnId, status });
    revalidatePath(`/admin/bestellungen/${result.orderId}`);
    revalidatePath("/admin/bestellungen");
    return { ok: true, message: `Return ${status}.` };
  } catch (err) {
    console.error("[return-status]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Return-Status konnte nicht geändert werden" };
  }
}

export async function returnEmpfangenAction(returnId: string, formData: FormData): Promise<ActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  try {
    const result = await returnRequestEmpfangen({
      returnId,
      restock: formData.has("restock_now"),
      actorId: session.user.id ?? null,
    });
    logOrderAction(session.user, "order.return.received", result.orderId, { return_id: returnId, restocked_quantity: result.restockedQuantity });
    revalidatePath(`/admin/bestellungen/${result.orderId}`);
    revalidatePath("/admin/bestellungen");
    return { ok: true, message: result.restockedQuantity > 0 ? `Return received + ${result.restockedQuantity} restocked.` : "Return received." };
  } catch (err) {
    console.error("[return-receive]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Return konnte nicht empfangen werden" };
  }
}

export async function refundRecordErzeugenAction(returnId: string, formData: FormData): Promise<ActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  const amountRaw = formData.get("refund_amount") as string | null;
  const amountCents = amountRaw ? Math.round(Number(amountRaw) * 100) : 0;
  if (!Number.isFinite(amountCents) || amountCents <= 0) return { ok: false, error: "Некорректная сумма refund" };
  const idempotencyKey = (formData.get("refund_idempotency_key") as string | null)?.trim();
  if (!idempotencyKey) return { ok: false, error: "Refund-Operation-Key fehlt" };
  try {
    const result = await refundRecordErzeugen({
      returnId,
      amountCents,
      idempotencyKey,
      provider: (formData.get("refund_provider") as string) || "manual",
      providerReference: (formData.get("refund_reference") as string) || null,
      reason: (formData.get("refund_reason") as string) || null,
      actorId: session.user.id ?? null,
    });
    logOrderAction(session.user, "order.refund.record", result.orderId, { return_id: returnId, refund_id: result.refundId, amount_cents: amountCents });
    revalidatePath(`/admin/bestellungen/${result.orderId}`);
    revalidatePath("/admin/bestellungen");
    return { ok: true, message: "Refund Record gespeichert." };
  } catch (err) {
    console.error("[refund-record-create]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Refund konnte nicht gespeichert werden" };
  }
}

const EXCHANGE_STATI = ["requested", "approved", "shipped", "completed", "rejected", "cancelled"] as const;
const CLAIM_STATI = ["open", "reviewing", "accepted", "rejected", "closed"] as const;

export async function exchangeRequestErzeugenAction(orderId: string, formData: FormData): Promise<ActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  try {
    const exchangeId = await exchangeRequestErzeugen({
      orderId,
      reason: (formData.get("exchange_reason") as string) || null,
      requestedReplacement: (formData.get("exchange_replacement") as string) || null,
      actorId: session.user.id ?? null,
    });
    logOrderAction(session.user, "order.exchange.request", orderId, { exchange_id: exchangeId });
    revalidatePath(`/admin/bestellungen/${orderId}`);
    revalidatePath("/admin/bestellungen");
    return { ok: true, message: "Exchange Request erstellt." };
  } catch (err) {
    console.error("[exchange-request-create]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Exchange Request konnte nicht erstellt werden" };
  }
}

export async function exchangeStatusAktualisierenAction(exchangeId: string, formData: FormData): Promise<ActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  const status = formData.get("exchange_status") as (typeof EXCHANGE_STATI)[number];
  if (!EXCHANGE_STATI.includes(status)) return { ok: false, error: "Некорректный Exchange-Status" };
  try {
    const result = await exchangeStatusAktualisieren({
      exchangeId,
      status,
      trackingNummer: (formData.get("exchange_tracking_nummer") as string) || null,
      trackingUrl: (formData.get("exchange_tracking_url") as string) || null,
    });
    logOrderAction(session.user, "order.exchange.status", result.orderId, { exchange_id: exchangeId, status });
    revalidatePath(`/admin/bestellungen/${result.orderId}`);
    revalidatePath("/admin/bestellungen");
    return { ok: true, message: "Exchange aktualisiert." };
  } catch (err) {
    console.error("[exchange-status-update]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Exchange konnte nicht aktualisiert werden" };
  }
}

export async function claimRequestErzeugenAction(orderId: string, formData: FormData): Promise<ActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  const compensationRaw = formData.get("claim_compensation") as string | null;
  const compensationCents = compensationRaw ? Math.round(Number(compensationRaw) * 100) : 0;
  if (!Number.isFinite(compensationCents) || compensationCents < 0) return { ok: false, error: "Некорректная сумма компенсации" };
  try {
    const claimId = await claimRequestErzeugen({
      orderId,
      claimType: (formData.get("claim_type") as string) || "other",
      description: (formData.get("claim_description") as string) || null,
      compensationCents,
      actorId: session.user.id ?? null,
    });
    logOrderAction(session.user, "order.claim.request", orderId, { claim_id: claimId, compensation_cents: compensationCents });
    revalidatePath(`/admin/bestellungen/${orderId}`);
    revalidatePath("/admin/bestellungen");
    return { ok: true, message: "Claim Request erstellt." };
  } catch (err) {
    console.error("[claim-request-create]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Claim Request konnte nicht erstellt werden" };
  }
}

export async function claimStatusAktualisierenAction(claimId: string, formData: FormData): Promise<ActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  const status = formData.get("claim_status") as (typeof CLAIM_STATI)[number];
  if (!CLAIM_STATI.includes(status)) return { ok: false, error: "Некорректный Claim-Status" };
  const compensationRaw = formData.get("claim_resolution_compensation") as string | null;
  const compensationCents = compensationRaw ? Math.round(Number(compensationRaw) * 100) : undefined;
  if (typeof compensationCents === "number" && (!Number.isFinite(compensationCents) || compensationCents < 0)) {
    return { ok: false, error: "Некорректная сумма компенсации" };
  }
  try {
    const result = await claimStatusAktualisieren({
      claimId,
      status,
      resolution: (formData.get("claim_resolution") as string) || null,
      compensationCents,
    });
    logOrderAction(session.user, "order.claim.status", result.orderId, { claim_id: claimId, status, compensation_cents: compensationCents });
    revalidatePath(`/admin/bestellungen/${result.orderId}`);
    revalidatePath("/admin/bestellungen");
    return { ok: true, message: "Claim aktualisiert." };
  } catch (err) {
    console.error("[claim-status-update]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Claim konnte nicht aktualisiert werden" };
  }
}

export async function bestellungStornierenAction(
  orderId: string,
  grund: string
): Promise<ActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };

  if (!z.string().uuid().safeParse(orderId).success || typeof grund !== 'string' || grund.length>500) return {ok:false,error:'Проверьте заказ и причину отмены.'};
  try {
  await orderCanceln(orderId, grund.trim() || "Отмена администратором");
  logOrderAction(session.user, "order.cancel", orderId, { reason_present: !!grund }, "critical");
  revalidatePath(`/admin/bestellungen/${orderId}`);
  revalidatePath("/admin/bestellungen");
  return { ok: true, message: "Заказ отменён." };
  } catch(error) { return {ok:false,error:orderAdminError(error)}; }
}

// ───────────────────────────────────────────────────────────────────────────
// Manuelle Bestellungs-Anlage
// ───────────────────────────────────────────────────────────────────────────

import { redirect } from "next/navigation";
import { query }    from "@/lib/db";
import { orderErstellen }                from "@/lib/db/orders";
import { draftOrderErstellen, draftOrderZuOrder, draftOrderStatusSetzen } from "@/lib/db/draft-orders";
import { customerByEmail, customerErstellen } from "@/lib/db/customers";
import { produktById }                   from "@/lib/db/produkte";
import { getItemTaxRate }                from "@/lib/vat";
import { systemEinstellungenLaden }      from "@/lib/db/system-einstellungen";

export interface CustomerSuchTreffer {
  id:        string;
  email:     string;
  vorname:   string | null;
  nachname:  string | null;
  customer_type: string;
}

export async function customerSuchenAction(q: string): Promise<CustomerSuchTreffer[]> {
  const session = await requireAdminSession();
  if (!session) return [];
  if (!q || q.length < 1) return [];
  const r = await query<CustomerSuchTreffer>(
    `SELECT id, email, vorname, nachname, customer_type
     FROM sebo.customers
     WHERE email      ILIKE $1
        OR vorname    ILIKE $1
        OR nachname   ILIKE $1
        OR company_name ILIKE $1
     ORDER BY letzter_login_am DESC NULLS LAST, erstellt_am DESC
     LIMIT 15`,
    [`%${q}%`]
  );
  logOrderAction(session.user, "customer.search", "-", { query_length: q.length, results: r.rows.length });
  return r.rows;
}

async function defaultAdminSalesChannelId(): Promise<string | undefined> {
  const r = await query<{ id: string }>(
    `SELECT id FROM sebo.sales_channels WHERE handle = 'admin' AND aktiv = true LIMIT 1`
  );
  return r.rows[0]?.id;
}

export interface ManuellBestellungItem { produkt_id: string; menge: number }
export interface ManuellBestellungInput {
  customer_id?:   string;
  customer_email: string;
  customer_name?: string;
  items:          ManuellBestellungItem[];
  versandart?:    string;
  sales_channel_id?: string;
  shipping_option_id?: string;
  price_list_id?: string;
  shipping_address?: {
    vorname?: string; nachname?: string; strasse?: string; plz?: string; ort?: string; land?: string;
  };
  kunden_notiz?:  string;
  status_paid?:   boolean;   // если true → Order direkt als bezahlt markieren
  status_draft?:  boolean;   // Medusa-style Draft Order: kein Lager-Reserve bis Conversion
}

export async function bestellungManuellAnlegenAction(
  input: ManuellBestellungInput
): Promise<ActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Нет прав" };

  if (!input.customer_email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.customer_email)) {
    return { ok: false, error: "Некорректный e-mail клиента" };
  }
  if (!Array.isArray(input.items) || input.items.length === 0) {
    return { ok: false, error: "Товары не выбраны" };
  }

  const email = input.customer_email.toLowerCase().trim();

  // Customer auflösen — bestehend oder anlegen
  let customerId  = input.customer_id ?? null;
  let customerType: string = "b2c";
  if (!customerId) {
    const ex = await customerByEmail(email);
    if (ex) {
      customerId   = ex.id;
      customerType = ex.customer_type;
    } else {
      const neu = await customerErstellen({
        email,
        vorname:        (input.customer_name ?? "").split(" ")[0] || undefined,
        nachname:       (input.customer_name ?? "").split(" ").slice(1).join(" ") || undefined,
        agb_akzeptiert: false,
      });
      customerId = neu.id;
    }
  } else {
    const c = await query<{ customer_type: string }>(
      `SELECT customer_type FROM sebo.customers WHERE id = $1`,
      [customerId]
    );
    customerType = c.rows[0]?.customer_type ?? "b2c";
  }

  // Items laden + Preise berechnen
  // Land/Reverse-Charge sind order-weit → einmalig laden.
  // Steuersatz pro Item: berücksichtigt p.tax_exempt (z.B. steuerbefreite Produkte).
  // Für KZ mit allen Items tax_exempt=false bleibt das Verhalten identisch (НДС 12 %).
  const sys = await systemEinstellungenLaden();
  const eigenLand = (sys.firma_land || "KZ").toUpperCase();
  const orderItems = [];
  let orderCurrency: "KZT" | "EUR" | "USD" | "RUB" | null = null;
  let subtotalCents = 0;
  let taxTotalCents = 0;
  let totalCents    = 0;

  for (const it of input.items) {
    if (!it.produkt_id || it.menge < 1) {
      return { ok: false, error: "Некорректный товар" };
    }
    const p = await produktById(it.produkt_id);
    if (!p) return { ok: false, error: `Товар ${it.produkt_id.slice(0,8)} не найден` };
    const currency = normalisiereCurrency(p.waehrung);
    if (orderCurrency && orderCurrency !== currency) {
      return { ok: false, error: "Нельзя смешивать товары в разных валютах в одном заказе" };
    }
    orderCurrency = currency;
    if (p.lagerbestand < it.menge) {
      return { ok: false, error: `${p.name}: на складе только ${p.lagerbestand} (запрошено: ${it.menge})` };
    }
    const itemTaxExempt    = p.tax_exempt ?? false;
    const itemTaxRate      = getItemTaxRate({ tax_exempt: itemTaxExempt, liefer_land: eigenLand, reverse_charge: false });
    const preisCents       = Math.round(p.preis * 100);
    const zeileBrutto      = preisCents * it.menge;
    const zeileNetto       = Math.round(zeileBrutto / (1 + itemTaxRate / 100));
    const zeileTax         = zeileBrutto - zeileNetto;
    const einzelpreisNetto = Math.round(zeileNetto / it.menge);

    orderItems.push({
      produkt_id:        p.id,
      produkt_name:      p.name,
      produkt_slug:      p.slug,
      produkt_bild_url:  p.hauptbild_url ?? p.bilder?.[0]?.url ?? undefined,
      menge:             it.menge,
      einzelpreis_cents: einzelpreisNetto,
      tax_rate:          itemTaxRate,
      tax_amount_cents:  zeileTax,
      tax_exempt:        itemTaxExempt,
    });

    subtotalCents += zeileNetto;
    taxTotalCents += zeileTax;
    totalCents    += zeileBrutto;
  }

  const shippingAddr = {
    vorname:  input.shipping_address?.vorname  ?? input.customer_name?.split(" ")[0] ?? "",
    nachname: input.shipping_address?.nachname ?? input.customer_name?.split(" ").slice(1).join(" ") ?? "",
    strasse:  input.shipping_address?.strasse  ?? "",
    plz:      input.shipping_address?.plz      ?? "",
    ort:      input.shipping_address?.ort      ?? "",
    land:     input.shipping_address?.land     ?? "KZ",
  };

  const adminSalesChannelId = input.sales_channel_id || await defaultAdminSalesChannelId();

  try {
    if (input.status_draft) {
      const draft = await draftOrderErstellen({
        customer_id:    customerId ?? undefined,
        customer_email: email,
        customer_name:  input.customer_name ?? undefined,
        items:          orderItems.map(i => ({ ...i, zeile_total_cents: i.einzelpreis_cents * i.menge })),
        subtotal_cents: subtotalCents,
        tax_total_cents: taxTotalCents,
        total_cents:    totalCents,
        waehrung:       orderCurrency ?? "KZT",
        billing_address: shippingAddr,
        shipping_address: shippingAddr,
        versandart:     input.versandart ?? "standard",
        sales_channel_id: adminSalesChannelId,
        shipping_option_id: input.shipping_option_id || null,
        price_list_id: input.price_list_id || null,
        kunden_notiz:   input.kunden_notiz?.trim() || undefined,
        interne_notiz:  `Medusa Draft Order · создано вручную: ${session.user.name ?? session.user.email}`,
        metadata:       { source: "manual_admin", medusa_concept: "draft_order" },
        erstellt_von:   session.user.id,
      });

      logOrderAction(session.user, "draft_order.create.manual", draft.id, {
        customer_id: customerId ?? undefined,
        item_count: input.items.length,
        currency: orderCurrency ?? "KZT",
        total_cents: totalCents,
      });

      revalidatePath("/admin/bestellungen/entwuerfe");
      const base = await getModuleBase();
      redirect(`${base}/bestellungen/entwuerfe/${draft.id}`);
    }

    const order = await orderErstellen({
      customer_id:    customerId ?? undefined,
      customer_email: email,
      customer_name:  input.customer_name ?? undefined,
      items:          orderItems,
      subtotal_cents: subtotalCents,
      tax_total_cents: taxTotalCents,
      total_cents:    totalCents,
      waehrung:       orderCurrency ?? "KZT",
      billing_address: shippingAddr,
      shipping_address: shippingAddr,
      versandart:     input.versandart ?? "standard",
      sales_channel_id: adminSalesChannelId,
      shipping_option_id: input.shipping_option_id || undefined,
      price_list_id: input.price_list_id || undefined,
      customer_type:  customerType,
      kunden_notiz:   input.kunden_notiz?.trim() || `Создано вручную: ${session.user.name ?? session.user.email}`,
    });

    // Optional sofort als bezahlt markieren
    if (input.status_paid) {
      await orderStatusUpdate(order.id, "paid", { bezahlt: true });
    }

    logOrderAction(session.user, "order.create.manual", order.id, {
      customer_id: customerId ?? undefined,
      item_count: input.items.length,
      currency: orderCurrency ?? "KZT",
      total_cents: totalCents,
      status_paid: input.status_paid ?? false,
    });

    revalidatePath("/admin/bestellungen");
    const base = await getModuleBase();
    redirect(`${base}/bestellungen/${order.id}`);
  } catch (err) {
    if (err instanceof Error && err.message.includes("NEXT_REDIRECT")) throw err;
    console.error("[manuell-anlegen]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Не удалось создать заказ" };
  }
}

export async function draftOrderKonvertierenAction(draftId: string): Promise<ActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };

  try {
    const order = await draftOrderZuOrder(draftId);
    logOrderAction(session.user, "draft_order.convert", order.id, { draft_id: draftId });
    revalidatePath("/admin/bestellungen");
    revalidatePath("/admin/bestellungen/entwuerfe");
    const base = await getModuleBase();
    redirect(`${base}/bestellungen/${order.id}`);
  } catch (err) {
    if (err instanceof Error && err.message.includes("NEXT_REDIRECT")) throw err;
    console.error("[draft-order-convert]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Не удалось конвертировать черновик" };
  }
}

export async function draftOrderStornierenAction(draftId: string): Promise<ActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };

  try {
    await draftOrderStatusSetzen(draftId, "cancelled");
    logOrderAction(session.user, "draft_order.cancel", draftId);
    revalidatePath("/admin/bestellungen/entwuerfe");
    revalidatePath(`/admin/bestellungen/entwuerfe/${draftId}`);
    return { ok: true, message: "Черновик отменён." };
  } catch (err) {
    console.error("[draft-order-cancel]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Не удалось отменить черновик" };
  }
}

function normalisiereCurrency(value: string | null | undefined): "KZT" | "EUR" | "USD" | "RUB" {
  return value === "KZT" || value === "EUR" || value === "USD" || value === "RUB"
    ? value
    : "KZT";
}
