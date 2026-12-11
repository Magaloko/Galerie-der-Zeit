import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { __setPoolForTesting } from '@/lib/db';
import { deleteTelegramProduct } from '@/lib/telegram/product-delete';
import { setupTestSchema, getTestPool, teardownTestDb, testDbAvailable } from './test-db';

describe.skipIf(!testDbAvailable())('Product deletion payment evidence database', () => {
  const db = () => getTestPool()!;
  beforeAll(async () => { await setupTestSchema(); __setPoolForTesting(db()); }, 60000);
  afterAll(async () => { __setPoolForTesting(null); await teardownTestDb(); });

  async function fixture(paymentStatus = 'failed') {
    const productId = (await db().query("INSERT INTO sebo.produkte(name,slug,preis,aktiv) VALUES ('Ваза',$1,250,false) RETURNING id", [randomUUID()])).rows[0].id as string;
    const orderId = (await db().query("INSERT INTO sebo.orders(customer_email,total_cents,status,payment_status) VALUES ('evidence@example.invalid',25000,'cancelled',$1) RETURNING id", [paymentStatus])).rows[0].id as string;
    const itemId = (await db().query("INSERT INTO sebo.order_items(order_id,produkt_id,produkt_name,menge,einzelpreis_cents,zeile_total_cents) VALUES ($1,$2,'Ваза',1,25000,25000) RETURNING id", [orderId, productId])).rows[0].id as string;
    return { productId, orderId, itemId };
  }

  it.each(['kaspi', 'telegram_payments', 'stripe_card', 'bank_transfer'])('preserves cancelled failed orders with payment method %s', async method => {
    const ids = await fixture();
    await db().query('UPDATE sebo.orders SET payment_method=$2 WHERE id=$1', [ids.orderId, method]);
    await expectProtected(ids);
  });

  it.each([
    ['reference', "payment_reference='provider_payment_123'"],
    ['Kaspi metadata', `payment_meta='{"kaspi_payment_id":"live_kaspi","kaspi_payment_url":"https://example.invalid/pay"}'::jsonb`],
    ['Telegram metadata', `payment_meta='{"telegram_payment_charge_id":"telegram_charge"}'::jsonb`],
    ['unknown metadata', `payment_meta='{"provider":"unknown"}'::jsonb`],
  ])('preserves cancelled unpaid orders with %s', async (_label, assignment) => {
    const ids = await fixture('unpaid');
    await db().query(`UPDATE sebo.orders SET ${assignment} WHERE id=$1`, [ids.orderId]);
    await expectProtected(ids);
  });

  it.each(['kaspi', 'telegram', 'unknown-provider'])('preserves independent %s provider records even when legacy order fields are empty', async provider => {
    const ids = await fixture();
    const reference = `external_payment_${ids.orderId}`;
    await db().query(`INSERT INTO sebo.payment_provider_records(order_id,provider,event_type,status,idempotency_key,provider_reference)
      VALUES ($1,$2,'provider_create','failed','create',$3)`, [ids.orderId, provider, reference]);
    await expectProtected(ids);
    expect((await db().query('SELECT provider_reference FROM sebo.payment_provider_records WHERE order_id=$1', [ids.orderId])).rows[0].provider_reference).toBe(reference);
  });

  it.each(['failed', 'unpaid'])('still permits cancelled %s orders with no payment evidence', async status => {
    const ids = await fixture(status);
    await deleteTelegramProduct(ids.productId, 'Ваза');
    expect((await db().query('SELECT id FROM sebo.produkte WHERE id=$1', [ids.productId])).rowCount).toBe(0);
    expect((await db().query('SELECT produkt_id,produkt_name FROM sebo.order_items WHERE id=$1', [ids.itemId])).rows[0]).toEqual({ produkt_id: null, produkt_name: 'Ваза' });
    expect((await db().query('SELECT status,payment_status FROM sebo.orders WHERE id=$1', [ids.orderId])).rows[0]).toEqual({ status: 'cancelled', payment_status: status });
  });

  async function expectProtected(ids: { productId: string; orderId: string; itemId: string }) {
    const orderBefore = (await db().query('SELECT to_jsonb(o) AS snapshot FROM sebo.orders o WHERE id=$1', [ids.orderId])).rows[0].snapshot;
    await expect(deleteTelegramProduct(ids.productId, 'Ваза')).rejects.toMatchObject({
      resolution: { kind: 'orders', orders: [expect.objectContaining({ id: ids.orderId, status: 'cancelled', unpaid: false })] },
    });
    expect((await db().query('SELECT id FROM sebo.produkte WHERE id=$1', [ids.productId])).rowCount).toBe(1);
    expect((await db().query('SELECT produkt_id FROM sebo.order_items WHERE id=$1', [ids.itemId])).rows[0].produkt_id).toBe(ids.productId);
    expect((await db().query('SELECT to_jsonb(o) AS snapshot FROM sebo.orders o WHERE id=$1', [ids.orderId])).rows[0].snapshot).toEqual(orderBefore);
  }
});
