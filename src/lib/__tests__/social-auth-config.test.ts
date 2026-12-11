import { beforeEach, expect, it, vi } from 'vitest';
import type { NextAuthConfig } from 'next-auth';
const m=vi.hoisted(()=>({config:null as NextAuthConfig|null,issue:vi.fn(),finish:vi.fn(),get:vi.fn(),set:vi.fn()}));
vi.mock('next-auth',async()=>({customFetch:(await import('@auth/core')).customFetch,default:(config:NextAuthConfig)=>{m.config=config;return {};} }));
vi.mock('next/headers',()=>({cookies:async()=>({get:m.get,set:m.set})}));
vi.mock('@/lib/auth/social-login',()=>({issueSocialProof:m.issue,finishSocialLogin:m.finish}));
beforeEach(async()=>{
  vi.resetModules();vi.clearAllMocks();
  vi.stubEnv('AUTH_GOOGLE_ID','google-test-id');vi.stubEnv('AUTH_GOOGLE_SECRET','google-test-secret');
  vi.stubEnv('AUTH_TELEGRAM_ID','123456');vi.stubEnv('AUTH_TELEGRAM_SECRET','telegram-test-secret');
  await import('@/lib/auth/config');
});
it('redirects verified OAuth to a browser-bound proof, never directly issues a session',async()=>{
  m.issue.mockResolvedValue('a'.repeat(64));
  expect(typeof m.config!.callbacks!.signIn).toBe('function');
  const callback=m.config!.callbacks!.signIn!;
  const result=await callback({user:{id:'provider-id'},account:{provider:'google',type:'oidc',providerAccountId:'g1'},profile:{sub:'g1',email:'x@example.com',email_verified:true}});
  expect(result).toBe('/login/social');
  expect(m.issue).toHaveBeenCalledWith({provider:'google',subject:'g1',email:'x@example.com'});
  expect(m.set).toHaveBeenCalledWith('gdt-browser-proof','a'.repeat(64),expect.objectContaining({httpOnly:true,sameSite:'lax',path:'/',maxAge:300}));
});
it('completes sign-in only using the HttpOnly proof and validated account type',async()=>{
  const providers=m.config!.providers.map(p=>{const base=typeof p==='function'?p():p;return {...base,...base.options};});
  const provider=providers.find(p=>p.id==='social-complete')!;
  if(provider.type!=='credentials') throw new Error('Credentials required');
  m.get.mockReturnValue({value:'a'.repeat(64)});
  m.finish.mockResolvedValue({id:'local-id',role:'customer',rolle:'customer'});
  expect(await provider.authorize({accountType:'customer',password:'proof-password',totpCode:'123456',ticket:'attacker-ticket'},new Request('http://localhost'))).toMatchObject({id:'local-id',role:'customer'});
  expect(m.finish).toHaveBeenCalledWith('a'.repeat(64),{accountType:'customer',password:'proof-password',totpCode:'123456'});
  m.get.mockReturnValue(undefined);m.finish.mockClear();
  expect(await provider.authorize({accountType:'customer',ticket:'attacker-ticket'},new Request('http://localhost'))).toBeNull();
  expect(m.finish).not.toHaveBeenCalled();
});
it('rejects unverified Google and unsupported providers before proof creation',async()=>{
  for(const provider of ['google','unknown']) {
    expect(await m.config!.callbacks!.signIn!({user:{id:'s'},account:{provider,type:'oidc',providerAccountId:'s'},profile:{sub:'s',email:'x@example.com',email_verified:false}})).toBe(false);
  }
  expect(m.issue).not.toHaveBeenCalled();expect(m.set).not.toHaveBeenCalled();
});
it('requires both provider credentials and never enables email-based automatic linking',async()=>{
  vi.stubEnv('AUTH_GOOGLE_SECRET','');vi.stubEnv('AUTH_TELEGRAM_SECRET','');vi.resetModules();
  await import('@/lib/auth/config');
  const providers=m.config!.providers.map(p=>typeof p==='function'?p():p);
  expect(providers.map(p=>p.id)).not.toContain('google');
  expect(providers.map(p=>p.id)).not.toContain('telegram');
  expect(providers.some(p=>'allowDangerousEmailAccountLinking' in p && p.allowDangerousEmailAccountLinking)).toBe(false);
});
it('maps only database-authorized identity and roles into the browser session',async()=>{
  const token=await m.config!.callbacks!.jwt!({token:{},user:{id:'local-admin',role:'superadmin',rolle:'superadmin'},account:null,trigger:'signIn'});
  expect(token).toMatchObject({id:'local-admin',role:'superadmin',rolle:'superadmin'});
});
it('registers Google primary and optional Telegram OIDC with PKCE, state and nonce',()=>{
  const providers=m.config!.providers.map(p=>{const base=typeof p==='function'?p():p;return {...base,...base.options};});
  expect(providers.map(p=>p.id)).toEqual(expect.arrayContaining(['google','social-complete','credentials']));
  expect(providers.find(p=>p.id==='telegram')).toMatchObject({issuer:'https://oauth.telegram.org',authorization:{params:{scope:'openid profile'}},client:{token_endpoint_auth_method:'client_secret_basic'},idToken:true});
  for(const id of ['google','telegram']) expect(providers.find(p=>p.id===id)).toMatchObject({checks:['pkce','state','nonce']});
});

