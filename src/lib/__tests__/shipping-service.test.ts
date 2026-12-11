import { beforeEach, expect, it, vi } from 'vitest';
const {record,deliver}=vi.hoisted(()=>({record:vi.fn(),deliver:vi.fn()}));
vi.mock('@/lib/db/shipping',()=>({recordOrderShipment:record}));
vi.mock('@/lib/shipping/notifications',()=>({deliverShippingNotification:deliver}));
import { saveOrderShipment } from '@/lib/shipping/service';
const input={orderId:'a6041f6d-81ef-4fc9-9f33-931fe072bdd1',trackingNumber:'RC123456789AT'};
beforeEach(()=>{vi.clearAllMocks();record.mockResolvedValue({eventId:'event-1',changed:true});deliver.mockResolvedValue('sent')});
it('persists the shipment before requesting delivery',async()=>{
 const result=await saveOrderShipment(input);
 expect(record).toHaveBeenCalledWith(input);expect(deliver).toHaveBeenCalledWith('event-1');
 expect(record.mock.invocationCallOrder[0]).toBeLessThan(deliver.mock.invocationCallOrder[0]);
 expect(result).toEqual({eventId:'event-1',changed:true,notificationStatus:'sent'});
});
it('never notifies when the transaction fails',async()=>{
 record.mockRejectedValue(new Error('Transaction failed'));
 await expect(saveOrderShipment(input)).rejects.toThrow('Transaction failed');expect(deliver).not.toHaveBeenCalled();
});
it('preserves committed shipment success if the notification outcome becomes uncertain',async()=>{
 deliver.mockRejectedValue(new Error('socket with sensitive detail'));
 const warning=vi.spyOn(console,'warn').mockImplementation(()=>{});
 try{expect((await saveOrderShipment(input)).notificationStatus).toBe('uncertain');expect(JSON.stringify(warning.mock.calls)).not.toContain('sensitive detail')}finally{warning.mockRestore()}
});
it('returns the durable delivery state for an idempotent save',async()=>{
 record.mockResolvedValue({eventId:'event-1',changed:false});
 expect(await saveOrderShipment(input)).toEqual({eventId:'event-1',changed:false,notificationStatus:'sent'});
});
it('rejects malformed order ids before a database call',async()=>{
 await expect(saveOrderShipment({...input,orderId:'not-an-order'})).rejects.toThrow();expect(record).not.toHaveBeenCalled();
});
