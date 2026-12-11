import { withTransaction } from '@/lib/db';
import { recordOrderShipment } from '@/lib/db/shipping';
import { deliverShippingNotification } from './notifications';
import type { SaveOrderShipmentInput, ShippingNotificationStatus } from './types';

function requireId(value:string):void {
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value))throw new Error('Некорректный номер заказа или события');
}

/** The shipment transaction succeeds independently of the external bot call. */
export async function dispatchShippingNotificationSafely(eventId:string):Promise<ShippingNotificationStatus> {
  try{return await deliverShippingNotification(eventId)}catch{
    // An unexpected DB/network failure may follow Telegram accepting the send.
    // Never report a retryable failure when acknowledgement cannot be proven.
    console.warn('[shipping] Notification outcome requires review');
    return 'uncertain';
  }
}

export async function saveOrderShipment(input:SaveOrderShipmentInput):Promise<{
  eventId:string;changed:boolean;notificationStatus:ShippingNotificationStatus;
}> {
  requireId(input.orderId);
  const recorded=await recordOrderShipment(input);
  const notificationStatus=await dispatchShippingNotificationSafely(recorded.eventId);
  return {...recorded,notificationStatus};
}

export async function retryOrderShippingNotification(orderId:string,eventId:string):Promise<ShippingNotificationStatus> {
  requireId(orderId);requireId(eventId);
  const current=await withTransaction(async client=>{
    const order=(await client.query<{status:string}>('SELECT status FROM sebo.orders WHERE id=$1 FOR UPDATE',[orderId])).rows[0];
    if(!order||['pending','cancelled','refunded'].includes(order.status))throw new Error('Для этого заказа отправка уведомления недоступна');
    const latest=(await client.query<{id:string}>('SELECT id FROM sebo.order_shipping_events WHERE order_id=$1 ORDER BY created_at DESC,id DESC LIMIT 1',[orderId])).rows[0];
    if(latest?.id!==eventId)throw new Error('Данные отправления уже изменились. Обновите страницу');
    const job=(await client.query<{status:ShippingNotificationStatus}>('SELECT status FROM sebo.order_shipping_notifications WHERE order_id=$1 AND event_id=$2 FOR UPDATE',[orderId,eventId])).rows[0];
    if(!job)throw new Error('Уведомление не найдено');
    if(job.status==='uncertain'||job.status==='superseded')throw new Error('Сначала проверьте доставку предыдущего сообщения; повторная отправка заблокирована');
    if(job.status==='sent'||job.status==='sending')return job.status;
    await client.query("UPDATE sebo.order_shipping_notifications SET status='pending',next_attempt_at=now(),last_error=NULL,claim_token=NULL,claimed_at=NULL,updated_at=now() WHERE event_id=$1",[eventId]);
    return 'pending' as const;
  });
  return current==='pending'?dispatchShippingNotificationSafely(eventId):current;
}
