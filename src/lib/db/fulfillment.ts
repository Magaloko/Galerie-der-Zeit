import { query, withTransaction } from "./index";
import type { ShipmentCarrier } from "@/lib/shipping/types";
import { paymentProviderRecordErstellen } from "./order-payment";

export interface FulfillmentRow {
  id: string;
  order_id: string;
  status: "pending" | "fulfilled" | "shipped" | "cancelled";
  provider: string;
  tracking_nummer: string | null;
  tracking_url: string | null;
  shipping_option_id: string | null;
  delivery_profile_id: string | null;
  shipping_option_name: string | null;
  delivery_profile_name: string | null;
  service_level: string | null;
  shipped_at: string | null;
  fulfilled_at: string;
  erstellt_am: string;
  item_count: number;
  total_quantity: number;
}

export interface ReturnRequestRow {
  id: string;
  order_id: string;
  status: "requested" | "approved" | "received" | "refunded" | "rejected" | "cancelled";
  reason: string | null;
  refund_cents: number;
  restock: boolean;
  received_at: string | null;
  refunded_at: string | null;
  restocked_at: string | null;
  erstellt_am: string;
  item_count: number;
  total_quantity: number;
  refunded_cents: number;
  restocked_quantity: number;
}

export interface ExchangeRequestRow {
  id: string;
  order_id: string;
  status: "requested" | "approved" | "shipped" | "completed" | "rejected" | "cancelled";
  reason: string | null;
  requested_replacement: string | null;
  tracking_nummer: string | null;
  tracking_url: string | null;
  approved_at: string | null;
  shipped_at: string | null;
  completed_at: string | null;
  erstellt_am: string;
}

export interface ClaimRequestRow {
  id: string;
  order_id: string;
  status: "open" | "reviewing" | "accepted" | "rejected" | "closed";
  claim_type: string;
  description: string | null;
  resolution: string | null;
  compensation_cents: number;
  accepted_at: string | null;
  closed_at: string | null;
  erstellt_am: string;
}

export interface OrderFulfillmentSummary {
  fulfillments: FulfillmentRow[];
  returns: ReturnRequestRow[];
  exchanges: ExchangeRequestRow[];
  claims: ClaimRequestRow[];
  active_reservations: number;
  active_reserved_quantity: number;
}

export async function orderFulfillmentSummary(orderId: string): Promise<OrderFulfillmentSummary> {
  const [fulfillments, returns, exchanges, claims, reservations] = await Promise.all([
    query<FulfillmentRow>(
      `SELECT f.id, f.order_id, f.status, f.provider, f.tracking_nummer, f.tracking_url,
              f.shipping_option_id, f.delivery_profile_id, f.service_level,
              so.name AS shipping_option_name, dp.name AS delivery_profile_name,
              f.shipped_at::text, f.fulfilled_at::text, f.erstellt_am::text,
              COUNT(fi.id)::int AS item_count,
              COALESCE(SUM(fi.quantity), 0)::int AS total_quantity
       FROM sebo.fulfillments f
       LEFT JOIN sebo.fulfillment_items fi ON fi.fulfillment_id = f.id
       LEFT JOIN sebo.shipping_options so ON so.id = f.shipping_option_id
       LEFT JOIN sebo.delivery_profiles dp ON dp.id = f.delivery_profile_id
       WHERE f.order_id = $1
       GROUP BY f.id, so.name, dp.name
       ORDER BY f.erstellt_am DESC`,
      [orderId],
    ),
    query<ReturnRequestRow>(
      `SELECT rr.id, rr.order_id, rr.status, rr.reason, rr.refund_cents, rr.restock,
              rr.received_at::text, rr.refunded_at::text, rr.restocked_at::text, rr.erstellt_am::text,
              COALESCE((SELECT COUNT(*)::int FROM sebo.return_request_items ri WHERE ri.return_request_id = rr.id), 0)::int AS item_count,
              COALESCE((SELECT SUM(quantity)::int FROM sebo.return_request_items ri WHERE ri.return_request_id = rr.id), 0)::int AS total_quantity,
              COALESCE((SELECT SUM(amount_cents)::int FROM sebo.refund_records rf WHERE rf.return_request_id = rr.id AND rf.status = 'succeeded'), 0)::int AS refunded_cents,
              COALESCE((SELECT SUM(total_quantity)::int FROM sebo.restock_records rs WHERE rs.return_request_id = rr.id AND rs.status = 'completed'), 0)::int AS restocked_quantity
       FROM sebo.return_requests rr
       WHERE rr.order_id = $1
       ORDER BY rr.erstellt_am DESC`,
      [orderId],
    ),
    query<ExchangeRequestRow>(
      `SELECT id, order_id, status, reason, requested_replacement, tracking_nummer, tracking_url,
              approved_at::text, shipped_at::text, completed_at::text, erstellt_am::text
       FROM sebo.exchange_requests
       WHERE order_id = $1
       ORDER BY erstellt_am DESC`,
      [orderId],
    ),
    query<ClaimRequestRow>(
      `SELECT id, order_id, status, claim_type, description, resolution, compensation_cents,
              accepted_at::text, closed_at::text, erstellt_am::text
       FROM sebo.claim_requests
       WHERE order_id = $1
       ORDER BY erstellt_am DESC`,
      [orderId],
    ),
    query<{ active_reservations: number; active_reserved_quantity: number }>(
      `SELECT COUNT(*)::int AS active_reservations,
              COALESCE(SUM(quantity), 0)::int AS active_reserved_quantity
       FROM sebo.inventory_reservations
       WHERE order_id = $1 AND status = 'active'`,
      [orderId],
    ),
  ]);

  return {
    fulfillments: fulfillments.rows,
    returns: returns.rows,
    exchanges: exchanges.rows,
    claims: claims.rows,
    active_reservations: reservations.rows[0]?.active_reservations ?? 0,
    active_reserved_quantity: reservations.rows[0]?.active_reserved_quantity ?? 0,
  };
}