it('rejects malformed Telegram ID tokens through the configured provider transport', async () => {
  const customFetch: typeof import('next-auth').customFetch = (await import('next-auth')).customFetch;
  const providers = m.config!.providers.map(p => typeof p === 'function' ? p() : p);
  const telegram = providers.find(p => p.id === 'telegram')!;
  if (telegram.type !== 'oidc') throw new Error('Telegram OIDC required');
  const transport = telegram[customFetch];
  expect(transport).toBeTypeOf('function');
  const fetcher = vi.fn().mockResolvedValue(Response.json({ id_token: 'forged-token' }));
  vi.stubGlobal('fetch', fetcher);
  try {
    await expect(transport!('https://oauth.telegram.org/token')).rejects.toThrow();
  } finally {
    vi.unstubAllGlobals();
  }
});

it.each(['valid', 'forged', 'wrong-nonce', 'wrong-state'] as const)(
  'runs the real Auth.js Telegram code flow with %s provider data', async (mode) => {
    const { Auth } = await import('@auth/core');
    const { generateKeyPair, exportJWK, SignJWT } = await import('jose');
    const { createHash } = await import('node:crypto');
    const keys = await generateKeyPair('RS256');
    const publicKey = { ...await exportJWK(keys.publicKey), kid: 'flow-key', alg: 'RS256', use: 'sig' };
    const issuer = 'https://oauth.telegram.org';
    const origin = 'https://gallery.example.invalid';
    let authorization: URL;
    let exchangedVerifier = '';
    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url === issuer + '/.well-known/openid-configuration') return Response.json({
        issuer, authorization_endpoint: issuer + '/auth', token_endpoint: issuer + '/token',
        jwks_uri: issuer + '/.well-known/jwks.json', id_token_signing_alg_values_supported: ['RS256'],
        response_types_supported: ['code'], subject_types_supported: ['public'],
        token_endpoint_auth_methods_supported: ['client_secret_basic'], code_challenge_methods_supported: ['S256'],
      });
      if (url === issuer + '/.well-known/jwks.json') return Response.json({ keys: [publicKey] });
      if (url !== issuer + '/token') throw new Error('Unexpected provider request');
      exchangedVerifier = new URLSearchParams(String(init?.body)).get('code_verifier') ?? '';
      const signingKey = mode === 'forged' ? (await generateKeyPair('RS256')).privateKey : keys.privateKey;
      const idToken = await new SignJWT({ id: 12345, nonce: mode === 'wrong-nonce' ? 'wrong' : authorization.searchParams.get('nonce') })
        .setProtectedHeader({ alg: 'RS256', kid: 'flow-key' }).setIssuer(issuer)
        .setAudience('123456').setSubject('opaque-subject').setIssuedAt().setExpirationTime('5m').sign(signingKey);
      return Response.json({ id_token: idToken, access_token: 'test-access', token_type: 'Bearer' });
    });
    vi.stubGlobal('fetch', fetcher);
    m.issue.mockResolvedValue('a'.repeat(64));
    const config = { ...m.config!, basePath: '/api/auth', secret: 'test-only-telegram-flow-secret-32-bytes',
      logger: { error: vi.fn(), warn: vi.fn(), debug: vi.fn() } };
    try {
      const csrf = await Auth(new Request(origin + '/api/auth/csrf'), config);
      const { csrfToken } = await csrf.json();
      const cookies = csrf.headers.getSetCookie().map(c => c.split(';')[0]);
      const signIn = await Auth(new Request(origin + '/api/auth/signin/telegram', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Cookie: cookies.join('; ') },
        body: new URLSearchParams({ csrfToken, callbackUrl: origin + '/login/social' }),
      }), config);
      expect(signIn.status).toBe(302);
      authorization = new URL(signIn.headers.get('location')!);
      expect(authorization.origin).toBe(issuer);
      expect(authorization.searchParams.get('code_challenge_method')).toBe('S256');
      cookies.push(...signIn.headers.getSetCookie().map(c => c.split(';')[0]));
      const params = new URLSearchParams({ code: 'test-code', state: mode === 'wrong-state' ? 'wrong' : authorization.searchParams.get('state')! });
      const callback = await Auth(new Request(origin + '/api/auth/callback/telegram?' + params, {
        headers: { Cookie: cookies.join('; ') },
      }), config);
      if (mode === 'valid') {
        expect(config.logger.error.mock.calls).toEqual([]);
        expect(callback.headers.get('location')).toBe(origin + '/login/social');
        expect(m.issue).toHaveBeenCalledWith({ provider: 'telegram', subject: '12345', email: null });
        expect(createHash('sha256').update(exchangedVerifier).digest('base64url')).toBe(authorization.searchParams.get('code_challenge'));
      } else {
        expect(callback.headers.get('location')).toContain('error=');
        expect(m.issue).not.toHaveBeenCalled();
        expect(m.set).not.toHaveBeenCalled();
      }
      expect(callback.headers.getSetCookie().some(c => c.startsWith('__Secure-authjs.session-token='))).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  }, 15000,
);
