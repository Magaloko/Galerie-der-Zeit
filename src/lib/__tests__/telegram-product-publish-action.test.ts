import { beforeEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ query: vi.fn(), update: vi.fn(), auth: vi.fn(), publish: vi.fn(), sync: vi.fn() }));
vi.mock('@/lib/telegram/product-channel-sync', () => ({ synchronizeProductChannel: m.sync }));
vi.mock('@/lib/telegram/product-publication', () => ({ publishReviewedTelegramProduct: m.publish }));
vi.mock('@/lib/db', () => ({ query: m.query }));
vi.mock('@/lib/db/produkte', () => ({ produktAktualisieren: m.update }));
vi.mock('@/lib/telegram/webapp-session', () => ({ getWebAppSession: m.auth }));
vi.mock('@/lib/storage/upload', () => ({ bildVerarbeiten: vi.fn() }));
import { produktVollEditAction, produktSchnellEditAction, produktInKanalTgAction } from '@/app/(telegram)/tg/admin/actions';
beforeEach(() => { vi.clearAllMocks(); m.auth.mockResolvedValue({ role:'admin',subjectId:'a' }); m.update.mockResolvedValue({id:'p'}); m.sync.mockResolvedValue({ok:true}); });
it('publishes the catalog and synchronizes the channel in the same action without a prior draft save', async () => {
  m.query.mockResolvedValue({rows:[{name:'Vase',preis:120,kategorie_id:3,image_count:1,pending_photos:0,aktiv:false,b2c_mode:'hidden'}]});
  const result=await produktVollEditAction('p',{name:'Vase',preis:120,kategorie_id:3,aktiv:true,b2c_mode:'visible'},['11111111-1111-4111-8111-111111111111']);
  expect(result.ok).toBe(true);
  expect(m.sync).toHaveBeenCalledWith('p',true);
  expect(m.publish.mock.invocationCallOrder[0]).toBeLessThan(m.sync.mock.invocationCallOrder[0]);
});
it('reports channel failure while preserving successful catalog publication for safe retry', async () => {
  m.query.mockResolvedValue({rows:[{name:'Vase',preis:120,kategorie_id:3,image_count:1,pending_photos:0,aktiv:false,b2c_mode:'hidden'}]});
  m.sync.mockResolvedValue({ok:false,error:'Канал недоступен'});
  expect(await produktVollEditAction('p',{aktiv:true,b2c_mode:'visible'},['11111111-1111-4111-8111-111111111111'])).toMatchObject({ok:true,channelSynced:false,warning:'Канал недоступен'});
});
it('does not hide an already visible product before a failed photo review',async()=>{
  m.query.mockResolvedValue({rows:[{name:'Vase',preis:120,kategorie_id:3,image_count:1,pending_photos:0,aktiv:true,b2c_mode:'visible'}]});
  m.publish.mockRejectedValueOnce(new Error('Фото изменились'));
  expect((await produktVollEditAction('p',{aktiv:true,b2c_mode:'visible'},['11111111-1111-4111-8111-111111111111'])).ok).toBe(false);
  expect(m.update).not.toHaveBeenCalled();
});
it('does not claim a successful channel publication when no channel post exists for an unavailable product',async()=>{
 m.query.mockResolvedValue({rows:[{slug:'hidden-product',name:'Hidden product',preis:120,waehrung:'KZT',hauptbild_url:'/image.jpg'}]});
 m.sync.mockResolvedValue({ok:true,posted:false});
 expect((await produktInKanalTgAction('p')).ok).toBe(false);
});
it('blocks publication of an incomplete draft even when the client bypasses its checklist', async () => {
  m.query.mockResolvedValue({ rows:[{name:'Vase',preis:1,kategorie_id:null,aktiv:false,b2c_mode:'hidden',image_count:0}] });
  expect((await produktVollEditAction('p',{aktiv:true,b2c_mode:'visible'})).ok).toBe(false);
  expect(m.update).not.toHaveBeenCalled();
});
it('checks submitted fields together with saved product data', async () => {
  m.query.mockResolvedValue({ rows:[{name:'Vase',preis:1,kategorie_id:null,aktiv:false,b2c_mode:'hidden',image_count:1}] });
  expect((await produktVollEditAction('p',{aktiv:true,b2c_mode:'visible',preis:120,kategorie_id:3},['11111111-1111-4111-8111-111111111111'])).ok).toBe(true);
  expect(m.update).not.toHaveBeenCalled();
  expect(m.publish).toHaveBeenCalledWith('p',['11111111-1111-4111-8111-111111111111'],expect.objectContaining({aktiv:true,b2c_mode:'visible'}));
  expect(m.publish).toHaveBeenCalledWith('p',['11111111-1111-4111-8111-111111111111'],expect.any(Object));
});
it('allows saving an incomplete hidden draft', async () => {
  expect((await produktVollEditAction('p',{aktiv:false,b2c_mode:'hidden',preis:1})).ok).toBe(true);
  expect(m.update).toHaveBeenCalledWith('p',{aktiv:false,b2c_mode:'hidden',preis:1});
});
it.each([NaN, Infinity, -2])('rejects an invalid runtime price %s', async preis => {
  expect((await produktVollEditAction('p',{preis,aktiv:true,b2c_mode:'visible'})).ok).toBe(false);
  expect(m.update).not.toHaveBeenCalled();
});
it('rejects publication of a deleted product', async () => {
  m.query.mockResolvedValue({rows:[]});
  expect((await produktVollEditAction('p',{aktiv:true,b2c_mode:'visible'})).ok).toBe(false);
  expect(m.update).not.toHaveBeenCalled();
});
it('waits for received photos still being processed', async () => {
  m.query.mockResolvedValue({rows:[{name:'Vase',preis:120,kategorie_id:3,image_count:2,pending_photos:1}]});
  expect((await produktVollEditAction('p',{aktiv:true,b2c_mode:'visible'})).ok).toBe(false);
  expect(m.update).not.toHaveBeenCalled();
});
it('directs legacy quick publish through the review editor', async () => {
  expect((await produktSchnellEditAction({produktId:'p',publish:true})).ok).toBe(false);
  expect(m.query).not.toHaveBeenCalled();
});
it('rejects publishing a hidden draft without the reviewed photo set', async () => {
  m.query.mockResolvedValue({rows:[{name:'Vase',preis:120,kategorie_id:3,image_count:1,aktiv:false,b2c_mode:'hidden'}]});
  expect((await produktVollEditAction('p',{aktiv:true,b2c_mode:'visible'})).ok).toBe(false);
  expect(m.update).not.toHaveBeenCalled();
});
