import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { __setPoolForTesting } from '@/lib/db';
import { getTestPool, setupTestSchema, teardownTestDb, testDbAvailable } from './test-db';
const {deliver}=vi.hoisted(()=>({deliver:vi.fn()}));
vi.mock('@/lib/shipping/notifications',()=>({deliverShippingNotification:deliver}));
import { saveOrderShipment, retryOrderShippingNotification } from '@/lib/shipping/service';

describe.skipIf(!testDbAvailable())('shipping service transaction and guarded retry',()=>{
 const db=()=>getTestPool()!;
 let orderId:string;
 beforeAll(async()=>{await setupTestSchema();__setPoolForTesting(db())},60_000);
 afterAll(async()=>{__setPoolForTesting(null);await teardownTestDb()});
 beforeEach(async()=>{
  await db().query('TRUNCATE sebo.orders CASCADE');deliver.mockReset();deliver.mockResolvedValue('sent');
  orderId=(await db().query("INSERT INTO sebo.orders(customer_email,total_cents,status) VALUES('service@test.invalid',100,'paid') RETURNING id")).rows[0].id;
 });
 it('dispatches only after another connection can see committed shipment and event',async()=>{
  deliver.mockImplementation(async(eventId:string)=>{
   const row=(await db().query('SELECT o.status,n.status AS notification_status FROM sebo.orders o JOIN sebo.order_shipping_notifications n ON n.order_id=o.id WHERE n.event_id=$1',[eventId])).rows[0];
   expect(row).toMatchObject({status:'fulfilled',notification_status:'pending'});return 'sent';
  });
  expect((await saveOrderShipment({orderId,trackingNumber:'RC123456789AT'})).notificationStatus).toBe('sent');
 });
 it('retries the latest failed job without losing its cumulative attempts',async()=>{
  const event=await saveOrderShipment({orderId,trackingNumber:'RC123456789AT'});deliver.mockClear();
  await db().query("UPDATE sebo.order_shipping_notifications SET status='failed',attempts=5,last_error='denied' WHERE event_id=$1",[event.eventId]);
  deliver.mockImplementation(async()=>{const job=(await db().query('SELECT status,attempts FROM sebo.order_shipping_notifications WHERE event_id=$1',[event.eventId])).rows[0];expect(job).toMatchObject({status:'pending',attempts:5});return 'sent'});
  expect(await retryOrderShippingNotification(orderId,event.eventId)).toBe('sent');expect(deliver).toHaveBeenCalledTimes(1);
 });
 it.each(['uncertain','superseded'])('blocks blind retry for %s',async(status)=>{
  const event=await saveOrderShipment({orderId,trackingNumber:'RC123456789AT'});deliver.mockClear();
  await db().query('UPDATE sebo.order_shipping_notifications SET status=$2 WHERE event_id=$1',[event.eventId,status]);
  await expect(retryOrderShippingNotification(orderId,event.eventId)).rejects.toThrow();expect(deliver).not.toHaveBeenCalled();
 });
 it('does not retry an event belonging to another order',async()=>{
  const event=await saveOrderShipment({orderId,trackingNumber:'RC123456789AT'});deliver.mockClear();
  const other=(await db().query("INSERT INTO sebo.orders(customer_email,total_cents,status) VALUES('other@test.invalid',100,'paid') RETURNING id")).rows[0].id;
  await expect(retryOrderShippingNotification(other,event.eventId)).rejects.toThrow();expect(deliver).not.toHaveBeenCalled();
 });
 it('blocks retry of an older event after a tracking correction',async()=>{
  const old=await saveOrderShipment({orderId,trackingNumber:'RC123456789AT'});
  await saveOrderShipment({orderId,trackingNumber:'RC987654321AT'});deliver.mockClear();
  await expect(retryOrderShippingNotification(orderId,old.eventId)).rejects.toThrow();expect(deliver).not.toHaveBeenCalled();
 });
});
