import { beforeEach, expect, it, vi } from 'vitest';
const m=vi.hoisted(()=>({auth:vi.fn(),cancel:vi.fn(),update:vi.fn(),archive:vi.fn(),paid:vi.fn()}));
vi.mock('@/lib/auth/config',()=>({requireAdminSession:m.auth}));
vi.mock('@/lib/module-base-server',()=>({getModuleBase:async()=>'/admin'}));
vi.mock('@/lib/db/orders',()=>({orderCanceln:m.cancel,orderStatusUpdate:m.update,orderNotizenAktualisieren:vi.fn(),orderErstellen:vi.fn()}));
vi.mock('@/lib/db/order-admin-archive',()=>({setOrderAdminArchived:m.archive}));
vi.mock('@/lib/db/audit-log',()=>({auditLog:vi.fn()}));
vi.mock('@/lib/payment/paid-effects',()=>({orderPaidFinalisierungAnstossen:m.paid}));
import { statusInlineAction, bestellungStornierenAction } from '@/app/(admin)/admin/bestellungen/actions';
import { orderArchiveAction } from '@/app/(admin)/admin/bestellungen/archive-action';
const id='11111111-1111-4111-8111-111111111111';
beforeEach(()=>{vi.resetAllMocks();m.auth.mockResolvedValue({user:{id:'admin',role:'admin'}});});
it('requires a fresh admin for status, cancellation and archive',async()=>{
  m.auth.mockResolvedValue(null);
  expect((await statusInlineAction(id,'cancelled')).ok).toBe(false);
  expect((await bestellungStornierenAction(id,'Тест')).ok).toBe(false);
  expect((await orderArchiveAction({id,archived:true})).ok).toBe(false);
  expect(m.cancel).not.toHaveBeenCalled();expect(m.archive).not.toHaveBeenCalled();
});
it('uses the existing cancellation workflow and preserves its payment guards',async()=>{
  await statusInlineAction(id,'cancelled','Тестовый заказ');
  expect(m.cancel).toHaveBeenCalledWith(id,'Тестовый заказ');
  m.cancel.mockRejectedValue(new Error('Aktive Providerzahlung muss vor der Stornierung terminal fehlschlagen'));
  expect(await statusInlineAction(id,'cancelled')).toMatchObject({ok:false,error:expect.stringContaining('незавершённый платёж')});
  expect(m.update).not.toHaveBeenCalled();
});
it('returns an actionable error instead of an uncaught invalid status transition',async()=>{
  m.update.mockRejectedValue(new Error('Ungültiger Order-Statusübergang: cancelled → paid'));
  expect(await statusInlineAction(id,'paid')).toMatchObject({ok:false,error:expect.stringContaining('переход статуса')});
  expect(m.paid).not.toHaveBeenCalled();
});
it('rejects malformed IDs, refund shortcuts and overlong reasons',async()=>{
  expect((await statusInlineAction('bad','paid')).ok).toBe(false);
  expect((await statusInlineAction(id,'refunded')).ok).toBe(false);
  expect((await bestellungStornierenAction(id,'x'.repeat(501))).ok).toBe(false);
  expect(m.update).not.toHaveBeenCalled();expect(m.cancel).not.toHaveBeenCalled();
});
it('takes archive actor only from the authenticated server session',async()=>{
  expect(await orderArchiveAction({id,archived:true})).toEqual({ok:true});
  expect(m.archive).toHaveBeenCalledWith('admin',id,true);
  expect((await orderArchiveAction({id,archived:true,actorId:'other'} as never)).ok).toBe(false);
});
it('reports failure if the order no longer exists',async()=>{
  m.archive.mockRejectedValue(new Error('archive-missing'));
  expect(await orderArchiveAction({id,archived:true})).toEqual({ok:false,error:'Заказ не найден.'});
});
