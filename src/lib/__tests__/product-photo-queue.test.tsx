// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BildUploadZone } from '@/components/produkte/bild-upload-zone';
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('uploads three selected photos sequentially and keeps every successful response',async()=>{
 const requests:FakeXHR[]=[];
 class FakeXHR {
  upload={onprogress:null};status=201;responseText='';onload=()=>{};onerror=()=>{};onabort=()=>{};
  open(){};send(){requests.push(this);}abort(){this.onabort();}
 }
 vi.stubGlobal('XMLHttpRequest',FakeXHR);
 const onUpload=vi.fn();
 const {container}=render(<BildUploadZone produktId="product" onUpload={onUpload}/>);
 fireEvent.change(container.querySelector('input[type=file]')!,{target:{files:[1,2,3].map(n=>new File([String(n)],`${n}.png`,{type:'image/png'}))}});
 await waitFor(()=>expect(requests).toHaveLength(1));
 for(let index=0;index<3;index++){
  requests[index].responseText=JSON.stringify({id:`image-${index}`});requests[index].onload();
  await waitFor(()=>expect(onUpload).toHaveBeenCalledTimes(index+1));
  if(index<2)await waitFor(()=>expect(requests).toHaveLength(index+2));
 }
 expect(onUpload.mock.calls.map(([image])=>image.id)).toEqual(['image-0','image-1','image-2']);
});
it('cancels a queued third image without uploading it or submitting the product form',async()=>{
 const requests:FakeXHR[]=[];
 class FakeXHR {upload={onprogress:null};status=201;responseText='{}';onload=()=>{};onerror=()=>{};onabort=()=>{};open(){};send(){requests.push(this);}abort(){this.onabort();}}
 vi.stubGlobal('XMLHttpRequest',FakeXHR);
 const submit=vi.fn(),uploaded=vi.fn();
 const {container}=render(<form onSubmit={event=>{event.preventDefault();submit();}}><BildUploadZone produktId="product" onUpload={uploaded}/></form>);
 fireEvent.change(container.querySelector('input[type=file]')!,{target:{files:[1,2,3].map(n=>new File([String(n)],`${n}.png`,{type:'image/png'}))}});
 await waitFor(()=>expect(requests).toHaveLength(1));
 fireEvent.click(screen.getAllByRole('button',{name:'Отменить'})[2]);
 expect(submit).not.toHaveBeenCalled();
 requests[0].onload();await waitFor(()=>expect(requests).toHaveLength(2));
 requests[1].onload();await waitFor(()=>expect(uploaded).toHaveBeenCalledTimes(2));
 expect(requests).toHaveLength(2);
});
