import { beforeEach, expect, it, vi } from 'vitest';
const m=vi.hoisted(()=>({query:vi.fn(), broadcast:vi.fn(), token:vi.fn(), media:vi.fn(), text:vi.fn(), caption:vi.fn(), remove:vi.fn(), inTransaction:false, statusInside:[] as boolean[]}));
vi.mock('@/lib/db',()=>({query:m.query,withTransaction:async(fn:(client:{query:typeof m.query})=>unknown)=>{m.inTransaction=true;try{return await fn({query:m.query});}finally{m.inTransaction=false;}}}));
vi.mock('@/lib/telegram/neuheiten',()=>({broadcastProduktInKanal:m.broadcast,loadBroadcastBotToken:m.token}));
vi.mock('@/lib/telegram/client',()=>({editMessageMedia:m.media,editMessageText:m.text,editMessageCaption:m.caption,deleteMessage:m.remove}));
vi.mock('@/lib/telegram/product-channel-gallery',()=>({appendChannelGallery:async()=>({ok:true})}));
import { synchronizeProductChannel } from '@/lib/telegram/product-channel-sync';
let product:Record<string,unknown>, posts:Record<string,unknown>[];
beforeEach(()=>{
 vi.resetAllMocks();
 product={id:'p',slug:'vase',name:'Vase',preis:120,waehrung:'KZT',hauptbild_url:'https://example.invalid/third.jpg',aktiv:true,b2c_mode:'visible',verkauft:false,lagerbestand:1};
 posts=[{id:'post',chat_id:'@galerie',message_id:123,state:'sent',content_kind:'photo'}];
 m.statusInside=[];
 m.query.mockImplementation(async(sql:string)=>{if(sql.includes('kanal_sync_fehler'))m.statusInside.push(m.inTransaction);return {rows:sql.includes('FROM sebo.produkte')?[product]:sql.includes('FROM sebo.telegram_product_posts')?posts:[]};});
 m.broadcast.mockResolvedValue({ok:true});m.token.mockResolvedValue('test-token');
});
it('creates once on explicit publication then refreshes the known message from canonical data',async()=>{
 expect(await synchronizeProductChannel('p',true)).toMatchObject({ok:true});
 expect(m.broadcast).toHaveBeenCalledWith(expect.objectContaining({name:'Vase',hauptbild_url:product.hauptbild_url}));
 expect(m.media).toHaveBeenCalledWith('test-token','@galerie',123,expect.objectContaining({media:product.hauptbild_url,caption:expect.stringContaining('Vase')}),expect.any(Object));
});
it('updates the existing message on save without creating a duplicate',async()=>{
 await synchronizeProductChannel('p',false);
 expect(m.broadcast).not.toHaveBeenCalled();expect(m.media).toHaveBeenCalledOnce();
});
it('marks hidden products unavailable and removes all purchase links',async()=>{
 product.aktiv=false;
  product.name='Private draft name';product.preis=999999;product.kurzbeschreibung='Private new description';
 await synchronizeProductChannel('p',false);
 expect(m.broadcast).not.toHaveBeenCalled();
  expect(m.media).not.toHaveBeenCalled();
  expect(m.caption.mock.calls[0][3]).toContain('Недоступно');
  expect(m.caption.mock.calls[0][3]).not.toContain('Private');
  expect(m.caption.mock.calls[0][4].reply_markup.inline_keyboard).toEqual([]);
});
it('marks sold products sold instead of advertising availability',async()=>{
 product.verkauft=true;
 await synchronizeProductChannel('p',false);
  expect(m.caption.mock.calls[0][3]).toContain('Продано');
});
it('does not mark zero stock as a completed sale without a sold product state',async()=>{
 product.lagerbestand=0;
 await synchronizeProductChannel('p',false);
 expect(m.caption.mock.calls[0]?.[3]).toContain('Недоступно');
 expect(m.caption.mock.calls[0]?.[3]).not.toContain('Продано');
});
it('keeps a public teaser synchronized without exposing its private price',async()=>{
 product.b2c_mode='teaser';product.preis=987654;
 await synchronizeProductChannel('p',false);
 expect(m.media.mock.calls[0]?.[3].caption).toContain('Vase');
 expect(m.media.mock.calls[0]?.[3].caption).not.toContain('987');
 expect(m.media.mock.calls[0]?.[3].caption).toContain('Цена по запросу');
});
it('does not create a post when saving an unposted draft',async()=>{
 posts=[];product.aktiv=false;
 expect(await synchronizeProductChannel('p',false)).toMatchObject({ok:true});
 expect(m.token).not.toHaveBeenCalled();expect(m.broadcast).not.toHaveBeenCalled();
});
it('never retries an ambiguous initial send as a new publication',async()=>{
 posts[0].state='uncertain';m.broadcast.mockResolvedValue({ok:false,error:'Проверьте канал'});
 expect(await synchronizeProductChannel('p',true)).toMatchObject({ok:false});
 expect(m.media).not.toHaveBeenCalled();
});
it('reports failed edits and permits idempotent retry using the same message ID',async()=>{
 m.media.mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce(true);
 expect(await synchronizeProductChannel('p',false)).toMatchObject({ok:false});
  expect(m.query.mock.calls.some(([sql,values])=>sql.includes('kanal_sync_fehler') && values[1])).toBe(true);
 expect(await synchronizeProductChannel('p',false)).toMatchObject({ok:true});
 expect(m.broadcast).not.toHaveBeenCalled();
 expect(m.media.mock.calls.map(call=>call[2])).toEqual([123,123]);
});
it('accepts an unchanged message after a successful but unacknowledged edit',async()=>{
 m.media.mockRejectedValue(new Error('Bad Request: message is not modified'));
 expect(await synchronizeProductChannel('p',false)).toMatchObject({ok:true});
});
it('loads the token using the existing transaction connection instead of a nested pool checkout',async()=>{
 await synchronizeProductChannel('p',false);
 expect(m.token).toHaveBeenCalledWith(expect.any(Function));
});
it('persists the synchronization status while holding the same product lock',async()=>{
 await synchronizeProductChannel('p',false);
 expect(m.statusInside).toEqual([true]);
});
it('includes the current product description in the channel caption',async()=>{
 product.kurzbeschreibung='Новая латунная ваза';
 await synchronizeProductChannel('p',false);
 expect(m.media.mock.calls[0][3].caption).toContain('Новая латунная ваза');
});
it('preserves both existing product and curator deep links after an update',async()=>{
 const original=m.query.getMockImplementation()!;
 m.query.mockImplementation(async(sql:string)=>sql.includes('SELECT username FROM')?{rows:[{username:'galerie_bot'}]}:original(sql));
 await synchronizeProductChannel('p',false);
 expect(m.media.mock.calls[0][4].reply_markup.inline_keyboard.flat().map((button:{url:string})=>button.url)).toEqual(['https://t.me/galerie_bot?startapp=item_p','https://t.me/galerie_bot?startapp=ask_p']);
});

