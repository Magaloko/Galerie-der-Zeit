import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { orderById } from "@/lib/db/orders";
import { orderPaymentMethodClaimen, orderSetPaymentMethod } from "@/lib/db/order-payment";
import { generatePaymentReference } from "@/lib/payment/methods";

export const dynamic = "force-dynamic";

/* ──────────────────────────────────────────────────────────────────────────
 * POST /api/checkout/bank-transfer
 *
 * Customer hat im Method-Picker „Banküberweisung" gewählt.
 * Body: { order_id }
 *
 * Schritte:
 *   1. Order laden, prüfen ob 'pending' + 'unpaid'
 *   2. payment_reference generieren (GDT-XXXX, gleich Bestellnummer)
 *   3. payment_method='bank_transfer', payment_status='pending'
 *   4. Response: order_id + reference → Client redirected nach
 *      /checkout/erfolg/<id>?method=bank → zeigt Bank-Daten + Reference
 *
 * Versand erst nach Admin-Bestätigung („Bank-Transfer empfangen"-Button
 * im Admin → setOrderPaymentStatus(paid)).
 * ────────────────────────────────────────────────────────────────────────── */

const Body = z.object({ order_id: z.string().uuid(), token: z.string().nullable().optional() });

export async function POST(req: NextRequest) {
  // Schaufenster-Modus: keine Zahlungs-Methode mehr auf Orders setzen (fail-closed).
  const { kaufenGesperrt } = await import("@/lib/db/feature-flags");
  if (await kaufenGesperrt()) {
    return NextResponse.json({ error: "Оплата временно недоступна." }, { status: 403 });
  }

  let body: unknown;
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

  const parsed = Body.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Validierungsfehler" }, { status: 422 });

  const order = await orderById(parsed.data.order_id);
  if (!order) return NextResponse.json({ error: "Bestellung nicht gefunden" }, { status: 404 });
  if (order.status !== "pending") {
    return NextResponse.json({ error: "Bestellung ist nicht mehr zahlbar" }, { status: 409 });
  }
  const { darfCheckoutBearbeiten } = await import("@/lib/checkout/access");
  if (!(await darfCheckoutBearbeiten(order, { legacyToken: parsed.data.token }))) {
    return NextResponse.json({ error: "Нет доступа к заказу" }, { status: 403 });
  }

  if (!(await orderPaymentMethodClaimen(order.id, "bank_transfer"))) {
    return NextResponse.json({ error: "Für diese Bestellung wurde bereits eine andere Zahlungsart gewählt" }, { status: 409 });
  }

  const reference = generatePaymentReference(order.order_number);
  await orderSetPaymentMethod(parsed.data.order_id, {
    method: "bank_transfer",
    status: "pending",
    payment_reference: reference,
    meta: { initiated_at: new Date().toISOString() },
  });

  // Bestellung soll im Admin sichtbar als "wartet auf Bank-Transfer" sein.
  // Zusätzlich Reference setzen erlaubt späteres CSV-Import-Matching aus
  // dem Bank-Auszug.
  await query(`UPDATE sebo.orders SET kunden_notiz = COALESCE(kunden_notiz || E'\n', '') || $1 WHERE id = $2`,
    [`Bank-Transfer ausgewählt am ${new Date().toISOString()}`, parsed.data.order_id]);

  return NextResponse.json({
    ok:           true,
    order_id:     parsed.data.order_id,
    reference,
    redirect_to:  `/checkout/zahlung/bank?order=${parsed.data.order_id}`,
  });
}