export async function fulfillmentErzeugen(input: {
  orderId: string;
  provider?: string | null;
  trackingNummer?: string | null;
  trackingUrl?: string | null;
  carrier?: ShipmentCarrier;
  actorId?: string | null;
  actorEmail?: string | null;
}): Promise<string> {
  let shippingEventId: string | undefined;
  const createdId = await withTransaction(async (client) => {
    const orderRes = await client.query<{
      id: string;
      status: string;
      shipping_option_id: string | null;
      shipping_provider: string | null;
      delivery_profile_id: string | null;
      service_level: string | null;
    }>(
      `SELECT o.id, o.status, o.shipping_option_id,
              so.fulfillment_provider AS shipping_provider,
              so.delivery_profile_id,
              so.service_level
       FROM sebo.orders o
       LEFT JOIN sebo.shipping_options so ON so.id = o.shipping_option_id
       WHERE o.id = $1 FOR UPDATE OF o`,
      [input.orderId],
    );
    const order = orderRes.rows[0];
    if (!order) throw new Error("Order nicht gefunden");
    if (order.status === "cancelled" || order.status === "refunded") {
      throw new Error("Stornierte/refundierte Orders können nicht erfüllt werden");
    }

    const reservations = await client.query<{
      id: string;
      order_item_id: string | null;
      produkt_id: string | null;
      variant_id: string | null;
      location_id: string;
      quantity: number;
    }>(
      `SELECT id, order_item_id, produkt_id, variant_id, location_id, quantity
       FROM sebo.inventory_reservations
       WHERE order_id = $1 AND status = 'active'
       ORDER BY erstellt_am
       FOR UPDATE`,
      [input.orderId],
    );
    if (reservations.rows.length === 0) {
      throw new Error("Keine aktiven Inventory-Reservierungen für Fulfillment gefunden");
    }

    const provider = (input.provider || order.shipping_provider || "manual").trim() || "manual";
    const fulfillmentRes = await client.query<{ id: string }>(
      `INSERT INTO sebo.fulfillments
         (order_id, status, provider, tracking_nummer, tracking_url, shipped_at,
          shipping_option_id, delivery_profile_id, service_level, metadata, erstellt_von)
       VALUES ($1, 'fulfilled', $2, $3::text, $4, CASE WHEN $3::text IS NOT NULL THEN now() END, $5, $6, $7, $8::jsonb, $9)
       RETURNING id`,
      [
        input.orderId,
        provider,
        input.trackingNummer?.trim() || null,
        input.trackingUrl?.trim() || null,
        order.shipping_option_id,
        order.delivery_profile_id,
        order.service_level,
        JSON.stringify({ source: "admin", medusa_concept: "fulfillment", provider_source: input.provider ? "admin" : "shipping_option" }),
        input.actorId ?? null,
      ],
    );
    const fulfillmentId = fulfillmentRes.rows[0].id;

    for (const reservation of reservations.rows) {
      await client.query(
        `INSERT INTO sebo.fulfillment_items
           (fulfillment_id, order_item_id, inventory_reservation_id, produkt_id, variant_id, quantity, metadata)
         VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)`,
        [
          fulfillmentId,
          reservation.order_item_id,
          reservation.id,
          reservation.produkt_id,
          reservation.variant_id,
          reservation.quantity,
          JSON.stringify({ source: "inventory_reservation" }),
        ],
      );

      if (reservation.produkt_id) {
        await client.query(
          `UPDATE sebo.inventory_levels
           SET stocked_quantity = GREATEST(stocked_quantity - $1, 0),
               reserved_quantity = GREATEST(reserved_quantity - $1, 0),
               aktualisiert_am = now()
           WHERE produkt_id = $2 AND location_id = $3`,
          [reservation.quantity, reservation.produkt_id, reservation.location_id],
        );
      }

      await client.query(
        `UPDATE sebo.inventory_reservations
         SET status = 'fulfilled', aktualisiert_am = now(), metadata = metadata || $2::jsonb
         WHERE id = $1`,
        [reservation.id, JSON.stringify({ fulfillment_id: fulfillmentId })],
      );
    }

    if (input.trackingNummer?.trim()) {
      const { recordOrderShipmentInTransaction } = await import("./shipping");
      const carrier = input.carrier ?? (['austrian_post', 'post_at'].includes(provider) ? 'austrian_post' : 'other');
      const shipping = await recordOrderShipmentInTransaction(client, {
        orderId: input.orderId, carrier,
        trackingNumber: input.trackingNummer,
        trackingUrl: input.trackingUrl,
        actorId: input.actorId,
        actorEmail: input.actorEmail,
      });
      shippingEventId = shipping.eventId;
      await client.query(
        `UPDATE sebo.fulfillments f SET tracking_nummer=o.tracking_nummer,
         tracking_url=o.tracking_url,shipped_at=COALESCE(f.shipped_at,o.versendet_am)
         FROM sebo.orders o WHERE f.id=$1 AND o.id=f.order_id`, [fulfillmentId],
      );
    }

    if (!shippingEventId) await client.query(
      `UPDATE sebo.orders
       SET status = CASE WHEN status = 'completed' THEN status ELSE 'fulfilled' END,
           tracking_nummer = COALESCE($2, tracking_nummer),
           tracking_url = COALESCE($3, tracking_url),
           versendet_am = COALESCE(versendet_am, now()),
           aktualisiert_am = now()
       WHERE id = $1`,
      [input.orderId, input.trackingNummer?.trim() || null, input.trackingUrl?.trim() || null],
    );

    return fulfillmentId;
  });
  if (shippingEventId) {
    const { dispatchShippingNotificationSafely } = await import("@/lib/shipping/service");
    await dispatchShippingNotificationSafely(shippingEventId);
  }
  return createdId;
}

