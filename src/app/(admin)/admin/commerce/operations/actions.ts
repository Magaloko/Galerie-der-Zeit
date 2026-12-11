"use server";

import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/auth/config";
import { auditLog, type AuditResourceType } from "@/lib/db/audit-log";
import { query } from "@/lib/db";
import { orderStatusUpdate } from "@/lib/db/orders";
import { saveOrderShipment } from '@/lib/shipping/service';
import { getOrderShippingAdmin } from '@/lib/db/shipping';
import { shippingSavedMessage } from '@/lib/shipping/presentation';
import { revalidateShippingViews } from '@/lib/shipping/revalidate';
import { orderSetPaymentStatus } from "@/lib/db/order-payment";
import {
  claimStatusAktualisieren,
  exchangeStatusAktualisieren,
  fulfillmentErzeugen,
  refundRecordErzeugen,
  returnRequestEmpfangen,
} from "@/lib/db/fulfillment";

export type OperationActionResult = { ok: true; message?: string } | { ok: false; error: string };

type AdminUser = { id?: string | null; email?: string | null };

function revalidateOperations(orderId?: string | null) {
  revalidatePath("/admin/commerce/operations");
  revalidatePath("/admin/commerce/events");
  revalidatePath("/admin/commerce");
  revalidatePath("/admin/bestellungen");
  revalidatePath("/app/commerce/operations");
  revalidatePath("/app/commerce/events");
  revalidatePath("/app/commerce");
  revalidatePath("/app/bestellungen");
  if (orderId) {
    revalidatePath(`/admin/bestellungen/${orderId}`);
    revalidatePath(`/app/bestellungen/${orderId}`);
  }
}

function logOperation(user: AdminUser, action: string, resourceType: AuditResourceType, resourceId: string, metadata?: Record<string, unknown>) {
  void auditLog({
    actorType: "admin",
    actorId: user.id ?? undefined,
    actorEmail: user.email ?? undefined,
    action,
    resourceType,
    resourceId,
    metadata,
    severity: "info",
  });
}

function text(formData: FormData, key: string): string | null {
  const value = formData.get(key);
  if (typeof value !== "string") return null;
  const v = value.trim();
  return v ? v : null;
}

function cents(formData: FormData, key: string): number {
  const raw = text(formData, key);
  if (!raw) return 0;
  const parsed = Number(raw.replace(",", "."));
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : NaN;
}

export async function operationPaymentPaidAction(orderId: string): Promise<OperationActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  try {
    await orderStatusUpdate(orderId, "paid", { bezahlt: true });
    await orderSetPaymentStatus(orderId, "paid", { source: "operations_cockpit_quick_action" });
    logOperation(session.user, "order.operation.payment_paid", "order", orderId);
    revalidateOperations(orderId);
    return { ok: true, message: "Payment als bezahlt markiert." };
  } catch (err) {
    console.error("[operation-payment-paid]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Payment konnte nicht aktualisiert werden" };
  }
}

export async function operationFulfillmentCreateAction(orderId: string, formData: FormData): Promise<OperationActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  try {
    const fulfillmentId = await fulfillmentErzeugen({
      orderId,
      provider: text(formData, "provider") ?? "manual",
      trackingNummer: text(formData, "tracking_nummer"),
      trackingUrl: text(formData, "tracking_url"),
      carrier: formData.get('tracking_carrier') === 'other' ? 'other' : 'austrian_post',
      actorId: session.user.id ?? null,
      actorEmail: session.user.email ?? null,
    });
    logOperation(session.user, "order.operation.fulfillment_create", "order", orderId, { fulfillment_id: fulfillmentId });
    revalidateOperations(orderId);
    revalidateShippingViews(orderId);
    const shipping = await getOrderShippingAdmin(orderId).catch(() => null);
    return { ok: true, message: shipping?.latestNotification ? shippingSavedMessage(shipping.latestNotification.status) : 'Fulfillment erstellt. Статус уведомления проверьте в истории отправки.' };
  } catch (err) {
    console.error("[operation-fulfillment-create]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Fulfillment konnte nicht erstellt werden" };
  }
}

export async function operationTrackingSaveAction(orderId: string, formData: FormData): Promise<OperationActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  const trackingNummer = text(formData, "tracking_nummer");
  if (!trackingNummer) return { ok: false, error: "Tracking-Nummer fehlt" };
  try {
    const carrier = formData.get('tracking_carrier') ?? 'austrian_post';
    if (carrier !== 'austrian_post' && carrier !== 'other') return { ok: false, error: 'Некорректный перевозчик' };
    const result = await saveOrderShipment({ orderId, trackingNumber: trackingNummer, trackingUrl: text(formData, 'tracking_url'), carrier, actorId: session.user.id, actorEmail: session.user.email });
    logOperation(session.user, "order.operation.tracking_save", "order", orderId, { has_url: !!text(formData, "tracking_url") });
    revalidateOperations(orderId);
    revalidateShippingViews(orderId);
    return { ok: true, message: shippingSavedMessage(result.notificationStatus) };
  } catch (err) {
    console.error("[operation-tracking-save]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Tracking konnte nicht gespeichert werden" };
  }
}

