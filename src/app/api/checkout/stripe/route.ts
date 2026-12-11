import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { orderById, orderPendingCancelnUndIdempotencyFreigeben } from "@/lib/db/orders";
import { orderPaymentMethodClaimen, orderSetPaymentMethod } from "@/lib/db/order-payment";
import { getStripeServer, stripeKonfiguriert } from "@/lib/stripe-server";
import { getSiteUrl } from "@/lib/site-url";
import { stripeCheckoutIdempotencyKey } from "@/lib/checkout/idempotency";
import { stripeSessionDecision } from "@/lib/checkout/stripe-session";
import { parseCheckoutCurrency } from "@/lib/checkout/currency";
import type { Order } from "@/types/commerce";
import type Stripe from "stripe";

export const dynamic = "force-dynamic";

/* ──────────────────────────────────────────────────────────────────────────
 * POST /api/checkout/stripe
 *
 * Method-Picker-Endpoint für die Karten-Option. Nimmt eine BEREITS ANGELEGTE
 * Order (aus /api/checkout mit picker:true) und erstellt eine Stripe-Hosted-
 * Checkout-Session daraus.
 *
 * Body: { order_id }
 *
 * Response: { checkout_url: 'https://checkout.stripe.com/…' }
 *
 * Der Client redirected dorthin. Bei Success kehrt Stripe via
 * /checkout/erfolg/<id>?session_id=…  zurück, der existing webhook handler
 * setzt payment_status=paid.
 * ────────────────────────────────────────────────────────────────────────── */

const Body = z.object({ order_id: z.string().uuid(), token: z.string().nullable().optional() });

interface OrderItemRow {
  produkt_name:      string;
  produkt_slug:      string;
  produkt_bild_url:  string | null;
  produkt_id:        string;
  einzelpreis_cents: number;
  menge:             number;
}