export async function returnRequestErzeugen(input: {
  orderId: string;
  items?: Array<{ orderItemId: string; quantity: number }>;
  reason?: string | null;
  refundCents?: number;
  restock?: boolean;
  actorId?: string | null;
}): Promise<string> {
  return withTransaction(async (client) => {
    const orderRes = await client.query<{ id: string; status: string; total_cents: number }>(
      `SELECT id, status, total_cents FROM sebo.orders WHERE id = $1 FOR UPDATE`,
      [input.orderId],
    );
    const order = orderRes.rows[0];
    if (!order) throw new Error("Order nicht gefunden");
    if (!["paid", "fulfilled", "completed", "refunded"].includes(order.status)) {
      throw new Error(`Order im Status ${order.status} ist nicht returnfähig`);
    }

    const items = await client.query<{
      id: string;
      produkt_id: string | null;
      variant_id: string | null;
      menge: number;
      zeile_total_cents: number;
      claimed_quantity: number;
      claimed_refund_cents: number;
    }>(
      `SELECT oi.id, oi.produkt_id, oi.variant_id, oi.menge, oi.zeile_total_cents,
              COALESCE(SUM(ri.quantity) FILTER (
                WHERE rr.status NOT IN ('rejected','cancelled')
              ), 0)::int AS claimed_quantity,
              COALESCE(SUM(ri.refund_cents) FILTER (
                WHERE rr.status NOT IN ('rejected','cancelled')
              ), 0)::int AS claimed_refund_cents
       FROM sebo.order_items oi
       LEFT JOIN sebo.return_request_items ri ON ri.order_item_id = oi.id
       LEFT JOIN sebo.return_requests rr ON rr.id = ri.return_request_id
       WHERE oi.order_id = $1
       GROUP BY oi.id
       ORDER BY oi.erstellt_am`,
      [input.orderId],
    );

    const requestedItems = new Map<string, number>();
    if (input.items) {
      for (const requested of input.items) {
        if (!requested.orderItemId || !Number.isInteger(requested.quantity) || requested.quantity <= 0) {
          throw new Error("Return-Menge muss eine positive ganze Zahl sein");
        }
        if (requestedItems.has(requested.orderItemId)) {
          throw new Error("Order-Item darf pro Return nur einmal angegeben werden");
        }
        requestedItems.set(requested.orderItemId, requested.quantity);
      }
      if (requestedItems.size === 0) throw new Error("Mindestens eine Return-Position auswählen");
    }

    const knownItemIds = new Set(items.rows.map((item) => item.id));
    for (const orderItemId of requestedItems.keys()) {
      if (!knownItemIds.has(orderItemId)) throw new Error("Return-Position gehört nicht zur Order");
    }

    const availableItems = items.rows.flatMap((item) => {
      const remainingQuantity = item.menge - item.claimed_quantity;
      const quantity = input.items ? (requestedItems.get(item.id) ?? 0) : remainingQuantity;
      if (quantity <= 0) return [];
      if (quantity > remainingQuantity) {
        throw new Error(`Return-Menge überschreitet Restmenge für Order-Item ${item.id}`);
      }
      const remainingRefund = Math.max(0, item.zeile_total_cents - item.claimed_refund_cents);
      const refundCents = quantity === remainingQuantity
        ? remainingRefund
        : Math.min(remainingRefund, Math.floor((item.zeile_total_cents * quantity) / item.menge));
      return [{
        ...item,
        quantity,
        refundCents,
      }];
    });
    if (availableItems.length === 0) {
      throw new Error("Keine returnfähige Restmenge vorhanden");
    }

    const entitlementCents = availableItems.reduce((sum, item) => sum + item.refundCents, 0);
    const rawRefundPlan = input.refundCents ?? 0;
    if (!Number.isFinite(rawRefundPlan) || rawRefundPlan < 0) {
      throw new Error("Refund-Plan muss eine nichtnegative Zahl sein");
    }
    const refundPlan = Math.round(rawRefundPlan);
    if (refundPlan > entitlementCents || refundPlan > order.total_cents) {
      throw new Error("Refund-Plan überschreitet den verfügbaren Return-Warenwert");
    }

    const returnRes = await client.query<{ id: string }>(
      `INSERT INTO sebo.return_requests
         (order_id, status, reason, refund_cents, restock, metadata, erstellt_von)
       VALUES ($1, 'requested', $2, $3, $4, $5::jsonb, $6)
       RETURNING id`,
      [
        input.orderId,
        input.reason?.trim() || null,
        refundPlan,
        input.restock ?? false,
        JSON.stringify({ source: "admin", medusa_concept: "return_request" }),
        input.actorId ?? null,
      ],
    );
    const returnId = returnRes.rows[0].id;

    for (const item of availableItems) {
      await client.query(
        `INSERT INTO sebo.return_request_items
           (return_request_id, order_item_id, produkt_id, variant_id, quantity, refund_cents, metadata)
         VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)`,
        [
          returnId,
          item.id,
          item.produkt_id,
          item.variant_id,
          item.quantity,
          item.refundCents,
          JSON.stringify({ source: "order_item_remaining_quantity" }),
        ],
      );
    }

    return returnId;
  });
}

