import type { PoolClient } from 'pg';
import { query, withTransaction } from './index';
import { inventoryReservationsErfuellen } from './orders';
import { normalizeShipmentTracking } from '@/lib/shipping/tracking';
import type { SaveOrderShipmentInput, ShippingAdminInfo, ShippingHistoryEntry, ShippingNotificationStatus } from '@/lib/shipping/types';

interface ShipmentSnapshot {
  tracking_nummer: string | null;
  tracking_url: string | null;
  tracking_carrier: string | null;
  versendet_am: string | null;
  status: string;
}

/** Callers must authorize the seller before entering this persistence boundary. */
export async function recordOrderShipment(input: SaveOrderShipmentInput): Promise<{ eventId: string; changed: boolean }> {
  return withTransaction(client => recordOrderShipmentInTransaction(client, input));
}

/** Reused by fulfillment so its stock, shipment and outbox changes share one commit. */
export async function recordOrderShipmentInTransaction(
  client: PoolClient,
  input: SaveOrderShipmentInput,
): Promise<{ eventId: string; changed: boolean }> {
  const tracking = normalizeShipmentTracking(input);
  // Lock order before notifications; dispatcher uses the same lock order.
  const order = (await client.query<ShipmentSnapshot>(
    `SELECT status, tracking_nummer, tracking_url, tracking_carrier,
            versendet_am::text AS versendet_am
     FROM sebo.orders WHERE id = $1 FOR UPDATE`, [input.orderId],
  )).rows[0];
  if (!order) throw new Error('Bestellung nicht gefunden');
  if (!['paid', 'fulfilled', 'completed'].includes(order.status)) {
    throw new Error('Nur bezahlte Bestellungen können versendet werden');
  }

  const previous = (await client.query<{ id: string; new_data: ShipmentSnapshot }>(
    `SELECT id, new_data FROM sebo.order_shipping_events
     WHERE order_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1`, [input.orderId],
  )).rows[0];
  const sameTracking = order.tracking_nummer === tracking.trackingNumber
    && order.tracking_url === tracking.trackingUrl && order.tracking_carrier === tracking.carrier;
  if (sameTracking && order.versendet_am && order.status !== 'paid' && previous
    && previous.new_data.tracking_nummer === tracking.trackingNumber
    && previous.new_data.tracking_url === tracking.trackingUrl
    && previous.new_data.tracking_carrier === tracking.carrier) {
    return { eventId: previous.id, changed: false };
  }

  if (order.status === 'paid') await inventoryReservationsErfuellen(client, input.orderId);
  const updated = (await client.query<ShipmentSnapshot>(
    `UPDATE sebo.orders SET tracking_nummer = $2, tracking_url = $3, tracking_carrier = $4,
       status = CASE WHEN status = 'paid' THEN 'fulfilled' ELSE status END,
       versendet_am = COALESCE(versendet_am, clock_timestamp()), aktualisiert_am = now()
     WHERE id = $1
     RETURNING status, tracking_nummer, tracking_url, tracking_carrier, versendet_am::text AS versendet_am`,
    [input.orderId, tracking.trackingNumber, tracking.trackingUrl, tracking.carrier],
  )).rows[0];
  // Existing fulfillments describe the same full-order shipment. Keep its latest
  // active record consistent without creating another fulfillment or stock move.
  await client.query(
    `UPDATE sebo.fulfillments SET tracking_nummer = $2, tracking_url = $3,
       shipped_at = COALESCE(shipped_at, $4::timestamptz), aktualisiert_am = now()
     WHERE id = (SELECT id FROM sebo.fulfillments
       WHERE order_id = $1 AND status <> 'cancelled'
       ORDER BY erstellt_am DESC, id DESC LIMIT 1)`,
    [input.orderId, tracking.trackingNumber, tracking.trackingUrl, updated.versendet_am],
  );
  const event = (await client.query<{ id: string }>(
    `INSERT INTO sebo.order_shipping_events(order_id, kind, old_data, new_data, actor_id, actor_email)
     VALUES ($1, $2, $3::jsonb, $4::jsonb, $5, $6) RETURNING id`,
    [input.orderId, previous || order.versendet_am ? 'tracking_updated' : 'shipped',
      JSON.stringify(order), JSON.stringify(updated), input.actorId ?? null, input.actorEmail ?? null],
  )).rows[0];
  await client.query(
    `UPDATE sebo.order_shipping_notifications SET status = 'superseded', updated_at = now()
     WHERE order_id = $1 AND status IN ('pending', 'failed', 'unavailable')`, [input.orderId],
  );
  await client.query(
    `INSERT INTO sebo.order_shipping_notifications(event_id, order_id) VALUES ($1, $2)`,
    [event.id, input.orderId],
  );
  return { eventId: event.id, changed: true };
}

/** Admin-only DTO; never expose actor IDs, delivery recipients or claim tokens. */
export async function getOrderShippingAdmin(orderId: string): Promise<ShippingAdminInfo> {
  // One statement keeps carrier, history and latest delivery on one DB snapshot.
  const result = await query<{
    carrier: string | null;
    history: ShippingHistoryEntry[];
    latest_notification: { eventId: string; status: ShippingNotificationStatus; lastError: string | null; sentAt: string | null } | null;
  }>(
    `SELECT o.tracking_carrier AS carrier,
       COALESCE((SELECT jsonb_agg(jsonb_build_object(
         'id', e.id, 'kind', e.kind, 'created_at', e.created_at,
         'actor_email', e.actor_email, 'old_data', e.old_data, 'new_data', e.new_data)
         ORDER BY e.created_at DESC, e.id DESC)
         FROM sebo.order_shipping_events e WHERE e.order_id = o.id), '[]'::jsonb) AS history,
       (SELECT jsonb_build_object('eventId', n.event_id, 'status', n.status,
           'lastError', n.last_error, 'sentAt', n.sent_at)
        FROM sebo.order_shipping_events e JOIN sebo.order_shipping_notifications n ON n.event_id = e.id
        WHERE e.order_id = o.id ORDER BY e.created_at DESC, e.id DESC LIMIT 1) AS latest_notification
     FROM sebo.orders o WHERE o.id = $1`, [orderId],
  );
  const row = result.rows[0];
  if (!row) throw new Error('Bestellung nicht gefunden');
  return { carrier: row.carrier, history: row.history, latestNotification: row.latest_notification };
}
