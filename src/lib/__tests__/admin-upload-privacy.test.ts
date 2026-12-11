import {expect,it,vi} from 'vitest';
import sharp from 'sharp';
const m=vi.hoisted(()=>({images:[] as Buffer[]}));
vi.mock('@/lib/storage/supabase-storage',()=>({supabaseStorageAktiv:()=>true,supabaseUpload:async(_key:string,buffer:Buffer)=>{m.images.push(buffer);return 'https://images.test/upload';}}));
import {bildVerarbeiten} from '@/lib/storage/upload';
it('removes EXIF including GPS from every persisted product image',async()=>{
 const source=await sharp({create:{width:30,height:20,channels:3,background:'red'}}).jpeg().withMetadata({exif:{IFD0:{Artist:'Private Artist'},IFD3:{GPSLatitudeRef:'N',GPSLatitude:'48/1 0/1 0/1',GPSLongitudeRef:'E',GPSLongitude:'2/1 0/1 0/1'}}}).toBuffer();
 expect((await sharp(source).metadata()).exif?.length).toBeGreaterThan(0);
 await bildVerarbeiten(new File([new Uint8Array(source)],'photo.jpg',{type:'image/jpeg'}));
 expect(m.images.length).toBeGreaterThanOrEqual(4);
 for(const image of m.images)expect((await sharp(image).metadata()).exif).toBeUndefined();
});