export async function returnRequestStatusSetzen(input: {
  returnId: string;
  status: "rejected" | "cancelled";
}): Promise<{ orderId: string }> {
  return withTransaction(async (client) => {
    const result = await client.query<{ order_id: string; status: string }>(
      `SELECT order_id, status FROM sebo.return_requests WHERE id = $1 FOR UPDATE`,
      [input.returnId],
    );
    const current = result.rows[0];
    if (!current) throw new Error("Return Request nicht gefunden");
    if (current.status === input.status) return { orderId: current.order_id };
    if (current.status !== "requested" && current.status !== "approved") {
      throw new Error(`Return Request im Status ${current.status} kann nicht ${input.status} werden`);
    }
    await client.query(
      `UPDATE sebo.return_requests SET status = $2, aktualisiert_am = now() WHERE id = $1`,
      [input.returnId, input.status],
    );
    return { orderId: current.order_id };
  });
}

export async function returnRequestEmpfangen(input: {
  returnId: string;
  restock?: boolean;
  actorId?: string | null;
}): Promise<{ orderId: string; restockedQuantity: number }> {
  return withTransaction(async (client) => {
    const retRes = await client.query<{ id: string; order_id: string; status: string; reason: string | null }>(
      `SELECT id, order_id, status, reason FROM sebo.return_requests WHERE id = $1 FOR UPDATE`,
      [input.returnId],
    );
    const ret = retRes.rows[0];
    if (!ret) throw new Error("Return Request nicht gefunden");
    if (ret.status === "cancelled" || ret.status === "rejected") {
      throw new Error("Return Request kann in diesem Status nicht empfangen werden");
    }

    await client.query(
      `UPDATE sebo.return_requests
       SET status = CASE WHEN status = 'refunded' THEN status ELSE 'received' END,
           received_at = COALESCE(received_at, now()), aktualisiert_am = now()
       WHERE id = $1`,
      [input.returnId],
    );

    let restockedQuantity = 0;
    if (input.restock) {
      const existing = await client.query<{ id: string }>(
        `SELECT id FROM sebo.restock_records WHERE return_request_id = $1 AND status = 'completed' LIMIT 1`,
        [input.returnId],
      );
      if (existing.rows[0]) throw new Error("Return wurde bereits restocked");

      const items = await client.query<{
        order_item_id: string | null;
        produkt_id: string | null;
        variant_id: string | null;
        quantity: number;
        location_id: string | null;
      }>(
        `SELECT ri.order_item_id, ri.produkt_id, ri.variant_id, ri.quantity,
                COALESCE(ir.location_id, (SELECT id FROM sebo.stock_locations WHERE aktiv = true ORDER BY is_default DESC, erstellt_am ASC LIMIT 1)) AS location_id
         FROM sebo.return_request_items ri
         LEFT JOIN sebo.fulfillment_items fi ON fi.order_item_id = ri.order_item_id
         LEFT JOIN sebo.inventory_reservations ir ON ir.id = fi.inventory_reservation_id
         WHERE ri.return_request_id = $1
         ORDER BY ri.erstellt_am`,
        [input.returnId],
      );

      let locationId: string | null = null;
      for (const item of items.rows) {
        if (!item.produkt_id || !item.location_id) continue;
        locationId = locationId ?? item.location_id;
        restockedQuantity += item.quantity;
        await client.query(
          `INSERT INTO sebo.inventory_levels (produkt_id, location_id, stocked_quantity, reserved_quantity)
           VALUES ($1,$2,$3,0)
           ON CONFLICT (produkt_id, location_id)
           DO UPDATE SET stocked_quantity = sebo.inventory_levels.stocked_quantity + EXCLUDED.stocked_quantity,
                         aktualisiert_am = now()`,
          [item.produkt_id, item.location_id, item.quantity],
        );
        await client.query(`UPDATE sebo.produkte SET lagerbestand = lagerbestand + $1 WHERE id = $2`, [item.quantity, item.produkt_id]);
        if (item.variant_id) {
          await client.query(
            `UPDATE sebo.product_variants
             SET inventory_quantity = CASE WHEN manage_inventory = true THEN inventory_quantity + $1 ELSE inventory_quantity END,
                 aktualisiert_am = now()
             WHERE id = $2`,
            [item.quantity, item.variant_id],
          );
        }
        await client.query(
          `INSERT INTO sebo.stock_movements (produkt_id, typ, menge_delta, order_id, notiz)
           VALUES ($1, 'restock', $2, $3, $4)`,
          [item.produkt_id, item.quantity, ret.order_id, `Return Restock ${input.returnId}`],
        );
      }

      await client.query(
        `INSERT INTO sebo.restock_records
           (order_id, return_request_id, status, location_id, total_quantity, reason, metadata, erstellt_von)
         VALUES ($1,$2,'completed',$3,$4,$5,$6::jsonb,$7)`,
        [ret.order_id, input.returnId, locationId, restockedQuantity, ret.reason, JSON.stringify({ source: "admin" }), input.actorId ?? null],
      );
      await client.query(
        `UPDATE sebo.return_requests SET restock = true, restocked_at = COALESCE(restocked_at, now()), aktualisiert_am = now() WHERE id = $1`,
        [input.returnId],
      );
    }

    return { orderId: ret.order_id, restockedQuantity };
  });
}

