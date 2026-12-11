import { describe, beforeAll, afterAll, it, expect, vi } from 'vitest';
import bcrypt from 'bcryptjs';
import { setupTestSchema, getTestPool, teardownTestDb, testDbAvailable } from './test-db';
import { __setPoolForTesting } from '@/lib/db';
const browser=vi.hoisted(()=>({cookies:new Map<string,string>()}));
vi.mock('next/headers',()=>({
  headers:async()=>new Headers({host:'localhost:3000','x-forwarded-proto':'http'}),
  cookies:async()=>({set:(name:string,value:string)=>browser.cookies.set(name,value),get:(name:string)=>({value:browser.cookies.get(name)})}),
}));
vi.mock('next/navigation',()=>({redirect:(url:string)=>{throw new Error('TEST_REDIRECT:'+url);}}));
let loginWithRoleRedirect: typeof import('@/lib/auth/login-redirect').loginWithRoleRedirect;

describe.skipIf(!testDbAvailable())('admin login through real Auth.js',()=>{
beforeAll(async()=>{
  vi.stubEnv('AUTH_SECRET','isolated-local-test-secret-not-production');
  ({loginWithRoleRedirect}=await import('@/lib/auth/login-redirect'));
  await setupTestSchema(); __setPoolForTesting(getTestPool());
  await getTestPool()!.query('INSERT INTO sebo.benutzer(email,passwort_hash,rolle,aktiv,totp_aktiviert) VALUES ($1,$2,$3,true,false)',[
    'login-regression@test.invalid',await bcrypt.hash('local-only-password-123',12),'superadmin',
  ]);
});
afterAll(async()=>{__setPoolForTesting(null);await teardownTestDb();vi.unstubAllEnvs();});
it('authenticates a real admin without TOTP through Auth.js and sets a session before redirect',async()=>{
  const form=new FormData();form.set('email','login-regression@test.invalid');form.set('password','local-only-password-123');
  await expect(loginWithRoleRedirect(form,'/app')).rejects.toThrow('TEST_REDIRECT:http://localhost:3000/post-login?fallback=%2Fapp');
  expect([...browser.cookies.keys()].some(key=>key.includes('session-token'))).toBe(true);
  const cookie=[...browser.cookies.entries()].find(([key])=>key.includes('session-token'))!;
  const { decode }=await import('next-auth/jwt');
  expect(await decode({token:cookie[1],salt:cookie[0],secret:process.env.AUTH_SECRET!})).toMatchObject({role:'superadmin',email:'login-regression@test.invalid'});
});
it('rejects wrong passwords and inactive admins without issuing a session',async()=>{
  browser.cookies.clear();
  const form=new FormData();form.set('email','login-regression@test.invalid');form.set('password','wrong-local-password');
  expect(await loginWithRoleRedirect(form,'/app')).toHaveProperty('error');
  await getTestPool()!.query("UPDATE sebo.benutzer SET aktiv=false WHERE email='login-regression@test.invalid'");
  form.set('password','local-only-password-123');
  expect(await loginWithRoleRedirect(form,'/app')).toHaveProperty('error');
  expect([...browser.cookies.keys()].some(key=>key.includes('session-token'))).toBe(false);
  await getTestPool()!.query("UPDATE sebo.benutzer SET aktiv=true WHERE email='login-regression@test.invalid'");
});
it('still requires TOTP before creating a session when enabled',async()=>{
  await getTestPool()!.query("UPDATE sebo.benutzer SET totp_aktiviert=true WHERE email='login-regression@test.invalid'");
  const form=new FormData();form.set('email','login-regression@test.invalid');form.set('password','local-only-password-123');
  expect(await loginWithRoleRedirect(form,'/app')).toEqual({ok:true,requiresTotp:true});
  expect([...browser.cookies.keys()].some(key=>key.includes('session-token'))).toBe(false);
});

});
