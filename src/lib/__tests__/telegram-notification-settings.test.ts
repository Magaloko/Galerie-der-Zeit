import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ session: vi.fn(), query: vi.fn() }));
vi.mock('@/lib/telegram/webapp-session', () => ({ getWebAppSession: mocks.session }));
vi.mock('@/lib/db', () => ({ query: mocks.query }));
import { loadTelegramSettings, saveTelegramSettings } from '../telegram/notification-settings';

beforeEach(() => { vi.resetAllMocks(); });
it('rejects guest and unbound sessions without writing preferences', async () => {
  mocks.session.mockResolvedValue(null);
  expect(await loadTelegramSettings()).toBeNull();
  await expect(saveTelegramSettings({ alerts: true, digest: false })).rejects.toThrow();
  mocks.session.mockResolvedValue({ role: 'customer', subjectId: 'customer' });
  await expect(saveTelegramSettings({ alerts: true, digest: false })).rejects.toThrow();
  expect(mocks.query).not.toHaveBeenCalled();
});
it('rejects invalid preference values before querying', async () => {
  mocks.session.mockResolvedValue({ role: 'customer', subjectId: 'customer', tgId: 42 });
  await expect(saveTelegramSettings({ alerts: 'false' as unknown as boolean, digest: false })).rejects.toThrow();
  expect(mocks.query).not.toHaveBeenCalled();
});
it('rejects a revoked binding rather than reporting a successful save', async () => {
  mocks.session.mockResolvedValue({ role: 'admin', subjectId: 'admin', tgId: 42 });
  mocks.query.mockResolvedValue({ rows: [] });
  await expect(saveTelegramSettings({ alerts: false, digest: true })).rejects.toThrow();
});
it('returns saved customer preferences without introducing a news opt-in', async () => {
  mocks.session.mockResolvedValue({ role: 'customer', subjectId: 'customer', tgId: 42 });
  mocks.query.mockResolvedValue({ rows: [{ alerts: false, digest: false }] });
  expect(await saveTelegramSettings({ alerts: false, digest: true })).toEqual({ identityKey: 'customer:customer:42', role: 'customer', alerts: false, digest: false });
});
it('rejects a form submitted after the cookie switches to another account', async () => {
  mocks.session.mockResolvedValue({ role: 'admin', subjectId: 'new', tgId: 43 });
  await expect(saveTelegramSettings({ alerts: false, digest: true }, 'admin:old:42')).rejects.toThrow('Account changed');
  expect(mocks.query).not.toHaveBeenCalled();
});
it('propagates storage failure so UI can show retry instead of success', async () => {
  mocks.session.mockResolvedValue({ role: 'admin', subjectId: 'admin', tgId: 42 });
  mocks.query.mockRejectedValue(new Error('offline'));
  await expect(saveTelegramSettings({ alerts: true, digest: false })).rejects.toThrow('offline');
});
