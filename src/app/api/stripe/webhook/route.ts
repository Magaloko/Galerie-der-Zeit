import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripeServer, getStripeWebhookSecret } from "@/lib/stripe-server";
import {
  orderByStripeSession,
  orderById,
  orderStripePaymentIntentVerknuepfenWennFrei,
  orderStripeSessionVerknuepfenWennFrei,
  orderAlsBezahltMarkierenWennPending,
  orderCancelnWennPending,
  orderPendingCancelnUndIdempotencyFreigeben,
} from "@/lib/db/orders";
import { orderPaymentReconciliationRecorden, orderSetPaymentStatus, orderStripeRefundRecorden } from "@/lib/db/order-payment";
import { webhookEventAntwortStatus, webhookEventIstVerarbeitet, webhookEventReserve, webhookEventLinkOrder, webhookEventMarkProcessed } from "@/lib/db/webhook-events";
import { stripePaidSessionDecision } from "@/lib/checkout/stripe-webhook";
import { orderPaidFinalisierungAnstossen } from "@/lib/payment/paid-effects";

export const dynamic = "force-dynamic";

/** Stripe-Webhook für Order-Finalisierung */
export async function POST(req: NextRequest) {
  const signature = req.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Keine Signatur" }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    const stripe = getStripeServer();
    const body   = await req.text();
    event = stripe.webhooks.constructEvent(body, signature, getStripeWebhookSecret());
  } catch (err) {
    console.error("[Stripe Webhook] Signatur ungültig:", err);
    return NextResponse.json({ error: "Ungültige Signatur" }, { status: 400 });
  }

  // Idempotenz: doppelte Stripe-Events (z.B. via Retry) ignorieren —
  // event.id ist global eindeutig pro Stripe-Account.
  let leaseToken: string | null;
  try {
    leaseToken = await webhookEventReserve("stripe", event.id, event.type, event);
  } catch {
    // Ledger nicht erreichbar → 503, Stripe retryt später (fail-closed).
    return NextResponse.json({ error: "ledger unavailable, retry" }, { status: 503 });
  }
  if (!leaseToken) {
    try {
      const status = webhookEventAntwortStatus(
        await webhookEventIstVerarbeitet("stripe", event.id),
      );
      if (status === 200) {
        console.log("[Stripe Webhook] Processed-Duplicate übersprungen:", event.id);
        return NextResponse.json({ received: true, duplicate: true });
      }
      return NextResponse.json({ error: "event processing, retry" }, { status });
    } catch {
      return NextResponse.json({ error: "ledger unavailable, retry" }, { status: 503 });
    }
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const session = event.data.object as Stripe.Checkout.Session;
        let order = await orderByStripeSession(session.id);
        const metadataOrderId = session.metadata?.order_id;
        if (
          !order
          && typeof metadataOrderId === "string"
          && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(metadataOrderId)
        ) {
          order = await orderStripeSessionVerknuepfenWennFrei(metadataOrderId, session.id);
        }
        if (!order) {
          console.warn("[Webhook] Order nicht gefunden für Session:", session.id);
          break;
        }
        await webhookEventLinkOrder("stripe", event.id, order.id, leaseToken);

        // Terminaler Refund ist final: kein später Session-Event darf den
        // Paymentstatus auf pending oder paid zurücksetzen.
        if (order.status === "refunded") {
          console.error(
            "[Stripe-Webhook] Session-Event für bereits erstattete Order ignoriert:",
            `order_id=${order.id}, session_id=${session.id}`,
          );
          break;
        }
        // Eine stornierte, unbezahlte Order bleibt storniert/fehlgeschlagen.
        // Nur tatsächlich bezahlte Sessions gehen in manuelle Reconciliation.
        if (order.status === "cancelled" && session.payment_status !== "paid") {
          break;
        }

        const providerDecision = stripePaidSessionDecision(session, order);
        if (providerDecision.kind === "awaiting") {
          await orderSetPaymentStatus(order.id, "pending", {
            stripe_session_id: session.id,
            provider_payment_status: session.payment_status,
            awaiting_async_payment: true,
          });
          break;
        }

        if (providerDecision.kind === "reconcile") {
          console.error(
            "[Stripe-Webhook] Bezahlte Session stimmt nicht mit Order überein; manuelle Reconciliation:",
            `order_id=${order.id}, session_id=${session.id}, amount=${session.amount_total}/${order.total_cents}, currency=${session.currency}/${order.waehrung}`,
          );
          const recorded = await orderPaymentReconciliationRecorden(order.id, {
            provider: "stripe",
            paymentMethod: "stripe_card",
            providerReference: providerDecision.paymentIntent,
            eventId: event.id,
            amountCents: session.amount_total ?? 0,
            currency: (session.currency ?? "UNKNOWN").toUpperCase(),
            meta: {
              stripe_session_id: session.id,
              paid_at: new Date().toISOString(),
              amount_matches: providerDecision.amountMatches,
              currency_matches: providerDecision.currencyMatches,
              provider_amount_missing: session.amount_total === null,
              provider_currency_missing: session.currency === null,
            },
          });
          if (!recorded) {
            throw new Error("Stripe-Reconciliation konnte nicht an geclaimte Order gebunden werden");
          }
          break;
        }
        const paymentIntent = providerDecision.paymentIntent;

        const paidTransition = await orderAlsBezahltMarkierenWennPending(order.id, paymentIntent);
        if (paidTransition === "advanced") {
          const latest = await orderById(order.id);
          console.error(
            "[Stripe-Webhook] Zahlung für fortgeschrittene/terminale Order; manuelle Reconciliation:",
            `order_id=${order.id}, status=${latest?.status ?? "unknown"}, session_id=${session.id}`,
          );
          // Refunded ist final und darf payment_status niemals zurück auf paid regressieren.
          if (latest?.status === "cancelled") {
            await orderSetPaymentStatus(order.id, "paid", {
              stripe_session_id: session.id,
              stripe_payment_intent: paymentIntent,
              paid_at: new Date().toISOString(),
              manual_reconciliation_required: true,
              terminal_order_status: latest.status,
            });
          }
          break;
        }

        await orderSetPaymentStatus(order.id, "paid", {
          stripe_session_id: session.id,
          stripe_payment_intent: paymentIntent,
          paid_at: new Date().toISOString(),
        });
        await orderPaidFinalisierungAnstossen(order.id);
        break;
      }

      case "checkout.session.expired":
      case "checkout.session.async_payment_failed": {
        const session = event.data.object as Stripe.Checkout.Session;
        let order = await orderByStripeSession(session.id);
        const metadataOrderId = session.metadata?.order_id;
        if (
          !order
          && typeof metadataOrderId === "string"
          && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(metadataOrderId)
        ) {
          order = await orderStripeSessionVerknuepfenWennFrei(metadataOrderId, session.id);
        }
        if (!order) break;

        await webhookEventLinkOrder("stripe", event.id, order.id, leaseToken);
        const grund = `Stripe: ${event.type}`;
        const cancelled = order.checkout_idempotency_key
          ? await orderPendingCancelnUndIdempotencyFreigeben(
              order.id,
              order.checkout_idempotency_key,
              grund,
            )
          : await orderCancelnWennPending(order.id, grund);
        if (cancelled) {
          await orderSetPaymentStatus(order.id, "failed", {
            stripe_session_id: session.id,
            failed_event: event.type,
            failed_at: new Date().toISOString(),
          });
        }
        break;
      }

      case "charge.refunded": {
        const charge = event.data.object as Stripe.Charge;
        const pi = typeof charge.payment_intent === "string" ? charge.payment_intent : null;
        if (!pi) {
          throw new Error(`Refund ${event.id} besitzt keinen PaymentIntent`);
        }
        const { query } = await import("@/lib/db");
        const existing = await query<{ id: string }>(
          `SELECT id FROM sebo.orders WHERE stripe_payment_intent = $1`,
          [pi],
        );
        let refundOrder = existing.rows[0]
          ? await orderById(existing.rows[0].id)
          : null;
        if (!refundOrder) {
          const paymentIntent = await getStripeServer().paymentIntents.retrieve(pi);
          const metadataOrderId = paymentIntent.metadata?.order_id;
          if (
            typeof metadataOrderId !== "string"
            || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(metadataOrderId)
          ) {
            throw new Error(`Refund ${event.id} kann keiner Order zugeordnet werden`);
          }
          refundOrder = await orderStripePaymentIntentVerknuepfenWennFrei(metadataOrderId, pi);
        }
        if (!refundOrder) {
          throw new Error(`Refund ${event.id} kann PaymentIntent ${pi} nicht atomar binden`);
        }
        await webhookEventLinkOrder("stripe", event.id, refundOrder.id, leaseToken);

        const chargedCents = charge.amount ?? 0;
        const refundedCents = charge.amount_refunded ?? 0;
        const chargeCurrency = charge.currency?.toUpperCase() ?? "UNKNOWN";
        if (
          chargedCents !== refundOrder.total_cents
          || chargeCurrency !== refundOrder.waehrung.toUpperCase()
        ) {
          throw new Error(`Refund ${event.id} stimmt bei Betrag/Währung nicht mit der Order überein`);
        }
        await orderStripeRefundRecorden(refundOrder.id, {
          eventId: event.id,
          paymentIntent: pi,
          chargeId: charge.id,
          cumulativeRefundCents: refundedCents,
          currency: chargeCurrency,
          full: refundedCents >= chargedCents,
        });
        break;
      }

      default:
        // Andere Events ignorieren
        break;
    }

    // Erst NACH erfolgreichem Handling als final verarbeitet markieren.
    // Crash davor → status bleibt 'processing' → Stripe-Retry verarbeitet neu.
    await webhookEventMarkProcessed("stripe", event.id, leaseToken);
    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("[Stripe Webhook] Handler-Fehler:", err);
    // status bleibt 'processing' → Retry erlaubt. 500 → Stripe retryt.
    return NextResponse.json({ error: "Handler-Fehler" }, { status: 500 });
  }
}

// In App Router liest req.text() / req.arrayBuffer() immer den rohen Body —
// kein bodyParser-Flag mehr nötig (das war Pages-Router-Syntax).
