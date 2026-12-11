import { describe, expect, it } from 'vitest';
import { normalizeShipmentTracking } from '@/lib/shipping/tracking';

describe('shipment tracking input',()=>{
 it('defaults to Austrian Post and creates the official tracking link',()=>{
  expect(normalizeShipmentTracking({trackingNumber:' rc 123456789 at '})).toEqual({carrier:'austrian_post',trackingNumber:'RC123456789AT',trackingUrl:'https://www.post.at/v2/tnt/sendungssuche?snr=RC123456789AT'});
 });
 it('keeps a valid custom HTTPS link for another carrier',()=>{
  expect(normalizeShipmentTracking({carrier:'other',trackingNumber:' OTHER-123 ',trackingUrl:'https://carrier.example/track?id=OTHER-123'})).toEqual({carrier:'other',trackingNumber:'OTHER-123',trackingUrl:'https://carrier.example/track?id=OTHER-123'});
 });
 it.each(['','12','<script>','RC123&456AT','x'.repeat(41)])('rejects malformed Austrian Post number %s',(trackingNumber)=>{
  expect(()=>normalizeShipmentTracking({trackingNumber})).toThrow();
 });
 it.each(['javascript:alert(1)','data:text/html,bad','http://carrier.example/track','https://user:password@carrier.example/track','https://carrier.example/\ntrack'])('rejects unsafe links %s',(trackingUrl)=>{
  expect(()=>normalizeShipmentTracking({trackingNumber:'RC123456789AT',trackingUrl})).toThrow();
 });
 it('requires a tracking link for other carriers',()=>{
  expect(()=>normalizeShipmentTracking({carrier:'other',trackingNumber:'OTHER-123'})).toThrow();
 });
 it('rejects unknown runtime carrier values',()=>{
  expect(()=>normalizeShipmentTracking({carrier:'unexpected' as 'other',trackingNumber:'OTHER-123'})).toThrow();
 });
});