export async function refundRecordErzeugen(input: {
  returnId: string;
  amountCents: number;
  idempotencyKey: string;
  provider?: string | null;
  providerReference?: string | null;
  reason?: string | null;
  actorId?: string | null;
}): Promise<{ orderId: string; refundId: string }> {
  const result = await withTransaction(async (client) => {
    const retRes = await client.query<{ id: string; order_id: string; status: string; refund_cents: number }>(
      `SELECT id, order_id, status, refund_cents FROM sebo.return_requests WHERE id = $1 FOR UPDATE`,
      [input.returnId],
    );
    const ret = retRes.rows[0];
    if (!ret) throw new Error("Return Request nicht gefunden");
    if (ret.status === "cancelled" || ret.status === "rejected") {
      throw new Error("Return Request kann nicht refundiert werden");
    }
    if (ret.status !== "received" && ret.status !== "refunded") {
      throw new Error("Refund ist erst nach Wareneingang zulässig");
    }

    const orderRes = await client.query<{
      waehrung: string;
      total_cents: number;
      status: string;
      payment_status: string;
    }>(
      `SELECT waehrung, total_cents, status, payment_status
       FROM sebo.orders WHERE id = $1 FOR UPDATE`,
      [ret.order_id],
    );
    const order = orderRes.rows[0];
    if (!order) throw new Error("Order nicht gefunden");

    const amount = Math.round(input.amountCents);
    if (!Number.isFinite(input.amountCents) || amount <= 0) {
      throw new Error("Refund-Betrag muss größer als 0 sein");
    }
    const provider = input.provider?.trim() || "manual";
    const providerReference = input.providerReference?.trim() || null;
    const idempotencyKey = input.idempotencyKey?.trim();
    if (!idempotencyKey || idempotencyKey.length > 180) {
      throw new Error("Refund benötigt einen gültigen Idempotency-Key");
    }

    const operationReplay = await client.query<{
      id: string;
      order_id: string;
      amount_cents: number;
      waehrung: string;
      provider: string;
      provider_reference: string | null;
    }>(
      `SELECT id, order_id, amount_cents, waehrung, provider, provider_reference
       FROM sebo.refund_records
       WHERE return_request_id = $1 AND idempotency_key = $2 AND status = 'succeeded'
       LIMIT 1`,
      [input.returnId, idempotencyKey],
    );
    if (operationReplay.rows[0]) {
      const existing = operationReplay.rows[0];
      if (
        existing.amount_cents !== amount
        || existing.provider !== provider
        || existing.provider_reference !== providerReference
      ) {
        throw new Error("Refund-Idempotency-Key wurde bereits mit abweichenden Daten verwendet");
      }
      return {
        orderId: existing.order_id,
        refundId: existing.id,
        amountCents: existing.amount_cents,
        waehrung: existing.waehrung,
        provider: existing.provider,
        providerReference: existing.provider_reference,
      };
    }

    if (providerReference) {
      await client.query(
        `SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`,
        [`refund-provider:${provider.toLowerCase()}:${providerReference}`],
      );
      const existing = await client.query<{
        id: string;
        order_id: string;
        return_request_id: string | null;
        amount_cents: number;
        waehrung: string;
      }>(
        `SELECT id, order_id, return_request_id, amount_cents, waehrung
         FROM sebo.refund_records
         WHERE lower(btrim(provider)) = lower(btrim($1))
           AND btrim(provider_reference) = btrim($2)
           AND status = 'succeeded'
         ORDER BY erstellt_am ASC
         LIMIT 1`,
        [provider, providerReference],
      );
      if (existing.rows[0]) {
        if (
          existing.rows[0].order_id !== ret.order_id
          || existing.rows[0].return_request_id !== input.returnId
          || existing.rows[0].amount_cents !== amount
        ) {
          throw new Error("Refund-Provider-Referenz wurde bereits mit abweichenden Daten verwendet");
        }
        return {
          orderId: ret.order_id,
          refundId: existing.rows[0].id,
          amountCents: existing.rows[0].amount_cents,
          waehrung: existing.rows[0].waehrung,
          provider,
          providerReference,
        };
      }
    }

    const budgetRes = await client.query<{
      entitlement_cents: number;
      return_refunded_cents: number;
      order_refunded_cents: number;
    }>(
      `SELECT
         COALESCE((SELECT SUM(refund_cents)::int FROM sebo.return_request_items WHERE return_request_id = $1), 0)::int AS entitlement_cents,
         COALESCE((SELECT SUM(amount_cents)::int FROM sebo.refund_records WHERE return_request_id = $1 AND status = 'succeeded'), 0)::int AS return_refunded_cents,
         COALESCE((SELECT SUM(amount_cents)::int FROM sebo.refund_records WHERE order_id = $2 AND status = 'succeeded'), 0)::int AS order_refunded_cents`,
      [input.returnId, ret.order_id],
    );
    const budget = budgetRes.rows[0];
    if (
      (order.status === "refunded" || order.payment_status === "refunded")
      && budget.order_refunded_cents < order.total_cents
    ) {
      throw new Error("Order ist terminal refundiert, aber das Refund-Ledger ist unvollständig");
    }
    const returnCap = ret.refund_cents > 0
      ? Math.min(ret.refund_cents, budget.entitlement_cents)
      : budget.entitlement_cents;
    const returnRemaining = returnCap - budget.return_refunded_cents;
    const orderRemaining = order.total_cents - budget.order_refunded_cents;
    if (amount > returnRemaining || amount > orderRemaining) {
      throw new Error("Refund-Betrag überschreitet das verfügbare Return-/Order-Budget");
    }

    const refundRes = await client.query<{ id: string }>(
      `INSERT INTO sebo.refund_records
         (order_id, return_request_id, status, provider, amount_cents, waehrung, provider_reference, reason, metadata, erstellt_von, idempotency_key)
       VALUES ($1,$2,'succeeded',$3,$4,$5,$6,$7,$8::jsonb,$9,$10)
       RETURNING id`,
      [
        ret.order_id,
        input.returnId,
        provider,
        amount,
        order.waehrung || "KZT",
        providerReference,
        input.reason?.trim() || null,
        JSON.stringify({ source: "admin", provider_action: "manual_record_only" }),
        input.actorId ?? null,
        idempotencyKey,
      ],
    );

    const returnTotal = budget.return_refunded_cents + amount;
    const orderTotal = budget.order_refunded_cents + amount;
    const returnComplete = returnTotal >= returnCap;
    const orderComplete = orderTotal >= order.total_cents;

    await client.query(
      `UPDATE sebo.return_requests
       SET status = CASE WHEN $2 THEN 'refunded' ELSE 'received' END,
           refunded_at = CASE WHEN $2 THEN COALESCE(refunded_at, now()) ELSE NULL END,
           refund_cents = CASE WHEN refund_cents = 0 THEN $3 ELSE refund_cents END,
           aktualisiert_am = now()
       WHERE id = $1`,
      [input.returnId, returnComplete, returnCap],
    );

    await client.query(
      `UPDATE sebo.orders
       SET status = CASE WHEN $2 THEN 'refunded' ELSE status END,
           payment_status = CASE WHEN $2 THEN 'refunded' ELSE 'partial' END,
           payment_meta = payment_meta || $3::jsonb,
           aktualisiert_am = now()
       WHERE id = $1`,
      [
        ret.order_id,
        orderComplete,
        JSON.stringify({
          last_refund_id: refundRes.rows[0].id,
          last_refund_cents: amount,
          refunded_total_cents: orderTotal,
        }),
      ],
    );

    return {
      orderId: ret.order_id,
      refundId: refundRes.rows[0].id,
      amountCents: amount,
      waehrung: order.waehrung || "KZT",
      provider,
      providerReference,
    };
  });

  await paymentProviderRecordErstellen({
    orderId: result.orderId,
    refundRecordId: result.refundId,
    provider: result.provider,
    paymentMethod: result.provider,
    eventType: "refund_recorded",
    direction: "refund",
    status: "recorded",
    amountCents: result.amountCents,
    waehrung: result.waehrung,
    providerReference: result.providerReference,
    idempotencyKey: `refund:${result.refundId}`,
    metadata: { source: "refundRecordErzeugen", return_id: input.returnId, provider_action: "manual_record_only" },
    actorId: input.actorId ?? null,
  });

  return { orderId: result.orderId, refundId: result.refundId };
}