export async function operationWebhookProcessedAction(provider: string, eventId: string, orderId?: string | null): Promise<OperationActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  try {
    const result = await query(
      `UPDATE sebo.webhook_events
       SET status = 'processed', processed_am = now()
       WHERE provider = $1 AND event_id = $2`,
      [provider, eventId],
    );
    if ((result.rowCount ?? 0) === 0) return { ok: false, error: "Webhook Event nicht gefunden" };
    logOperation(session.user, "order.operation.webhook_mark_processed", "payment", `${provider}:${eventId}`, { order_id: orderId });
    revalidateOperations(orderId ?? null);
    return { ok: true, message: "Webhook als processed markiert." };
  } catch (err) {
    console.error("[operation-webhook-processed]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Webhook konnte nicht aktualisiert werden" };
  }
}

export async function operationReturnReceiveAction(returnId: string, formData: FormData): Promise<OperationActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  try {
    const result = await returnRequestEmpfangen({
      returnId,
      restock: formData.has("restock_now"),
      actorId: session.user.id ?? null,
    });
    logOperation(session.user, "order.operation.return_receive", "order", result.orderId, { return_id: returnId, restocked_quantity: result.restockedQuantity });
    revalidateOperations(result.orderId);
    return { ok: true, message: result.restockedQuantity > 0 ? `Return empfangen + ${result.restockedQuantity} restocked.` : "Return empfangen." };
  } catch (err) {
    console.error("[operation-return-receive]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Return konnte nicht empfangen werden" };
  }
}

export async function operationRefundRecordAction(returnId: string, formData: FormData): Promise<OperationActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  const amountCents = cents(formData, "refund_amount");
  if (!Number.isFinite(amountCents) || amountCents <= 0) return { ok: false, error: "Refund-Betrag ist ungültig" };
  const idempotencyKey = text(formData, "refund_idempotency_key");
  if (!idempotencyKey) return { ok: false, error: "Refund-Operation-Key fehlt" };
  try {
    const result = await refundRecordErzeugen({
      returnId,
      amountCents,
      idempotencyKey,
      provider: text(formData, "refund_provider") ?? "manual",
      providerReference: text(formData, "refund_reference"),
      reason: text(formData, "refund_reason") ?? "Operations Cockpit Quick Action",
      actorId: session.user.id ?? null,
    });
    logOperation(session.user, "order.operation.refund_record", "order", result.orderId, { return_id: returnId, refund_id: result.refundId, amount_cents: amountCents });
    revalidateOperations(result.orderId);
    return { ok: true, message: "Refund Record gespeichert." };
  } catch (err) {
    console.error("[operation-refund-record]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Refund konnte nicht gespeichert werden" };
  }
}

export async function operationRestockAction(returnId: string): Promise<OperationActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  try {
    const result = await returnRequestEmpfangen({ returnId, restock: true, actorId: session.user.id ?? null });
    logOperation(session.user, "order.operation.restock", "order", result.orderId, { return_id: returnId, restocked_quantity: result.restockedQuantity });
    revalidateOperations(result.orderId);
    return { ok: true, message: `Restock gespeichert (${result.restockedQuantity}).` };
  } catch (err) {
    console.error("[operation-restock]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Restock konnte nicht gespeichert werden" };
  }
}

const EXCHANGE_STATI = ["approved", "shipped", "completed", "rejected", "cancelled"] as const;
const CLAIM_STATI = ["reviewing", "accepted", "closed", "rejected"] as const;

export async function operationExchangeStatusAction(exchangeId: string, formData: FormData): Promise<OperationActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  const status = text(formData, "status") as (typeof EXCHANGE_STATI)[number] | null;
  if (!status || !EXCHANGE_STATI.includes(status)) return { ok: false, error: "Exchange-Status ist ungültig" };
  try {
    const result = await exchangeStatusAktualisieren({
      exchangeId,
      status,
      trackingNummer: text(formData, "tracking_nummer"),
      trackingUrl: text(formData, "tracking_url"),
    });
    logOperation(session.user, "order.operation.exchange_status", "order", result.orderId, { exchange_id: exchangeId, status });
    revalidateOperations(result.orderId);
    return { ok: true, message: "Exchange aktualisiert." };
  } catch (err) {
    console.error("[operation-exchange-status]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Exchange konnte nicht aktualisiert werden" };
  }
}

export async function operationClaimStatusAction(claimId: string, formData: FormData): Promise<OperationActionResult> {
  const session = await requireAdminSession();
  if (!session) return { ok: false, error: "Не авторизовано" };
  const status = text(formData, "status") as (typeof CLAIM_STATI)[number] | null;
  if (!status || !CLAIM_STATI.includes(status)) return { ok: false, error: "Claim-Status ist ungültig" };
  const compensationCents = formData.has("compensation") ? cents(formData, "compensation") : undefined;
  if (typeof compensationCents === "number" && (!Number.isFinite(compensationCents) || compensationCents < 0)) {
    return { ok: false, error: "Compensation ist ungültig" };
  }
  try {
    const result = await claimStatusAktualisieren({
      claimId,
      status,
      resolution: text(formData, "resolution"),
      compensationCents,
    });
    logOperation(session.user, "order.operation.claim_status", "order", result.orderId, { claim_id: claimId, status, compensation_cents: compensationCents });
    revalidateOperations(result.orderId);
    return { ok: true, message: "Claim aktualisiert." };
  } catch (err) {
    console.error("[operation-claim-status]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Claim konnte nicht aktualisiert werden" };
  }
}
