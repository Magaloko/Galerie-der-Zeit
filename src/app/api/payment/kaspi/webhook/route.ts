import { NextResponse } from "next/server";
import { orderAlsBezahltMarkierenWennPending, orderById } from "@/lib/db/orders";
import { orderKaspiProviderReferenzBindenWennRecoverbar, orderSetPaymentStatus } from "@/lib/db/order-payment";
import {
  WebhookLedgerError,
  webhookEventAntwortStatus,
  webhookEventIstVerarbeitet,
  webhookEventLinkOrder,
  webhookEventMarkProcessed,
  webhookEventReserve,
} from "@/lib/db/webhook-events";
import { verifyKaspiWebhookSignature } from "@/lib/payment/kaspi";
import { orderPaidFinalisierungAnstossen } from "@/lib/payment/paid-effects";

export const dynamic = "force-dynamic";

/**
 * Fail-closed Kaspi webhook adapter.
 *
 * Erwarteter Vertrag dieses Adapters:
 * - x-kaspi-signature: HMAC-SHA256 über den unveränderten Raw-Body
 * - x-kaspi-event-id oder payload.eventId: stabile Provider-Event-ID
 * - amount: KZT-Hauptbetrag (derselbe Wert wie beim Create-Aufruf)
 * - currency: exakt KZT
 *
 * Bei einem abweichenden offiziellen Kaspi-Vertrag muss dieser Adapter gezielt
 * angepasst werden; unsignierte oder unvollständige Payloads werden nie
 * zahlungswirksam verarbeitet.
 */
export async function POST(request: Request) {
  let payload: Record<string, unknown>;
  let rawBody: string;

  try {
    rawBody = await request.text();
    payload = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Ungültiger JSON-Body" }, { status: 400 });
  }

  const signature = request.headers.get("x-kaspi-signature");
  if (!signature) {
    return NextResponse.json({ error: "Kaspi-Signatur fehlt" }, { status: 401 });
  }
  const signatureValid = await verifyKaspiWebhookSignature(rawBody, signature).catch(() => false);
  if (!signatureValid) {
    return NextResponse.json({ error: "Kaspi-Signatur ungültig oder Secret fehlt" }, { status: 403 });
  }

  const eventId = request.headers.get("x-kaspi-event-id")
    ?? (typeof payload.eventId === "string" ? payload.eventId : null);
  const orderId = typeof payload.merchantOrderId === "string" ? payload.merchantOrderId : null;
  const kaspiOrderId = typeof payload.orderId === "string" ? payload.orderId : null;
  const status = typeof payload.status === "string" ? payload.status.toUpperCase() : null;
  const currency = typeof payload.currency === "string" ? payload.currency : null;
  const amount = typeof payload.amount === "number" ? payload.amount : Number.NaN;

  if (!eventId || !orderId || !kaspiOrderId || !status || !Number.isFinite(amount)) {
    return NextResponse.json({ error: "Kaspi-Event-ID, Order-IDs, Status oder Betrag fehlt" }, { status: 400 });
  }
  if (!["SUCCESS", "FAILED", "CANCELLED", "PENDING"].includes(status)) {
    return NextResponse.json({ error: "Unbekannter Kaspi-Status" }, { status: 400 });
  }
  if (currency !== "KZT") {
    return NextResponse.json({ error: "Kaspi-Währung stimmt nicht" }, { status: 422 });
  }

  const order = await orderById(orderId);
  if (!order) {
    return NextResponse.json({ error: "Bestellung nicht gefunden" }, { status: 404 });
  }
  if (order.payment_method !== "kaspi") {
    return NextResponse.json({ error: "Kaspi-Zahlungsart stimmt nicht" }, { status: 409 });
  }
  if (!Number.isSafeInteger(amount) || amount * 100 !== order.total_cents) {
    return NextResponse.json({ error: "Kaspi-Betrag stimmt nicht" }, { status: 422 });
  }

  const expectedKaspiOrderId = typeof order.payment_meta?.kaspi_payment_id === "string"
    ? order.payment_meta.kaspi_payment_id
    : null;
  if (expectedKaspiOrderId && expectedKaspiOrderId !== kaspiOrderId) {
    return NextResponse.json({ error: "Kaspi-Providerreferenz stimmt nicht" }, { status: 409 });
  }
  if (!(await orderKaspiProviderReferenzBindenWennRecoverbar(order.id, kaspiOrderId))) {
    return NextResponse.json({ error: "Kaspi-Providerreferenz ist nicht recoverbar" }, { status: 409 });
  }

  let leaseToken: string | null;
  try {
    leaseToken = await webhookEventReserve("kaspi", eventId, status, payload);
  } catch (error) {
    if (error instanceof WebhookLedgerError) {
      return NextResponse.json({ error: "Webhook-Ledger nicht verfügbar" }, { status: 503 });
    }
    throw error;
  }
  if (!leaseToken) {
    try {
      const responseStatus = webhookEventAntwortStatus(
        await webhookEventIstVerarbeitet("kaspi", eventId),
      );
      if (responseStatus === 200) {
        return NextResponse.json({ received: true, duplicate: true });
      }
      return NextResponse.json({ error: "Event wird verarbeitet; Retry erforderlich" }, { status: responseStatus });
    } catch {
      return NextResponse.json({ error: "Webhook-Ledger nicht verfügbar" }, { status: 503 });
    }
  }
  await webhookEventLinkOrder("kaspi", eventId, order.id, leaseToken);

  const metaPatch: Record<string, unknown> = {
    kaspi_webhook_event_id: eventId,
    kaspi_webhook_status: status,
    kaspi_webhook_at: new Date().toISOString(),
    kaspi_payment_id: kaspiOrderId,
    kaspi_amount: amount,
    kaspi_currency: currency,
  };
  if (status === "SUCCESS") {
    const paidTransition = await orderAlsBezahltMarkierenWennPending(order.id, kaspiOrderId);
    if (paidTransition === "advanced") {
      const latest = await orderById(order.id);
      if (latest?.status === "cancelled") {
        await orderSetPaymentStatus(order.id, "paid", {
          ...metaPatch,
          manual_reconciliation_required: true,
          terminal_order_status: latest.status,
        });
      }
    } else {
      await orderSetPaymentStatus(order.id, "paid", metaPatch);
      await orderPaidFinalisierungAnstossen(order.id);
    }
  } else if (status === "FAILED" || status === "CANCELLED") {
    await orderSetPaymentStatus(order.id, "failed", metaPatch);
  } else {
    await orderSetPaymentStatus(order.id, "pending", metaPatch);
  }

  await webhookEventMarkProcessed("kaspi", eventId, leaseToken);
  return NextResponse.json({ received: true });
}
