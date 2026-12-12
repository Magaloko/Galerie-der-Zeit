"use server";

import { z } from "zod";
import { withTransaction } from "@/lib/db";
import { orderById } from "@/lib/db/orders";
import {
  loyaltyPunkteEinloesen,
  loyaltyMaxEinloesbarePunkte,
  loyaltyRabattCentsFuerPunkte,
  loyaltySettingsLaden,
} from "@/lib/db/loyalty";
import { darfCheckoutBearbeiten } from "@/lib/checkout/access";
import { revalidatePath } from "next/cache";

const ApplySchema = z.object({
  order_id: z.string().uuid(),
  points:   z.coerce.number().int().min(0),
});

export type LoyaltyCheckoutState =
  | { ok: true; rabattCents: number; points: number; remaining: number; totalCents: number }
  | { ok: false; error: string };

/**
 * Wird im Checkout aufgerufen: speichert wie viele Punkte der Kunde einlösen will.
 * Punkte werden erst bei status=paid tatsächlich abgezogen (idempotent).
 */
export async function loyaltyImCheckoutAnwenden(
  _prev: LoyaltyCheckoutState | null,
  formData: FormData
): Promise<LoyaltyCheckoutState> {
  const parsed = ApplySchema.safeParse({
    order_id: formData.get("order_id"),
    points:   formData.get("points"),
  });
  if (!parsed.success) {
    return { ok: false, error: "Invalid input" };
  }

  const { order_id, points } = parsed.data;

  const order = await orderById(order_id);
  if (!order || order.status !== "pending") {
    return { ok: false, error: "Order is not available" };
  }

  // IDOR-Schutz
  if (!(await darfCheckoutBearbeiten(order))) {
    return { ok: false, error: "Access denied" };
  }

  if (!order.customer_id) {
    return { ok: false, error: "Guest orders cannot redeem loyalty points" };
  }

  const settings = await loyaltySettingsLaden();

  if (points > 0 && points < settings.min_points_redeem) {
    return { ok: false, error: `Minimum ${settings.min_points_redeem} points required` };
  }

  // Loyalty-Rabatt und Provider-Claim konkurrieren auf derselben Order-Zeile.
  // Sobald eine Zahlungsart geclaimt ist, darf sich der Providerbetrag nicht
  // mehr ändern. Ein erneuter Loyalty-Aufruf ersetzt den bisherigen Rabatt.
  const result = await withTransaction(async client => {
    // Serialize allocations and consumption for this customer. Count paid but
    // not yet redeemed orders too: their finalizer may still be retrying.
    const customer = (await client.query<{ loyalty_points: number }>(
      `SELECT loyalty_points FROM sebo.customers WHERE id = $1 FOR UPDATE`, [order.customer_id],
    )).rows[0];
    if (!customer) return { ok: false, error: "Customer not found" } as const;
    const current = (await client.query<{ subtotal_cents: number }>(
      `SELECT subtotal_cents FROM sebo.orders WHERE id = $1 AND customer_id = $2
       AND status = 'pending' AND payment_method IS NULL FOR UPDATE`, [order_id, order.customer_id],
    )).rows[0];
    if (!current) return { ok: false, error: "Payment method already selected; discount can no longer be changed" } as const;
    const reserved = (await client.query<{ points: number }>(
      `SELECT COALESCE(SUM(pending_loyalty_points), 0)::integer AS points FROM sebo.orders
       WHERE customer_id = $1 AND id <> $2 AND status NOT IN ('cancelled', 'refunded')
         AND loyalty_points_redeemed = 0`, [order.customer_id, order_id],
    )).rows[0].points;
    const available = Math.max(0, customer.loyalty_points - reserved);
    if (points > available) return { ok: false, error: "Insufficient available points" } as const;
    const applyPoints = Math.min(points, loyaltyMaxEinloesbarePunkte(current.subtotal_cents, available, settings));
    if (applyPoints > 0 && applyPoints < settings.min_points_redeem) return { ok: false, error: "Insufficient redeemable points" } as const;
    const rabattCents = loyaltyRabattCentsFuerPunkte(applyPoints, settings);
    const updated = await client.query<{ total_cents: number }>(
    `UPDATE sebo.orders
     SET pending_loyalty_points = $1,
         total_cents = GREATEST(0, total_cents + COALESCE(loyalty_discount_cents, 0) - $2),
         rabatt_cents = GREATEST(0, rabatt_cents - COALESCE(loyalty_discount_cents, 0) + $2),
         loyalty_discount_cents = $2,
         aktualisiert_am = now()
     WHERE id = $3
       AND status = 'pending'
       AND payment_method IS NULL
     RETURNING total_cents`,
    [applyPoints, rabattCents, order_id],
    );
    if (updated.rowCount !== 1) return { ok: false, error: "Order is no longer available" } as const;
    return {
    ok: true,
    rabattCents,
    points: applyPoints,
    remaining: available - applyPoints,
    totalCents: updated.rows[0].total_cents,
    } as const;
  });
  if (result.ok) revalidatePath(`/checkout/zahlung`);
  return result;
}

/**
 * Wird nach erfolgreicher Bezahlung aus Zahlungs-Webhooks / Erfolgs-Page
 * aufgerufen: bucht Punkte tatsächlich vom Kundenkonto ab.
 */
export async function loyaltyNachBezahlungEinloesen(orderId: string): Promise<void> {
  const order = await orderById(orderId);
  if (!order || order.status !== "paid") return;
  if (!order.customer_id || order.pending_loyalty_points === 0) return;

  await loyaltyPunkteEinloesen({
    customerId: order.customer_id,
    orderId,
    points: order.pending_loyalty_points ?? 0,
    rabattCents: order.loyalty_discount_cents ?? 0,
    description: `Redeemed at checkout for order ${orderId.slice(0, 8)}`,
  });
}
