import { beforeEach,expect,it,vi } from 'vitest';
const m=vi.hoisted(()=>({ auth:vi.fn(),set:vi.fn(),sync:vi.fn(),cache:vi.fn(),path:vi.fn(),audit:vi.fn() }));
vi.mock('@/lib/vip/auth',()=>({ requireVipAdmin:m.auth }));
vi.mock('@/lib/telegram/product-archive',()=>({ setTelegramProductArchived:m.set,ProductArchiveBlocked:class extends Error {} }));
vi.mock('@/lib/telegram/product-channel-sync',()=>({ synchronizeProductChannel:m.sync }));
vi.mock('@/lib/cache/public-catalog',()=>({ revalidatePublicCatalogCache:m.cache }));
vi.mock('next/cache',()=>({ revalidatePath:m.path }));
vi.mock('@/lib/db/audit-log',()=>({ auditLog:m.audit }));
import { produktArchivierenAction } from '@/app/(telegram)/tg/admin/produkte/archive-action';
const input={id:'11111111-1111-4111-8111-111111111111',name:'Ваза',operation:'archive' as const,confirmed:true as const};
beforeEach(()=>{vi.resetAllMocks();m.auth.mockResolvedValue({id:'admin'});m.sync.mockResolvedValue({ok:true});});
it('authorizes before archive or channel access',async()=>{
  m.auth.mockResolvedValue(null);expect((await produktArchivierenAction(input)).ok).toBe(false);expect(m.set).not.toHaveBeenCalled();expect(m.sync).not.toHaveBeenCalled();
});
it.each([{confirmed:false},{id:'invalid'},{name:''},{operation:'remove'},{extra:true}])('rejects unconfirmed or malformed archive requests %j',async bad=>{
  expect((await produktArchivierenAction({...input,...bad} as never)).ok).toBe(false);expect(m.set).not.toHaveBeenCalled();
});
it('archives with the authenticated actor and synchronizes only existing posts',async()=>{
  expect((await produktArchivierenAction(input)).ok).toBe(true);expect(m.set).toHaveBeenCalledWith(input.id,input.name,true,'admin');expect(m.sync).toHaveBeenCalledWith(input.id,false);expect(m.audit).toHaveBeenCalledWith(expect.objectContaining({action:'product.archived',actorId:'admin'}));
});
it('restores a hidden draft without any channel send',async()=>{
  expect((await produktArchivierenAction({...input,operation:'restore'})).ok).toBe(true);expect(m.set).toHaveBeenCalledWith(input.id,input.name,false,'admin');expect(m.sync).not.toHaveBeenCalled();
});
it('reports archive success separately from an unsuccessful channel edit',async()=>{
  m.sync.mockResolvedValue({ok:false,error:'Проверьте старый пост'});expect(await produktArchivierenAction(input)).toMatchObject({ok:true,warning:'Проверьте старый пост'});
});
it('never exposes private database error details',async()=>{
  m.set.mockRejectedValue(new Error('private database constraint detail'));expect(await produktArchivierenAction(input)).toMatchObject({ok:false,error:'Не удалось изменить архив. Попробуйте ещё раз.'});expect(m.sync).not.toHaveBeenCalled();
});
