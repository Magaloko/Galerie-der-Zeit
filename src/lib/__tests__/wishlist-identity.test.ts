import { beforeEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ auth: vi.fn(), session: vi.fn(), query: vi.fn(), set: vi.fn(), cookie: '', surface: 'telegram' }));
vi.mock('@/lib/auth/config', () => ({ auth: m.auth }));
vi.mock('@/lib/telegram/webapp-session', () => ({ getWebAppSession: m.session }));
vi.mock('@/lib/db', () => ({ query: m.query }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => m.cookie ? { value: m.cookie } : undefined, set: m.set }), headers: async () => new Headers({ 'x-gdt-surface': m.surface }) }));
import { wishlistIdentityToken } from '@/lib/wishlist-identity';
beforeEach(() => { vi.clearAllMocks(); m.cookie = ''; m.surface = 'telegram'; m.auth.mockResolvedValue(null); m.session.mockResolvedValue(null); m.query.mockResolvedValue({ rows: [] }); });
it('binds favourites to the verified Telegram customer across devices', async () => {
  m.session.mockResolvedValue({ role: 'customer', subjectId: 'customer-a' });
  expect(await wishlistIdentityToken()).toBe('customer:customer-a');
});
it('keeps different customers separate in a shared browser', async () => {
  m.session.mockResolvedValue({ role: 'customer', subjectId: 'customer-b' });
  m.cookie = 'customer:customer-a';
  expect(await wishlistIdentityToken()).toBe('customer:customer-b');
  expect(m.query).not.toHaveBeenCalled();
});
it('does not allow a guest to select an account token in their cookie', async () => {
  m.cookie = 'customer:customer-a';
  expect(await wishlistIdentityToken()).toMatch(/^[a-f0-9-]{36}$/);
});
it('moves an existing guest wishlist to the verified customer and expires its old cookie', async () => {
  m.cookie = '11111111-1111-4111-8111-111111111111';
  m.surface = 'web';
  m.auth.mockResolvedValue({ user: { role: 'customer', id: 'web-customer' } });
  expect(await wishlistIdentityToken()).toBe('customer:web-customer');
  expect(m.query.mock.calls[0][1]).toEqual([m.cookie, 'customer:web-customer']);
  expect(m.set).toHaveBeenCalledWith('wl_token', '', expect.objectContaining({ maxAge: 0 }));
});
it('never uses a different browser customer inside Telegram', async () => {
  m.auth.mockResolvedValue({ user: { role: 'customer', id: 'web-other' } });
  m.session.mockResolvedValue({ role: 'customer', subjectId: 'tg-customer' });
  expect(await wishlistIdentityToken()).toBe('customer:tg-customer');
  expect(m.auth).not.toHaveBeenCalled();
});
it('does not expose a Telegram account to a logged-out website', async () => {
  m.surface = 'web'; m.session.mockResolvedValue({ role: 'customer', subjectId: 'tg-customer' });
  expect(await wishlistIdentityToken()).toMatch(/^[a-f0-9-]{36}$/);
  expect(m.session).not.toHaveBeenCalled();
});
