import { beforeEach, expect, it, vi } from 'vitest';
const m=vi.hoisted(()=>({auth:vi.fn(),update:vi.fn(),publish:vi.fn(),sync:vi.fn(),images:vi.fn(),attributes:vi.fn()}));
vi.mock('@/lib/auth/config',()=>({requireAdminSession:m.auth,auth:m.auth}));
vi.mock('@/lib/db/produkte',()=>({produktAktualisieren:m.update}));
vi.mock('@/lib/module-base-server',()=>({getModuleBase:vi.fn().mockResolvedValue('/app')}));
vi.mock('@/lib/db/bilder',()=>({bilderFuerProdukt:m.images}));
vi.mock('@/lib/db/kategorie-attribute',()=>({fehlendePflichtAttribute:m.attributes}));
vi.mock('@/lib/telegram/product-publication',()=>({publishReviewedTelegramProduct:m.publish}));
vi.mock('@/lib/telegram/product-channel-sync',()=>({synchronizeProductChannel:m.sync}));
import { produktAktualisierenAction, produktQuickToggleAction } from '@/app/(admin)/admin/produkte/actions';
beforeEach(()=>{vi.resetAllMocks();m.attributes.mockResolvedValue([]);m.auth.mockResolvedValue({user:{id:'admin'}});m.images.mockResolvedValue([{id:'image'}]);m.update.mockResolvedValue({id:'p'});m.sync.mockResolvedValue({ok:true});});
function form(){const f=new FormData();f.set('name','Ваза');f.set('preis','120');f.set('kategorie_id','3');f.set('zustand','gut');f.set('lagerbestand','1');f.set('waehrung','KZT');f.set('aktiv','false');f.set('b2c_mode','hidden');f.set('intent','publish');return f;}
it('publishes the complete web/app form without first saving the hidden draft',async()=>{
 const result=await produktAktualisierenAction('p',null,form());
 expect(result?.errors).toBeUndefined();
 expect(m.publish).toHaveBeenCalledWith('p',['image'],expect.objectContaining({name:'Ваза',preis:120}));
 expect(m.sync).toHaveBeenCalledWith('p',true);
});
it('refuses direct web/app publication without photos',async()=>{
 m.images.mockResolvedValue([]);
 const result=await produktAktualisierenAction('p',null,form());
 expect(result?.errors).toBeDefined();expect(m.update).not.toHaveBeenCalled();expect(m.publish).not.toHaveBeenCalled();
});
it('keeps a published product active after a normal save with hidden checkbox defaults',async()=>{
 const f=form();f.delete('intent');f.append('aktiv','true');f.set('b2c_mode','visible');f.set('featured','false');f.append('featured','true');
 await produktAktualisierenAction('p',null,f);
 expect(m.update).toHaveBeenCalledWith('p',expect.objectContaining({aktiv:true,featured:true}));
});
it('does not hide or partially save an existing live product when photo review fails',async()=>{
 m.publish.mockRejectedValueOnce(new Error('Фото изменились'));
 const result=await produktAktualisierenAction('p',null,form());
 expect(result?.errors).toBeDefined();expect(m.update).not.toHaveBeenCalled();expect(m.sync).not.toHaveBeenCalled();
});
it('synchronizes a product hidden from the web/app list without undoing the successful hide on channel failure',async()=>{
 m.sync.mockResolvedValue({ok:false,error:'Канал недоступен'});
 expect(await produktQuickToggleAction('p','aktiv',false)).toMatchObject({ok:true,warning:'Канал недоступен'});
 expect(m.sync).toHaveBeenCalledWith('p',false);
});