export async function exchangeRequestErzeugen(input: {
  orderId: string;
  reason?: string | null;
  requestedReplacement?: string | null;
  actorId?: string | null;
}): Promise<string> {
  return withTransaction(async (client) => {
    const order = await client.query<{ id: string; status: string }>(
      `SELECT id, status FROM sebo.orders WHERE id = $1 FOR UPDATE`,
      [input.orderId],
    );
    if (!order.rows[0]) throw new Error("Order nicht gefunden");
    if (order.rows[0].status === "cancelled" || order.rows[0].status === "refunded") {
      throw new Error("Für stornierte/refundierte Orders bitte keinen Exchange erfassen");
    }

    const res = await client.query<{ id: string }>(
      `INSERT INTO sebo.exchange_requests
         (order_id, status, reason, requested_replacement, metadata, erstellt_von)
       VALUES ($1, 'requested', $2, $3, $4::jsonb, $5)
       RETURNING id`,
      [
        input.orderId,
        input.reason?.trim() || null,
        input.requestedReplacement?.trim() || null,
        JSON.stringify({ source: "admin", medusa_concept: "exchange_request" }),
        input.actorId ?? null,
      ],
    );
    return res.rows[0].id;
  });
}

export async function exchangeStatusAktualisieren(input: {
  exchangeId: string;
  status: ExchangeRequestRow["status"];
  trackingNummer?: string | null;
  trackingUrl?: string | null;
}): Promise<{ orderId: string }> {
  return withTransaction(async (client) => {
    const exRes = await client.query<{ id: string; order_id: string; status: string }>(
      `SELECT id, order_id, status FROM sebo.exchange_requests WHERE id = $1 FOR UPDATE`,
      [input.exchangeId],
    );
    const ex = exRes.rows[0];
    if (!ex) throw new Error("Exchange Request nicht gefunden");
    if (ex.status === "cancelled" || ex.status === "rejected" || ex.status === "completed") {
      throw new Error("Exchange Request ist bereits abgeschlossen");
    }

    const fields = ["status = $2", "aktualisiert_am = now()"];
    const values: unknown[] = [input.exchangeId, input.status];
    let idx = 3;
    if (input.status === "approved") fields.push("approved_at = COALESCE(approved_at, now())");
    if (input.status === "shipped") fields.push("shipped_at = COALESCE(shipped_at, now())");
    if (input.status === "completed") fields.push("completed_at = COALESCE(completed_at, now())");
    if (input.trackingNummer?.trim()) {
      fields.push(`tracking_nummer = $${idx++}`);
      values.push(input.trackingNummer.trim());
    }
    if (input.trackingUrl?.trim()) {
      fields.push(`tracking_url = $${idx++}`);
      values.push(input.trackingUrl.trim());
    }

    await client.query(`UPDATE sebo.exchange_requests SET ${fields.join(", ")} WHERE id = $1`, values);
    return { orderId: ex.order_id };
  });
}

