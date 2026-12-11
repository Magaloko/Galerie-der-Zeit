import { beforeEach, expect, it, vi } from 'vitest';
import type { NextAuthConfig } from 'next-auth';
import type { JWT } from 'next-auth/jwt';
import bcrypt from 'bcryptjs';
const m=vi.hoisted(()=>({config:null as NextAuthConfig|null,query:vi.fn(),verify:vi.fn()}));
vi.mock('next-auth',async()=>({customFetch:(await import('@auth/core')).customFetch,default:(config:NextAuthConfig)=>{m.config=config;return {};} }));
vi.mock('@/lib/db',()=>({query:m.query}));
vi.mock('@/lib/db/admin-2fa',()=>({admin2faVerify:m.verify}));
beforeEach(async()=>{vi.resetModules();vi.clearAllMocks();await import('@/lib/auth/config');});
function readJwt(token:JWT){
 // Auth.js omits `user` when reading an existing JWT, despite its callback type.
 const callback=m.config!.callbacks!.jwt! as (input:{token:JWT})=>Promise<JWT|null>;
 return callback({token});
}
it('rejects an existing admin JWT after account deactivation',async()=>{
 m.query.mockResolvedValue({rows:[{aktiv:false,rolle:'superadmin'}]});
 const result=await readJwt({id:'admin-id',role:'superadmin'});
 expect(result).toBeNull();
});
it('refreshes an existing admin JWT to the current database role',async()=>{
 m.query.mockResolvedValue({rows:[{aktiv:true,rolle:'admin'}]});
 const result=await readJwt({id:'admin-id',role:'superadmin',rolle:'superadmin'});
 expect(result).toMatchObject({role:'admin',rolle:'admin'});
});
it('rejects a deleted admin JWT',async()=>{
 m.query.mockResolvedValue({rows:[]});
 expect(await readJwt({id:'deleted',role:'admin'})).toBeNull();
});
it('rejects an older customer browser JWT after account recovery revokes sessions', async () => {
 m.query.mockResolvedValue({ rows: [{ auth_version: 1 }] });
 expect(await readJwt({ id: 'customer-id', role: 'customer', authVersion: 0 })).toBeNull();
});
it('rejects a deleted or merged customer browser identity', async () => {
 m.query.mockResolvedValue({ rows: [] });
 expect(await readJwt({ id: 'merged-customer', role: 'customer' })).toBeNull();
});
it('accepts a generated eight-character backup code at the credentials boundary',async()=>{
 const hash=await bcrypt.hash('test-password-123',4);
 m.query.mockResolvedValue({rows:[{id:'admin-id',email:'admin@test.invalid',passwort_hash:hash,aktiv:true,rolle:'admin',totp_aktiviert:true}]});
 m.verify.mockResolvedValue(true);
 const providers=m.config!.providers.map(p=>{const b=typeof p==='function'?p():p;return {...b,...b.options};});
 const provider=providers.find(p=>p.id==='credentials')!;
 if(provider.type!=='credentials')throw new Error('credentials required');
 expect(await provider.authorize({email:'admin@test.invalid',password:'test-password-123',totpCode:'AB12_-CD'},new Request('http://localhost'))).toMatchObject({id:'admin-id',role:'admin'});
});
