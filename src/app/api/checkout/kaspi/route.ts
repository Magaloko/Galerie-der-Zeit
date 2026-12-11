import { NextResponse } from "next/server";
import { orderById } from "@/lib/db/orders";
import {
  orderKaspiCreateAbschliessen,
  orderKaspiCreateReservieren,
  orderKaspiProviderReferenzBindenWennRecoverbar,
  orderPaymentMethodClaimen,
  orderSetPaymentMethod,
} from "@/lib/db/order-payment";
import { createKaspiOrder, kaspiAmountFromCents, kaspiCheckoutBereitschaftPruefen } from "@/lib/payment/kaspi";
import { darfCheckoutBearbeiten } from "@/lib/checkout/access";

export const dynamic = "force-dynamic";

/* ──────────────────────────────────────────────────────────────────────────
 * POST /api/checkout/kaspi
 *
 * Client übergibt { order_id }. Server prüft Checkout-Zugriff, speichert
 * Kaspi als gewählte Zahlungsmethode, erzeugt eine Kaspi-Order und liefert
 * die paymentUrl für den Redirect in der Kaspi-App.
 * ────────────────────────────────────────────────────────────────────────── */
export async function POST(request: Request) {
  let body: { order_id?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Ungültiger JSON-Body" }, { status: 400 });
  }

  const orderId = body.order_id;
  if (!orderId) {
    return NextResponse.json({ error: "order_id fehlt" }, { status: 400 });
  }

  let order = await orderById(orderId);
  if (!order) {
    return NextResponse.json({ error: "Bestellung nicht gefunden" }, { status: 404 });
  }

  const allowed = await darfCheckoutBearbeiten(order);
  if (!allowed) {
    return NextResponse.json({ error: "Zugriff verweigert" }, { status: 403 });
  }

  if (order.status !== "pending" || order.payment_status === "paid") {
    return NextResponse.json({ error: "Bestellung bereits bezahlt" }, { status: 409 });
  }

  if (order.waehrung !== "KZT") {
    return NextResponse.json({ error: "Kaspi Pay nur für KZT verfügbar" }, { status: 400 });
  }

  let kaspiAmount: number;
  let kaspiMode: "test" | "live";
  try {
    kaspiAmount = kaspiAmountFromCents(order.total_cents);
    kaspiMode = await kaspiCheckoutBereitschaftPruefen();
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Kaspi ist nicht einsatzbereit" },
      { status: 422 },
    );
  }

  if (!(await orderPaymentMethodClaimen(order.id, "kaspi"))) {
    return NextResponse.json({ error: "Für diese Bestellung wurde bereits eine andere Zahlungsart gewählt" }, { status: 409 });
  }
  order = await orderById(order.id);
  if (!order || order.status !== "pending") {
    return NextResponse.json({ error: "Bestellung ist nicht mehr zahlbar" }, { status: 409 });
  }

  let attempt: Awaited<ReturnType<typeof orderKaspiCreateReservieren>>;
  try {
    attempt = await orderKaspiCreateReservieren(order.id);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Inkonsistenter Kaspi-Zahlungsversuch" },
      { status: 409 },
    );
  }
  if (attempt.state === "processing") {
    if (attempt.paymentUrl) {
      return NextResponse.json({ checkout_url: attempt.paymentUrl, replayed: true });
    }
    return NextResponse.json(
      { error: "Kaspi-Zahlung wird bereits erstellt oder muss beim Provider abgeglichen werden" },
      { status: 409 },
    );
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? `https://${process.env.VERCEL_URL ?? "galeriederzeit.com"}`;

  try {
    const kaspi = await createKaspiOrder({
      amount:      kaspiAmount,
      orderId:     order.id,
      description: `Galerie der Zeit Bestellung #${order.order_number}`,
      returnUrl:   `${baseUrl}/checkout/erfolg/${order.id}?kaspi=success`,
      failUrl:     `${baseUrl}/checkout/zahlung/fail?order=${order.id}`,
    });

    if (!(await orderKaspiProviderReferenzBindenWennRecoverbar(
      order.id,
      kaspi.kaspiOrderId,
      kaspi.paymentUrl,
    ))) {
      return NextResponse.json(
        { error: "Kaspi-Providerreferenz ist bereits einer anderen Bestellung zugeordnet" },
        { status: 409 },
      );
    }
    const saved = await orderSetPaymentMethod(order.id, {
      method: "kaspi",
      status: "pending",
      meta: {
        kaspi_payment_id: kaspi.kaspiOrderId,
        kaspi_payment_url: kaspi.paymentUrl,
        kaspi_mode: kaspiMode,
      },
    });
    if (!saved) {
      return NextResponse.json({ error: "Bestellung wurde während Kaspi-Create abgeschlossen" }, { status: 409 });
    }
    await orderKaspiCreateAbschliessen(order.id, kaspi.kaspiOrderId, kaspi.paymentUrl);

    return NextResponse.json({ checkout_url: kaspi.paymentUrl });
  } catch (err) {
    console.error("Kaspi checkout error:", err);
    const message = err instanceof Error ? err.message : "Kaspi-Fehler";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