export async function claimRequestErzeugen(input: {
  orderId: string;
  claimType?: string | null;
  description?: string | null;
  compensationCents?: number;
  actorId?: string | null;
}): Promise<string> {
  return withTransaction(async (client) => {
    const order = await client.query<{ id: string }>(`SELECT id FROM sebo.orders WHERE id = $1 FOR UPDATE`, [input.orderId]);
    if (!order.rows[0]) throw new Error("Order nicht gefunden");
    const res = await client.query<{ id: string }>(
      `INSERT INTO sebo.claim_requests
         (order_id, status, claim_type, description, compensation_cents, metadata, erstellt_von)
       VALUES ($1, 'open', $2, $3, $4, $5::jsonb, $6)
       RETURNING id`,
      [
        input.orderId,
        input.claimType?.trim() || "other",
        input.description?.trim() || null,
        Math.max(0, Math.round(input.compensationCents ?? 0)),
        JSON.stringify({ source: "admin", medusa_concept: "claim_request" }),
        input.actorId ?? null,
      ],
    );
    return res.rows[0].id;
  });
}

export async function claimStatusAktualisieren(input: {
  claimId: string;
  status: ClaimRequestRow["status"];
  resolution?: string | null;
  compensationCents?: number;
}): Promise<{ orderId: string }> {
  return withTransaction(async (client) => {
    const claimRes = await client.query<{ id: string; order_id: string; status: string }>(
      `SELECT id, order_id, status FROM sebo.claim_requests WHERE id = $1 FOR UPDATE`,
      [input.claimId],
    );
    const claim = claimRes.rows[0];
    if (!claim) throw new Error("Claim Request nicht gefunden");
    if (claim.status === "closed" || claim.status === "rejected") {
      throw new Error("Claim Request ist bereits abgeschlossen");
    }

    const fields = ["status = $2", "aktualisiert_am = now()"];
    const values: unknown[] = [input.claimId, input.status];
    let idx = 3;
    if (input.status === "accepted") fields.push("accepted_at = COALESCE(accepted_at, now())");
    if (input.status === "closed") fields.push("closed_at = COALESCE(closed_at, now())");
    if (input.resolution?.trim()) {
      fields.push(`resolution = $${idx++}`);
      values.push(input.resolution.trim());
    }
    if (typeof input.compensationCents === "number" && Number.isFinite(input.compensationCents)) {
      fields.push(`compensation_cents = GREATEST(compensation_cents, $${idx++})`);
      values.push(Math.max(0, Math.round(input.compensationCents)));
    }

    await client.query(`UPDATE sebo.claim_requests SET ${fields.join(", ")} WHERE id = $1`, values);
    return { orderId: claim.order_id };
  });
}
