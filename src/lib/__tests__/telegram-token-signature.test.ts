import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { createTelegramFetch } from '@/lib/auth/telegram-token';

const issuer = 'https://oauth.telegram.org';
let keys: Awaited<ReturnType<typeof generateKeyPair>>;
let publicJwk: Awaited<ReturnType<typeof exportJWK>>;
beforeAll(async () => {
  keys = await generateKeyPair('RS256');
  publicJwk = { ...await exportJWK(keys.publicKey), kid: 'telegram-test', alg: 'RS256', use: 'sig' };
});
afterEach(() => vi.unstubAllGlobals());

async function token(overrides: { iss?: string; aud?: string; exp?: number } = {}, signingKey = keys.privateKey) {
  return new SignJWT({ id: 12345, nonce: 'authjs-checks-this' })
    .setProtectedHeader({ alg: 'RS256', kid: 'telegram-test' })
    .setIssuer(overrides.iss ?? issuer).setAudience(overrides.aud ?? 'client-id')
    .setSubject('opaque-subject').setIssuedAt()
    .setExpirationTime(overrides.exp ?? Math.floor(Date.now() / 1000) + 300)
    .sign(signingKey);
}

function transport(body: unknown, status = 200) {
  const fetcher = vi.fn(async (input: RequestInfo | URL) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url === issuer + '/.well-known/jwks.json') return Response.json({ keys: [publicJwk] });
    return Response.json(body, { status });
  });
  vi.stubGlobal('fetch', fetcher);
  return createTelegramFetch('client-id');
}

it('verifies the Telegram signature and preserves the response for Auth.js flow checks', async () => {
  const body = { id_token: await token(), access_token: 'test-access-token', token_type: 'Bearer' };
  const response = await transport(body)(new Request(issuer + '/token', { method: 'POST' }));
  expect(await response.json()).toEqual(body);
});

it('rejects a forged signature even when all claims and the key ID look valid', async () => {
  const attacker = await generateKeyPair('RS256');
  const fetcher = transport({ id_token: await token({}, attacker.privateKey) });
  await expect(fetcher(issuer + '/token')).rejects.toThrow();
});

it.each([
  { iss: 'https://attacker.invalid' },
  { aud: 'another-client' },
  { exp: 1 },
])('rejects invalid token claims: %j', async (claims) => {
  await expect(transport({ id_token: await token(claims) })(issuer + '/token')).rejects.toThrow();
});

it.each([{}, { id_token: null }, { id_token: 123 }, { id_token: 'invalid.jwt' }])('rejects a successful token response without a valid ID token: %j', async (body) => {
  await expect(transport(body)(issuer + '/token')).rejects.toThrow();
});

it('rejects an untrusted signing algorithm', async () => {
  const idToken = await new SignJWT({ id: 12345 }).setProtectedHeader({ alg: 'HS256' })
    .setIssuer(issuer).setAudience('client-id').setExpirationTime('5m')
    .sign(new TextEncoder().encode('test-only-secret-at-least-32-bytes'));
  await expect(transport({ id_token: idToken })(issuer + '/token')).rejects.toThrow();
});

it('preserves provider errors for Auth.js and does not parse discovery as a token response', async () => {
  expect((await transport({ error: 'invalid_grant' }, 400)(issuer + '/token')).status).toBe(400);
  expect(await (await transport({ issuer })(issuer + '/.well-known/openid-configuration')).json()).toEqual({ issuer });
});

it('fails closed if Telegram public keys cannot be obtained', async () => {
  const idToken = await token();
  const fetcher = createTelegramFetch('client-id');
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    if (String(input).endsWith('/jwks.json')) throw new Error('keys unavailable');
    return Response.json({ id_token: idToken });
  });
  await expect(fetcher(issuer + '/token')).rejects.toThrow();
});