it('updates the existing caption with location without exposing unrelated metadata or creating another post',async()=>{
 product.versandstandort='almaty';product.meta={sourcing:{private:'do-not-publish'}};
 await synchronizeProductChannel('p',false);
 expect(m.broadcast).not.toHaveBeenCalled();
 const caption=m.media.mock.calls[0][3].caption;
 expect(caption).toContain('Местонахождение: Алматы');expect(caption).not.toContain('do-not-publish');
});

it('updates every known album photo and its separate product text without adding buttons to media',async()=>{
 product.bilder=['https://example.test/new-a','https://example.test/new-b'];
 posts[0].content_kind='album';posts[0].media_messages=[{message_id:11,url:'a'},{message_id:12,url:'b'}];
 await synchronizeProductChannel('p',false);
 expect(m.media.mock.calls.map(call=>[call[2],call[3].media])).toEqual([[11,'https://example.test/new-a'],[12,'https://example.test/new-b']]);
 expect(m.media.mock.calls.every(call=>!call[3].caption && !call[4])).toBe(true);
 expect(m.text).toHaveBeenCalledWith('test-token','@galerie',123,expect.stringContaining('Vase'),expect.any(Object));
});
it('removes a deleted trailing album image and keeps the surviving photo IDs',async()=>{
 product.bilder=['https://example.test/a'];posts[0].content_kind='album';
 posts[0].media_messages=[{message_id:11,url:'a'},{message_id:12,url:'b'}];
 expect((await synchronizeProductChannel('p',false)).ok).toBe(true);
 expect(m.remove).toHaveBeenCalledWith('test-token','@galerie',12);
});
it('reports Telegram age/permission limits when an old image cannot be removed',async()=>{
 product.bilder=['https://example.test/a'];posts[0].content_kind='album';
 posts[0].media_messages=[{message_id:11,url:'a'},{message_id:12,url:'b'}];
 m.remove.mockRejectedValue(new Error("message can't be deleted"));
 expect((await synchronizeProductChannel('p',false)).ok).toBe(false);
});
it('does not claim success when the final image of an old photo post was deleted',async()=>{
 product.bilder=[];product.hauptbild_url=null;
 expect((await synchronizeProductChannel('p',false)).ok).toBe(false);
 expect(m.query.mock.calls.some(([sql,args])=>sql.includes('kanal_sync_fehler') && args[1])).toBe(true);
});
it('reconciles every image after a partial reorder even when the owner restores the old order',async()=>{
 posts[0].content_kind='album';posts[0].media_messages=[{message_id:11,url:'a'},{message_id:12,url:'b'}];
 product.bilder=['b','a'];m.media.mockResolvedValueOnce(true).mockRejectedValueOnce(new Error('timeout')).mockResolvedValue(true);
 expect((await synchronizeProductChannel('p',false)).ok).toBe(false);
 product.bilder=['a','b'];
 expect((await synchronizeProductChannel('p',false)).ok).toBe(true);
 expect(m.media.mock.calls.map(call=>call[2])).toEqual([11,12,11,12]);
});
