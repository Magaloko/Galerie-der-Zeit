import { beforeEach, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
const m=vi.hoisted(()=>({auth:vi.fn(),query:vi.fn(),remove:vi.fn(),main:vi.fn(),sort:vi.fn(),insert:vi.fn(),upload:vi.fn(),sync:vi.fn(),cache:vi.fn()}));
vi.mock('@/lib/auth/config',()=>({requireAdminSession:m.auth}));
vi.mock('@/lib/db',()=>({query:m.query}));
vi.mock('@/lib/db/bilder',()=>({bildLoeschen:m.remove,hauptbildSetzen:m.main,bilderSortierungAktualisieren:m.sort,bildAltTextUpdate:vi.fn(),bildEinfuegen:m.insert,bilderFuerProdukt:vi.fn().mockResolvedValue([])}));
vi.mock('@/lib/storage/upload',()=>({bildVerarbeiten:m.upload,bildLoeschenVonDisk:vi.fn().mockResolvedValue(undefined)}));
vi.mock('@/lib/telegram/product-channel-sync',()=>({synchronizeProductChannel:m.sync}));
vi.mock('@/lib/cache/public-catalog',()=>({revalidatePublicCatalogCache:m.cache}));
import { PATCH, DELETE } from '@/app/api/bilder/[id]/route';
import { POST } from '@/app/api/bilder/route';
beforeEach(()=>{vi.clearAllMocks();m.auth.mockResolvedValue({user:{id:'admin'}});m.query.mockResolvedValue({rows:[{id:'image',produkt_id:'product'}]});m.remove.mockResolvedValue({id:'image',produkt_id:'product',url:'/test.jpg'});m.sync.mockResolvedValue({ok:true});m.upload.mockResolvedValue({url:'/new.jpg'});m.insert.mockResolvedValue({id:'new-image',produkt_id:'product',url:'/new.jpg'});});
it('synchronizes the actual product and invalidates catalog after choosing its main photo',async()=>{
 const response=await PATCH(new NextRequest('http://localhost/api/bilder/image',{method:'PATCH',body:JSON.stringify({ist_hauptbild:true,produkt_id:'product'})}),{params:Promise.resolve({id:'image'})});
 expect(response.status).toBe(200);expect(m.sync).toHaveBeenCalledWith('product',false);expect(m.cache).toHaveBeenCalled();
});
it('synchronizes the actual product and invalidates catalog after deleting a photo',async()=>{
 expect((await DELETE(new NextRequest('http://localhost/api/bilder/image',{method:'DELETE'}),{params:Promise.resolve({id:'image'})})).status).toBe(204);
 expect(m.sync).toHaveBeenCalledWith('product',false);expect(m.cache).toHaveBeenCalled();
});
it('synchronizes and invalidates catalog after an upload in the web app',async()=>{
 const form=new FormData();form.set('datei',new File(['test'],'photo.png',{type:'image/png'}));form.set('produkt_id','product');
 const response=await POST(new NextRequest('http://localhost/api/bilder',{method:'POST',body:form}));
 expect(response.status).toBe(201);expect(m.sync).toHaveBeenCalledWith('product',false);expect(m.cache).toHaveBeenCalled();
});
