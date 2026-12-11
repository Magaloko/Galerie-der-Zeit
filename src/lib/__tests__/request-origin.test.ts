import { afterEach, expect, it, vi } from 'vitest';
afterEach(() => vi.unstubAllEnvs());
import { sameOriginMutation } from '@/lib/security/request-origin';
it.each(['https://evil.test', 'null', 'https://example.test.evil.test'])('rejects cross-origin browser mutations: %s', origin => {
  expect(sameOriginMutation(new Request('https://example.test/api/cart', { headers: { origin } }))).toBe(false);
});
it('rejects a cross-site request even without an Origin header', () => {
  expect(sameOriginMutation(new Request('https://example.test/api/cart', { headers: { 'sec-fetch-site': 'cross-site' } }))).toBe(false);
});
it.each([{}, { origin: 'https://example.test' }])('allows same-origin clients and direct non-browser API callers: %j', headers => {
  expect(sameOriginMutation(new Request('https://example.test/api/cart', { headers: headers as Record<string, string> }))).toBe(true);
});
it('accepts the configured public origin behind the internal standalone proxy', () => {
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://public.example/');
  expect(sameOriginMutation(new Request('http://0.0.0.0:3000/api/cart', { headers: { origin: 'https://public.example' } }))).toBe(true);
});
