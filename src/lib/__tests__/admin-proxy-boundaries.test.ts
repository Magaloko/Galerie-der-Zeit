import { expect,it,vi } from 'vitest';
import { NextRequest } from 'next/server';
import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server';
vi.mock('@/lib/auth/config',()=>({auth:(fn:unknown)=>fn}));
import proxy,{config} from '@/proxy';
it('matches the credentials callback before applying the login limit',()=>{
 expect(unstable_doesMiddlewareMatch({config,nextConfig:{},url:'https://galerie.test/api/auth/callback/credentials'})).toBe(true);
});
it('limits repeated authentication POSTs from the same client',async()=>{
 const statuses:number[]=[];
 for(let i=0;i<12;i++){
 const request=new NextRequest('https://galerie.test/api/auth/callback/credentials',{method:'POST',headers:{'x-real-ip':'192.0.2.44'}});
 const response=await proxy(request as never,{} as never);if(!response)throw new Error('Proxy response missing');statuses.push(response.status);
 }
 expect(statuses.slice(0,10)).not.toContain(429);expect(statuses[10]).toBe(429);
});
it('does not reset the authentication quota when the user agent changes',async()=>{
 const statuses:number[]=[];
 for(let i=0;i<12;i++){
  const request=new NextRequest('https://galerie.test/api/auth/callback/credentials',{method:'POST',headers:{'x-real-ip':'192.0.2.45','user-agent':'different-agent-'+i}});
  const response=await proxy(request as never,{} as never);if(!response)throw new Error('Proxy response missing');statuses.push(response.status);
 }
 expect(statuses[10]).toBe(429);
});
it.each(['/admin','/app','/affiliate'])('sends customers from %s to their own account without looping',async path=>{
 const req=new NextRequest('https://galerie.test'+path);
 Object.assign(req,{auth:{user:{id:'customer',role:'customer'}}});
 const response=await proxy(req as never,{} as never);
 if(!response)throw new Error('Proxy response missing');
 expect(response.headers.get('location')).toBe('https://galerie.test/kunde');
});
it.each([['/admin/loyalty/scan','camera=(self)'],['/app/loyalty/scan','camera=(self)'],['/admin','camera=()']])('applies the actual document camera policy for %s',async(path,expected)=>{
 const req=new NextRequest('https://galerie.test'+path,path.startsWith('/app')?{headers:{'sec-ch-ua-mobile':'?1'}}:undefined);Object.assign(req,{auth:{user:{id:'operator',role:'admin'}}});
 const response=await proxy(req as never,{} as never);if(!response)throw new Error('Proxy response missing');
 expect(response.headers.get('permissions-policy')).toContain(expected);
});
it.each(['/tg','/tg/instagram'])('omits X-Frame-Options on %s so Telegram Web can iframe the Mini App',async path=>{
 const req=new NextRequest('https://galerie.test'+path);
 const response=await proxy(req as never,{} as never);if(!response)throw new Error('Proxy response missing');
 expect(response.headers.get('x-frame-options')).toBeNull();
 expect(response.headers.get('content-security-policy')).toContain('frame-ancestors');
 expect(response.headers.get('content-security-policy')).toContain('https://web.telegram.org');
});
it('keeps X-Frame-Options DENY on /admin',async()=>{
 const req=new NextRequest('https://galerie.test/admin');Object.assign(req,{auth:{user:{id:'operator',role:'admin'}}});
 const response=await proxy(req as never,{} as never);if(!response)throw new Error('Proxy response missing');
 expect(response.headers.get('x-frame-options')).toBe('DENY');
});
it('redirects Telegram Mini App launches hitting /api/auth/callback/telegram to /tg',async()=>{
 const req=new NextRequest('https://galerie.test/api/auth/callback/telegram?tgWebAppStartParam=item_123');
 const response=await proxy(req as never,{} as never);if(!response)throw new Error('Proxy response missing');
 expect(response.status).toBe(307);
 expect(response.headers.get('location')).toBe('https://galerie.test/tg?tgWebAppStartParam=item_123');
});
it('does not redirect real Telegram OIDC callbacks with code parameter',async()=>{
 const req=new NextRequest('https://galerie.test/api/auth/callback/telegram?code=oauth-code-123');
 const response=await proxy(req as never,{} as never);if(!response)throw new Error('Proxy response missing');
 expect(response.status).not.toBe(307);
 expect(response.headers.get('location')).toBeNull();
});
it.each(['/affiliate/programm','/affiliate/registrieren','/affiliate/agb'])('lets removed public affiliate route %s pass through to 404 without redirecting to login',async path=>{
 const req=new NextRequest('https://galerie.test'+path);
 const response=await proxy(req as never,{} as never);if(!response)throw new Error('Proxy response missing');
 expect(response.headers.get('location')).toBeNull();
});
