import {expect,it,vi} from 'vitest';
const m=vi.hoisted(()=>({update:vi.fn()}));
vi.mock('@/lib/auth/config',()=>({requireAdminSession:async()=>({user:{role:'admin'}})}));
vi.mock('@/lib/db/kategorien',()=>({kategorieAktualisieren:m.update}));
vi.mock('@/lib/module-base-server',()=>({getModuleBase:async()=>'/admin'}));
import {kategorieAktualisierenAction} from '@/app/(admin)/admin/kategorien/actions';
it.each([true,false])('persists active=%s from the actual hidden-plus-checkbox form encoding',async active=>{
 const data=new FormData();data.set('name','Test Kategorie');data.set('sortierung','0');data.append('aktiv','false');if(active)data.append('aktiv','true');
 await kategorieAktualisierenAction(1,null,data);
 expect(m.update).toHaveBeenLastCalledWith(1,expect.objectContaining({aktiv:active}));
});
it('clears an explicitly emptied parent selection',async()=>{
 const data=new FormData();data.set('name','Test Kategorie');data.set('sortierung','0');data.set('eltern_id','');data.append('aktiv','true');
 await kategorieAktualisierenAction(1,null,data);
 expect(m.update).toHaveBeenLastCalledWith(1,expect.objectContaining({eltern_id:null}));
});
it.each(['code','beschreibung','bild_url'])('clears an explicitly emptied optional category %s',async field=>{
 const data=new FormData();data.set('name','Test Kategorie');data.set('sortierung','0');data.set('aktiv','true');data.set(field,'');
 await kategorieAktualisierenAction(1,null,data);
 expect(m.update).toHaveBeenLastCalledWith(1,expect.objectContaining({[field]:null}));
});
