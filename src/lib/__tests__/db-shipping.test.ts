import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { __setPoolForTesting } from '../db';
import { getOrderShippingAdmin, recordOrderShipment } from '../db/shipping';
import { fulfillmentErzeugen } from '../db/fulfillment';
import { getTestPool, setupTestSchema, teardownTestDb, testDbAvailable } from './test-db';

const dispatch = vi.hoisted(() => vi.fn(async (_eventId: string) => 'pending' as const));
vi.mock('@/lib/shipping/service', () => ({ dispatchShippingNotificationSafely: dispatch }));

const db = () => getTestPool()!;
async function order(status = 'paid') {
  return (await db().query<{ id: string }>(
    `INSERT INTO sebo.orders(customer_email,total_cents,status) VALUES ('shipping@test.invalid',100,$1) RETURNING id`,
    [status],
  )).rows[0].id;
}
const save = (orderId: string, trackingNumber = 'AT123456789') => recordOrderShipment({
  orderId, trackingNumber, actorId: 'telegram:123', actorEmail: 'seller@test.invalid',
});
async function reservedInventory(orderId: string) {
  const productId = (await db().query("INSERT INTO sebo.produkte(name,slug,preis,lagerbestand) VALUES ('Shipment','shipment',100,1) RETURNING id")).rows[0].id;
  const locationId = (await db().query('SELECT id FROM sebo.stock_locations WHERE aktiv=true ORDER BY is_default DESC LIMIT 1')).rows[0].id;
  await db().query('INSERT INTO sebo.inventory_levels(produkt_id,location_id,stocked_quantity,reserved_quantity) VALUES ($1,$2,2,1)', [productId, locationId]);
  await db().query("INSERT INTO sebo.inventory_reservations(order_id,produkt_id,location_id,quantity,status) VALUES ($1,$2,$3,1,'active')", [orderId, productId, locationId]);
  return productId;
}

