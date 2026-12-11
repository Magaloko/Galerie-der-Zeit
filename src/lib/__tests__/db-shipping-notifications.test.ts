import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { __setPoolForTesting } from '../db';
import { recordOrderShipment } from '../db/shipping';
import { deliverShippingNotification, processPendingShippingNotifications } from '../shipping/notifications';
import { getTestPool, setupTestSchema, teardownTestDb, testDbAvailable } from './test-db';

const db = () => getTestPool()!;
let orderId: string;
let customerId: string;
let eventId: string;
const fetchMock = vi.fn();
const ack = () => ({ json: async () => ({ ok: true, result: { message_id: 42, chat: { id: 123456 } } }) });
const job = async (id = eventId) => (await db().query('SELECT * FROM sebo.order_shipping_notifications WHERE event_id=$1', [id])).rows[0];

describe.skipIf(!testDbAvailable())('shipping notification PostgreSQL claims', () => {
  // Applies the complete migration history; allow for shared CI database load.
  beforeAll(async () => { await setupTestSchema(); __setPoolForTesting(db()); }, 60_000);
  afterAll(async () => { __setPoolForTesting(null); await teardownTestDb(); });
  beforeEach(async () => {
    await db().query('TRUNCATE sebo.orders, sebo.customers, sebo.kanal_konten CASCADE');
    customerId = (await db().query(`INSERT INTO sebo.customers(email,telegram_chat_id,telegram_verknuepft_am,telegram_notifications_aktiv)
      VALUES ('notification@test.invalid',123456,NOW(),true) RETURNING id`)).rows[0].id;
    orderId = (await db().query(`INSERT INTO sebo.orders(customer_email,customer_id,total_cents,status)
      VALUES ('notification@test.invalid',$1,100,'paid') RETURNING id`, [customerId])).rows[0].id;
    await db().query("INSERT INTO sebo.kanal_konten(kanal,account_id,username,access_token) VALUES ('telegram','notification-test','test_bot','FAKE_TEST_BOT_TOKEN')");
    eventId = (await recordOrderShipment({ orderId, trackingNumber: 'AT123456789' })).eventId;
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(ack());
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://galerie.test');
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it('serializes competing workers and commits the durable claim before network', async () => {
    let release!: () => void;
    let entered!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const started = new Promise<void>(resolve => { entered = resolve; });
    fetchMock.mockImplementation(async () => { entered(); await gate; return ack(); });
    const first = deliverShippingNotification(eventId);
    await started;
    expect(await job()).toMatchObject({ status: 'sending', attempts: 1 });
    expect((await job()).claim_token).toBeTruthy();
    expect(await deliverShippingNotification(eventId)).toBe('sending');
    release();
    expect(await first).toBe('sent');
    expect(await job()).toMatchObject({ status: 'sent', telegram_message_id: 42, telegram_chat_id: 123456, attempts: 1 });
    expect(await deliverShippingNotification(eventId)).toBe('sent');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    'telegram_chat_id=NULL', 'telegram_verknuepft_am=NULL', 'telegram_notifications_aktiv=false',
  ])('does not contact Telegram for an ineligible customer (%s)', async change => {
    // Fixed test-only SQL fragments, never supplied by a request.
    await db().query(`UPDATE sebo.customers SET ${change} WHERE id=$1`, [customerId]);
    expect(await deliverShippingNotification(eventId)).toBe('unavailable');
    expect((await job()).status).toBe('unavailable');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not contact Telegram when the bot account is inactive', async () => {
    await db().query("UPDATE sebo.kanal_konten SET aktiv=false WHERE kanal='telegram'");
    expect(await deliverShippingNotification(eventId)).toBe('unavailable');
    expect((await job()).status).toBe('unavailable');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('follows customer_id ownership rather than matching email addresses', async () => {
    await db().query('UPDATE sebo.orders SET customer_id=NULL WHERE id=$1', [orderId]);
    expect(await deliverShippingNotification(eventId)).toBe('unavailable');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps a correction pending until the older delivery finishes, then labels it explicitly', async () => {
    let release!: () => void;
    let entered!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const started = new Promise<void>(resolve => { entered = resolve; });
    fetchMock.mockImplementationOnce(async () => { entered(); await gate; return ack(); });
    const first = deliverShippingNotification(eventId);
    await started;
    const correction = await recordOrderShipment({ orderId, trackingNumber: 'AT987654321' });
    expect(await deliverShippingNotification(correction.eventId)).toBe('pending');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    release();
    expect(await first).toBe('sent');
    expect(await deliverShippingNotification(correction.eventId)).toBe('sent');
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).text).toContain('Коррекция');
  });

  it('marks crashes and network ambiguity uncertain with no automatic resend', async () => {
    fetchMock.mockRejectedValueOnce(new Error('FAKE_TEST_BOT_TOKEN timeout'));
    expect(await deliverShippingNotification(eventId)).toBe('uncertain');
    expect(await job()).toMatchObject({ status: 'uncertain', telegram_message_id: null, telegram_chat_id: null });
    expect((await job()).last_error).not.toContain('FAKE_TEST_BOT_TOKEN');
    expect((await processPendingShippingNotifications()).candidates).toBe(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await db().query("UPDATE sebo.order_shipping_notifications SET status='sending',claimed_at=NOW()-INTERVAL '6 minutes' WHERE event_id=$1", [eventId]);
    expect((await processPendingShippingNotifications()).uncertain).toBe(1);
    expect((await job()).status).toBe('uncertain');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries explicit denials with backoff and bounded attempts, while preserving confirmation prefs', async () => {
    fetchMock.mockResolvedValue({ json: async () => ({ ok: false, error_code: 429, description: 'FAKE_TEST_BOT_TOKEN' }) });
    expect(await deliverShippingNotification(eventId)).toBe('failed');
    expect((await job()).last_error).not.toContain('FAKE_TEST_BOT_TOKEN');
    expect((await job()).next_attempt_at.getTime()).toBeGreaterThan(Date.now());
    expect((await processPendingShippingNotifications()).candidates).toBe(0);
    await db().query("UPDATE sebo.order_shipping_notifications SET next_attempt_at=NOW()-INTERVAL '1 second' WHERE event_id=$1", [eventId]);
    expect((await processPendingShippingNotifications()).failed).toBe(1);
    await db().query("UPDATE sebo.order_shipping_notifications SET attempts=5,next_attempt_at=NOW()-INTERVAL '1 second' WHERE event_id=$1", [eventId]);
    expect((await processPendingShippingNotifications()).candidates).toBe(0);
    const customer = (await db().query('SELECT telegram_notifications_aktiv,telegram_verknuepft_am FROM sebo.customers WHERE id=$1', [customerId])).rows[0];
    expect(customer.telegram_notifications_aktiv).toBe(true);
    expect(customer.telegram_verknuepft_am).toBeInstanceOf(Date);
    // Explicit seller retry is represented by pending, even after the automatic retry bound.
    await db().query("UPDATE sebo.order_shipping_notifications SET status='pending' WHERE event_id=$1", [eventId]);
    fetchMock.mockResolvedValue(ack());
    expect(await deliverShippingNotification(eventId)).toBe('sent');
  });

  it('dispatches a durable explicit pending retry above the automatic attempt bound exactly once', async () => {
    await db().query("UPDATE sebo.order_shipping_notifications SET status='pending',attempts=5 WHERE event_id=$1", [eventId]);
    fetchMock.mockResolvedValue({ json: async () => ({ ok: false, error_code: 429 }) });
    expect(await processPendingShippingNotifications()).toMatchObject({ candidates: 1, failed: 1 });
    expect(await job()).toMatchObject({ status: 'failed', attempts: 6 });
    await db().query("UPDATE sebo.order_shipping_notifications SET next_attempt_at=NOW()-INTERVAL '1 second' WHERE event_id=$1", [eventId]);
    expect((await processPendingShippingNotifications()).candidates).toBe(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
