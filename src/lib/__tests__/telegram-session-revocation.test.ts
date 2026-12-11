import { beforeEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ token: '', query: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: m.token }) }) }));
vi.mock('@/lib/db', () => ({ query: m.query }));
import { getWebAppSession, signWebAppSession } from '@/lib/telegram/webapp-session';
beforeEach(() => { vi.clearAllMocks(); m.token = ''; });
it.each(['customer', 'admin'] as const)('rejects a revoked %s binding despite an unexpired signed cookie', async role => {
  m.token = signWebAppSession(role, 'subject-id', 3600, 42);
  m.query.mockResolvedValue({ rows: [] });
  expect(await getWebAppSession()).toBeNull();
  expect(m.query.mock.calls[0][1]).toEqual(['subject-id', 42]);
});
it.each(['customer', 'admin'] as const)('accepts a current %s binding', async role => {
  m.token = signWebAppSession(role, 'subject-id', 3600, 42);
  m.query.mockResolvedValue({ rows: [{ id: 'subject-id' }] });
  expect(await getWebAppSession()).toMatchObject({ role, subjectId: 'subject-id', tgId: 42 });
});
it('rejects legacy cookies without a verified Telegram identity', async () => {
  m.token = signWebAppSession('customer', 'subject-id');
  expect(await getWebAppSession()).toBeNull();
  expect(m.query).not.toHaveBeenCalled();
});
it('fails closed when the database cannot verify the binding', async () => {
  m.token = signWebAppSession('customer', 'subject-id', 3600, 42);
  m.query.mockRejectedValue(new Error('offline'));
  expect(await getWebAppSession()).toBeNull();
});