describe.skipIf(!testDbAvailable())('db/shipping (PostgreSQL)', () => {
  beforeAll(async () => { await setupTestSchema(); __setPoolForTesting(db()); }, 60_000);
  afterAll(async () => { __setPoolForTesting(null); await teardownTestDb(); });
  beforeEach(async () => {
    dispatch.mockReset().mockResolvedValue('pending');
    await db().query('TRUNCATE sebo.orders, sebo.produkte CASCADE');
  });

  it('saves shipment, immutable actor snapshot and outbox together', async () => {
    const id = await order();
    const result = await save(id);
    expect(result.changed).toBe(true);
    const saved = (await db().query('SELECT * FROM sebo.orders WHERE id=$1', [id])).rows[0];
    expect(saved).toMatchObject({ status: 'fulfilled', tracking_nummer: 'AT123456789', tracking_carrier: 'austrian_post' });
    expect(saved.versendet_am).toBeInstanceOf(Date);
    expect(saved.tracking_url).toBe('https://www.post.at/v2/tnt/sendungssuche?snr=AT123456789');
    const event = (await db().query('SELECT * FROM sebo.order_shipping_events WHERE id=$1', [result.eventId])).rows[0];
    expect(event).toMatchObject({ kind: 'shipped', actor_id: 'telegram:123', actor_email: 'seller@test.invalid' });
    expect(event.old_data.status).toBe('paid');
    expect(event.new_data).toMatchObject({ status: 'fulfilled', tracking_nummer: 'AT123456789', tracking_carrier: 'austrian_post' });
    const info = await getOrderShippingAdmin(id);
    expect(info.latestNotification).toMatchObject({ eventId: result.eventId, status: 'pending' });
    expect(info.history).toHaveLength(1);
    expect(info.history[0]).not.toHaveProperty('actor_id');
  });

  it('serializes concurrent equivalent saves into one event/job', async () => {
    const id = await order();
    const results = await Promise.all([save(id), save(id), save(id)]);
    expect(new Set(results.map(r => r.eventId)).size).toBe(1);
    expect(results.filter(r => r.changed)).toHaveLength(1);
    expect((await db().query('SELECT * FROM sebo.order_shipping_events')).rows).toHaveLength(1);
    expect((await db().query('SELECT * FROM sebo.order_shipping_notifications')).rows).toHaveLength(1);
    expect(await save(id, '  AT123456789  ')).toEqual({ eventId: results[0].eventId, changed: false });
  });

  it.each(['pending', 'cancelled', 'refunded'])('rejects %s without writes', async status => {
    const id = await order(status);
    await expect(save(id)).rejects.toThrow();
    expect((await db().query('SELECT * FROM sebo.order_shipping_events')).rowCount).toBe(0);
    expect((await db().query('SELECT status,tracking_nummer FROM sebo.orders WHERE id=$1', [id])).rows[0]).toMatchObject({ status, tracking_nummer: null });
  });

  it.each(['fulfilled', 'completed'])('accepts %s and preserves first shipment time/status', async status => {
    const id = await order(status);
    await db().query("UPDATE sebo.orders SET versendet_am='2026-01-01T12:00:00Z' WHERE id=$1", [id]);
    await save(id);
    await save(id, 'AT987654321');
    const row = (await db().query('SELECT status,versendet_am FROM sebo.orders WHERE id=$1', [id])).rows[0];
    expect(row.status).toBe(status);
    expect(row.versendet_am.toISOString()).toBe('2026-01-01T12:00:00.000Z');
  });

  it.each(['pending', 'failed', 'unavailable', 'sending', 'sent', 'uncertain'])('correction handles previous %s job without rewriting history', async status => {
    const id = await order();
    const first = await save(id);
    await db().query('UPDATE sebo.order_shipping_notifications SET status=$2 WHERE event_id=$1', [first.eventId, status]);
    const next = await recordOrderShipment({ orderId: id, carrier: 'other', trackingNumber: 'OTHER123', trackingUrl: 'https://example.com/track/OTHER123' });
    expect(next.changed).toBe(true);
    const prior = (await db().query('SELECT status FROM sebo.order_shipping_notifications WHERE event_id=$1', [first.eventId])).rows[0];
    expect(prior.status).toBe(['pending', 'failed', 'unavailable'].includes(status) ? 'superseded' : status);
    const info = await getOrderShippingAdmin(id);
    expect(info.carrier).toBe('other');
    expect(info.latestNotification?.eventId).toBe(next.eventId);
    expect(info.history).toHaveLength(2);
    expect(info.history[0]).toMatchObject({ kind: 'tracking_updated', old_data: { tracking_nummer: 'AT123456789' }, new_data: { tracking_carrier: 'other' } });
    expect(info.history[1].new_data.tracking_nummer).toBe('AT123456789');
  });

  it('rolls back order, stock and event if notification insert fails', async () => {
    const id = await order();
    const productId = await reservedInventory(id);
    await db().query(`CREATE FUNCTION sebo.reject_shipping_test() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'outbox failure'; END $$;
      CREATE TRIGGER reject_shipping_test BEFORE INSERT ON sebo.order_shipping_notifications FOR EACH ROW EXECUTE FUNCTION sebo.reject_shipping_test()`);
    try {
      await expect(save(id)).rejects.toThrow('outbox failure');
      expect((await db().query('SELECT status,tracking_nummer FROM sebo.orders WHERE id=$1', [id])).rows[0]).toMatchObject({ status: 'paid', tracking_nummer: null });
      expect((await db().query('SELECT * FROM sebo.order_shipping_events')).rowCount).toBe(0);
      expect((await db().query('SELECT stocked_quantity,reserved_quantity FROM sebo.inventory_levels WHERE produkt_id=$1', [productId])).rows[0]).toMatchObject({ stocked_quantity: 2, reserved_quantity: 1 });
      expect((await db().query('SELECT status FROM sebo.inventory_reservations WHERE order_id=$1', [id])).rows[0].status).toBe('active');
    } finally {
      await db().query('DROP TRIGGER reject_shipping_test ON sebo.order_shipping_notifications; DROP FUNCTION sebo.reject_shipping_test()');
    }
  });

  it('fulfills active inventory once across concurrent saves and corrections', async () => {
    const id = await order();
    const productId = await reservedInventory(id);
    await Promise.all([save(id), save(id)]);
    await save(id, 'AT987654321');
    expect((await db().query('SELECT stocked_quantity,reserved_quantity FROM sebo.inventory_levels WHERE produkt_id=$1', [productId])).rows[0]).toMatchObject({ stocked_quantity: 1, reserved_quantity: 0 });
    expect((await db().query('SELECT status FROM sebo.inventory_reservations WHERE order_id=$1', [id])).rows[0].status).toBe('fulfilled');
  });

  it('enables RLS and permits at most one sending job per order', async () => {
    const id = await order();
    const a = await save(id);
    const b = await save(id, 'AT987654321');
    await db().query("UPDATE sebo.order_shipping_notifications SET status='sending' WHERE event_id=$1", [a.eventId]);
    await expect(db().query("UPDATE sebo.order_shipping_notifications SET status='sending' WHERE event_id=$1", [b.eventId])).rejects.toThrow();
    const rls = await db().query("SELECT relrowsecurity FROM pg_class WHERE oid IN ('sebo.order_shipping_events'::regclass,'sebo.order_shipping_notifications'::regclass)");
    expect(rls.rows).toEqual([{ relrowsecurity: true }, { relrowsecurity: true }]);
  });

  it.each(['paid', 'completed'])('fulfillment normalizes Austrian tracking atomically for %s and dispatches after commit', async status => {
    const id = await order(status);
    const productId = await reservedInventory(id);
    if (status === 'completed') {
      await db().query("UPDATE sebo.orders SET versendet_am='2026-01-01T12:00:00Z' WHERE id=$1", [id]);
    }
    dispatch.mockImplementation(async eventId => {
      // A separate pool connection can see these rows only once the transaction committed.
      const committed = await db().query(`SELECT e.id FROM sebo.order_shipping_events e
        JOIN sebo.order_shipping_notifications n ON n.event_id=e.id
        JOIN sebo.fulfillments f ON f.order_id=e.order_id WHERE e.id=$1`, [eventId]);
      expect(committed.rows).toHaveLength(1);
      return 'pending';
    });
    const fulfillmentId = await fulfillmentErzeugen({
      orderId: id, carrier: 'austrian_post', trackingNummer: ' at 123 456 789 ', trackingUrl: ' ',
    });
    const saved = (await db().query(`SELECT o.status, o.tracking_nummer, o.tracking_url,
      o.tracking_carrier, o.versendet_am, f.tracking_nummer AS fulfillment_number,
      f.tracking_url AS fulfillment_url FROM sebo.orders o
      JOIN sebo.fulfillments f ON f.order_id=o.id WHERE f.id=$1`, [fulfillmentId])).rows[0];
    const postUrl = 'https://www.post.at/v2/tnt/sendungssuche?snr=AT123456789';
    expect(saved).toMatchObject({
      status: status === 'completed' ? 'completed' : 'fulfilled',
      tracking_nummer: 'AT123456789', tracking_url: postUrl, tracking_carrier: 'austrian_post',
      fulfillment_number: 'AT123456789', fulfillment_url: postUrl,
    });
    if (status === 'completed') expect(saved.versendet_am.toISOString()).toBe('2026-01-01T12:00:00.000Z');
    expect((await db().query('SELECT * FROM sebo.order_shipping_events')).rows).toHaveLength(1);
    expect((await db().query('SELECT * FROM sebo.order_shipping_notifications')).rows).toHaveLength(1);
    expect((await db().query('SELECT stocked_quantity,reserved_quantity FROM sebo.inventory_levels WHERE produkt_id=$1', [productId])).rows[0]).toMatchObject({ stocked_quantity: 1, reserved_quantity: 0 });
    expect(dispatch).toHaveBeenCalledOnce();
  });

  it('fulfillment outbox failure rolls back fulfillment, reservation, order and history without dispatch', async () => {
    const id = await order();
    const productId = await reservedInventory(id);
    await db().query(`CREATE FUNCTION sebo.reject_shipping_test() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'outbox failure'; END $$;
      CREATE TRIGGER reject_shipping_test BEFORE INSERT ON sebo.order_shipping_notifications FOR EACH ROW EXECUTE FUNCTION sebo.reject_shipping_test()`);
    try {
      await expect(fulfillmentErzeugen({ orderId: id, carrier: 'austrian_post', trackingNummer: 'at 123 456 789' })).rejects.toThrow('outbox failure');
      expect(dispatch).not.toHaveBeenCalled();
      expect((await db().query('SELECT * FROM sebo.fulfillments')).rows).toHaveLength(0);
      expect((await db().query('SELECT * FROM sebo.fulfillment_items')).rows).toHaveLength(0);
      expect((await db().query('SELECT * FROM sebo.order_shipping_events')).rows).toHaveLength(0);
      expect((await db().query('SELECT * FROM sebo.order_shipping_notifications')).rows).toHaveLength(0);
      expect((await db().query('SELECT status,tracking_nummer FROM sebo.orders WHERE id=$1', [id])).rows[0]).toMatchObject({ status: 'paid', tracking_nummer: null });
      expect((await db().query('SELECT status FROM sebo.inventory_reservations WHERE order_id=$1', [id])).rows[0].status).toBe('active');
      expect((await db().query('SELECT stocked_quantity,reserved_quantity FROM sebo.inventory_levels WHERE produkt_id=$1', [productId])).rows[0]).toMatchObject({ stocked_quantity: 2, reserved_quantity: 1 });
    } finally {
      await db().query('DROP TRIGGER reject_shipping_test ON sebo.order_shipping_notifications; DROP FUNCTION sebo.reject_shipping_test()');
    }
  });

  it('tracking correction updates latest active fulfillment and preserves its shipment timestamp', async () => {
    const id = await order('fulfilled');
    const oldId = (await db().query(`INSERT INTO sebo.fulfillments(order_id,tracking_nummer,shipped_at,erstellt_am)
      VALUES ($1,'OLDER','2026-01-01T12:00:00Z','2026-01-01T12:00:00Z') RETURNING id`, [id])).rows[0].id;
    const latestId = (await db().query(`INSERT INTO sebo.fulfillments(order_id,tracking_nummer,shipped_at,erstellt_am)
      VALUES ($1,'PRIOR','2026-02-01T12:00:00Z','2026-02-01T12:00:00Z') RETURNING id`, [id])).rows[0].id;
    const cancelledId = (await db().query(`INSERT INTO sebo.fulfillments(order_id,status,tracking_nummer,erstellt_am)
      VALUES ($1,'cancelled','CANCELLED','2026-03-01T12:00:00Z') RETURNING id`, [id])).rows[0].id;
    await save(id);
    await save(id, 'AT987654321');
    const rows = (await db().query('SELECT id,tracking_nummer,tracking_url,shipped_at FROM sebo.fulfillments WHERE order_id=$1', [id])).rows;
    expect(rows.find(row => row.id === oldId).tracking_nummer).toBe('OLDER');
    expect(rows.find(row => row.id === cancelledId).tracking_nummer).toBe('CANCELLED');
    const latest = rows.find(row => row.id === latestId);
    expect(latest).toMatchObject({ tracking_nummer: 'AT987654321', tracking_url: 'https://www.post.at/v2/tnt/sendungssuche?snr=AT987654321' });
    expect(latest.shipped_at.toISOString()).toBe('2026-02-01T12:00:00.000Z');
    expect(dispatch).not.toHaveBeenCalled();
  });
});