export async function POST(req: NextRequest) {
  // Schaufenster-Modus: bestehende pending Orders dürfen nicht mehr in eine
  // Stripe-Session überführt werden (fail-closed).
  const { kaufenGesperrt } = await import("@/lib/db/feature-flags");
  if (await kaufenGesperrt()) {
    return NextResponse.json({ error: "Оплата временно недоступна." }, { status: 403 });
  }

  if (!stripeKonfiguriert()) {
    return NextResponse.json({ error: "Stripe не настроен. Обратитесь к администратору." }, { status: 503 });
  }

  let body: unknown;
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

  const parsed = Body.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Validierungsfehler" }, { status: 422 });

  let order = await orderById(parsed.data.order_id);
  if (!order) return NextResponse.json({ error: "Заказ не найден" }, { status: 404 });
  if (order.status !== "pending") {
    return NextResponse.json({ error: "Заказ уже оплачен или отменён" }, { status: 409 });
  }
  // IDOR-Schutz: Token oder Customer-Ownership
  const { darfCheckoutBearbeiten } = await import("@/lib/checkout/access");
  if (!(await darfCheckoutBearbeiten(order, { legacyToken: parsed.data.token }))) {
    return NextResponse.json({ error: "Нет доступа к заказу" }, { status: 403 });
  }

  const currency = parseCheckoutCurrency(order.waehrung);
  if (!currency) {
    return NextResponse.json(
      { error: "Bestellung besitzt eine nicht unterstützte Währung" },
      { status: 422 },
    );
  }

  if (!(await orderPaymentMethodClaimen(order.id, "stripe_card"))) {
    return NextResponse.json({ error: "Für diese Bestellung wurde bereits eine andere Zahlungsart gewählt" }, { status: 409 });
  }
  order = await orderById(order.id);
  if (!order || order.status !== "pending") {
    return NextResponse.json({ error: "Bestellung ist nicht mehr zahlbar" }, { status: 409 });
  }

  const stripe = getStripeServer();
  if (order.stripe_session_id) {
    return stripeSessionReplayResponse(order, stripe);
  }

  // Order-Items für Line-Items laden (orderById liefert sie bei einigen Code-
  // Pfaden mit, fallback: direkter DB-Query damit wir sicher sind).
  const itemsRes = await query<OrderItemRow>(
    `SELECT produkt_id, produkt_name, produkt_slug, produkt_bild_url,
            einzelpreis_cents, menge
     FROM sebo.order_items
     WHERE order_id = $1`,
    [parsed.data.order_id],
  );
  if (itemsRes.rows.length === 0) {
    return NextResponse.json({ error: "Заказ пустой" }, { status: 400 });
  }

  const baseUrl = getSiteUrl();

  try {
    const stripeSession = await stripe.checkout.sessions.create({
      mode:                 "payment",
      payment_method_types: ["card", "paypal", "sepa_debit"],
      line_items: [{
        price_data: {
          currency: currency.toLowerCase(),
          unit_amount: order.total_cents,
          product_data: {
            name: `Заказ GDT-${order.order_number}`,
            metadata: { order_id: order.id },
          },
        },
        quantity: 1,
      }],
      customer_email: order.customer_email,
      success_url:    `${baseUrl}/checkout/erfolg/${order.id}?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url:     `${baseUrl}/checkout/zahlung?order=${order.id}&canceled=true`,
      metadata: {
        order_id:    order.id,
        customer_id: order.customer_id ?? "",
      },
      payment_intent_data: {
        metadata: { order_id: order.id },
      },
      automatic_tax: { enabled: false },
      locale:        "ru",
    }, { idempotencyKey: stripeCheckoutIdempotencyKey(order.id) });

    // Session-ID nur einmal und nur auf einer weiterhin pending Order claimen.
    const claimed = await query<{ id: string }>(
      `UPDATE sebo.orders
       SET stripe_session_id = $1
       WHERE id = $2
         AND status = 'pending'
         AND stripe_session_id IS NULL
       RETURNING id`,
      [stripeSession.id, order.id],
    );
    if (claimed.rowCount !== 1) {
      const latest = await orderById(order.id);
      if (latest?.stripe_session_id) {
        return stripeSessionReplayResponse(latest, stripe);
      }
      return NextResponse.json({
        error: "Заказ изменился во время создания платёжной сессии",
      }, { status: 409 });
    }

    const initialized = await orderSetPaymentMethod(parsed.data.order_id, {
      method: "stripe_card",
      status: "pending",
      meta:   { stripe_session_id: stripeSession.id, initiated_at: new Date().toISOString() },
    });
    if (!initialized) {
      const latest = await orderById(order.id);
      if (latest?.stripe_session_id) {
        return stripeSessionReplayResponse(latest, stripe);
      }
      return NextResponse.json({ error: "Bestellung wurde während Stripe-Create abgeschlossen" }, { status: 409 });
    }

    return stripeSessionReplayResponse(
      { ...order, stripe_session_id: stripeSession.id },
      stripe,
      stripeSession,
    );
  } catch (err) {
    console.error("[API /checkout/stripe]", err);
    const msg = err instanceof Error ? err.message : "Stripe-Fehler";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

async function stripeSessionReplayResponse(
  order: Order,
  stripe: Stripe,
  knownSession?: Stripe.Checkout.Session,
): Promise<NextResponse> {
  if (!order.stripe_session_id) {
    return NextResponse.json({ error: "Stripe-Session fehlt" }, { status: 409 });
  }
  const session = knownSession
    ?? await stripe.checkout.sessions.retrieve(order.stripe_session_id);
  const decision = stripeSessionDecision(session);

  if (decision === "open") {
    return NextResponse.json({
      ok: true,
      order_id: order.id,
      checkout_url: session.url,
      replayed: !knownSession,
    });
  }
  if (decision === "expired" && order.checkout_idempotency_key) {
    const released = await orderPendingCancelnUndIdempotencyFreigeben(
      order.id,
      order.checkout_idempotency_key,
      "Stripe-Session ist bestätigt abgelaufen",
    );
    if (released) {
      return NextResponse.json({
        error: "Платёжная сессия истекла. Начните оформление заново.",
        retry_with_new_attempt: true,
      }, { status: 409 });
    }
  }
  return NextResponse.json({
    error: decision === "complete"
      ? "Платёж завершён; подтверждение обрабатывается."
      : "Платёжная сессия недоступна.",
    retry_after: 2,
  }, { status: 409 });
}
